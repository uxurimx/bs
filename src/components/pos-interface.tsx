'use client';

import { useState, useEffect } from 'react';
import { Search, ShoppingCart, User, CreditCard, Banknote, Smartphone, Gift, X, Plus, Minus, Trash2 } from 'lucide-react';
import { searchProductsAction, createSaleAction, createOrUpdateCustomerAction } from '@/app/(app)/pos/actions';
import { toast } from 'sonner';

interface CartItem {
    productId: number;
    name: string;
    sku: string;
    type: string;
    quantity: number;
    unitPrice: number;
    notes?: string;
}

interface POSInterfaceProps {
    employee: any;
    branches: any[];
}

export function POSInterface({ employee, branches }: POSInterfaceProps) {
    const [searchQuery, setSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState<any[]>([]);
    const [cart, setCart] = useState<CartItem[]>([]);
    const [customerPhone, setCustomerPhone] = useState('');
    const [customer, setCustomer] = useState<any>(null);
    const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'transfer' | 'points'>('cash');
    const [showCheckout, setShowCheckout] = useState(false);
    const [isProcessing, setIsProcessing] = useState(false);

    // Buscar productos
    useEffect(() => {
        const delayDebounceFn = setTimeout(async () => {
            if (searchQuery.length >= 2) {
                const results = await searchProductsAction(searchQuery, employee.branchId);
                setSearchResults(results);
            } else {
                setSearchResults([]);
            }
        }, 300);

        return () => clearTimeout(delayDebounceFn);
    }, [searchQuery, employee.branchId]);

    // Buscar cliente
    const handleSearchCustomer = async () => {
        if (!customerPhone) return;

        try {
            const customerData = await createOrUpdateCustomerAction({
                phone: customerPhone,
            });
            setCustomer(customerData);
            toast.success(`Cliente: ${customerData.firstName || customerData.phone}`);
        } catch (error) {
            toast.error('Error al buscar cliente');
        }
    };

    // Agregar al carrito
    const addToCart = (product: any) => {
        const existing = cart.find(item => item.productId === product.id);

        if (existing) {
            setCart(cart.map(item =>
                item.productId === product.id
                    ? { ...item, quantity: item.quantity + 1 }
                    : item
            ));
        } else {
            setCart([...cart, {
                productId: product.id,
                name: product.name,
                sku: product.sku,
                type: product.type,
                quantity: 1,
                unitPrice: product.salePrice,
            }]);
        }

        toast.success(`${product.name} agregado al carrito`);
        setSearchQuery('');
        setSearchResults([]);
    };

    // Actualizar cantidad
    const updateQuantity = (productId: number, delta: number) => {
        setCart(cart.map(item => {
            if (item.productId === productId) {
                const newQuantity = item.quantity + delta;
                return newQuantity > 0 ? { ...item, quantity: newQuantity } : item;
            }
            return item;
        }).filter(item => item.quantity > 0));
    };

    // Remover del carrito
    const removeFromCart = (productId: number) => {
        setCart(cart.filter(item => item.productId !== productId));
    };

    // Calcular totales
    const subtotal = cart.reduce((sum, item) => sum + (item.unitPrice * item.quantity), 0);
    const tax = Math.round(subtotal * 0.16);
    const total = subtotal + tax;

    // Procesar venta
    const handleCheckout = async () => {
        if (cart.length === 0) {
            toast.error('El carrito está vacío');
            return;
        }

        setIsProcessing(true);

        try {
            await createSaleAction({
                branchId: employee.branchId,
                customerId: customer?.id,
                items: cart.map(item => ({
                    productId: item.productId,
                    quantity: item.quantity,
                    notes: item.notes,
                })),
                paymentMethod,
                paymentDetails: {},
            });

            toast.success('¡Venta completada!');

            // Reset
            setCart([]);
            setCustomer(null);
            setCustomerPhone('');
            setShowCheckout(false);
        } catch (error) {
            console.error('Checkout error:', error);
            toast.error('Error al procesar la venta');
        } finally {
            setIsProcessing(false);
        }
    };

    return (
        <div className="flex-1 flex flex-col md:flex-row">
            {/* Left Side - Product Search & Cart */}
            <div className="flex-1 flex flex-col">
                {/* Header */}
                <div className="bg-white dark:bg-zinc-900 border-b border-gray-200 dark:border-zinc-800 p-4">
                    <div className="flex items-center justify-between mb-4">
                        <div>
                            <h1 className="text-xl font-bold text-gray-900 dark:text-white">
                                🏪 {employee.branch?.name || 'Punto de Venta'}
                            </h1>
                            <p className="text-sm text-gray-500 dark:text-zinc-400">
                                👤 {employee.firstName} {employee.lastName} • {employee.role}
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-3 h-3 bg-green-500 rounded-full animate-pulse"></div>
                            <span className="text-sm text-gray-600 dark:text-zinc-400">Online</span>
                        </div>
                    </div>

                    {/* Search Bar */}
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Buscar producto por nombre, código o autor..."
                            className="w-full pl-10 pr-4 py-3 border border-gray-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                            autoFocus
                        />
                    </div>

                    {/* Search Results */}
                    {searchResults.length > 0 && (
                        <div className="absolute z-10 mt-2 w-full max-w-2xl bg-white dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 rounded-lg shadow-xl max-h-96 overflow-y-auto">
                            {searchResults.map((result: any) => {
                                const product = result.product || result;
                                const inventoryData = result.inventory;

                                return (
                                    <button
                                        key={product.id}
                                        onClick={() => addToCart(product)}
                                        className="w-full p-4 hover:bg-gray-50 dark:hover:bg-zinc-700 border-b border-gray-100 dark:border-zinc-700 last:border-0 text-left transition-colors"
                                    >
                                        <div className="flex items-center justify-between">
                                            <div className="flex-1">
                                                <h3 className="font-semibold text-gray-900 dark:text-white">
                                                    {product.name}
                                                </h3>
                                                <p className="text-sm text-gray-500 dark:text-zinc-400">
                                                    {product.author && `${product.author} • `}
                                                    {product.sku}
                                                </p>
                                            </div>
                                            <div className="text-right">
                                                <p className="font-bold text-lg text-gray-900 dark:text-white">
                                                    ${(product.salePrice / 100).toFixed(2)}
                                                </p>
                                                {inventoryData && (
                                                    <p className="text-sm text-gray-500 dark:text-zinc-400">
                                                        Stock: {inventoryData.quantity}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Cart Items */}
                <div className="flex-1 overflow-y-auto p-4 space-y-2">
                    {cart.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full text-gray-400">
                            <ShoppingCart className="w-16 h-16 mb-4" />
                            <p>El carrito está vacío</p>
                            <p className="text-sm">Busca productos para agregar</p>
                        </div>
                    ) : (
                        cart.map((item) => (
                            <div
                                key={item.productId}
                                className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-lg p-4"
                            >
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex-1">
                                        <h3 className="font-semibold text-gray-900 dark:text-white">
                                            {item.name}
                                        </h3>
                                        <p className="text-sm text-gray-500 dark:text-zinc-400">
                                            ${(item.unitPrice / 100).toFixed(2)} c/u
                                        </p>
                                    </div>
                                    <button
                                        onClick={() => removeFromCart(item.productId)}
                                        className="text-red-500 hover:text-red-700 transition-colors"
                                    >
                                        <Trash2 className="w-5 h-5" />
                                    </button>
                                </div>

                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={() => updateQuantity(item.productId, -1)}
                                            className="w-8 h-8 flex items-center justify-center bg-gray-100 dark:bg-zinc-800 rounded-lg hover:bg-gray-200 dark:hover:bg-zinc-700 transition-colors"
                                        >
                                            <Minus className="w-4 h-4" />
                                        </button>
                                        <span className="w-12 text-center font-semibold text-gray-900 dark:text-white">
                                            {item.quantity}
                                        </span>
                                        <button
                                            onClick={() => updateQuantity(item.productId, 1)}
                                            className="w-8 h-8 flex items-center justify-center bg-gray-100 dark:bg-zinc-800 rounded-lg hover:bg-gray-200 dark:hover:bg-zinc-700 transition-colors"
                                        >
                                            <Plus className="w-4 h-4" />
                                        </button>
                                    </div>
                                    <p className="font-bold text-lg text-gray-900 dark:text-white">
                                        ${((item.unitPrice * item.quantity) / 100).toFixed(2)}
                                    </p>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>

            {/* Right Side - Customer & Checkout */}
            <div className="w-full md:w-96 bg-white dark:bg-zinc-900 border-l border-gray-200 dark:border-zinc-800 flex flex-col">
                {/* Customer Section */}
                <div className="p-4 border-b border-gray-200 dark:border-zinc-800">
                    <h2 className="font-semibold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
                        <User className="w-5 h-5" />
                        Cliente
                    </h2>
                    <div className="flex gap-2">
                        <input
                            type="tel"
                            value={customerPhone}
                            onChange={(e) => setCustomerPhone(e.target.value)}
                            placeholder="Teléfono del cliente"
                            className="flex-1 px-3 py-2 border border-gray-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-gray-900 dark:text-white text-sm"
                        />
                        <button
                            onClick={handleSearchCustomer}
                            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm"
                        >
                            Buscar
                        </button>
                    </div>
                    {customer && (
                        <div className="mt-2 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                            <p className="font-semibold text-blue-900 dark:text-blue-300">
                                {customer.firstName || 'Cliente'} {customer.lastName || ''}
                            </p>
                            <p className="text-sm text-blue-700 dark:text-blue-400">
                                ⭐ {customer.points || 0} puntos • {customer.tier || 'bronze'}
                            </p>
                        </div>
                    )}
                </div>

                {/* Totals */}
                <div className="p-4 border-b border-gray-200 dark:border-zinc-800 space-y-2">
                    <div className="flex justify-between text-gray-600 dark:text-zinc-400">
                        <span>Subtotal:</span>
                        <span>${(subtotal / 100).toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-gray-600 dark:text-zinc-400">
                        <span>IVA (16%):</span>
                        <span>${(tax / 100).toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-2xl font-bold text-gray-900 dark:text-white pt-2 border-t border-gray-200 dark:border-zinc-700">
                        <span>Total:</span>
                        <span>${(total / 100).toFixed(2)}</span>
                    </div>
                </div>

                {/* Payment Method */}
                <div className="p-4 border-b border-gray-200 dark:border-zinc-800">
                    <h3 className="font-semibold text-gray-900 dark:text-white mb-3">
                        Método de Pago
                    </h3>
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            onClick={() => setPaymentMethod('cash')}
                            className={`p-3 rounded-lg border-2 transition-all ${paymentMethod === 'cash'
                                ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                                : 'border-gray-200 dark:border-zinc-700'
                                }`}
                        >
                            <Banknote className="w-6 h-6 mx-auto mb-1" />
                            <p className="text-sm font-medium">Efectivo</p>
                        </button>
                        <button
                            onClick={() => setPaymentMethod('card')}
                            className={`p-3 rounded-lg border-2 transition-all ${paymentMethod === 'card'
                                ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                                : 'border-gray-200 dark:border-zinc-700'
                                }`}
                        >
                            <CreditCard className="w-6 h-6 mx-auto mb-1" />
                            <p className="text-sm font-medium">Tarjeta</p>
                        </button>
                        <button
                            onClick={() => setPaymentMethod('transfer')}
                            className={`p-3 rounded-lg border-2 transition-all ${paymentMethod === 'transfer'
                                ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                                : 'border-gray-200 dark:border-zinc-700'
                                }`}
                        >
                            <Smartphone className="w-6 h-6 mx-auto mb-1" />
                            <p className="text-sm font-medium">Transfer</p>
                        </button>
                        <button
                            onClick={() => setPaymentMethod('points')}
                            className={`p-3 rounded-lg border-2 transition-all ${paymentMethod === 'points'
                                ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                                : 'border-gray-200 dark:border-zinc-700'
                                }`}
                            disabled={!customer || (customer.points || 0) < total / 10}
                        >
                            <Gift className="w-6 h-6 mx-auto mb-1" />
                            <p className="text-sm font-medium">Puntos</p>
                        </button>
                    </div>
                </div>

                {/* Checkout Button */}
                <div className="p-4 mt-auto">
                    <button
                        onClick={handleCheckout}
                        disabled={cart.length === 0 || isProcessing}
                        className="w-full py-4 bg-gradient-to-r from-green-600 to-emerald-600 text-white rounded-xl font-bold text-lg hover:from-green-700 hover:to-emerald-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                        {isProcessing ? (
                            <>Procesando...</>
                        ) : (
                            <>
                                <CreditCard className="w-6 h-6" />
                                COBRAR ${(total / 100).toFixed(2)}
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}
