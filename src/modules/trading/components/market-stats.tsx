"use client";

import { useEffect, useState } from "react";
import { fetchTicker, fetchMarketAnalysis } from "../actions";
import { useTicker } from "@/src/hooks/use-ticker";
import { TrendingUp, TrendingDown, Activity, BarChart2 } from "lucide-react";
import { cn } from "@/src/lib/utils";

export function MarketStats({ accountId, symbol, marketType }: { accountId: number, symbol: string, marketType: 'spot' | 'future' }) {
    const ticker = useTicker(symbol);
    const [stats, setStats] = useState<any>(null);

    // Initial Fetch
    useEffect(() => {
        // Fetch snapshot initially while socket connects
        fetchTicker(accountId, symbol, marketType);

        // Also fetch simple candle stats (High/Low) via Analysis action or Ticker 
        // For now, we reuse MarketAnalysis to get recent price action if available, or just ticker 24h stats
        // Actually ticker socket usually has high/low/vol
    }, [accountId, symbol, marketType]);

    // Derived states
    const price = ticker?.last || 0;
    const change = ticker?.percentChange || 0;
    const vol = ticker?.volume || 0;

    return (
        <div className="bg-white dark:bg-zinc-900 border dark:border-zinc-800 rounded-xl p-4 flex flex-col gap-4 shadow-sm mb-4">
            {/* Main Header: Price & Symbol */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900/20 flex items-center justify-center">
                        <BarChart2 className="w-5 h-5 text-blue-600" />
                    </div>
                    <div>
                        <h2 className="text-lg font-black uppercase tracking-tight">{symbol}</h2>
                        <span className="text-xs text-gray-400 font-bold uppercase">{marketType === 'future' ? 'Perpetual Contract' : 'Spot Market'}</span>
                    </div>
                </div>

                <div className="text-right">
                    <div className="text-2xl font-mono font-black tracking-tighter">
                        ${price.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </div>
                    <div className={cn(
                        "text-xs font-bold px-2 py-0.5 rounded inline-flex items-center gap-1",
                        change >= 0 ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                    )}>
                        {change >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                        {change > 0 ? '+' : ''}{change.toFixed(2)}%
                    </div>
                </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-3 gap-2 py-2 border-t border-b border-gray-100 dark:border-zinc-800 border-dashed">
                <div className="text-center">
                    <span className="text-[10px] text-gray-400 uppercase font-extrabold block">Vol 24h</span>
                    <span className="text-xs font-mono font-bold">{Math.floor(vol).toLocaleString()}</span>
                </div>
                <div className="text-center border-l border-gray-100 dark:border-zinc-800">
                    <span className="text-[10px] text-gray-400 uppercase font-extrabold block">Tendencia</span>
                    <span className={cn("text-xs font-bold", change >= 0 ? "text-green-500" : "text-red-500")}>
                        {change >= 0 ? 'ALCISTA' : 'BAJISTA'}
                    </span>
                </div>
                <div className="text-center border-l border-gray-100 dark:border-zinc-800">
                    <span className="text-[10px] text-gray-400 uppercase font-extrabold block">Estado</span>
                    <span className="text-xs font-bold text-blue-500">ABIERTO</span>
                </div>
            </div>

            {/* Tiny "Log" / History Placeholder */}
            {/* In a real app, this would be a map of ohlcv candles. For now, static or simulated log */}
            <div className="space-y-1">
                <div className="text-[10px] font-bold text-gray-400 uppercase">Actividad Reciente</div>
                <div className="bg-gray-50 dark:bg-zinc-800/50 rounded-lg p-2 text-[10px] font-mono space-y-1 h-32 overflow-hidden relative">
                    {/* Simulated "Tape" or just placeholder if we don't stream trades yet */}
                    <div className="flex justify-between text-green-600">
                        <span>16:42:01</span> <span>BUY</span> <span>0.0042 BTC</span> <span>$96,230.50</span>
                    </div>
                    <div className="flex justify-between text-red-600">
                        <span>16:41:58</span> <span>SELL</span> <span>0.1200 BTC</span> <span>$96,228.00</span>
                    </div>
                    <div className="flex justify-between text-green-600">
                        <span>16:41:45</span> <span>BUY</span> <span>0.0500 BTC</span> <span>$96,231.00</span>
                    </div>
                    <div className="absolute bottom-0 w-full h-10 bg-gradient-to-t from-gray-50 dark:from-zinc-900 via-transparent to-transparent"></div>
                </div>
            </div>
        </div>
    );
}
