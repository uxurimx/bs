'use client';

import { TrendingUp, TrendingDown, DollarSign, ShoppingCart, Users, CreditCard } from 'lucide-react';

interface DashboardMetricsProps {
    report: {
        totalSales: number;
        totalRevenue: number;
        avgTicket: number;
        cashSales: number;
        cardSales: number;
    };
}

export function DashboardMetrics({ report }: DashboardMetricsProps) {
    const metrics = [
        {
            title: 'Ventas Totales',
            value: report.totalSales || 0,
            icon: ShoppingCart,
            color: 'blue',
            trend: '+12%',
            trendUp: true,
        },
        {
            title: 'Ingresos del Día',
            value: `$${((report.totalRevenue || 0) / 100).toFixed(2)}`,
            icon: DollarSign,
            color: 'green',
            trend: '+8%',
            trendUp: true,
        },
        {
            title: 'Ticket Promedio',
            value: `$${((report.avgTicket || 0) / 100).toFixed(2)}`,
            icon: CreditCard,
            color: 'purple',
            trend: '-3%',
            trendUp: false,
        },
        {
            title: 'Efectivo',
            value: `$${((report.cashSales || 0) / 100).toFixed(2)}`,
            icon: DollarSign,
            color: 'orange',
            trend: '+5%',
            trendUp: true,
        },
    ];

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {metrics.map((metric, index) => {
                const Icon = metric.icon;
                const colorClasses = {
                    blue: 'bg-blue-500',
                    green: 'bg-green-500',
                    purple: 'bg-purple-500',
                    orange: 'bg-orange-500',
                }[metric.color];

                return (
                    <div
                        key={index}
                        className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 p-6"
                    >
                        <div className="flex items-center justify-between mb-4">
                            <div className={`w-12 h-12 ${colorClasses} rounded-lg flex items-center justify-center`}>
                                <Icon className="w-6 h-6 text-white" />
                            </div>
                            <div className={`flex items-center gap-1 text-sm ${metric.trendUp ? 'text-green-600' : 'text-red-600'
                                }`}>
                                {metric.trendUp ? (
                                    <TrendingUp className="w-4 h-4" />
                                ) : (
                                    <TrendingDown className="w-4 h-4" />
                                )}
                                <span>{metric.trend}</span>
                            </div>
                        </div>
                        <h3 className="text-sm text-gray-600 dark:text-zinc-400 mb-1">
                            {metric.title}
                        </h3>
                        <p className="text-2xl font-bold text-gray-900 dark:text-white">
                            {metric.value}
                        </p>
                    </div>
                );
            })}
        </div>
    );
}
