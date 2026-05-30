'use client';

import { useState } from 'react';
import { Package, AlertTriangle, Edit, ArrowUpDown, Plus } from 'lucide-react';
import { updateInventoryAction } from '@/app/(app)/pos/actions';
import { toast } from 'sonner';
import { Modal } from './ui/modal';
import { ProductForm } from './product-form';

interface InventoryTableProps {
    inventory: any[];
    branchId: number;
}

export function InventoryTable({ inventory: initialInventory, branchId }: InventoryTableProps) {
    const [inventory, setInventory] = useState(initialInventory);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [editValues, setEditValues] = useState<any>({});
    const [isModalOpen, setIsModalOpen] = useState(false);

    const handleEdit = (item: any) => {
        setEditingId(item.id);
        setEditValues({
            quantity: item.quantity,
            minStock: item.minStock,
            reorderPoint: item.reorderPoint,
        });
    };

    const handleSave = async (item: any) => {
        try {
            await updateInventoryAction(item.productId, branchId, editValues);

            setInventory(inventory.map(inv =>
                inv.id === item.id
                    ? { ...inv, ...editValues }
                    : inv
            ));

            setEditingId(null);
            toast.success('Inventario actualizado');
        } catch (error) {
            toast.error('Error al actualizar inventario');
        }
    };

    const getStockStatus = (item: any) => {
        if (item.quantity <= 0) return { label: 'Sin stock', color: 'red' };
        if (item.quantity <= item.reorderPoint) return { label: 'Crítico', color: 'red' };
        if (item.quantity <= item.minStock) return { label: 'Bajo', color: 'orange' };
        return { label: 'Normal', color: 'green' };
    };

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                    <Package className="w-6 h-6 text-blue-500" />
                    Inventario de la Sucursal
                </h2>
                <button
                    onClick={() => setIsModalOpen(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-all font-semibold"
                >
                    <Plus className="w-4 h-4" />
                    Nuevo Producto
                </button>
            </div>

            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title="Nuevo Producto"
            >
                <div className="max-w-4xl mx-auto">
                    <ProductForm
                        onSuccess={() => {
                            setIsModalOpen(false);
                            // La recarga se maneja por server actions/revalidatePath
                            // pero para UX inmediato podríamos refrescar localmente
                            window.location.reload();
                        }}
                        onCancel={() => setIsModalOpen(false)}
                    />
                </div>
            </Modal>

            <div className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead className="bg-gray-50 dark:bg-zinc-800 border-b border-gray-200 dark:border-zinc-700">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-zinc-400 uppercase tracking-wider">
                                    Producto
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-zinc-400 uppercase tracking-wider">
                                    SKU
                                </th>
                                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 dark:text-zinc-400 uppercase tracking-wider">
                                    Stock
                                </th>
                                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 dark:text-zinc-400 uppercase tracking-wider">
                                    Mínimo
                                </th>
                                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 dark:text-zinc-400 uppercase tracking-wider">
                                    Reorden
                                </th>
                                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 dark:text-zinc-400 uppercase tracking-wider">
                                    Estado
                                </th>
                                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 dark:text-zinc-400 uppercase tracking-wider">
                                    Acciones
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200 dark:divide-zinc-700">
                            {inventory.map((item) => {
                                const status = getStockStatus(item);
                                const isEditing = editingId === item.id;

                                return (
                                    <tr key={item.id} className="hover:bg-gray-50 dark:hover:bg-zinc-800">
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 bg-gray-100 dark:bg-zinc-800 rounded-lg flex items-center justify-center">
                                                    <Package className="w-5 h-5 text-gray-400" />
                                                </div>
                                                <div>
                                                    <p className="font-medium text-gray-900 dark:text-white">
                                                        {item.product.name}
                                                    </p>
                                                    <p className="text-sm text-gray-500 dark:text-zinc-400">
                                                        {item.product.author}
                                                    </p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-sm text-gray-500 dark:text-zinc-400">
                                            {item.product.sku}
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            {isEditing ? (
                                                <input
                                                    type="number"
                                                    value={editValues.quantity}
                                                    onChange={(e) => setEditValues({ ...editValues, quantity: parseInt(e.target.value) })}
                                                    className="w-20 px-2 py-1 border border-gray-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-800 text-center"
                                                />
                                            ) : (
                                                <span className="font-semibold text-gray-900 dark:text-white">
                                                    {item.quantity}
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            {isEditing ? (
                                                <input
                                                    type="number"
                                                    value={editValues.minStock}
                                                    onChange={(e) => setEditValues({ ...editValues, minStock: parseInt(e.target.value) })}
                                                    className="w-20 px-2 py-1 border border-gray-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-800 text-center"
                                                />
                                            ) : (
                                                <span className="text-gray-600 dark:text-zinc-400">
                                                    {item.minStock}
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            {isEditing ? (
                                                <input
                                                    type="number"
                                                    value={editValues.reorderPoint}
                                                    onChange={(e) => setEditValues({ ...editValues, reorderPoint: parseInt(e.target.value) })}
                                                    className="w-20 px-2 py-1 border border-gray-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-800 text-center"
                                                />
                                            ) : (
                                                <span className="text-gray-600 dark:text-zinc-400">
                                                    {item.reorderPoint}
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium ${status.color === 'red'
                                                ? 'bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-400'
                                                : status.color === 'orange'
                                                    ? 'bg-orange-100 text-orange-800 dark:bg-orange-900/20 dark:text-orange-400'
                                                    : 'bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-400'
                                                }`}>
                                                {status.color === 'red' && <AlertTriangle className="w-3 h-3" />}
                                                {status.label}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            {isEditing ? (
                                                <div className="flex items-center justify-center gap-2">
                                                    <button
                                                        onClick={() => handleSave(item)}
                                                        className="px-3 py-1 bg-green-600 text-white rounded hover:bg-green-700 text-sm"
                                                    >
                                                        Guardar
                                                    </button>
                                                    <button
                                                        onClick={() => setEditingId(null)}
                                                        className="px-3 py-1 bg-gray-600 text-white rounded hover:bg-gray-700 text-sm"
                                                    >
                                                        Cancelar
                                                    </button>
                                                </div>
                                            ) : (
                                                <button
                                                    onClick={() => handleEdit(item)}
                                                    className="text-blue-600 hover:text-blue-700 dark:text-blue-400"
                                                >
                                                    <Edit className="w-4 h-4" />
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
