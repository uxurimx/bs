"use client";

import { useState, useEffect } from "react";
import { executeOrder, fetchTicker, fetchTradingFees, fetchPortfolio } from "../actions";
import { useTicker } from "@/src/hooks/use-ticker";
import { toast } from "sonner";
import { ArrowUpRight, ArrowDownRight, Activity, Calculator, Wallet, RefreshCw, DollarSign, Repeat } from "lucide-react";
import { cn } from "@/src/lib/utils";

export function TradeTerminal({
    accountId,
    marketType,
    symbol,
    setSymbol
}: {
    accountId: number,
    marketType: 'spot' | 'future',
    symbol: string,
    setSymbol: (s: string) => void
}) {
    const [loading, setLoading] = useState(false);
    const [side, setSide] = useState<"buy" | "sell">("buy");
    const [amount, setAmount] = useState("");
    const [type, setType] = useState<"market" | "limit">("market");
    const [price, setPrice] = useState("");
    const [availableBalance, setAvailableBalance] = useState(0);

    // UX: Input Unit Toggle (Base vs Quote)
    // Default to USDT (Quote) as it's more intuitive for "spending 60 dollars"
    const [inputUnit, setInputUnit] = useState<'base' | 'quote'>('quote');

    // Advanced State
    const [takeProfit, setTakeProfit] = useState("");
    const [stopLoss, setStopLoss] = useState("");
    const [fees, setFees] = useState<{ maker: number; taker: number, estimated?: boolean }>({ maker: 0.001, taker: 0.001 });

    // REAL-TIME SOCKET
    const ticker = useTicker(symbol);

    // Initial Data Fetch
    useEffect(() => {
        if (!accountId) return;

        // 1. Fetch Fees
        fetchTradingFees(accountId, symbol, marketType).then(res => {
            if (res.success) {
                setFees({ maker: res.maker, taker: res.taker, estimated: res.estimated });
            }
        });

        // 2. Fetch Balance (USDT)
        loadBalance(); // Helper refactored

        // 3. Fetch Initial Ticker
        fetchTicker(accountId, symbol, marketType);
    }, [accountId, symbol, marketType]);

    function loadBalance() {
        fetchPortfolio(accountId, marketType).then(res => {
            if (res.success && res.assets) {
                const quote = symbol.split('/')[1] || 'USDT';
                const asset = res.assets.find((a: any) => a.asset === quote);
                if (asset) setAvailableBalance(asset.free);
                else setAvailableBalance(0);
            }
        });
    }

    // --- CALCULATIONS ---
    const currentPrice = ticker?.last || 0;
    const executionPrice = type === 'limit' && price ? Number(price) : currentPrice;

    // Amount Logic
    const rawInput = Number(amount) || 0;

    // Derived Base Quantity (for API)
    // If input is USDT, we divide by price. If input is BTC, we use as is.
    let quantityBase = 0;
    let notionalValue = 0;

    if (inputUnit === 'quote') {
        // User entered USDT amount
        // Apply a 2% buffer to ensure they have enough for fees (0.1% or 0.05%) and small mark-to-market diffs
        const bufferedInput = rawInput * 0.98;
        notionalValue = rawInput;
        quantityBase = executionPrice > 0 ? bufferedInput / executionPrice : 0;
    } else {
        // User entered BTC amount
        quantityBase = rawInput;
        notionalValue = rawInput * executionPrice;
    }

    async function handleTrade() {
        if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
            toast.error("Ingresa un monto válido");
            return;
        }

        if (executionPrice <= 0) {
            toast.error("Esperando precio de mercado...");
            return;
        }

        setLoading(true);
        try {
            const res = await executeOrder({
                accountId,
                symbol: symbol.toUpperCase(),
                side,
                type,
                amount: quantityBase, // API always expects BASE quantity (e.g. 0.001 BTC)
                price: price ? Number(price) : undefined,
                marketType,
                takeProfit: takeProfit ? Number(takeProfit) : undefined,
                stopLoss: stopLoss ? Number(stopLoss) : undefined
            });

            if (res && res.success) {
                toast.success(res.message);
                setAmount("");
                setTakeProfit("");
                setStopLoss("");
                loadBalance();
            } else {
                toast.error(res?.error || "Error al ejecutar la orden");
            }
        } catch (err: any) {
            toast.error("Error desconocido: " + err.message);
        } finally {
            setLoading(false);
        }
    }

    // Fee Calculation
    const feeRate = type === 'market' ? fees.taker : fees.maker;
    const estimatedEntryFee = notionalValue * feeRate;

    // Exit Calculations (Hypothetical)
    const tpPrice = Number(takeProfit) || 0;
    const estimatedExitFee = (quantityBase * tpPrice) * fees.taker;
    const estPnL = tpPrice ? (side === 'buy' ? (tpPrice - executionPrice) * quantityBase : (executionPrice - tpPrice) * quantityBase) : 0;

    const tokenSymbol = symbol.split('/')[0];
    const quoteSymbol = symbol.split('/')[1] || 'USDT';

    return (
        <div className="bg-white dark:bg-zinc-900 border dark:border-zinc-800 rounded-xl p-6 h-full flex flex-col">

            {/* Header / Tabs */}
            <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold flex items-center gap-2 text-gray-500 uppercase tracking-widest text-xs">
                    <Activity className="w-4 h-4 text-orange-500" />
                    Terminal de Órdenes
                </h3>
            </div>

            {/* Buy/Sell Toggles */}
            <div className="flex bg-gray-100 dark:bg-zinc-800 rounded-lg p-1 mb-4">
                <button
                    onClick={() => setSide("buy")}
                    className={cn("flex-1 py-2 text-xs font-black rounded-md transition-all uppercase", side === 'buy' ? "bg-green-500 text-white shadow-sm" : "text-gray-500 hover:text-gray-700")}
                >
                    Long / Buy
                </button>
                <button
                    onClick={() => setSide("sell")}
                    className={cn("flex-1 py-2 text-xs font-black rounded-md transition-all uppercase", side === 'sell' ? "bg-red-500 text-white shadow-sm" : "text-gray-500 hover:text-gray-700")}
                >
                    Short / Sell
                </button>
            </div>

            <div className="space-y-4 flex-1">
                {/* Symbol Selector */}
                <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Instrumento</label>
                    <select
                        value={symbol}
                        onChange={e => setSymbol(e.target.value)}
                        className="w-full mt-1 p-3 bg-gray-50 dark:bg-zinc-800 rounded-lg border dark:border-zinc-700 font-mono text-center font-bold uppercase transition-colors focus:ring-2 ring-indigo-500 outline-none"
                    >
                        <option value="BTC/USDT">BTC/USDT</option>
                        <option value="ETH/USDT">ETH/USDT</option>
                        <option value="XRP/USDT">XRP/USDT</option>
                        <option value="SOL/USDT">SOL/USDT</option>
                        <option value="XLM/USDT">XLM/USDT</option>
                    </select>
                </div>

                {/* Type Selector */}
                <div className="grid grid-cols-2 gap-2">
                    <button
                        onClick={() => setType("market")}
                        className={cn("p-2 text-xs border rounded-lg font-bold transition-all", type === 'market' ? "border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-600" : "dark:border-zinc-700 text-gray-500")}
                    >
                        MARKET
                    </button>
                    <button
                        onClick={() => setType("limit")}
                        className={cn("p-2 text-xs border rounded-lg font-bold transition-all", type === 'limit' ? "border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-600" : "dark:border-zinc-700 text-gray-500")}
                    >
                        LIMIT
                    </button>
                </div>

                {/* Price (Limit only) */}
                {type === 'limit' && (
                    <div className="animate-in fade-in slide-in-from-top-2">
                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Precio Entrada</label>
                        <input
                            type="number"
                            value={price}
                            onChange={e => setPrice(e.target.value)}
                            className="w-full mt-1 p-2 bg-gray-50 dark:bg-zinc-800 rounded-lg border dark:border-zinc-700 font-mono text-sm"
                            placeholder="0.00"
                        />
                    </div>
                )}

                {/* Amount with Unit Toggle */}
                <div>
                    <div className="flex justify-between items-center mb-1">
                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                            Cantidad
                        </label>
                        <span className="text-gray-400 font-mono text-[10px] flex items-center gap-1 cursor-pointer hover:text-blue-500 group"
                            onClick={() => {
                                // Max logic: check input unit
                                if (inputUnit === 'quote') {
                                    setAmount((availableBalance * 0.99).toFixed(2));
                                } else {
                                    setAmount(((availableBalance / (currentPrice || 1)) * 0.99).toFixed(6));
                                }
                            }}>
                            <Wallet className="w-3 h-3 group-hover:scale-110 transition-transform" />
                            {availableBalance.toFixed(2)} {quoteSymbol}
                        </span>
                    </div>

                    <div className="relative flex border dark:border-zinc-700 rounded-lg overflow-hidden bg-gray-50 dark:bg-zinc-800 focus-within:ring-2 ring-indigo-500 transition-all">
                        <input
                            type="number"
                            value={amount}
                            onChange={e => setAmount(e.target.value)}
                            className="flex-1 p-3 bg-transparent font-mono font-bold text-lg outline-none"
                            placeholder="0.00"
                        />
                        <button
                            onClick={() => setInputUnit(prev => prev === 'base' ? 'quote' : 'base')}
                            className="bg-gray-100 dark:bg-zinc-700 px-3 flex items-center gap-1 hover:bg-gray-200 dark:hover:bg-zinc-600 transition-colors border-l dark:border-zinc-700"
                            title="Cambiar unidad (BTC vs USDT)"
                        >
                            <span className="text-[10px] font-black text-gray-400 dark:text-gray-400 w-8 text-center uppercase">
                                {inputUnit === 'base' ? tokenSymbol : quoteSymbol}
                            </span>
                            <Repeat className="w-3 h-3 text-gray-400" />
                        </button>
                    </div>
                    {/* Conversion Hint */}
                    {rawInput > 0 && (
                        <div className="text-right mt-1">
                            <span className="text-[10px] text-gray-400 font-mono">
                                ≈ {inputUnit === 'quote'
                                    ? `${quantityBase.toFixed(6)} ${tokenSymbol}`
                                    : `$${notionalValue.toFixed(2)} ${quoteSymbol}`
                                }
                            </span>
                        </div>
                    )}
                </div>

                {/* TP / SL Inputs */}
                <div className="pt-2 border-t dark:border-zinc-800 grid grid-cols-2 gap-3">
                    <div>
                        <label className="text-[10px] font-bold text-green-500 uppercase tracking-wider">Take Profit</label>
                        <input
                            type="number"
                            value={takeProfit}
                            onChange={e => setTakeProfit(e.target.value)}
                            className="w-full mt-1 p-2 bg-green-50/50 dark:bg-green-900/10 rounded-lg border border-green-200 dark:border-green-900/30 font-mono text-sm"
                            placeholder="Precio TP"
                        />
                    </div>
                    <div>
                        <label className="text-[10px] font-bold text-red-500 uppercase tracking-wider">Stop Loss</label>
                        <input
                            type="number"
                            value={stopLoss}
                            onChange={e => setStopLoss(e.target.value)}
                            className="w-full mt-1 p-2 bg-red-50/50 dark:bg-red-900/10 rounded-lg border border-red-200 dark:border-red-900/30 font-mono text-sm"
                            placeholder="Precio SL"
                        />
                    </div>
                </div>

                {/* ORDER SUMMARY */}
                <div className="mt-4 bg-gray-50 dark:bg-zinc-800/50 rounded-lg p-3 space-y-2 text-xs border dark:border-zinc-800">
                    <div className="flex justify-between">
                        <span className="text-gray-500">Valor Orden:</span>
                        <span className="font-mono font-bold">${notionalValue.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
                    </div>
                    <div className="flex justify-between">
                        <span className="text-gray-500">Costo Est. ({feeRate * 100}%):</span>
                        <span className="font-mono text-red-500">-${estimatedEntryFee.toFixed(3)}</span>
                    </div>
                </div>

                <div className="pt-2">
                    <button
                        onClick={handleTrade}
                        disabled={loading || !amount}
                        className={cn(
                            "w-full py-3 rounded-xl font-black text-white shadow-lg transition-all transform active:scale-[0.98] flex items-center justify-center gap-2",
                            side === 'buy'
                                ? "bg-gradient-to-r from-green-500 to-emerald-600 hover:to-emerald-500 shadow-green-500/20"
                                : "bg-gradient-to-r from-red-500 to-rose-600 hover:to-rose-500 shadow-red-500/20",
                            (loading || !amount) && "opacity-50 cursor-not-allowed scale-100"
                        )}
                    >
                        {loading ? "Enviando..." : (
                            <>
                                {side === 'buy' ? <ArrowUpRight className="w-5 h-5" /> : <ArrowDownRight className="w-5 h-5" />}
                                {side === 'buy' ? "LONG" : "SHORT"} {symbol.split('/')[0]}
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}
