'use client';

import { useState } from 'react';
import { Sparkles, Loader2, BookOpen, DollarSign, Package, AlertCircle } from 'lucide-react';
import { BarcodeInput } from './barcode-scanner';
import { catalogBookByISBN, suggestBookPrice, generateSKU, validateISBN } from '@/src/lib/ai-catalog';
import { createProductAction } from '@/app/(app)/pos/actions';
import { toast } from 'sonner';

export function AICatalogForm() {
    const [step, setStep] = useState<'input' | 'loading' | 'review' | 'success'>('input');
    const [barcode, setBarcode] = useState('');
    const [catalogData, setCatalogData] = useState<any>(null);
    const [formData, setFormData] = useState({
        name: '',
        author: '',
        publisher: '',
        publishYear: '',
        genre: '',
        pages: '',
        description: '',
        imageUrl: '',
        costPrice: '',
        salePrice: '',
    });

    const handleCatalog = async () => {
        if (!barcode) {
            toast.error('Por favor ingresa un código de barras o ISBN');
            return;
        }

        // Validar ISBN
        if (!validateISBN(barcode)) {
            toast.error('El código ISBN no es válido');
            return;
        }

        setStep('loading');

        try {
            const result = await catalogBookByISBN(barcode);

            if (!result.success || !result.data) {
                toast.error(result.error || 'No se encontró información del libro');
                setStep('input');
                return;
            }

            setCatalogData(result);

            // Auto-completar formulario
            setFormData({
                name: result.data.title || '',
                author: result.data.author || '',
                publisher: result.data.publisher || '',
                publishYear: result.data.publishYear?.toString() || '',
                genre: result.data.genre || '',
                pages: result.data.pages?.toString() || '',
                description: result.data.description || '',
                imageUrl: result.data.imageUrl || '',
                costPrice: '',
                salePrice: '',
            });

            setStep('review');
            toast.success(`¡Libro encontrado! Confianza: ${result.confidence}%`);
        } catch (error) {
            console.error('Cataloging error:', error);
            toast.error('Error al catalogar el libro');
            setStep('input');
        }
    };

    const handleCostPriceChange = (value: string) => {
        setFormData(prev => ({ ...prev, costPrice: value }));

        // Auto-sugerir precio de venta
        if (value && !isNaN(parseFloat(value))) {
            const costInCents = Math.round(parseFloat(value) * 100);
            const suggestion = suggestBookPrice(costInCents, catalogData?.data);
            setFormData(prev => ({
                ...prev,
                salePrice: (suggestion.suggestedPrice / 100).toFixed(2),
            }));
        }
    };

    const handleSave = async () => {
        if (!formData.name || !formData.costPrice || !formData.salePrice) {
            toast.error('Por favor completa los campos requeridos');
            return;
        }

        setStep('loading');

        try {
            // Generar SKU automático
            const sku = generateSKU('book', formData.name, 0); // TODO: obtener count real

            await createProductAction({
                sku,
                barcode,
                type: 'book',
                name: formData.name,
                description: formData.description,
                images: formData.imageUrl ? [formData.imageUrl] : [],
                isbn: barcode,
                author: formData.author,
                publisher: formData.publisher,
                publishYear: formData.publishYear ? parseInt(formData.publishYear) : undefined,
                genre: formData.genre,
                pages: formData.pages ? parseInt(formData.pages) : undefined,
                costPrice: Math.round(parseFloat(formData.costPrice) * 100),
                salePrice: Math.round(parseFloat(formData.salePrice) * 100),
                aiCataloged: true,
                aiConfidence: catalogData?.confidence,
                aiSource: catalogData?.source,
            });

            setStep('success');
            toast.success('¡Producto creado exitosamente!');

            // Reset después de 2 segundos
            setTimeout(() => {
                setStep('input');
                setBarcode('');
                setCatalogData(null);
                setFormData({
                    name: '',
                    author: '',
                    publisher: '',
                    publishYear: '',
                    genre: '',
                    pages: '',
                    description: '',
                    imageUrl: '',
                    costPrice: '',
                    salePrice: '',
                });
            }, 2000);
        } catch (error) {
            console.error('Save error:', error);
            toast.error('Error al guardar el producto');
            setStep('review');
        }
    };

    return (
        <div className="max-w-4xl mx-auto p-6">
            {/* Header */}
            <div className="mb-8 text-center">
                <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full mb-4">
                    <Sparkles className="w-8 h-8 text-white" />
                </div>
                <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
                    Catalogación Automática con IA
                </h1>
                <p className="text-gray-600 dark:text-zinc-400">
                    Escanea el código de barras y la IA completará toda la información
                </p>
            </div>

            {/* Step 1: Input */}
            {step === 'input' && (
                <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-lg p-8 border border-gray-200 dark:border-zinc-800">
                    <div className="space-y-6">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-2">
                                Código de Barras / ISBN
                            </label>
                            <BarcodeInput
                                value={barcode}
                                onChange={setBarcode}
                                onScan={setBarcode}
                            />
                            <p className="mt-2 text-sm text-gray-500 dark:text-zinc-500">
                                Escanea el código o ingrésalo manualmente
                            </p>
                        </div>

                        <button
                            onClick={handleCatalog}
                            disabled={!barcode}
                            className="w-full px-6 py-4 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-xl font-semibold hover:from-blue-700 hover:to-purple-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                        >
                            <Sparkles className="w-5 h-5" />
                            Catalogar con IA
                        </button>
                    </div>
                </div>
            )}

            {/* Step 2: Loading */}
            {step === 'loading' && (
                <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-lg p-12 border border-gray-200 dark:border-zinc-800 text-center">
                    <Loader2 className="w-16 h-16 text-blue-600 animate-spin mx-auto mb-4" />
                    <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
                        Buscando información...
                    </h3>
                    <p className="text-gray-600 dark:text-zinc-400">
                        Consultando Google Books y OpenLibrary
                    </p>
                </div>
            )}

            {/* Step 3: Review */}
            {step === 'review' && (
                <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-lg p-8 border border-gray-200 dark:border-zinc-800">
                    {/* AI Confidence Badge */}
                    <div className="mb-6 flex items-center justify-between">
                        <div className="flex items-center gap-2 px-4 py-2 bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 rounded-full">
                            <Sparkles className="w-4 h-4" />
                            <span className="text-sm font-medium">
                                IA: {catalogData?.confidence}% confianza • {catalogData?.source}
                            </span>
                        </div>
                        <button
                            onClick={() => setStep('input')}
                            className="text-sm text-gray-500 hover:text-gray-700 dark:text-zinc-400 dark:hover:text-zinc-200"
                        >
                            ← Volver
                        </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                        {/* Image Preview */}
                        <div className="md:col-span-1">
                            {formData.imageUrl ? (
                                <img
                                    src={formData.imageUrl}
                                    alt={formData.name}
                                    className="w-full rounded-lg shadow-md"
                                />
                            ) : (
                                <div className="w-full aspect-[2/3] bg-gray-100 dark:bg-zinc-800 rounded-lg flex items-center justify-center">
                                    <BookOpen className="w-16 h-16 text-gray-400" />
                                </div>
                            )}
                        </div>

                        {/* Form Fields */}
                        <div className="md:col-span-2 space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">
                                    Título *
                                </label>
                                <input
                                    type="text"
                                    value={formData.name}
                                    onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                                    className="w-full px-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-gray-900 dark:text-white"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">
                                        Autor
                                    </label>
                                    <input
                                        type="text"
                                        value={formData.author}
                                        onChange={(e) => setFormData(prev => ({ ...prev, author: e.target.value }))}
                                        className="w-full px-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">
                                        Editorial
                                    </label>
                                    <input
                                        type="text"
                                        value={formData.publisher}
                                        onChange={(e) => setFormData(prev => ({ ...prev, publisher: e.target.value }))}
                                        className="w-full px-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-gray-900 dark:text-white"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-3 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">
                                        Año
                                    </label>
                                    <input
                                        type="number"
                                        value={formData.publishYear}
                                        onChange={(e) => setFormData(prev => ({ ...prev, publishYear: e.target.value }))}
                                        className="w-full px-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">
                                        Páginas
                                    </label>
                                    <input
                                        type="number"
                                        value={formData.pages}
                                        onChange={(e) => setFormData(prev => ({ ...prev, pages: e.target.value }))}
                                        className="w-full px-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">
                                        Género
                                    </label>
                                    <input
                                        type="text"
                                        value={formData.genre}
                                        onChange={(e) => setFormData(prev => ({ ...prev, genre: e.target.value }))}
                                        className="w-full px-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-gray-900 dark:text-white"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">
                                    Descripción
                                </label>
                                <textarea
                                    value={formData.description}
                                    onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                                    rows={3}
                                    className="w-full px-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-gray-900 dark:text-white resize-none"
                                />
                            </div>

                            {/* Pricing */}
                            <div className="border-t border-gray-200 dark:border-zinc-700 pt-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">
                                            Precio de Compra * (MXN)
                                        </label>
                                        <div className="relative">
                                            <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                                            <input
                                                type="number"
                                                step="0.01"
                                                value={formData.costPrice}
                                                onChange={(e) => handleCostPriceChange(e.target.value)}
                                                className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-gray-900 dark:text-white"
                                                placeholder="0.00"
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">
                                            Precio de Venta * (MXN)
                                        </label>
                                        <div className="relative">
                                            <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                                            <input
                                                type="number"
                                                step="0.01"
                                                value={formData.salePrice}
                                                onChange={(e) => setFormData(prev => ({ ...prev, salePrice: e.target.value }))}
                                                className="w-full pl-10 pr-4 py-2 border border-green-300 dark:border-green-700 rounded-lg bg-green-50 dark:bg-green-900/20 text-gray-900 dark:text-white"
                                                placeholder="0.00"
                                            />
                                        </div>
                                        {formData.costPrice && formData.salePrice && (
                                            <p className="mt-1 text-xs text-green-600 dark:text-green-400">
                                                Margen: {Math.round(((parseFloat(formData.salePrice) - parseFloat(formData.costPrice)) / parseFloat(formData.costPrice)) * 100)}%
                                            </p>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <button
                                onClick={handleSave}
                                className="w-full px-6 py-4 bg-gradient-to-r from-green-600 to-emerald-600 text-white rounded-xl font-semibold hover:from-green-700 hover:to-emerald-700 transition-all flex items-center justify-center gap-2"
                            >
                                <Package className="w-5 h-5" />
                                Guardar Producto (30 seg total)
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Step 4: Success */}
            {step === 'success' && (
                <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-lg p-12 border border-gray-200 dark:border-zinc-800 text-center">
                    <div className="inline-flex items-center justify-center w-20 h-20 bg-green-100 dark:bg-green-900/20 rounded-full mb-4">
                        <Sparkles className="w-10 h-10 text-green-600 dark:text-green-400" />
                    </div>
                    <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
                        ¡Producto Creado!
                    </h3>
                    <p className="text-gray-600 dark:text-zinc-400 mb-4">
                        De 10 minutos a 30 segundos gracias a la IA
                    </p>
                    <div className="inline-flex items-center gap-2 px-4 py-2 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400 rounded-full text-sm">
                        <AlertCircle className="w-4 h-4" />
                        Redirigiendo...
                    </div>
                </div>
            )}
        </div>
    );
}
