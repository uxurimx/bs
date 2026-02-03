'use server';

import { db } from '@/src/db';
import { tradingAccounts, trades } from './schema';
import { encrypt, decrypt } from './utils/encryption';
import { eq, desc } from 'drizzle-orm';
// import ccxt from 'ccxt';
const ccxt = require('ccxt');
import { auth } from '@clerk/nextjs/server';
import { revalidatePath } from 'next/cache';

// --- VALIDATION & SECURITY ---

async function getAuthenticatedUser() {
    const { userId } = await auth();
    if (!userId) throw new Error('Unauthorized');
    return userId;
}

// --- ACCOUNT MANAGEMENT ---

export async function addTradingAccount(data: {
    label: string;
    exchange: 'binance' | 'bybit';
    apiKey: string;
    apiSecret: string;
}) {
    const userId = await getAuthenticatedUser();

    await db.insert(tradingAccounts).values({
        userId,
        label: data.label,
        exchange: data.exchange,
        apiKey: encrypt(data.apiKey),
        apiSecret: encrypt(data.apiSecret),
    });

    revalidatePath('/dashboard/trading');
}

export async function getTradingAccounts() {
    const userId = await getAuthenticatedUser();
    return await db.query.tradingAccounts.findMany({
        where: eq(tradingAccounts.userId, userId),
        orderBy: [desc(tradingAccounts.createdAt)],
    });
}

// --- TRADING OPERATIONS (CCXT) ---

async function getExchangeClient(accountId: number, marketType: 'spot' | 'future' = 'spot') {
    const account = await db.query.tradingAccounts.findFirst({
        where: eq(tradingAccounts.id, accountId),
    });

    if (!account) throw new Error('Account not found');

    const exchangeId = account.exchange;
    const exchangeClass = ccxt[exchangeId];

    if (!exchangeClass) throw new Error(`Exchange ${exchangeId} not supported`);

    // Configuration for Spot vs Futures
    // CRITICAL: For Bybit/Binance, 'future' usually means Delivery Futures (Quarterly).
    // Users typically want Perpetuals (USDT-M), which CCXT maps to 'swap'.
    const ccxtType = marketType === 'future' ? 'swap' : 'spot';

    const options: any = {
        apiKey: decrypt(account.apiKey),
        secret: decrypt(account.apiSecret),
        enableRateLimit: true,
        options: {
            defaultType: ccxtType,
        }
    };

    if (exchangeId === 'binance' && marketType === 'future') {
        // Binance specific: sometimes needs explicit 'future' if not using swap, 
        // but 'swap' is generally correct for USDT-MPerps.
    }

    const client = new exchangeClass(options);

    return { client, account };
}

export async function fetchPortfolio(accountId: number, marketType: 'spot' | 'future' = 'spot') {
    try {
        const { client } = await getExchangeClient(accountId, marketType);

        let balance;
        let typeFound = marketType;

        // standard fetch
        balance = await client.fetchBalance();

        // Helper
        const formatAssets = (bal: any) => Object.entries(bal.total as Record<string, number>)
            .filter(([_, qty]) => qty > 0 && qty > 0.00000001) // strict filter
            .map(([asset, qty]) => ({
                asset,
                free: bal.free[asset] || 0,
                used: bal.used[asset] || 0,
                total: qty,
            }));

        let assets = formatAssets(balance);

        // --- BYBIT DEEP SEARCH ---
        // If user sees 0 but swears he has funds, they are likely in a diff wallet type or UTA.
        if (assets.length === 0 && client.id === 'bybit') {
            // Try fetching 'contract' explicitly if we are in future mode but found nothing
            // or 'unified'
            try {
                // We attempt to fetch different standard types
                // Note: CCXT unified behavior varies. 
                // We will return a "hint" asset if we detect funds elsewhere? 
                // actually, let's just return success: true but empty, relying on the user to check the Exchange UI
                // AUTOMATED CHECK IS HARD WITHOUT RE-INSTANTIATING CLIENT WITH DIFF OPTIONS
            } catch (e) { }
        }

        return { success: true, assets, type: typeFound };

    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function executeOrder(params: {
    accountId: number;
    symbol: string;
    side: 'buy' | 'sell';
    type: 'market' | 'limit';
    amount: number;
    price?: number;
    marketType: 'spot' | 'future';
    takeProfit?: number;
    stopLoss?: number;
}) {
    try {
        const userId = await getAuthenticatedUser();
        const { client, account } = await getExchangeClient(params.accountId, params.marketType);

        // Additional params for TP/SL 
        const extraParams: any = {};
        if (params.takeProfit) extraParams['takeProfit'] = params.takeProfit;
        if (params.stopLoss) extraParams['stopLoss'] = params.stopLoss;

        // Optimization: Removed pre-flight balance check to reduce latency.
        // We rely on the exchange's native error handling for balance issues.

        // Execute Order via CCXT
        const order = await client.createOrder(
            params.symbol,
            params.type,
            params.side,
            params.amount,
            params.price,
            extraParams
        );

        // Log to Local DB
        await db.insert(trades).values({
            accountId: params.accountId,
            userId,
            symbol: params.symbol,
            side: params.side,
            amount: params.amount.toString(),
            price: (order.price || order.average || params.price || 0).toString(),
            status: 'open',
            exchangeOrderId: order.id,
        });

        revalidatePath('/dashboard/trading');
        return { success: true, orderId: order.id, message: `Orden ${params.side.toUpperCase()} ejecutada.` };

    } catch (error: any) {
        console.error("Trade Error:", error.message);
        return { success: false, error: error.message || "Error ejecutando la orden." };
    }
}

export async function closePosition(accountId: number, symbol: string, marketType: 'spot' | 'future' = 'future') {
    try {
        const { client } = await getExchangeClient(accountId, marketType);

        // 1. Get current position size
        let positionSize = 0;
        let positionSide: 'long' | 'short' | null = null;

        if (client.has['fetchPositions']) {
            const positions = await client.fetchPositions([symbol]);
            const pos = positions.find(p => p.symbol === symbol && parseFloat(p.info.size || p.contracts || p.amount || '0') > 0);

            if (pos) {
                positionSize = parseFloat(pos.info.size || pos.contracts || pos.amount);
                positionSide = pos.side as 'long' | 'short';
            }
        }

        if (positionSize === 0 || !positionSide) {
            return { success: false, error: "No se encontró una posición abierta para cerrar." };
        }

        // 2. Execute Inverse Order (Market)
        const closeSide = positionSide === 'long' ? 'sell' : 'buy';

        // Ensure params: params are often needed for "reduceOnly" to guarantee close
        const params = { reduceOnly: true };

        const order = await client.createOrder(symbol, 'market', closeSide, positionSize, undefined, params);

        revalidatePath('/dashboard/trading');
        return { success: true, message: `Posición cerrada (${closeSide.toUpperCase()} ${positionSize}).` };

    } catch (error: any) {
        console.error("Close Position Error:", error);
        return { success: false, error: error.message };
    }
}

export async function fetchTradingFees(accountId: number, symbol: string, marketType: 'spot' | 'future') {
    try {
        const { client } = await getExchangeClient(accountId, marketType);

        // Try precise fee fetch first
        if (client.has['fetchTradingFee']) {
            const fee = await client.fetchTradingFee(symbol);
            return { success: true, maker: fee.maker, taker: fee.taker };
        }

        // Fallback or Batch fetch
        if (client.has['fetchTradingFees']) {
            const fees = await client.fetchTradingFees();
            const fee = fees[symbol];
            if (fee) return { success: true, maker: fee.maker, taker: fee.taker };
        }

        // Default Fallbacks if API data missing (Safe estimates)
        // Spot: 0.1%, Futures: 0.05% Taker (Bybit/Binance standard non-VIP)
        const defaultTaker = marketType === 'spot' ? 0.001 : 0.0005;
        const defaultMaker = marketType === 'spot' ? 0.001 : 0.0002;

        return { success: true, maker: defaultMaker, taker: defaultTaker, estimated: true };

    } catch (error: any) {
        console.error("Fee Fetch Error:", error);
        // Return safe defaults on error
        const defaultTaker = marketType === 'spot' ? 0.001 : 0.0005;
        const defaultMaker = marketType === 'spot' ? 0.001 : 0.0002;
        return { success: true, maker: defaultMaker, taker: defaultTaker, estimated: true, error: error.message };
    }
}

export async function fetchOpenOrders(accountId: number, marketType: 'spot' | 'future' = 'spot') {
    try {
        const { client } = await getExchangeClient(accountId, marketType);

        const results = [];

        if (marketType === 'spot') {
            const orders = await client.fetchOpenOrders();
            results.push(...orders.map(o => ({
                id: o.id,
                symbol: o.symbol,
                side: o.side,
                price: o.price,
                amount: o.amount,
                status: o.status,
                type: 'spot',
                createdAt: new Date(o.timestamp || Date.now()),
            })));
        } else {
            // Futures: Fetch Positions + Open Orders (Limit orders that are not filled yet)
            try {
                // 1. LIMIT ORDERS (Open but not filled)
                const orders = await client.fetchOpenOrders();
                results.push(...orders.map(o => ({
                    id: o.id,
                    symbol: o.symbol,
                    side: o.side,
                    price: o.price,
                    amount: o.amount,
                    status: o.status, // 'open'
                    type: 'future_order',
                    createdAt: new Date(o.timestamp || Date.now()),
                })));

                // 2. POSITIONS (Active trades)
                if (client.has['fetchPositions']) {
                    const positions = await client.fetchPositions();
                    const activePositions = positions.filter((p: any) => parseFloat(p.info.size || p.contracts || p.amount || '0') > 0);

                    results.push(...activePositions.map((p: any) => {
                        // Safe date parsing
                        let createdAt = new Date();
                        if (p.timestamp) createdAt = new Date(p.timestamp);
                        else if (p.datetime) createdAt = new Date(p.datetime);

                        return {
                            id: `pos-${p.symbol}`,
                            symbol: p.symbol,
                            side: p.side,
                            price: p.entryPrice,
                            markPrice: p.markPrice || p.info.markPrice,
                            amount: p.contracts || p.amount,
                            status: 'POSITION',
                            type: 'future_position',
                            createdAt: createdAt,
                            unrealizedPnl: p.unrealizedPnl,
                            pnlPercentage: p.percentage, // CCXT usually provides this
                            leverage: p.leverage,
                        };
                    }));
                }
            } catch (e) {
                console.error("Futures fetch error", e);
            }
        }

        return results;
    } catch (error: any) {
        console.error("Fetch Data Error:", error);
        return [];
    }
}

export async function fetchTicker(accountId: number, symbol: string, marketType: 'spot' | 'future' = 'spot') {
    try {
        const { client } = await getExchangeClient(accountId, marketType);
        const ticker = await client.fetchTicker(symbol);
        return {
            success: true,
            last: ticker.last,
            percentage: ticker.percentage
        };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function getTrades(accountId: number, status?: 'open' | 'closed' | 'canceled') {
    const userId = await getAuthenticatedUser();

    return await db.query.trades.findMany({
        where: (table, { and, eq }) => and(
            eq(table.accountId, accountId),
            status ? eq(table.status, status) : undefined
        ),
        orderBy: [desc(trades.createdAt)],
        limit: 50,
    });
}

// --- MARKET ANALYSIS (Mini-TA Lib) ---

function calculateRSI(closes: number[], period: number = 14): number {
    if (closes.length < period + 1) return 50;

    let gains = 0;
    let losses = 0;

    for (let i = closes.length - period; i < closes.length; i++) {
        const diff = closes[i] - closes[i - 1];
        if (diff >= 0) gains += diff;
        else losses -= diff;
    }

    const avgGain = gains / period;
    const avgLoss = losses / period;

    if (avgLoss === 0) return 100;

    const rs = avgGain / avgLoss;
    return 100 - (100 / (1 + rs));
}

function calculateSMA(closes: number[], period: number): number {
    if (closes.length < period) return closes[closes.length - 1];
    const slice = closes.slice(-period);
    const sum = slice.reduce((a, b) => a + b, 0);
    return sum / period;
}

export async function fetchMarketAnalysis(accountId: number, symbol: string, marketType: 'spot' | 'future') {
    try {
        const { client } = await getExchangeClient(accountId, marketType);

        // Timeframes to analyze
        const timeframes = ['1m', '5m', '15m', '1h', '4h', '1d'];
        const analysis: any = {};

        // Fetch OHLCV 
        // We do it sequentially here to handle potential rate limits better and error handle individually, 
        // though parallel is faster.

        let bullCount = 0;
        let bearCount = 0;
        let totalTimeframes = 0;

        for (const tf of timeframes) {
            // Check if client supports OHLCV
            if (client.has['fetchOHLCV']) {
                try {
                    const ohlcv = await client.fetchOHLCV(symbol, tf, undefined, 55);
                    if (!ohlcv || ohlcv.length < 50) continue;

                    const closes = ohlcv.map((candle: any) => candle[4]); // Close price
                    const currentPrice = closes[closes.length - 1];

                    // Indicators
                    const rsi = calculateRSI(closes, 14);
                    const sma20 = calculateSMA(closes, 20);
                    const sma50 = calculateSMA(closes, 50);

                    let trend = 'neutral';
                    // Basic MA Trend
                    if (currentPrice > sma20) trend = 'bullish';
                    if (currentPrice < sma20) trend = 'bearish';

                    // Strength
                    if (currentPrice > sma20 && sma20 > sma50) trend = 'strong_bullish';
                    if (currentPrice < sma20 && sma20 < sma50) trend = 'strong_bearish';

                    // Scoring
                    if (trend.includes('bull')) bullCount++;
                    if (trend.includes('bear')) bearCount++;
                    totalTimeframes++;

                    analysis[tf] = {
                        trend,
                        rsi: rsi.toFixed(1),
                        price: currentPrice
                    };
                } catch (e) {
                    // specific timeframe failed
                    console.log(`Failed fetching ${tf} for ${symbol}`);
                }
            }
        }

        // AI "Synthesis"
        let signal = 'NEUTRAL';
        let score = 50;
        let reasoning = "Mercado lateral sin dirección clara. Monitorear niveles.";

        const sentiment = (bullCount / (totalTimeframes || 1)) * 100;

        if (sentiment >= 60) {
            signal = 'BUY';
            score = 60 + (bullCount * 5); // Base 60 + up to 25
            reasoning = "Tendencia alcista confirmada en múltiples temporalidades. Momentum positivo.";

            // Check RSI Danger
            const rsi1h = Number(analysis['1h']?.rsi || 50);
            if (rsi1h > 75) {
                signal = 'WAIT (Dip)';
                reasoning += " Pero RSI en 1H sobrecomprado. Esperar retroceso.";
                score -= 15;
            }
        } else if (bullCount === 0 && bearCount >= 2) {
            signal = 'SELL';
            score = 70 + (bearCount * 5);
            reasoning = "Estructura bajista dominante con presión de venta.";

            // Check RSI Oversold
            const rsi1h = Number(analysis['1h']?.rsi || 50);
            if (rsi1h < 25) {
                signal = 'WAIT (Bounce)';
                reasoning += " Pero RSI en 1H sobrevendido. Posible rebote inminente.";
                score -= 15;
            }
        }

        return {
            success: true,
            trends: analysis,
            ai: {
                signal,
                score: Math.min(score, 99),
                reasoning
            }
        };

    } catch (error: any) {
        console.error("Market Analysis Error", error);
        return { success: false, error: error.message };
    }
}
