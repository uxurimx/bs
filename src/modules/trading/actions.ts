'use server';

import { db } from '@/src/db';
import { tradingAccounts, trades } from './schema';
import { encrypt, decrypt } from './utils/encryption';
import { eq, desc, and } from 'drizzle-orm';
const ccxt = require('ccxt');
import { auth } from '@clerk/nextjs/server';
import { revalidatePath } from 'next/cache';

// --- GLOBAL CACHE TO REDUCE LATENCY ---
const GLOBAL_CLIENTS: Record<string, any> = {};

function getCacheKey(accountId: number, marketType: string) {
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
            defaultType: ccxtType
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

        if (client.id === 'bybit') {
            for (const type of ['UNIFIED', 'FUND', 'CONTRACT', 'SPOT']) {
                try {
                    const balance = await client.fetchBalance({ accountType: type });
                    const assets = Object.entries(balance.total as Record<string, number>)
                        .filter(([_, qty]) => qty > 0.000001)
                        .map(([asset, qty]) => ({
                            asset,
                            free: balance.free[asset] || 0,
                            used: balance.used[asset] || 0,
                            total: qty,
                        }));
                    if (assets.length > 0) return { success: true, assets, type };
                } catch (e) { }
            }
        }

        const balance = await client.fetchBalance();
        const assets = Object.entries(balance.total as Record<string, number>)
            .filter(([_, qty]) => qty > 0.000001)
            .map(([asset, qty]) => ({
                asset,
                free: balance.free[asset] || 0,
                used: balance.used[asset] || 0,
                total: qty,
            }));

        return { success: true, assets, type: 'Default' };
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
        const { client } = await getExchangeClient(params.accountId, params.marketType);

        const order = await client.createOrder(
            params.symbol,
            params.type,
            params.side,
            params.amount,
            params.price,
            {
                takeProfit: params.takeProfit,
                stopLoss: params.stopLoss
            }
        );

        await db.insert(trades).values({
            accountId: params.accountId,
            userId,
            symbol: params.symbol,
            side: params.side,
            amount: params.amount.toString(),
            price: (params.price || order.price || 0).toString(),
            status: 'open',
            exchangeOrderId: order.id,
        });

        revalidatePath('/dashboard/trading');
        return { success: true, orderId: order.id };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function closePosition(accountId: number, symbol: string, marketType: 'spot' | 'future' = 'future') {
    try {
        const { client } = await getExchangeClient(accountId, marketType);

        // Use CCXT Positions to find size
        const positions = await client.fetchPositions([symbol]);
        const pos = positions.find((p: any) => parseFloat(p.contracts || p.size || 0) > 0);

        if (!pos) throw new Error("No active position found");

        const side = pos.side === 'long' ? 'sell' : 'buy';
        const amount = pos.contracts || pos.size;

        const order = await client.createOrder(symbol, 'market', side, amount, undefined, { reduceOnly: true });

        revalidatePath('/dashboard/trading');
        return { success: true, message: "Posición cerrada" };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function fetchTradingFees(accountId: number, symbol: string, marketType: 'spot' | 'future') {
    try {
        const { client } = await getExchangeClient(accountId, marketType);
        const fees = await client.fetchTradingFee(symbol);
        return { success: true, maker: fees.maker, taker: fees.taker };
    } catch (e) {
        return { success: true, maker: 0.001, taker: 0.001, estimated: true };
    }
}

export async function fetchOpenOrders(accountId: number, marketType: 'spot' | 'future' = 'spot') {
    try {
        const { client } = await getExchangeClient(accountId, marketType);
        const results: any[] = [];

        // 1. Fetch Orders using standard CCXT
        try {
            const orders = await client.fetchOpenOrders();
            results.push(...orders.map((o: any) => ({
                id: o.id,
                symbol: o.symbol,
                side: o.side.toLowerCase(),
                price: o.price || o.stopPrice || 0,
                amount: o.amount,
                status: o.status,
                type: marketType === 'spot' ? 'spot' : 'future_order',
                createdAt: new Date(o.timestamp),
            })));
        } catch (e) { }

        // 2. Fetch Positions using standard CCXT (Futures only)
        if (marketType === 'future') {
            try {
                const pd = await client.fetchPositions();
                results.push(...pd.filter((p: any) => parseFloat(p.contracts || p.size || 0) > 0).map((p: any) => ({
                    id: `pos-${p.symbol}-${p.side}`,
                    symbol: p.symbol,
                    side: (p.side || '').toLowerCase(),
                    price: p.entryPrice || p.avgPrice,
                    markPrice: p.markPrice,
                    amount: p.contracts || p.size,
                    status: 'POSITION',
                    type: 'future_position',
                    createdAt: new Date(p.timestamp || Date.now()),
                    unrealizedPnl: p.unrealizedPnl,
                    pnlPercentage: p.percentage || 0,
                    leverage: p.leverage,
                })));
            } catch (e) { }
        }

        return results;
    } catch (e) {
        return [];
    }
}

export async function fetchTicker(accountId: number, symbol: string, marketType: 'spot' | 'future' = 'spot') {
    try {
        const { client } = await getExchangeClient(accountId, marketType);
        const ticker = await client.fetchTicker(symbol);
        return { success: true, last: ticker.last, percentage: ticker.percentage };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
}

export async function getTrades(accountId: number, status?: 'open' | 'closed' | 'canceled') {
    try {
        const { client } = await getExchangeClient(accountId); // Default spot

        if ((!status || status === 'closed') && client.id === 'bybit') {
            try {
                const history = await client.fetchMyTrades(undefined, undefined, 50);
                if (history && history.length > 0) {
                    return history.map((t: any) => ({
                        id: t.id,
                        symbol: t.symbol,
                        side: t.side.toLowerCase(),
                        price: t.price,
                        amount: t.amount,
                        status: 'FILLED',
                        type: 'order',
                        createdAt: new Date(t.timestamp),
                    })).sort((a: any, b: any) => b.createdAt.getTime() - a.createdAt.getTime());
                }
            } catch (e) { }
        }

        const localTrades = await db.query.trades.findMany({
            where: (table, { and, eq }) => and(
                eq(table.accountId, accountId),
                status ? eq(table.status, status) : undefined
            ),
            orderBy: (table, { desc }) => [desc(table.createdAt)],
            limit: 50,
        });

        return localTrades;
    } catch (e) {
        return [];
    }
}

// --- MARKET ANALYSIS ---

function calculateRSI(closes: number[], period: number = 14): number {
    if (closes.length < period + 1) return 50;
    let gains = 0, losses = 0;
    for (let i = closes.length - period; i < closes.length; i++) {
        const diff = closes[i] - closes[i - 1];
        if (diff >= 0) gains += diff; else losses -= diff;
    }
    const avgGain = gains / period, avgLoss = losses / period;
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
        const timeframes = ['1m', '5m', '15m', '1h', '4h', '1d'];
        const analysis: any = {};
        let bullCount = 0, bearCount = 0, totalTimeframes = 0;

        for (const tf of timeframes) {
            try {
                const ohlcv = await client.fetchOHLCV(symbol, tf, undefined, 55);
                if (!ohlcv || ohlcv.length < 50) continue;
                const closes = ohlcv.map((candle: any) => candle[4]);
                const highs = ohlcv.map((candle: any) => candle[2]);
                const volumes = ohlcv.map((candle: any) => candle[5]);
                const currentPrice = closes[closes.length - 1];
                const recentVolume = volumes.slice(-5).reduce((a: number, b: number) => a + b, 0);
                const support = Math.min(...ohlcv.map((c: any) => c[3]).slice(-20)), resistance = Math.max(...highs.slice(-20));
                const rsi = calculateRSI(closes, 14), sma20 = calculateSMA(closes, 20), sma50 = calculateSMA(closes, 50);

                let trend = 'neutral';
                if (currentPrice > sma20) trend = 'bullish';
                if (currentPrice < sma20) trend = 'bearish';
                if (currentPrice > sma20 && sma20 > sma50) trend = 'strong_bullish';
                if (currentPrice < sma20 && sma20 < sma50) trend = 'strong_bearish';

                if (trend.includes('bull')) bullCount++; else if (trend.includes('bear')) bearCount++;
                totalTimeframes++;
                analysis[tf] = { trend, rsi: rsi.toFixed(1), price: currentPrice, volume: recentVolume, support, resistance };
            } catch (e) { }
        }

        let signal = 'NEUTRAL', score = 50, reasoning = "Mercado lateral.";
        const sentiment = (bullCount / (totalTimeframes || 1)) * 100;
        if (sentiment >= 60) {
            signal = 'BUY'; score = 60 + (bullCount * 5); reasoning = "Tendencia alcista fuerte.";
        } else if (bullCount === 0 && bearCount >= 2) {
            signal = 'SELL'; score = 70 + (bearCount * 5); reasoning = "Estructura bajista.";
        }

        return { success: true, trends: analysis, ai: { signal, score, reasoning, lastUpdate: new Date().toISOString() } };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}
