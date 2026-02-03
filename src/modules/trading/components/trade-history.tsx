"use client";

import { useEffect, useState, useRef } from "react";
import { getTrades, fetchOpenOrders, closePosition } from "../actions";
import { Trade } from "../types";
import { History, ArrowUpRight, ArrowDownRight, Layers } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import { cn } from "@/src/lib/utils";
import { toast } from "sonner";

export function TradeHistory({ accountId, marketType }: { accountId: number, marketType: 'spot' | 'future' }) {
    const [activeTab, setActiveTab] = useState<"active" | "history">("active");
    const [activeTrades, setActiveTrades] = useState<any[]>([]);
    const [historyTrades, setHistoryTrades] = useState<Trade[]>([]);
    const [loading, setLoading] = useState(true);
    const [closingId, setClosingId] = useState<string | null>(null);

    // Refs for Deep Compare (Anti-Flicker)
    const lastActiveStr = useRef("");
    const lastHistoryStr = useRef("");

    // Default Fees for Break Even Calc
    const fees = { mk: 0.0002, tk: 0.0005 };

    async function loadData(isPolling = false) {
        if (!isPolling) setLoading(true);
        try {
            const [openOrders, closedTrades] = await Promise.all([
                fetchOpenOrders(accountId, marketType),
                getTrades(accountId, 'closed')
            ]);

            // Deep Compare Logic
            const newActiveStr = JSON.stringify(openOrders);
            if (newActiveStr !== lastActiveStr.current) {
                setActiveTrades(openOrders);
                lastActiveStr.current = newActiveStr;
            }

            const newHistoryStr = JSON.stringify(closedTrades);
            if (newHistoryStr !== lastHistoryStr.current) {
                setHistoryTrades(closedTrades);
                lastHistoryStr.current = newHistoryStr;
            }

        } catch (err) {
            console.error("Failed loading trading data", err);
        } finally {
            if (!isPolling) setLoading(false);
        }
    }

    useEffect(() => {
        // Reset refs on context change
        lastActiveStr.current = "";
        lastHistoryStr.current = "";
        loadData();

        const interval = setInterval(() => {
            loadData(true);
        }, 5000);

        return () => clearInterval(interval);
    }, [accountId, marketType]);

    async function handleClose(trade: any) {
        if (!confirm(`¿Cerrar posición de ${trade.symbol} a mercado?`)) return;

        setClosingId(trade.id);
        try {
            const res = await closePosition(accountId, trade.symbol, marketType);
            if (res.success) {
                toast.success(res.message);
                // Force refresh ignoring ref check for immediate feedback
                lastActiveStr.current = "";
                loadData(true);
            } else {
                toast.error(res.error);
            }
        } catch (e) {
            toast.error("Error cerrando posición");
        } finally {
            setClosingId(null);
        }
    }

    // Helper for Break Even
    function getBreakEven(price: number, side: string) {
        const fee = fees.tk;
        if (side === 'buy' || side === 'long') {
            return price * (1 + fee) / (1 - fee);
        } else {
            return price * (1 - fee) / (1 + fee);
        }
    }

    const currentList = activeTab === 'active' ? activeTrades : historyTrades;

    return (
        <div className="bg-white dark:bg-zinc-900 border dark:border-zinc-800 rounded-xl p-6 min-h-[400px]">
            <div className="flex items-center justify-between mb-6">
                <h3 className="font-bold flex items-center gap-2">
                    <Layers className="w-4 h-4 text-blue-500" />
                    Gestión de Órdenes
                </h3>
                <div className="flex bg-gray-100 dark:bg-zinc-800 rounded-lg p-1">
                    <button
                        onClick={() => setActiveTab("active")}
                        className={cn(
                            "px-3 py-1.5 text-xs font-bold rounded-md transition-all flex items-center gap-2",
                            activeTab === 'active' ? "bg-white dark:bg-zinc-700 shadow text-blue-600" : "text-gray-500"
                        )}
                    >
                        ACTIVAS ({activeTrades.length})
                    </button>
                    <button
                        onClick={() => setActiveTab("history")}
                        className={cn(
                            "px-3 py-1.5 text-xs font-bold rounded-md transition-all flex items-center gap-2",
                            activeTab === 'history' ? "bg-white dark:bg-zinc-700 shadow text-blue-600" : "text-gray-500"
                        )}
                    >
                        HISTORIAL
                    </button>
                </div>
            </div>

            <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                    <thead className="text-xs text-gray-500 uppercase bg-gray-50 dark:bg-zinc-800/50">
                        <tr>
                            <th className="px-4 py-3 rounded-l-lg">Fecha</th>
                            <th className="px-4 py-3">Par</th>
                            <th className="px-4 py-3">Tipo</th>
                            {marketType === 'future' && activeTab === 'active' ? (
                                <>
                                    <th className="px-4 py-3">Entrada</th>
                                    <th className="px-4 py-3 text-orange-600">Break Even</th>
                                    <th className="px-4 py-3">Mark</th>
                                    <th className="px-4 py-3">PnL (ROI)</th>
                                </>
                            ) : (
                                <th className="px-4 py-3">Precio</th>
                            )}
                            <th className="px-4 py-3">Cantidad</th>
                            <th className="px-4 py-3 rounded-r-lg">
                                {activeTab === 'active' ? 'Acción' : 'Estado'}
                            </th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-zinc-800">
                        {loading && activeTrades.length === 0 && historyTrades.length === 0 ? (
                            <tr><td colSpan={8} className="text-center py-10 text-gray-400">Cargando...</td></tr>
                        ) : currentList.length === 0 ? (
                            <tr><td colSpan={8} className="text-center py-10 text-gray-400 flex flex-col items-center gap-2">
                                <History className="w-8 h-8 opacity-20" />
                                No hay órdenes en esta vista.
                            </td></tr>
                        ) : (
                            currentList.map((trade) => {
                                const bePrice = trade.price ? getBreakEven(Number(trade.price), trade.side) : 0;
                                return (
                                    <tr key={trade.id} className="hover:bg-gray-50 dark:hover:bg-zinc-800/30 transition-colors">
                                        <td className="px-4 py-3 text-gray-500 text-xs">
                                            {trade.createdAt && Math.abs(Date.now() - new Date(trade.createdAt).getTime()) < 31536000000
                                                ? formatDistanceToNow(new Date(trade.createdAt), { addSuffix: true, locale: es })
                                                : 'Reciente'}
                                        </td>
                                        <td className="px-4 py-3 font-bold flex flex-col">
                                            <span>{trade.symbol}</span>
                                            {trade.leverage && <span className="text-[10px] text-gray-400 bg-gray-100 dark:bg-zinc-700 px-1 rounded w-fit">{trade.leverage}x</span>}
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className={`flex items-center gap-1 font-bold ${trade.side === 'buy' || trade.side === 'long' ? 'text-green-600' : 'text-red-600'}`}>
                                                {trade.side === 'buy' || trade.side === 'long' ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                                                {(trade.side || '').toUpperCase()}
                                            </span>
                                        </td>

                                        {marketType === 'future' && activeTab === 'active' && trade.type === 'future_position' ? (
                                            <>
                                                <td className="px-4 py-3 font-mono">{Number(trade.price).toLocaleString()}</td>
                                                <td className="px-4 py-3 font-mono text-orange-600 font-bold">{bePrice > 0 ? bePrice.toLocaleString(undefined, { maximumFractionDigits: 2 }) : '-'}</td>
                                                <td className="px-4 py-3 font-mono text-gray-500">{trade.markPrice ? Number(trade.markPrice).toLocaleString() : '-'}</td>
                                                <td className="px-4 py-3 font-mono">
                                                    <div className={cn("flex flex-col", (trade.unrealizedPnl || 0) >= 0 ? "text-green-600" : "text-red-600")}>
                                                        <span className="font-bold">${Number(trade.unrealizedPnl || 0).toFixed(2)}</span>
                                                        <span className="text-xs">({Number(trade.pnlPercentage || 0).toFixed(2)}%)</span>
                                                    </div>
                                                </td>
                                            </>
                                        ) : (
                                            <td className="px-4 py-3 font-mono">{Number(trade.price).toFixed(4)}</td>
                                        )}

                                        <td className="px-4 py-3 font-mono">{trade.amount}</td>
                                        <td className="px-4 py-3">
                                            {activeTab === 'active' ? (
                                                <button
                                                    onClick={() => handleClose(trade)}
                                                    disabled={!!closingId}
                                                    className="text-[10px] bg-red-100 text-red-600 hover:bg-red-200 px-2 py-1 rounded font-bold transition-colors disabled:opacity-50"
                                                >
                                                    {closingId === trade.id ? '...' : 'CERRAR'}
                                                </button>
                                            ) : (
                                                <span className="px-2 py-1 rounded-full text-[10px] bg-gray-100 text-gray-600 dark:bg-zinc-800 dark:text-gray-400 uppercase font-bold">
                                                    {trade.status}
                                                </span>
                                            )}
                                        </td>
                                    </tr>
                                )
                            })
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
