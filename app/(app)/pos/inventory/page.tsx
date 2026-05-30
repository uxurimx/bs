// app/(app)/pos/inventory/page.tsx
import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { getEmployeeByClerkId, getInventoryByBranch } from '@/src/db/queries-pos';
import { InventoryTable } from '@/src/components/inventory-table';

export default async function InventoryPage() {
    const { userId } = await auth();
    if (!userId) redirect('/sign-in');

    const employee = await getEmployeeByClerkId(userId);
    if (!employee) redirect('/');

    const inventory = await getInventoryByBranch(employee.branchId);

    return (
        <div className="p-6 space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
                        Inventario - {employee.branch?.name}
                    </h1>
                    <p className="text-gray-600 dark:text-zinc-400 mt-1">
                        Gestiona el stock de productos en esta sucursal
                    </p>
                </div>
            </div>

            <InventoryTable inventory={inventory} branchId={employee.branchId} />
        </div>
    );
}
