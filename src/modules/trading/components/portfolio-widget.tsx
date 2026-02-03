"use client";

import { useEffect, useState } from "react";
import { fetchPortfolio, fetchMarketAnalysis } from "../actions";
import { useTicker } from "@/src/hooks/use-ticker";
import { PieChart, Activity, TrendingUp, TrendingDown, Minus, BrainCircuit, Wallet, BarChart3, RefreshCw } from "lucide-react";
import { cn } from "@/src/lib/utils";
import { toast } from "sonner";

export function PortfolioWidget({ accountId, marketType }: { accountId: number, marketType: 'spot' | 'future' }) {
    const [activeTab, setActiveTab] = useState<'assets' | 'market'>('market');
    const [assets, setAssets] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);

    // Market Analysis State
    const [analysisSymbol, setAnalysisSymbol] = useState("BTC/USDT");
    const [analysis, setAnalysis] = useState<any>(null);
    const [analyzing, setAnalyzing] = useState(false);

    // Initial Load - Assets
    useEffect(() => {
        loadAssets();
    }, [accountId, marketType]);

    // Initial Load - Analysis (Auto load BTC)
    useEffect(() => {
        if (activeTab === 'market' && !analysis) {
            runAnalysis();
        }
    }, [activeTab]);

    async function loadAssets() {
        setLoading(true);
        const res = await fetchPortfolio(accountId, marketType);
        if (res.success && res.assets) {
            setAssets(res.assets);
        }
        setLoading(false);
    }

    async function runAnalysis() {
        setAnalyzing(true);
        try {
            const res = await fetchMarketAnalysis(accountId, analysisSymbol, marketType);
            if (res.success) {
                setAnalysis(res);
            } else {
                toast.error("Error analizando mercado: " + res.error);
            }
        } catch (e) {
            toast.error("Error de conexión");
        } finally {
            setAnalyzing(false);
        }
    }

    function renderTrendArrow(trend: string) {
        if (trend.includes('strong_bull')) return <TrendingUp className="w-4 h-4 text-green-500 stroke-[3]" />;
        if (trend.includes('bull')) return <TrendingUp className="w-4 h-4 text-green-400" />;
        if (trend.includes('strong_bear')) return <TrendingDown className="w-4 h-4 text-red-500 stroke-[3]" />;
        if (trend.includes('bear')) return <TrendingDown className="w-4 h-4 text-red-400" />;
        return <Minus className="w-4 h-4 text-gray-400" />;
    }

    return (
        <div className="bg-white dark:bg-zinc-900 border dark:border-zinc-800 rounded-xl p-6 h-full flex flex-col">
            {/* Header / Tabs */}
            <div className="flex items-center justify-between mb-4">
                <div className="flex bg-gray-100 dark:bg-zinc-800 rounded-lg p-1">
                    <button
                        onClick={() => setActiveTab('assets')}
                        className={cn("p-2 rounded-md transition-all", activeTab === 'assets' ? "bg-white dark:bg-zinc-700 shadow text-blue-600" : "text-gray-400")}
                    >
                        <Wallet className="w-4 h-4" />
                    </button>
                    <button
                        onClick={() => setActiveTab('market')}
                        className={cn("p-2 rounded-md transition-all", activeTab === 'market' ? "bg-white dark:bg-zinc-700 shadow text-purple-600" : "text-gray-400")}
                    >
                        <BarChart3 className="w-4 h-4" />
                    </button>
                </div>
                <h3 className="font-bold text-sm text-gray-500 uppercase tracking-wider">
                    {activeTab === 'assets' ? 'Mi Portafolio' : 'Inteligencia'}
                </h3>
            </div>

            {/* CONTENT */}
            <div className="flex-1 overflow-y-auto custom-scrollbar">

                {/* --- ASSETS TAB --- */}
                {activeTab === 'assets' && (
                    <div className="space-y-3">
                        {loading ? (
                            <div className="text-center py-10 text-gray-400 animate-pulse">Cargando fondos...</div>
                        ) : assets.length === 0 ? (
                            <div className="text-center py-10 text-gray-500 text-xs">
                                No se encontraron activos positivos en {marketType}.
                            </div>
                        ) : (
                            assets.map((item) => (
                                <div key={item.asset} className="flex justify-between items-center p-3 bg-gray-50 dark:bg-zinc-800 rounded-lg">
                                    <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-[10px] font-bold text-blue-600">
                                            {item.asset}
                                        </div>
                                        <span className="font-bold text-sm">{item.asset}</span>
                                    </div>
                                    <div className="text-right">
                                        {/* FULL PRECISION: Using toLocaleString with max decimals */}
                                        <div className="font-mono font-bold text-sm">
                                            {Number(item.total).toLocaleString('en-US', { maximumFractionDigits: 8 })}
                                        </div>
                                        {item.free !== item.total && (
                                            <div className="text-[10px] text-gray-400">
                                                Libre: {Number(item.free).toLocaleString('en-US', { maximumFractionDigits: 8 })}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))
                        )}

                        {/* Precision Tip */}
                        {!loading && assets.length > 0 && (
                            <p className="text-[10px] text-gray-400 text-center pt-4">
                                * Se muestran todos los decimales disponibles.
                            </p>
                        )}
                    </div>
                )}

                {/* --- MARKET TAB --- */}
                {activeTab === 'market' && (
                    <div className="space-y-4">
                        {/* Selector */}
                        <div className="flex gap-2">
                            <select
                                value={analysisSymbol}
                                onChange={(e) => setAnalysisSymbol(e.target.value)}
                                className="flex-1 p-2 bg-gray-50 dark:bg-zinc-800 rounded-lg text-xs font-bold border dark:border-zinc-700 outline-none"
                            >
                                <option value="BTC/USDT">BTC/USDT</option>
                                <option value="ETH/USDT">ETH/USDT</option>
                                <option value="XRP/USDT">XRP/USDT</option>
                                <option value="SOL/USDT">SOL / USDT</option>
                                <option value="XLM/USDT">XLM / USDT</option>
                            </select>
                            <button
                                onClick={runAnalysis}
                                disabled={analyzing}
                                className="p-2 bg-purple-100 text-purple-600 dark:bg-purple-900/20 dark:text-purple-400 rounded-lg hover:bg-purple-200 transition-colors"
                            >
                                <RefreshCw className={cn("w-4 h-4", analyzing && "animate-spin")} />
                            </button>
                        </div>

                        {/* AI CARD */}
                        {analysis ? (
                            <div className="animate-in fade-in slide-in-from-bottom-2 space-y-4">
                                {/* Score */}
                                <div className="p-4 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl text-white shadow-lg relative overflow-hidden">
                                    <div className="absolute top-0 right-0 p-3 opacity-20"><BrainCircuit className="w-12 h-12" /></div>
                                    <div className="relative z-10">
                                        <h4 className="text-[10px] font-bold uppercase opacity-80 mb-1">Kairos AI Confidence</h4>
                                        <div className="flex items-end gap-2">
                                            <span className="text-4xl font-black">{analysis.ai.score}%</span>
                                            <span className="mb-1 text-sm font-bold bg-white/20 px-2 rounded">{analysis.ai.signal}</span>
                                        </div>
                                        <p className="text-[10px] mt-2 opacity-90 leading-tight">
                                            {analysis.ai.reasoning}
                                        </p>
                                    </div>
                                </div>

                                {/* Matrix */}
                                <div className="bg-gray-50 dark:bg-zinc-800/50 rounded-lg p-3 border dark:border-zinc-800">
                                    <h4 className="text-[10px] font-bold text-gray-500 uppercase mb-3 text-center">Tendencia Multi-Tiempo</h4>
                                    <div className="grid grid-cols-3 gap-2 text-center">
                                        {Object.entries(analysis.trends).map(([tf, data]: any) => (
                                            <div key={tf} className="bg-white dark:bg-zinc-800 p-2 rounded shadow-sm flex flex-col items-center">
                                                <span className="text-[10px] text-gray-400 font-bold">{tf}</span>
                                                {renderTrendArrow(data.trend)}
                                                <span className="text-[9px] text-gray-300">RSI {data.rsi}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Tape / Volume Placeholder */}
                                <div className="p-3">
                                    <div className="flex justify-between text-xs mb-1">
                                        <span className="text-gray-500">Volumen 24h</span>
                                        <span className="font-mono">--</span>
                                    </div>
                                    <div className="flex justify-between text-xs">
                                        <span className="text-gray-500">Volatilidad</span>
                                        <span className="font-mono">Alta</span>
                                    </div>
                                </div>

                            </div>
                        ) : (
                            <div className="text-center py-10 text-gray-400 text-xs">
                                {analyzing ? "Analizando mercado..." : "Selecciona un par y analiza."}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
