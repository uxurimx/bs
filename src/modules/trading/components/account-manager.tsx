"use client";

import { useState } from "react";
import { addTradingAccount } from "../actions";
import { toast } from "sonner";
import { Plus, Trash, Key, Eye, EyeOff } from "lucide-react";
import { TradingAccount } from "../types";

export function AccountManager({ accounts }: { accounts: TradingAccount[] }) {
    const [isOpen, setIsOpen] = useState(false);
    const [loading, setLoading] = useState(false);

    // Form State
    const [label, setLabel] = useState("");
    const [exchange, setExchange] = useState<"binance" | "bybit">("binance");
    const [apiKey, setApiKey] = useState("");
    const [apiSecret, setApiSecret] = useState("");

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setLoading(true);
        try {
            await addTradingAccount({ label, exchange, apiKey, apiSecret });
            toast.success("Cuenta agregada correctamente");
            setIsOpen(false);
            // Reset form
            setLabel(""); setApiKey(""); setApiSecret("");
        } catch (err) {
            toast.error("Error al agregar cuenta");
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="bg-white dark:bg-zinc-900 border dark:border-zinc-800 rounded-xl p-6">
            <div className="flex items-center justify-between mb-6">
                <h3 className="font-bold flex items-center gap-2">
                    <Key className="w-4 h-4 text-blue-500" />
                    Cuentas Conectadas
                </h3>
                <button
                    onClick={() => setIsOpen(!isOpen)}
                    className="text-xs bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-lg flex items-center gap-1 transition-colors"
                >
                    <Plus className="w-3 h-3" /> Conectar Exchange
                </button>
            </div>

            {/* List of Accounts */}
            <div className="space-y-3">
                {accounts.map((acc) => (
                    <div key={acc.id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-zinc-800/50 rounded-lg border border-gray-100 dark:border-zinc-700">
                        <div className="flex items-center gap-3">
                            <div className={`w-2 h-2 rounded-full ${acc.isActive ? 'bg-green-500' : 'bg-red-500'}`} />
                            <div>
                                <p className="font-medium text-sm">{acc.label}</p>
                                <p className="text-xs text-gray-400 capitalize">{acc.exchange}</p>
                            </div>
                        </div>
                        <div className="text-xs font-mono text-gray-500">
                            ...{acc.apiKey.slice(-4)}
                        </div>
                    </div>
                ))}
                {accounts.length === 0 && (
                    <p className="text-sm text-gray-400 text-center py-4">No hay cuentas conectadas.</p>
                )}
            </div>

            {/* Add Account Modal (Inline for simplicity) */}
            {isOpen && (
                <form onSubmit={handleSubmit} className="mt-6 p-4 border-t dark:border-zinc-800 animate-in slide-in-from-top-2">
                    <div className="grid gap-4">
                        <div>
                            <label className="text-xs font-bold text-gray-500 uppercase">Nombre / Etiqueta</label>
                            <input required value={label} onChange={e => setLabel(e.target.value)} placeholder="Ej: Binance Main" className="w-full mt-1 p-2 bg-gray-100 dark:bg-zinc-800 rounded-lg border dark:border-zinc-700 text-sm" />
                        </div>
                        <div>
                            <label className="text-xs font-bold text-gray-500 uppercase">Exchange</label>
                            <select value={exchange} onChange={e => setExchange(e.target.value as any)} className="w-full mt-1 p-2 bg-gray-100 dark:bg-zinc-800 rounded-lg border dark:border-zinc-700 text-sm">
                                <option value="binance">Binance</option>
                                <option value="bybit">Bybit</option>
                            </select>
                        </div>
                        <div>
                            <label className="text-xs font-bold text-gray-500 uppercase">API Key</label>
                            <input required value={apiKey} onChange={e => setApiKey(e.target.value)} type="password" placeholder="Pegar API Key" className="w-full mt-1 p-2 bg-gray-100 dark:bg-zinc-800 rounded-lg border dark:border-zinc-700 text-sm font-mono" />
                        </div>
                        <div>
                            <label className="text-xs font-bold text-gray-500 uppercase">API Secret</label>
                            <input required value={apiSecret} onChange={e => setApiSecret(e.target.value)} type="password" placeholder="Pegar API Secret" className="w-full mt-1 p-2 bg-gray-100 dark:bg-zinc-800 rounded-lg border dark:border-zinc-700 text-sm font-mono" />
                        </div>
                        <button disabled={loading} className="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-2 rounded-lg text-sm transition-colors">
                            {loading ? "Conectando..." : "Guardar Credenciales"}
                        </button>
                    </div>
                </form>
            )}
        </div>
    );
}
