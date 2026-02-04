'use server';

import { db } from '@/src/db';
import { tradingAccounts, trades } from './schema';
import { encrypt, decrypt } from './utils/encryption';
import { eq, desc } from 'drizzle-orm';
// import ccxt from 'ccxt';
const ccxt = require('ccxt');
import { auth } from '@clerk/nextjs/server';
import { revalidatePath } from 'next/cache';

// --- GLOBAL CACHE TO REDUCE LATENCY ---
// We cache the CCXT instance to avoid expensive re-initialization (3-5s savings)
const GLOBAL_CLIENTS: Record<string, any> = {}; function getCacheKey(accountId: number, marketType: string) {
    return `${accountId}-${marketType}`;
}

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
    const cacheKey = getCacheKey(accountId, marketType);
    if (GLOBAL_CLIENTS[cacheKey]) return GLOBAL_CLIENTS[cacheKey];

    const account = await db.query.tradingAccounts.findFirst({
        where: eq(tradingAccounts.id, accountId),
    });

    if (!account) throw new Error('Account not found');

    const exchangeId = account.exchange;
    const exchangeClass = ccxt[exchangeId];

    if (!exchangeClass) throw new Error(`Exchange ${exchangeId} not supported`);

    const ccxtType = marketType === 'future' ? 'swap' : 'spot';

    const options: any = {
        apiKey: decrypt(account.apiKey),
        secret: decrypt(account.apiSecret),
        enableRateLimit: true,
        options: {
            defaultType: ccxtType,
            'unifiedMargin': true,
        }
    };

    const client = new exchangeClass(options);

    const result = { client, account };
    GLOBAL_CLIENTS[cacheKey] = result;
    return result;
}

export async function fetchPortfolio(accountId: number, marketType: 'spot' | 'future' = 'spot') {
    try {
        const { client } = await getExchangeClient(accountId, marketType);

        let balance: any;
        let typeFound = marketType;

        // --- BYBIT SMART DISCOVERY ---
        // --- BYBIT RAW V5 OPTIMIZATION ---
        if (client.id === 'bybit') {
            try {
                // 1. Try Unified Balance
                // Use safer call pattern to avoid "is not a function" errors
                let unifiedData;
                const unifiedMethod = (client as any).v5PrivateGetAccountWalletBalance || (client as any).privateGetAccountWalletBalance;
                if (typeof unifiedMethod === 'function') {
                    unifiedData = await unifiedMethod.call(client, { accountType: 'UNIFIED' });
                } else {
                    unifiedData = await client.request('v5/account/wallet-balance', 'private', 'GET', { accountType: 'UNIFIED' });
                }

                if (unifiedData && unifiedData.retCode === 0 && unifiedData.result.list.length > 0) {
                    const wallet = unifiedData.result.list[0];
                    const assets = wallet.coin.map((c: any) => ({
                        asset: c.coin,
                        free: parseFloat(c.availableToWithdraw || c.availableToBorrow || '0'),
                        used: parseFloat(c.locked || '0'),
                        total: parseFloat(c.walletBalance || '0'),
                    })).filter((a: any) => a.total > 0);

                    if (assets.length > 0) {
                        return { success: true, assets, type: 'Unified (Trading)' };
                    }
                }

                // 2. Fallback to Funding
                let fundingData;
                const fundingMethod = (client as any).v5PrivateGetAccountWalletBalance || (client as any).privateGetAccountWalletBalance;
                if (typeof fundingMethod === 'function') {
                    fundingData = await fundingMethod.call(client, { accountType: 'FUND' });
                } else {
                    fundingData = await client.request('v5/account/wallet-balance', 'private', 'GET', { accountType: 'FUND' });
                }

                if (fundingData && fundingData.retCode === 0 && fundingData.result.list.length > 0) {
                    const wallet = fundingData.result.list[0];
                    const assets = wallet.coin.map((c: any) => ({
                        asset: c.coin,
                        free: parseFloat(c.walletBalance || '0'),
                        used: 0,
                        total: parseFloat(c.walletBalance || '0'),
                    })).filter((a: any) => a.total > 0);

                    if (assets.length > 0) {
                        return { success: true, assets, type: 'Financiación' };
                    }
                }
            } catch (e) {
                console.warn("Bybit Raw V5 Balance Fetch Failed", e);
            }
        }

        // --- Fallback for other exchanges or Bybit error ---
        if (client.id === 'bybit') {
            try {
                // Bybit V5 UTA: Priority is 'UNIFIED' account type
                balance = await client.fetchBalance({ accountType: 'UNIFIED' });
                const hasFunds = Object.values(balance.total as Record<string, number>).some((v: any) => v > 0);
                if (!hasFunds) {
                    // Try targeting 'FUND' (Funding wallet)
                    const fundingBal = await client.fetchBalance({ accountType: 'FUND' });
                    const hasFundsInFunding = Object.values(fundingBal.total as Record<string, number>).some((v: any) => v > 0);
                    if (hasFundsInFunding) {
                        balance = fundingBal;
                        typeFound = 'Financiación' as any;
                    } else {
                        // Fallback to spot
                        balance = await client.fetchBalance({ accountType: 'SPOT' });
                        typeFound = 'Spot' as any;
                    }
                } else {
                    typeFound = 'Unified (Trading)' as any;
                }
            } catch (e) {
                console.warn("Bybit V5 balance fetch failed", e);
                balance = await client.fetchBalance();
            }
        } else {
            balance = await client.fetchBalance();
        }

        // Helper
        const formatAssets = (bal: any) => Object.entries(bal.total as Record<string, number>)
            .filter(([_, qty]: [any, any]) => qty > 0 && qty > 0.00000001)
            .map(([asset, qty]: [any, any]) => ({
                asset,
                free: bal.free[asset] || 0,
                used: bal.used[asset] || 0,
                total: qty,
            }));

        let assets = formatAssets(balance);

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

        // --- LATENCY & SYMBOL FIX ---
        // For Bybit, we use the raw V5 API to bypass CCXT's expensive market loading logic.
        if (client.id === 'bybit') {
            const BYBIT_PRECISION: Record<string, number> = {
                'BTC/USDT': 3, 'ETH/USDT': 2, 'XRP/USDT': 0, 'SOL/USDT': 1, 'XLM/USDT': 0,
            };
            const precision = BYBIT_PRECISION[params.symbol] ?? 2;
            const quantity = Number(params.amount).toFixed(precision);
            const category = params.marketType === 'future' ? 'linear' : 'spot';

            const rawParams = {
                category,
                symbol: params.symbol.replace('/', ''),
                side: params.side === 'buy' ? 'Buy' : 'Sell',
                orderType: params.type === 'market' ? 'Market' : 'Limit',
                qty: quantity,
                price: params.price ? params.price.toString() : undefined,
                timeInForce: 'GTC',
                takeProfit: params.takeProfit?.toString(),
                stopLoss: params.stopLoss?.toString(),
            };

            let rawOrder;
            const createMethod = (client as any).v5PrivatePostOrderCreate || (client as any).privatePostOrderCreate;
            if (typeof createMethod === 'function') {
                rawOrder = await createMethod.call(client, rawParams);
            } else {
                rawOrder = await client.request('v5/order/create', 'private', 'POST', rawParams);
            }

            if (rawOrder.retCode !== 0) throw new Error(`Bybit Error: ${rawOrder.retMsg}`);

            // Log to Local DB
            await db.insert(trades).values({
                accountId: params.accountId,
                userId,
                symbol: params.symbol,
                side: params.side,
                amount: params.amount.toString(),
                price: (params.price || 0).toString(),
                status: 'open',
                exchangeOrderId: rawOrder.result.orderId,
            });

            revalidatePath('/dashboard/trading');
            return { success: true, orderId: rawOrder.result.orderId, message: `Orden ${params.side.toUpperCase()} ejecutada.` };
        }

        // Fallback for other exchanges (or if Bybit logic fails)
        const quantity = Number(params.amount).toFixed(6);
        const order = await client.createOrder(
            params.symbol,
            params.type,
            params.side,
            Number(quantity),
            params.price,
            extraParams
        );

    } catch (error: any) {
        console.error("Trade Error:", error.message);
        return { success: false, error: error.message || "Error ejecutando la orden." };
    }
}

export async function closePosition(accountId: number, symbol: string, marketType: 'spot' | 'future' = 'future') {
    try {
        const { client } = await getExchangeClient(accountId, marketType);

        // --- BYBIT RAW V5 OPTIMIZATION ---
        if (client.id === 'bybit') {
            const category = marketType === 'future' ? 'linear' : 'spot';
            const rawSymbol = symbol.replace('/', '');

            // 1. Get position via Raw V5
            let posData;
            const getPosMethod = (client as any).v5PrivateGetPositionList || (client as any).privateGetPositionList;
            if (typeof getPosMethod === 'function') {
                posData = await getPosMethod.call(client, { category, symbol: rawSymbol });
            } else {
                posData = await client.request('v5/position/list', 'private', 'GET', { category, symbol: rawSymbol });
            }
            if (posData.retCode !== 0) throw new Error(`Bybit Error: ${posData.retMsg}`);

            const pos = posData.result.list.find((p: any) => parseFloat(p.size) > 0);
            if (!pos) return { success: false, error: "No se encontró una posición abierta para cerrar." };

            const positionSize = parseFloat(pos.size);
            const side = pos.side === 'Buy' ? 'Sell' : 'Buy';

            // 2. Close via Raw V5
            const closeParams = {
                category,
                symbol: rawSymbol,
                side,
                orderType: 'Market',
                qty: positionSize.toString(),
                reduceOnly: true,
                timeInForce: 'GTC',
            };
            let closeOrder;
            const closeMethod = (client as any).v5PrivatePostOrderCreate || (client as any).privatePostOrderCreate;
            if (typeof closeMethod === 'function') {
                closeOrder = await closeMethod.call(client, closeParams);
            } else {
                closeOrder = await client.request('v5/order/create', 'private', 'POST', closeParams);
            }

            if (closeOrder.retCode !== 0) throw new Error(`Bybit Close Error: ${closeOrder.retMsg}`);

            revalidatePath('/dashboard/trading');
            return { success: true, message: `Posición cerrada (${side.toUpperCase()} ${positionSize}).` };
        }

        // --- Fallback for other exchanges ---
        let positionSize = 0;
        let positionSide: 'long' | 'short' | null = null;
        if (client.has['fetchPositions']) {
            const extraParams: any = {};
            if (client.id === 'bybit') extraParams['category'] = marketType === 'future' ? 'linear' : 'spot';
            const positions = await client.fetchPositions([symbol], extraParams);
            const pos = positions.find((p: any) => p.symbol === symbol && parseFloat(p.info.size || p.contracts || p.amount || '0') > 0);
            if (pos) {
                positionSize = parseFloat(pos.info.size || pos.contracts || pos.amount);
                positionSide = pos.side as 'long' | 'short';
            }
        }
        if (positionSize === 0 || !positionSide) return { success: false, error: "No se encontró una posición abierta para cerrar." };
        const closeSide = positionSide === 'long' ? 'sell' : 'buy';
        const extraOrderParams: any = { reduceOnly: true };
        const order = await client.createOrder(symbol, 'market', closeSide, positionSize, undefined, extraOrderParams);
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

        // --- BYBIT RAW V5 OPTIMIZATION ---
        if (client.id === 'bybit') {
            const category = marketType === 'future' ? 'linear' : 'spot';
            const rawSymbol = symbol.replace('/', '');
            let feeData;
            const feeMethod = (client as any).v5PrivateGetAccountFeeRate || (client as any).privateGetAccountFeeRate;
            if (typeof feeMethod === 'function') {
                feeData = await feeMethod.call(client, { category, symbol: rawSymbol });
            } else {
                feeData = await client.request('v5/account/fee-rate', 'private', 'GET', { category, symbol: rawSymbol });
            }

            if (feeData && feeData.retCode === 0 && feeData.result.list.length > 0) {
                const fee = feeData.result.list[0];
                return { success: true, maker: parseFloat(fee.makerFeeRate), taker: parseFloat(fee.takerFeeRate) };
            }
        }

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

        const defaultTaker = marketType === 'spot' ? 0.001 : 0.0005;
        const defaultMaker = marketType === 'spot' ? 0.001 : 0.0002;
        return { success: true, maker: defaultMaker, taker: defaultTaker, estimated: true };

    } catch (error: any) {
        console.error("Fee Fetch Error:", error);
        const defaultTaker = marketType === 'spot' ? 0.001 : 0.0005;
        const defaultMaker = marketType === 'spot' ? 0.001 : 0.0002;
        return { success: true, maker: defaultMaker, taker: defaultTaker, estimated: true, error: error.message };
    }
}

export async function fetchOpenOrders(accountId: number, marketType: 'spot' | 'future' = 'spot') {
    try {
        const { client } = await getExchangeClient(accountId, marketType);

        const results = [];

        // --- BYBIT RAW V5 OPTIMIZATION ---
        if (client.id === 'bybit') {
            const category = marketType === 'future' ? 'linear' : 'spot';

            // 1. Fetch Open Orders via Raw V5
            // Use a safer call pattern to avoid "is not a function" errors
            let ordersData;
            const rawParams: any = { category };
            if (category === 'linear') {
                rawParams.settleCoin = 'USDT'; // Bybit V5 requires symbol, baseCoin or settleCoin for linear
            }

            const method = (client as any).v5PrivateGetOrderRealtime || (client as any).privateGetOrderRealtime;
            if (typeof method === 'function') {
                ordersData = await method.call(client, rawParams);
            } else {
                // Fallback to direct request if generated method is missing
                ordersData = await client.request('v5/order/realtime', 'private', 'GET', rawParams);
            }

            if (ordersData && ordersData.retCode === 0) {
                results.push(...ordersData.result.list.map((o: any) => ({
                    id: o.orderId,
                    symbol: o.symbol, // Bybit V5 returns raw symbols (e.g. BTCUSDT)
                    side: o.side.toLowerCase(),
                    price: parseFloat(o.price),
                    amount: parseFloat(o.qty),
                    status: o.orderStatus.toLowerCase(),
                    type: marketType === 'spot' ? 'spot' : 'future_order',
                    createdAt: new Date(parseInt(o.updatedTime)),
                })));
            }

            // 2. Fetch Positions via Raw V5
            if (marketType === 'future') {
                let posData;
                const posParams: any = { category };
                if (category === 'linear') {
                    posParams.settleCoin = 'USDT';
                }
                const getPosMethod = (client as any).v5PrivateGetPositionList || (client as any).privateGetPositionList;
                if (typeof getPosMethod === 'function') {
                    posData = await getPosMethod.call(client, posParams);
                } else {
                    posData = await client.request('v5/position/list', 'private', 'GET', posParams);
                }

                if (posData && posData.retCode === 0) {
                    results.push(...posData.result.list.filter((p: any) => parseFloat(p.size) > 0).map((p: any) => ({
                        id: `pos-${p.symbol}`,
                        symbol: p.symbol,
                        side: p.side.toLowerCase(), // 'buy' or 'sell'
                        price: parseFloat(p.avgPrice),
                        markPrice: parseFloat(p.markPrice),
                        amount: parseFloat(p.size),
                        status: 'POSITION',
                        type: 'future_position',
                        createdAt: new Date(parseInt(p.updatedTime)),
                        unrealizedPnl: parseFloat(p.unrealizedPnl),
                        pnlPercentage: (parseFloat(p.unrealizedPnl) / (parseFloat(p.avgPrice) * parseFloat(p.size) / parseFloat(p.leverage))) * 100, // Estimate
                        leverage: parseFloat(p.leverage),
                    })));
                }
            }
            return results;
        }

        // --- Fallback for other exchanges ---
        if (marketType === 'spot') {
            const extraParams: any = {};
            if (client.id === 'bybit') extraParams['category'] = 'spot';
            const orders = await client.fetchOpenOrders(undefined, undefined, undefined, extraParams);
            results.push(...orders.map((o: any) => ({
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
            try {
                const extraParams: any = {};
                if (client.id === 'bybit') extraParams['category'] = 'linear';
                const orders = await client.fetchOpenOrders(undefined, undefined, undefined, extraParams);
                results.push(...orders.map((o: any) => ({
                    id: o.id,
                    symbol: o.symbol,
                    side: o.side,
                    price: o.price,
                    amount: o.amount,
                    status: o.status,
                    type: 'future_order',
                    createdAt: new Date(o.timestamp || Date.now()),
                })));
                if (client.has['fetchPositions']) {
                    const positions = await client.fetchPositions(undefined, extraParams);
                    const activePositions = positions.filter((p: any) => parseFloat(p.info.size || p.contracts || p.amount || '0') > 0);
                    results.push(...activePositions.map((p: any) => {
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
                            pnlPercentage: p.percentage,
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

        // --- BYBIT RAW V5 OPTIMIZATION ---
        if (client.id === 'bybit') {
            const category = marketType === 'future' ? 'linear' : 'spot';
            const rawSymbol = symbol.replace('/', '');

            let tickerData;
            const tickerMethod = (client as any).v5PrivateGetMarketTickers || (client as any).privateGetMarketTickers;
            if (typeof tickerMethod === 'function') {
                tickerData = await tickerMethod.call(client, { category, symbol: rawSymbol });
            } else {
                tickerData = await client.request('v5/market/tickers', 'public', 'GET', { category, symbol: rawSymbol });
            }

            if (tickerData && tickerData.retCode === 0 && tickerData.result.list.length > 0) {
                const t = tickerData.result.list[0];
                return {
                    success: true,
                    last: parseFloat(t.lastPrice),
                    percentage: parseFloat(t.price24hPcnt) * 100
                };
            }
        }

        const extraParams: any = {};
        if (client.id === 'bybit') extraParams['category'] = marketType === 'future' ? 'linear' : 'spot';

        const ticker = await client.fetchTicker(symbol, extraParams);
        return {
            success: true,
            last: ticker.last,
            percentage: ticker.percentage
        };
    } catch (error: any) {
        console.error("Fetch Ticker Error:", error);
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
                    const highs = ohlcv.map((candle: any) => candle[2]);
                    const lows = ohlcv.map((candle: any) => candle[3]);
                    const volumes = ohlcv.map((candle: any) => candle[5]);

                    const currentPrice = closes[closes.length - 1];

                    // User wants volume "of that timeframe".
                    // Sum of the last 1 candle might be too volatile for a static matrix.
                    // Sum of last 5 candles gives a better "recent activity" feel for that TF.
                    const recentVolume = volumes.slice(-5).reduce((a: number, b: number) => a + b, 0);

                    // Support/Resistance: Use a 20-candle window for "local" levels
                    const localHighs = highs.slice(-20);
                    const localLows = lows.slice(-20);
                    const support = Math.min(...localLows);
                    const resistance = Math.max(...localHighs);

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
                        price: currentPrice,
                        volume: recentVolume,
                        support,
                        resistance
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
