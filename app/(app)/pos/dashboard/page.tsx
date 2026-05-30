// app/(app)/pos/dashboard/page.tsx
import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { getEmployeeByClerkId, getTodaySales, getDailySalesReport, getInventoryAlerts, getTopProducts } from '@/src/db/queries-pos';
import { DashboardMetrics } from '@/src/components/dashboard-metrics';
import { InventoryAlerts } from '@/src/components/inventory-alerts';
import { TopProductsChart } from '@/src/components/top-products-chart';

export default async function DashboardPage() {
    const { userId } = await auth();
    if (!userId) redirect('/sign-in');

    const employee = await getEmployeeByClerkId(userId);
    if (!employee) redirect('/');

    const today = new Date();
    const [todaySales, salesReport, inventoryAlerts, topProducts] = await Promise.all([
        getTodaySales(employee.branchId),
        getDailySalesReport(employee.branchId, today),
        getInventoryAlerts(employee.branchId),
        getTopProducts(employee.branchId, 30),
    ]);

    return (
        <div className="p-6 space-y-6">
            {/* Header */}
            <div>
                <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
                    Dashboard - {employee.branch?.name}
                </h1>
                <p className="text-gray-600 dark:text-zinc-400 mt-1">
                    Métricas y reportes en tiempo real
                </p>
            </div>

            {/* Metrics */}
            <DashboardMetrics report={salesReport} />

            {/* Alerts & Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <InventoryAlerts alerts={inventoryAlerts} />
                <TopProductsChart products={topProducts} />
            </div>

            {/* Recent Sales */}
            <div className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 p-6">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-4">
                    Ventas de Hoy ({todaySales.length})
                </h2>
                <div className="space-y-2">
                    {todaySales.slice(0, 10).map((sale: any) => (
                        <div
                            key={sale.id}
                            className="flex items-center justify-between p-3 bg-gray-50 dark:bg-zinc-800 rounded-lg"
                        >
                            <div>
                                <p className="font-semibold text-gray-900 dark:text-white">
                                    {sale.ticketNumber}
                                </p>
                                <p className="text-sm text-gray-500 dark:text-zinc-400">
                                    {sale.customer?.firstName || 'Cliente'} • {sale.employee?.firstName}
                                </p>
                            </div>
                            <div className="text-right">
                                <p className="font-bold text-gray-900 dark:text-white">
                                    ${(sale.total / 100).toFixed(2)}
                                </p>
                                <p className="text-sm text-gray-500 dark:text-zinc-400">
                                    {new Date(sale.createdAt).toLocaleTimeString('es-MX', {
                                        hour: '2-digit',
                                        minute: '2-digit'
                                    })}
                                </p>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
