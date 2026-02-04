"use client";

import { useState } from "react";
import { AccountManager } from "./account-manager";
import { PortfolioWidget } from "./portfolio-widget";
import { TradeTerminal } from "./trade-terminal";
import { TradeHistory } from "./trade-history";
import { MarketStats } from "./market-stats";
import { TradingAccount } from "../types";
import { Activity } from "lucide-react";
import { cn } from "@/src/lib/utils";

export function TradingDashboard({ accounts }: { accounts: TradingAccount[] }) {
    const [selectedAccount, setSelectedAccount] = useState<number | null>(accounts[0]?.id || null);
    const [marketType, setMarketType] = useState<'spot' | 'future'>('spot');
    const [symbol, setSymbol] = useState("BTC/USDT");

    return (
        <div className="p-6 space-y-8">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                <div className="flex items-center gap-3">
                    <div className="p-3 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl text-white shadow-lg shadow-indigo-500/20">
                        <Activity className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight">Trading Center</h1>
                        <p className="text-gray-500 dark:text-gray-400">Gestiona tus activos y opera en tiempo real.</p>
                    </div>
                </div>

                {/* Market Type Toggle */}
                <div className="bg-gray-100 dark:bg-zinc-800 p-1 rounded-lg flex items-center">
                    <button
                        onClick={() => setMarketType('spot')}
                        className={cn(
                            "px-4 py-2 text-sm font-bold rounded-md transition-all",
                            marketType === 'spot' ? "bg-white dark:bg-zinc-700 shadow text-indigo-600" : "text-gray-500 hover:text-gray-700"
                        )}
                    >
                        SPOT
                    </button>
                    <button
                        onClick={() => setMarketType('future')}
                        className={cn(
                            "px-4 py-2 text-sm font-bold rounded-md transition-all",
                            marketType === 'future' ? "bg-white dark:bg-zinc-700 shadow text-indigo-600" : "text-gray-500 hover:text-gray-700"
                        )}
                    >
                        FUTURES
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                {/* Left Column: Accounts & Selector */}
                <div className="space-y-6">
                    <AccountManager accounts={accounts} />

                    {accounts.length > 0 && (
                        <div className="bg-white dark:bg-zinc-900 border dark:border-zinc-800 rounded-xl p-6">
                            <label className="text-xs font-bold text-gray-500 uppercase mb-2 block">Cuenta Activa</label>
                            <select
                                className="w-full p-2 bg-gray-100 dark:bg-zinc-800 rounded-lg border dark:border-zinc-700 font-medium"
                                value={selectedAccount || ""}
                                onChange={(e) => setSelectedAccount(Number(e.target.value))}
                            >
                                {accounts.map(acc => (
                                    <option key={acc.id} value={acc.id}>{acc.label} ({acc.exchange})</option>
                                ))}
                            </select>
                        </div>
                    )}

                    {/* Market Stats Injection */}
                    {selectedAccount && (
                        <MarketStats accountId={selectedAccount} symbol={symbol} marketType={marketType} />
                    )}
                </div>

                {/* Center/Right: Data */}
                <div className="lg:col-span-2 space-y-6">
                    {selectedAccount ? (
                        <>
                            <div className="grid md:grid-cols-2 gap-6">
                                <PortfolioWidget accountId={selectedAccount} marketType={marketType} symbol={symbol} />
                                <TradeTerminal
                                    accountId={selectedAccount}
                                    marketType={marketType}
                                    symbol={symbol}
                                    setSymbol={setSymbol}
                                />
                            </div>
                            {/* Trade History Section */}
                            <TradeHistory accountId={selectedAccount} marketType={marketType} />
                        </>
                    ) : (
                        <div className="h-full flex items-center justify-center bg-gray-50 dark:bg-zinc-800/30 rounded-xl border border-dashed dark:border-zinc-700 min-h-[400px]">
                            <p className="text-gray-500">Selecciona o crea una cuenta para ver datos.</p>
                        </div>
                    )}
                </div>

            </div>
        </div>
    );
}
