// app/(app)/pos/actions.ts
'use server';

import { db } from '@/src/db/index';
import {
    products, inventory, inventoryMovements, customers, sales, saleItems,
    loyaltyTransactions, loyaltyRules, branches, employees, suppliers, purchaseOrders, purchaseItems
} from '@/src/db/schema';
import {
    getProductByBarcode, getCustomerByPhone, getProductInventory,
    getEmployeeByClerkId
} from '@/src/db/queries-pos';
import { auth } from '@clerk/nextjs/server';
import { revalidatePath } from 'next/cache';
import { eq, and, sql, or, like, desc } from 'drizzle-orm';

// ==========================================
// BÚSQUEDA DE PRODUCTOS
// ==========================================

export async function searchProductsAction(query: string, branchId?: number) {
    const searchCondition = or(
        like(products.name, `%${query}%`),
        like(products.barcode, `%${query}%`),
        like(products.sku, `%${query}%`),
        like(products.author, `%${query}%`)
    );

    if (branchId) {
        return await db
            .select({
                product: products,
                inventory: inventory,
            })
            .from(products)
            .leftJoin(
                inventory,
                and(
                    eq(inventory.productId, products.id),
                    eq(inventory.branchId, branchId)
                )
            )
            .where(
                and(
                    searchCondition,
                    eq(products.isActive, true)
                )
            )
            .limit(20);
    }

    return await db.query.products.findMany({
        where: and(
            searchCondition,
            eq(products.isActive, true)
        ),
        limit: 20,
    });
}


// ==========================================
// PRODUCTOS & CATALOGACIÓN
// ==========================================

export async function createProductAction(data: {
    sku: string;
    barcode?: string;
    type: 'book' | 'coffee' | 'food' | 'supply' | 'other';
    name: string;
    description?: string;
    images?: string[];
    // Libros
    isbn?: string;
    author?: string;
    publisher?: string;
    publishYear?: number;
    genre?: string;
    pages?: number;
    // Café/Comida
    preparationTime?: number;
    calories?: number;
    allergens?: string[];
    // Pricing
    costPrice: number; // en centavos
    salePrice: number;
    taxRate?: number;
    // Proveedor
    supplierId?: number;
    // IA
    aiCataloged?: boolean;
    aiConfidence?: number;
    aiSource?: string;
    // Tags
    tags?: string[];
}) {
    const { userId } = await auth();
    if (!userId) throw new Error('No autorizado');

    const [product] = await db.insert(products).values({
        ...data,
        searchKeywords: `${data.name} ${data.author || ''} ${data.barcode || ''} ${data.sku}`.toLowerCase(),
    }).returning();

    revalidatePath('/pos/products');
    revalidatePath('/pos/inventory');
    return product;
}

export async function updateProductAction(productId: number, data: Partial<typeof products.$inferInsert>) {
    const { userId } = await auth();
    if (!userId) throw new Error('No autorizado');

    const [product] = await db
        .update(products)
        .set({
            ...data,
            updatedAt: new Date(),
        })
        .where(eq(products.id, productId))
        .returning();

    revalidatePath('/pos/products');
    revalidatePath('/pos/inventory');
    return product;
}

// ==========================================
// INVENTARIO
// ==========================================

export async function updateInventoryAction(
    productId: number,
    branchId: number,
    data: {
        quantity?: number;
        minStock?: number;
        maxStock?: number;
        reorderPoint?: number;
        location?: string;
    }
) {
    const { userId } = await auth();
    if (!userId) throw new Error('No autorizado');

    // Verificar si existe el registro de inventario
    const existing = await getProductInventory(productId, branchId);

    if (existing) {
        const [updated] = await db
            .update(inventory)
            .set({
                ...data,
                availableQuantity: data.quantity ? data.quantity - (existing.reservedQuantity || 0) : undefined,
                needsReorder: data.quantity && data.reorderPoint ? data.quantity <= data.reorderPoint : undefined,
                updatedAt: new Date(),
            })
            .where(and(
                eq(inventory.productId, productId),
                eq(inventory.branchId, branchId)
            ))
            .returning();

        revalidatePath('/pos/inventory');
        return updated;
    } else {
        const [created] = await db
            .insert(inventory)
            .values({
                productId,
                branchId,
                ...data,
                quantity: data.quantity || 0,
                availableQuantity: data.quantity || 0,
                needsReorder: data.quantity && data.reorderPoint ? data.quantity <= data.reorderPoint : false,
            })
            .returning();

        revalidatePath('/pos/inventory');
        return created;
    }
}

export async function recordInventoryMovementAction(data: {
    productId: number;
    branchId: number;
    type: 'sale' | 'purchase' | 'transfer' | 'adjustment' | 'return' | 'waste';
    quantity: number; // positivo = entrada, negativo = salida
    fromBranchId?: number;
    toBranchId?: number;
    unitCost?: number;
    referenceType?: string;
    referenceId?: number;
    notes?: string;
}) {
    const { userId } = await auth();
    if (!userId) throw new Error('No autorizado');

    const employee = await getEmployeeByClerkId(userId);
    if (!employee) throw new Error('Empleado no encontrado');

    // Registrar movimiento
    const [movement] = await db.insert(inventoryMovements).values({
        ...data,
        totalCost: data.unitCost ? data.unitCost * Math.abs(data.quantity) : undefined,
        employeeId: employee.id,
        synced: true, // Si estamos online, marcar como sincronizado
        syncedAt: new Date(),
    }).returning();

    // Actualizar inventario
    const currentInventory = await getProductInventory(data.productId, data.branchId);
    if (currentInventory) {
        const newQuantity = currentInventory.quantity + data.quantity;
        await db
            .update(inventory)
            .set({
                quantity: newQuantity,
                availableQuantity: newQuantity - (currentInventory.reservedQuantity || 0),
                needsReorder: newQuantity <= (currentInventory.reorderPoint || 0),
                updatedAt: new Date(),
            })
            .where(eq(inventory.id, currentInventory.id));
    }

    revalidatePath('/pos/inventory');
    return movement;
}

// ==========================================
// CLIENTES
// ==========================================

export async function createOrUpdateCustomerAction(data: {
    phone: string;
    email?: string;
    firstName?: string;
    lastName?: string;
    birthday?: Date;
    acceptsMarketing?: boolean;
    acceptsNotifications?: boolean;
}) {
    const existing = await getCustomerByPhone(data.phone);

    if (existing) {
        const [updated] = await db
            .update(customers)
            .set({
                ...data,
                birthday: data.birthday ? data.birthday.toISOString().split('T')[0] : undefined,
                updatedAt: new Date(),
            })
            .where(eq(customers.id, existing.id))
            .returning();

        return updated;
    } else {
        const [created] = await db
            .insert(customers)
            .values({
                ...data,
                birthday: data.birthday ? data.birthday.toISOString().split('T')[0] : undefined,
            })
            .returning();

        return created;
    }
}

export async function addLoyaltyPointsAction(
    customerId: number,
    points: number,
    reason: string,
    saleId?: number
) {
    const { userId } = await auth();
    if (!userId) throw new Error('No autorizado');

    const employee = await getEmployeeByClerkId(userId);

    // Obtener cliente actual
    const customer = await db.query.customers.findFirst({
        where: eq(customers.id, customerId),
    });

    if (!customer) throw new Error('Cliente no encontrado');

    const newBalance = (customer.points || 0) + points;

    // Actualizar puntos del cliente
    await db
        .update(customers)
        .set({
            points: newBalance,
            updatedAt: new Date(),
        })
        .where(eq(customers.id, customerId));

    // Registrar transacción
    await db.insert(loyaltyTransactions).values({
        customerId,
        pointsChange: points,
        balanceAfter: newBalance,
        reason,
        saleId,
        employeeId: employee?.id,
    });

    revalidatePath('/pos/customers');
    return { newBalance };
}

// ==========================================
// VENTAS
// ==========================================

export async function createSaleAction(data: {
    branchId: number;
    customerId?: number;
    items: Array<{
        productId: number;
        quantity: number;
        notes?: string;
    }>;
    paymentMethod: 'cash' | 'card' | 'transfer' | 'points' | 'mixed';
    paymentDetails?: any;
    discount?: number;
    discountReason?: string;
    tip?: number;
    notes?: string;
}) {
    const { userId } = await auth();
    if (!userId) throw new Error('No autorizado');

    const employee = await getEmployeeByClerkId(userId);
    if (!employee) throw new Error('Empleado no encontrado');

    // Calcular totales
    let subtotal = 0;
    let tax = 0;
    const saleItemsData = [];

    for (const item of data.items) {
        const product = await db.query.products.findFirst({
            where: eq(products.id, item.productId),
        });

        if (!product) throw new Error(`Producto ${item.productId} no encontrado`);

        const itemSubtotal = product.salePrice * item.quantity;
        const taxRate = product.taxRate ?? 1600;
        const itemTax = product.taxIncluded
            ? Math.round(itemSubtotal * (taxRate / 10000) / (1 + taxRate / 10000))
            : Math.round(itemSubtotal * (taxRate / 10000));

        subtotal += itemSubtotal;
        tax += itemTax;

        saleItemsData.push({
            productId: item.productId,
            quantity: item.quantity,
            unitPrice: product.salePrice,
            unitCost: product.costPrice,
            tax: itemTax,
            total: itemSubtotal,
            notes: item.notes,
            productSnapshot: {
                name: product.name,
                sku: product.sku,
                type: product.type,
            },
        });
    }

    const total = subtotal - (data.discount || 0) + (data.tip || 0);

    // Generar número de ticket
    const branch = await db.query.branches.findFirst({
        where: eq(branches.id, data.branchId),
    });
    const ticketNumber = `${branch?.code || 'XXX'}-${new Date().getFullYear()}-${Date.now()}`;

    // Crear venta
    const [sale] = await db.insert(sales).values({
        ticketNumber,
        branchId: data.branchId,
        employeeId: employee.id,
        customerId: data.customerId,
        subtotal,
        tax,
        discount: data.discount || 0,
        tip: data.tip || 0,
        total,
        paymentMethod: data.paymentMethod,
        paymentDetails: data.paymentDetails,
        discountReason: data.discountReason,
        notes: data.notes,
        status: 'completed',
        completedAt: new Date(),
        synced: true,
        syncedAt: new Date(),
    }).returning();

    // Crear items de venta
    for (const itemData of saleItemsData) {
        await db.insert(saleItems).values({
            saleId: sale.id,
            ...itemData,
        });

        // Actualizar inventario
        await recordInventoryMovementAction({
            productId: itemData.productId,
            branchId: data.branchId,
            type: 'sale',
            quantity: -itemData.quantity, // Negativo porque es salida
            unitCost: itemData.unitCost,
            referenceType: 'sale',
            referenceId: sale.id,
        });
    }

    // Calcular y agregar puntos de fidelización
    if (data.customerId) {
        const customer = await db.query.customers.findFirst({
            where: eq(customers.id, data.customerId),
        });

        if (customer) {
            // Obtener regla de fidelización según tier (por defecto bronze si es null)
            const tier = customer.tier ?? 'bronze';
            const loyaltyRule = await db.query.loyaltyRules.findFirst({
                where: (lr, { eq }) => eq(lr.tier, tier),
            });

            if (loyaltyRule) {
                const pointsEarned = Math.floor(total / 100 * (loyaltyRule.pointsPerPeso ?? 1));

                if (pointsEarned > 0) {
                    await addLoyaltyPointsAction(
                        data.customerId,
                        pointsEarned,
                        'purchase',
                        sale.id
                    );

                    // Actualizar venta con puntos ganados
                    await db
                        .update(sales)
                        .set({ pointsEarned })
                        .where(eq(sales.id, sale.id));
                }
            }

            // Actualizar métricas del cliente
            await db
                .update(customers)
                .set({
                    totalPurchases: sql`${customers.totalPurchases} + 1`,
                    totalSpent: sql`${customers.totalSpent} + ${total}`,
                    lastVisit: new Date(),
                    lastPurchase: new Date(),
                    updatedAt: new Date(),
                })
                .where(eq(customers.id, data.customerId));
        }
    }

    // Actualizar métricas del empleado
    await db
        .update(employees)
        .set({
            salesCount: sql`${employees.salesCount} + 1`,
            totalSales: sql`${employees.totalSales} + ${total}`,
            updatedAt: new Date(),
        })
        .where(eq(employees.id, employee.id));

    revalidatePath('/pos');
    revalidatePath('/pos/sales');
    return sale;
}

// ==========================================
// PROVEEDORES & COMPRAS
// ==========================================

export async function createSupplierAction(data: typeof suppliers.$inferInsert) {
    const { userId } = await auth();
    if (!userId) throw new Error('No autorizado');

    const [supplier] = await db.insert(suppliers).values(data).returning();

    revalidatePath('/pos/suppliers');
    return supplier;
}

export async function createPurchaseOrderAction(data: {
    supplierId: number;
    branchId: number;
    items: Array<{
        productId: number;
        quantity: number;
        unitCost: number;
    }>;
    shipping?: number;
    discount?: number;
    notes?: string;
}) {
    const { userId } = await auth();
    if (!userId) throw new Error('No autorizado');

    const employee = await getEmployeeByClerkId(userId);
    if (!employee) throw new Error('Empleado no encontrado');

    // Calcular totales
    let subtotal = 0;
    for (const item of data.items) {
        subtotal += item.unitCost * item.quantity;
    }

    const tax = Math.round(subtotal * 0.16); // 16% IVA
    const total = subtotal + tax + (data.shipping || 0) - (data.discount || 0);

    // Generar número de orden
    const orderNumber = `PO-${new Date().getFullYear()}-${Date.now()}`;

    // Crear orden
    const [order] = await db.insert(purchaseOrders).values({
        orderNumber,
        supplierId: data.supplierId,
        branchId: data.branchId,
        employeeId: employee.id,
        subtotal,
        tax,
        shipping: data.shipping || 0,
        discount: data.discount || 0,
        total,
        status: 'draft',
        orderDate: new Date(),
        notes: data.notes,
    }).returning();

    // Crear items
    for (const item of data.items) {
        await db.insert(purchaseItems).values({
            purchaseOrderId: order.id,
            productId: item.productId,
            quantityOrdered: item.quantity,
            unitCost: item.unitCost,
            total: item.unitCost * item.quantity,
        });
    }

    revalidatePath('/pos/purchases');
    return order;
}

export async function receivePurchaseOrderAction(orderId: number) {
    const { userId } = await auth();
    if (!userId) throw new Error('No autorizado');

    // Obtener orden con items
    const order = await db.query.purchaseOrders.findFirst({
        where: eq(purchaseOrders.id, orderId),
        with: {
            items: true,
        },
    });

    if (!order) throw new Error('Orden no encontrada');

    // Actualizar inventario para cada item
    for (const item of order.items) {
        await recordInventoryMovementAction({
            productId: item.productId,
            branchId: order.branchId,
            type: 'purchase',
            quantity: item.quantityOrdered,
            unitCost: item.unitCost,
            referenceType: 'purchase_order',
            referenceId: order.id,
        });

        // Marcar item como recibido
        await db
            .update(purchaseItems)
            .set({
                quantityReceived: item.quantityOrdered,
            })
            .where(eq(purchaseItems.id, item.id));
    }

    // Actualizar estado de la orden
    await db
        .update(purchaseOrders)
        .set({
            status: 'received',
            receivedDate: new Date(),
            updatedAt: new Date(),
        })
        .where(eq(purchaseOrders.id, orderId));

    revalidatePath('/pos/purchases');
    return { success: true };
}
