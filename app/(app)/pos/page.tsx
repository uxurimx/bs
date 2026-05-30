// app/(app)/pos/page.tsx
import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { getEmployeeByClerkId, getAllBranches } from '@/src/db/queries-pos';
import { POSInterface } from '@/src/components/pos-interface';

export default async function POSPage() {
    const { userId } = await auth();
    if (!userId) redirect('/sign-in');

    const employee = await getEmployeeByClerkId(userId);
    if (!employee) {
        return (
            <div className="flex items-center justify-center min-h-screen">
                <div className="text-center">
                    <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
                        Acceso Denegado
                    </h2>
                    <p className="text-gray-600 dark:text-zinc-400">
                        No tienes permisos para acceder al punto de venta.
                    </p>
                </div>
            </div>
        );
    }

    const branches = await getAllBranches();

    return (
        <div className="h-screen flex flex-col bg-gray-50 dark:bg-zinc-950">
            <POSInterface employee={employee} branches={branches} />
        </div>
    );
}
