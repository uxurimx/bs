'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Package, BookOpen, Coffee, Utensils, Box, Info, DollarSign, Tag, Save, X } from 'lucide-react';
import { createProductAction, updateProductAction } from '@/app/(app)/pos/actions';
import { generateSKU } from '@/src/lib/ai-catalog';
import { toast } from 'sonner';

interface ProductFormProps {
    initialData?: any;
    onSuccess: (product: any) => void;
    onCancel: () => void;
}

export function ProductForm({ initialData, onSuccess, onCancel }: ProductFormProps) {
    const isEditing = !!initialData;
    const [isSubmitting, setIsSubmitting] = useState(false);

    const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm({
        defaultValues: initialData || {
            type: 'book',
            isActive: true,
            trackInventory: true,
            costPrice: '',
            salePrice: '',
            name: '',
            sku: '',
            barcode: '',
        }
    });

    const productType = watch('type');

    const onSubmit = async (data: any) => {
        setIsSubmitting(true);
        try {
            // Generar SKU si está vacío
            if (!data.sku) {
                data.sku = generateSKU(data.type, data.name, 0);
            }

            // Convertir precios a centavos
            const costPrice = Math.round(parseFloat(data.costPrice.toString()) * 100);
            const salePrice = Math.round(parseFloat(data.salePrice.toString()) * 100);

            const payload = {
                ...data,
                costPrice,
                salePrice,
                publishYear: data.publishYear ? parseInt(data.publishYear) : undefined,
                pages: data.pages ? parseInt(data.pages) : undefined,
                preparationTime: data.preparationTime ? parseInt(data.preparationTime) : undefined,
                calories: data.calories ? parseInt(data.calories) : undefined,
            };

            let result;
            if (isEditing) {
                result = await updateProductAction(initialData.id, payload);
                toast.success('Producto actualizado exitosamente');
            } else {
                result = await createProductAction(payload);
                toast.success('Producto creado exitosamente');
            }

            onSuccess(result);
        } catch (error: any) {
            console.error('Error saving product:', error);
            toast.error(error.message || 'Error al guardar el producto');
        } finally {
            setIsSubmitting(false);
        }
    };

    const typeOptions = [
        { value: 'book', label: 'Libro', icon: BookOpen },
        { value: 'coffee', label: 'Café/Bebida', icon: Coffee },
        { value: 'food', label: 'Alimentos', icon: Utensils },
        { value: 'supply', label: 'Insumo', icon: Box },
        { value: 'other', label: 'Otro', icon: Package },
    ];

    return (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Basic Info */}
                <div className="space-y-4">
                    <h3 className="text-lg font-semibold flex items-center gap-2 text-gray-900 dark:text-white border-b border-gray-100 dark:border-zinc-800 pb-2">
                        <Info className="w-5 h-5 text-blue-500" />
                        Información Básica
                    </h3>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">
                            Tipo de Producto *
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {typeOptions.map((opt) => (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => setValue('type', opt.value)}
                                    className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition-all ${productType === opt.value
                                            ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-900/20 dark:text-blue-400'
                                            : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400'
                                        }`}
                                >
                                    <opt.icon className="w-4 h-4" />
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">
                            Nombre del Producto *
                        </label>
                        <input
                            {...register('name', { required: 'El nombre es requerido' })}
                            className="w-full px-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-gray-900 dark:text-white"
                            placeholder="Ej: Café Americano 12oz"
                        />
                        {errors.name && <p className="mt-1 text-xs text-red-500">{errors.name.message as string}</p>}
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">
                                SKU (Auto si vacío)
                            </label>
                            <input
                                {...register('sku')}
                                className="w-full px-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-gray-900 dark:text-white"
                                placeholder="AUTOGEN"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">
                                Código de Barras
                            </label>
                            <input
                                {...register('barcode')}
                                className="w-full px-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-gray-900 dark:text-white"
                                placeholder="0000000000"
                            />
                        </div>
                    </div>
                </div>

                {/* Pricing & Inventory */}
                <div className="space-y-4">
                    <h3 className="text-lg font-semibold flex items-center gap-2 text-gray-900 dark:text-white border-b border-gray-100 dark:border-zinc-800 pb-2">
                        <DollarSign className="w-5 h-5 text-green-500" />
                        Precio e Inventario
                    </h3>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">
                                Precio Compra ($) *
                            </label>
                            <input
                                type="number"
                                step="0.01"
                                {...register('costPrice', { required: 'Requerido' })}
                                className="w-full px-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-gray-900 dark:text-white"
                                placeholder="0.00"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">
                                Precio Venta ($) *
                            </label>
                            <input
                                type="number"
                                step="0.01"
                                {...register('salePrice', { required: 'Requerido' })}
                                className="w-full px-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-gray-900 dark:text-white"
                                placeholder="0.00"
                            />
                        </div>
                    </div>

                    <div className="flex items-center gap-6 py-2">
                        <label className="flex items-center gap-2 cursor-pointer">
                            <input
                                type="checkbox"
                                {...register('trackInventory')}
                                className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                            />
                            <span className="text-sm text-gray-700 dark:text-zinc-300">Track Inventario</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                            <input
                                type="checkbox"
                                {...register('isActive')}
                                className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                            />
                            <span className="text-sm text-gray-700 dark:text-zinc-300">Activo</span>
                        </label>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">
                            Categorías / Tags
                        </label>
                        <input
                            {...register('tags')}
                            className="w-full px-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-gray-900 dark:text-white"
                            placeholder="Separar por comas (Ej: cafe, caliente)"
                        />
                    </div>
                </div>

                {/* Specific Fields for Books */}
                {productType === 'book' && (
                    <div className="md:col-span-2 space-y-4 pt-2">
                        <h3 className="text-lg font-semibold flex items-center gap-2 text-gray-900 dark:text-white border-b border-gray-100 dark:border-zinc-800 pb-2">
                            <BookOpen className="w-5 h-5 text-purple-500" />
                            Detalles del Libro
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">
                                    Autor
                                </label>
                                <input
                                    {...register('author')}
                                    className="w-full px-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-gray-900 dark:text-white"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">
                                    Editorial
                                </label>
                                <input
                                    {...register('publisher')}
                                    className="w-full px-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-gray-900 dark:text-white"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">
                                    ISBN
                                </label>
                                <input
                                    {...register('isbn')}
                                    className="w-full px-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-gray-900 dark:text-white"
                                />
                            </div>
                        </div>
                    </div>
                )}

                {/* Specific Fields for Food/Coffee */}
                {(productType === 'coffee' || productType === 'food') && (
                    <div className="md:col-span-2 space-y-4 pt-2">
                        <h3 className="text-lg font-semibold flex items-center gap-2 text-gray-900 dark:text-white border-b border-gray-100 dark:border-zinc-800 pb-2">
                            <Utensils className="w-5 h-5 text-orange-500" />
                            Detalles de Consumo
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">
                                    Tiempo Prep. (min)
                                </label>
                                <input
                                    type="number"
                                    {...register('preparationTime')}
                                    className="w-full px-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-gray-900 dark:text-white"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">
                                    Calorías
                                </label>
                                <input
                                    type="number"
                                    {...register('calories')}
                                    className="w-full px-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-gray-900 dark:text-white"
                                />
                            </div>
                        </div>
                    </div>
                )}
            </div>

            <div className="flex justify-end gap-3 border-t border-gray-100 dark:border-zinc-800 pt-6">
                <button
                    type="button"
                    onClick={onCancel}
                    className="px-6 py-2 border border-gray-300 dark:border-zinc-700 rounded-lg text-gray-700 dark:text-zinc-300 hover:bg-gray-50 dark:hover:bg-zinc-800 transition-all font-medium"
                >
                    Cancelar
                </button>
                <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex items-center gap-2 px-8 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-all font-semibold disabled:opacity-50"
                >
                    {isSubmitting ? (
                        <>
                            <Box className="w-4 h-4 animate-spin" />
                            Guardando...
                        </>
                    ) : (
                        <>
                            <Save className="w-4 h-4" />
                            {isEditing ? 'Actualizar Producto' : 'Crear Producto'}
                        </>
                    )}
                </button>
            </div>
        </form>
    );
}
