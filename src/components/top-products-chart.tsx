'use client';

import { BarChart3 } from 'lucide-react';

interface TopProductsChartProps {
    products: any[];
}

export function TopProductsChart({ products }: TopProductsChartProps) {
    const maxQuantity = Math.max(...products.map((p: any) => p.totalQuantity || 0), 1);

    return (
        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 p-6">
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                    <BarChart3 className="w-5 h-5 text-blue-500" />
                    Top Productos (30 días)
                </h2>
            </div>

            <div className="space-y-3">
                {products.slice(0, 5).map((product: any, index: number) => {
                    const percentage = (product.totalQuantity / maxQuantity) * 100;

                    return (
                        <div key={product.productId}>
                            <div className="flex items-center justify-between mb-1">
                                <div className="flex items-center gap-2">
                                    <span className="text-sm font-bold text-gray-400 w-6">
                                        #{index + 1}
                                    </span>
                                    <span className="font-medium text-gray-900 dark:text-white">
                                        {product.productName}
                                    </span>
                                </div>
                                <div className="text-right">
                                    <p className="text-sm font-bold text-gray-900 dark:text-white">
                                        {product.totalQuantity} vendidos
                                    </p>
                                    <p className="text-xs text-gray-500 dark:text-zinc-400">
                                        ${((product.totalRevenue || 0) / 100).toFixed(0)}
                                    </p>
                                </div>
                            </div>
                            <div className="h-2 bg-gray-200 dark:bg-zinc-700 rounded-full overflow-hidden">
                                <div
                                    className="h-full bg-gradient-to-r from-blue-500 to-purple-500 transition-all duration-500"
                                    style={{ width: `${percentage}%` }}
                                />
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
