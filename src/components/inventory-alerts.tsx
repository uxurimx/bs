'use client';

import { AlertTriangle, Package } from 'lucide-react';
import Link from 'next/link';

interface InventoryAlertsProps {
    alerts: any[];
}

export function InventoryAlerts({ alerts }: InventoryAlertsProps) {
    return (
        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 p-6">
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-orange-500" />
                    Alertas de Inventario
                </h2>
                <Link
                    href="/pos/inventory"
                    className="text-sm text-blue-600 hover:text-blue-700 dark:text-blue-400"
                >
                    Ver todo →
                </Link>
            </div>

            {alerts.length === 0 ? (
                <div className="text-center py-8 text-gray-500 dark:text-zinc-400">
                    <Package className="w-12 h-12 mx-auto mb-2 opacity-50" />
                    <p>No hay alertas de inventario</p>
                </div>
            ) : (
                <div className="space-y-2">
                    {alerts.slice(0, 5).map((alert: any) => {
                        const stockPercent = (alert.quantity / alert.maxStock) * 100;
                        const isUrgent = stockPercent < 20;

                        return (
                            <div
                                key={alert.id}
                                className={`p-3 rounded-lg border-2 ${isUrgent
                                        ? 'border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-900/20'
                                        : 'border-orange-200 bg-orange-50 dark:border-orange-900 dark:bg-orange-900/20'
                                    }`}
                            >
                                <div className="flex items-center justify-between mb-2">
                                    <h3 className="font-semibold text-gray-900 dark:text-white">
                                        {alert.product.name}
                                    </h3>
                                    <span className={`text-sm font-bold ${isUrgent ? 'text-red-600 dark:text-red-400' : 'text-orange-600 dark:text-orange-400'
                                        }`}>
                                        {alert.quantity} unidades
                                    </span>
                                </div>
                                <div className="flex items-center justify-between text-sm">
                                    <span className="text-gray-600 dark:text-zinc-400">
                                        Mínimo: {alert.minStock} • Reorden: {alert.reorderPoint}
                                    </span>
                                    <span className={`font-medium ${isUrgent ? 'text-red-600 dark:text-red-400' : 'text-orange-600 dark:text-orange-400'
                                        }`}>
                                        {isUrgent ? '¡Urgente!' : 'Bajo'}
                                    </span>
                                </div>
                                <div className="mt-2 h-2 bg-gray-200 dark:bg-zinc-700 rounded-full overflow-hidden">
                                    <div
                                        className={`h-full ${isUrgent ? 'bg-red-500' : 'bg-orange-500'
                                            }`}
                                        style={{ width: `${Math.min(stockPercent, 100)}%` }}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
