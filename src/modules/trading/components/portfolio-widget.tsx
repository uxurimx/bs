"use client";

import { useEffect, useState } from "react";
import { fetchPortfolio, fetchMarketAnalysis } from "../actions";
import { useBybitKlines } from "@/src/hooks/use-bybit-klines";
import { Activity, TrendingUp, TrendingDown, Minus, BrainCircuit, Wallet, BarChart3, RefreshCw } from "lucide-react";
import { cn } from "@/src/lib/utils";
import { toast } from "sonner";

export function PortfolioWidget({
    accountId,
    marketType,
    symbol = "BTC/USDT"
}: {
    accountId: number,
    marketType: 'spot' | 'future',
    symbol?: string
}) {
    const [activeTab, setActiveTab] = useState<'market' | 'assets'>('market');
    const [assets, setAssets] = useState<any[]>([]);
    const [walletType, setWalletType] = useState<string>("");
    const [loading, setLoading] = useState(false);

    // Analysis State
    const [analysisSymbol, setAnalysisSymbol] = useState(symbol);
    const [restAnalysis, setRestAnalysis] = useState<any>(null);
    const [analyzing, setAnalyzing] = useState(false);
    const [selectedTf, setSelectedTf] = useState<string | null>(null);

    // REAL-TIME WEBSOCKET HOOK
    const wsAnalysis = useBybitKlines(analysisSymbol);

    // Sync analysis symbol when dashboard symbol changes
    useEffect(() => {
        setAnalysisSymbol(symbol);
    }, [symbol]);

    // Initial Load - Assets
    useEffect(() => {
        loadAssets();
    }, [accountId, marketType]);

    // REST Analysis (for heavy indicators like RSI)
    useEffect(() => {
        if (activeTab === 'market') {
            runAnalysis();
        }
    }, [activeTab, analysisSymbol]);

    // MERGE: Use REST for indicators/volume, WebSocket for real-time price/trend
    const mergedTrends: any = { ...(restAnalysis?.trends || {}) };
    Object.entries(wsAnalysis).forEach(([tf, wsData]: [string, any]) => {
        if (mergedTrends[tf]) {
            mergedTrends[tf] = {
                ...mergedTrends[tf],
                price: wsData.price,
                trend: wsData.trend
            };
        } else {
            mergedTrends[tf] = wsData;
        }
    });

    async function loadAssets() {
        setLoading(true);
        try {
            const res = await fetchPortfolio(accountId, marketType);
            if (res.success && res.assets) {
                setAssets(res.assets);
                if (res.type) setWalletType(res.type);
            }
        } catch (e) {
            console.error("Failed to load assets", e);
        } finally {
            setLoading(false);
        }
    }

    async function runAnalysis() {
        if (!analysisSymbol) return;
        setAnalyzing(true);
        try {
            const res = await fetchMarketAnalysis(accountId, analysisSymbol, marketType);
            if (res.success) {
                setRestAnalysis(res);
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
        if (!trend) return <Minus className="w-4 h-4 text-gray-400" />;
        const t = trend.toLowerCase();
        if (t.includes('strong_bull')) return <TrendingUp className="w-4 h-4 text-green-500 stroke-[3]" />;
        if (t.includes('bull')) return <TrendingUp className="w-4 h-4 text-green-400" />;
        if (t.includes('strong_bear')) return <TrendingDown className="w-4 h-4 text-red-500 stroke-[3]" />;
        if (t.includes('bear')) return <TrendingDown className="w-4 h-4 text-red-400" />;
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
                            <div className="flex flex-col items-center justify-center py-10 text-center">
                                <Activity className="w-10 h-10 text-gray-200 mb-2" />
                                <p className="text-gray-500 text-xs">No se encontraron activos en {marketType}.</p>
                            </div>
                        ) : (
                            <>
                                {walletType && (
                                    <div className="flex items-center gap-2 px-2 py-1 bg-blue-50 dark:bg-blue-900/10 rounded border border-blue-100 dark:border-blue-900/20 mb-3">
                                        <div className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                                        <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 uppercase">
                                            Origen: {walletType}
                                        </span>
                                    </div>
                                )}
                                <div className="space-y-3">
                                    {assets.map((item) => (
                                        <div key={item.asset} className="flex justify-between items-center p-3 bg-gray-50 dark:bg-zinc-800 rounded-lg border border-transparent hover:border-gray-200 dark:hover:border-zinc-700 transition-colors">
                                            <div className="flex items-center gap-3">
                                                <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-[10px] font-bold text-blue-600">
                                                    {item.asset}
                                                </div>
                                                <span className="font-bold text-sm">{item.asset}</span>
                                            </div>
                                            <div className="text-right">
                                                <div className="font-mono font-bold text-sm">
                                                    {Number(item.total).toLocaleString('en-US', { maximumFractionDigits: 4 })}
                                                </div>
                                                <div className="text-[10px] text-gray-400 font-bold uppercase">
                                                    Disponible: {Number(item.free).toLocaleString('en-US', { maximumFractionDigits: 4 })}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </>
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
                        {restAnalysis && restAnalysis.ai ? (
                            <div className="animate-in fade-in slide-in-from-bottom-2 space-y-4 font-sans">
                                {/* Score Indicator */}
                                <div className="p-4 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl text-white shadow-lg relative overflow-hidden">
                                    <div className="absolute top-0 right-0 p-3 opacity-20 rotate-12"><BrainCircuit className="w-16 h-16" /></div>
                                    <div className="relative z-10">
                                        <div className="flex justify-between items-start mb-1">
                                            <h4 className="text-[10px] font-bold uppercase opacity-80 tracking-tighter">Kairos AI Intelligence</h4>
                                            <div className="flex items-center gap-1 bg-white/20 px-1.5 py-0.5 rounded text-[8px] font-black animate-pulse">
                                                <Activity className="w-2.5 h-2.5" /> LIVE
                                            </div>
                                        </div>
                                        <div className="flex items-end gap-2">
                                            <span className="text-4xl font-black leading-none">{restAnalysis.ai.score}%</span>
                                            <span className="mb-0.5 text-xs font-black bg-white/20 px-2 py-0.5 rounded uppercase tracking-tighter">{restAnalysis.ai.signal}</span>
                                        </div>
                                        <p className="text-[10px] mt-3 font-medium opacity-90 leading-relaxed italic">
                                            "{restAnalysis.ai.reasoning}"
                                        </p>
                                    </div>
                                </div>

                                {/* Trend Matrix - Real-Time! */}
                                <div className="bg-gray-50 dark:bg-zinc-800/50 rounded-lg p-3 border dark:border-zinc-800">
                                    <div className="flex justify-between items-center mb-3">
                                        <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Matriz de Tendencia</h4>
                                        <span className="text-[8px] font-bold text-purple-500 bg-purple-100 dark:bg-purple-900/30 px-1 rounded uppercase">Real-Time</span>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2">
                                        {Object.keys(mergedTrends).length > 0 ? Object.entries(mergedTrends).map(([tf, data]: any) => (
                                            <button
                                                key={tf}
                                                onClick={() => setSelectedTf(tf)}
                                                className={cn(
                                                    "bg-white dark:bg-zinc-900/50 p-2.5 rounded-lg shadow-sm flex flex-col items-center border transition-all group",
                                                    selectedTf === tf ? "border-purple-500 ring-1 ring-purple-500/20" : "border-gray-100 dark:border-zinc-800 hover:border-purple-300"
                                                )}
                                            >
                                                <span className="text-[9px] text-gray-400 font-black mb-1 group-hover:text-purple-500">{tf}</span>
                                                {renderTrendArrow(data.trend)}
                                                <div className="flex flex-col items-center gap-0.5 mt-1">
                                                    <span className="text-[8px] font-mono font-bold text-gray-500 tracking-tighter">RSI {data.rsi}</span>
                                                    <span className="text-[8px] font-mono font-black text-purple-600/70 dark:text-purple-400/70 tracking-tighter">
                                                        V. {data.volume >= 1000 ? `${(data.volume / 1000).toFixed(1)}k` : Math.floor(data.volume)}
                                                    </span>
                                                </div>
                                            </button>
                                        )) : (
                                            <div className="col-span-3 py-4 text-center text-[10px] text-gray-400 italic">Sincronizando flujos...</div>
                                        )}
                                    </div>

                                    {/* Selected Timeframe Details (Support/Resistance) */}
                                    {selectedTf && mergedTrends[selectedTf] && (
                                        <div className="mt-3 p-3 bg-zinc-100 dark:bg-zinc-900/80 rounded-lg border border-dashed border-gray-200 dark:border-zinc-700 animate-in fade-in zoom-in-95 duration-200">
                                            <div className="flex justify-between items-center mb-2">
                                                <span className="text-[9px] font-black text-purple-500 uppercase tracking-widest">Niveles {selectedTf}</span>
                                                <div className="h-px flex-1 bg-gray-200 dark:bg-zinc-800 mx-2" />
                                            </div>
                                            <div className="grid grid-cols-2 gap-4">
                                                <div>
                                                    <span className="text-[8px] text-gray-400 font-bold uppercase block mb-0.5">Soporte</span>
                                                    <span className="text-xs font-mono font-black text-red-500">
                                                        ${(mergedTrends[selectedTf].support || mergedTrends[selectedTf].low || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                                    </span>
                                                </div>
                                                <div className="text-right">
                                                    <span className="text-[8px] text-gray-400 font-bold uppercase block mb-0.5">Resistencia</span>
                                                    <span className="text-xs font-mono font-black text-green-500">
                                                        ${(mergedTrends[selectedTf].resistance || mergedTrends[selectedTf].high || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <div className="text-center py-10 text-gray-400 text-xs flex flex-col items-center gap-2">
                                <Activity className="w-6 h-6 opacity-20 animate-pulse" />
                                {analyzing ? "Inicializando Red Neuronal..." : "Cargando pulso del mercado..."}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
