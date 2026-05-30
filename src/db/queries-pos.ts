// src/db/queries-pos.ts
// Queries optimizadas para el sistema POS
import { db } from './index';
import {
    branches, employees, products, inventory, inventoryMovements,
    customers, sales, saleItems, suppliers, purchaseOrders,
    loyaltyTransactions, shifts
} from './schema-pos';
import { eq, and, gte, lte, desc, asc, sql, or, like } from 'drizzle-orm';
import { cache } from 'react';

// ==========================================
// SUCURSALES & EMPLEADOS
// ==========================================

export const getAllBranches = cache(async () => {
    return await db.query.branches.findMany({
        where: eq(branches.isActive, true),
        orderBy: [asc(branches.name)],
    });
});

export const getBranchById = cache(async (branchId: number) => {
    return await db.query.branches.findFirst({
        where: eq(branches.id, branchId),
        with: {
            employees: {
                where: eq(employees.isActive, true),
            },
        },
    });
});

export const getEmployeeByClerkId = cache(async (clerkUserId: string) => {
    return await db.query.employees.findFirst({
        where: eq(employees.clerkUserId, clerkUserId),
        with: {
            branch: true,
        },
    });
});

export async function getActiveShift(employeeId: number) {
    return await db.query.shifts.findFirst({
        where: and(
            eq(shifts.employeeId, employeeId),
            sql`${shifts.endTime} IS NULL`
        ),
        orderBy: [desc(shifts.startTime)],
    });
}

// ==========================================
// PRODUCTOS & INVENTARIO
// ==========================================

export async function searchProducts(query: string, branchId?: number) {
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

export async function getProductByBarcode(barcode: string) {
    return await db.query.products.findFirst({
        where: eq(products.barcode, barcode),
    });
}

export async function getInventoryByBranch(branchId: number) {
    return await db.query.inventory.findMany({
        where: eq(inventory.branchId, branchId),
        with: {
            product: true,
        },
        orderBy: [asc(inventory.quantity)],
    });
}

export async function getInventoryAlerts(branchId: number) {
    return await db.query.inventory.findMany({
        where: and(
            eq(inventory.branchId, branchId),
            eq(inventory.needsReorder, true)
        ),
        with: {
            product: true,
        },
        orderBy: [asc(inventory.quantity)],
    });
}

export async function getProductInventory(productId: number, branchId: number) {
    return await db.query.inventory.findFirst({
        where: and(
            eq(inventory.productId, productId),
            eq(inventory.branchId, branchId)
        ),
    });
}

// ==========================================
// CLIENTES
// ==========================================

export async function getCustomerByPhone(phone: string) {
    return await db.query.customers.findFirst({
        where: eq(customers.phone, phone),
    });
}

export async function getCustomerWithHistory(customerId: number, limit: number = 10) {
    return await db.query.customers.findFirst({
        where: eq(customers.id, customerId),
        with: {
            sales: {
                limit,
                orderBy: [desc(sales.createdAt)],
                with: {
                    items: {
                        with: {
                            product: true,
                        },
                    },
                },
            },
            loyaltyTransactions: {
                limit: 20,
                orderBy: [desc(loyaltyTransactions.createdAt)],
            },
        },
    });
}

export async function getTopCustomers(branchId: number, limit: number = 10) {
    return await db
        .select({
            customer: customers,
            totalSales: sql<number>`count(${sales.id})`,
            totalSpent: sql<number>`sum(${sales.total})`,
        })
        .from(customers)
        .innerJoin(sales, eq(sales.customerId, customers.id))
        .where(eq(sales.branchId, branchId))
        .groupBy(customers.id)
        .orderBy(desc(sql`sum(${sales.total})`))
        .limit(limit);
}

// ==========================================
// VENTAS
// ==========================================

export async function getTodaySales(branchId: number) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return await db.query.sales.findMany({
        where: and(
            eq(sales.branchId, branchId),
            gte(sales.createdAt, today),
            eq(sales.status, 'completed')
        ),
        with: {
            items: {
                with: {
                    product: true,
                },
            },
            customer: true,
            employee: true,
        },
        orderBy: [desc(sales.createdAt)],
    });
}

export async function getSalesByDateRange(
    branchId: number,
    startDate: Date,
    endDate: Date
) {
    return await db.query.sales.findMany({
        where: and(
            eq(sales.branchId, branchId),
            gte(sales.createdAt, startDate),
            lte(sales.createdAt, endDate),
            eq(sales.status, 'completed')
        ),
        with: {
            items: true,
            customer: true,
        },
        orderBy: [desc(sales.createdAt)],
    });
}

export async function getSaleById(saleId: number) {
    return await db.query.sales.findFirst({
        where: eq(sales.id, saleId),
        with: {
            items: {
                with: {
                    product: true,
                },
            },
            customer: true,
            employee: true,
            branch: true,
        },
    });
}

export async function getTopProducts(branchId: number, days: number = 30) {
    const since = new Date();
    since.setDate(since.getDate() - days);

    return await db
        .select({
            productId: saleItems.productId,
            productName: products.name,
            productType: products.type,
            totalQuantity: sql<number>`sum(${saleItems.quantity})`,
            totalRevenue: sql<number>`sum(${saleItems.total})`,
        })
        .from(saleItems)
        .innerJoin(sales, eq(saleItems.saleId, sales.id))
        .innerJoin(products, eq(saleItems.productId, products.id))
        .where(
            and(
                eq(sales.branchId, branchId),
                gte(sales.createdAt, since),
                eq(sales.status, 'completed')
            )
        )
        .groupBy(saleItems.productId, products.name, products.type)
        .orderBy(desc(sql`sum(${saleItems.quantity})`))
        .limit(10);
}

// ==========================================
// REPORTES & ANALYTICS
// ==========================================

export async function getDailySalesReport(branchId: number, date: Date) {
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    const salesData = await db
        .select({
            totalSales: sql<number>`count(*)`,
            totalRevenue: sql<number>`sum(${sales.total})`,
            totalDiscount: sql<number>`sum(${sales.discount})`,
            totalTax: sql<number>`sum(${sales.tax})`,
            avgTicket: sql<number>`avg(${sales.total})`,
            cashSales: sql<number>`sum(case when ${sales.paymentMethod} = 'cash' then ${sales.total} else 0 end)`,
            cardSales: sql<number>`sum(case when ${sales.paymentMethod} = 'card' then ${sales.total} else 0 end)`,
        })
        .from(sales)
        .where(
            and(
                eq(sales.branchId, branchId),
                gte(sales.createdAt, startOfDay),
                lte(sales.createdAt, endOfDay),
                eq(sales.status, 'completed')
            )
        );

    return salesData[0];
}

export async function getSalesComparison(branchId: number) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const lastWeek = new Date(today);
    lastWeek.setDate(lastWeek.getDate() - 7);

    const [todayData, yesterdayData, lastWeekData] = await Promise.all([
        getDailySalesReport(branchId, today),
        getDailySalesReport(branchId, yesterday),
        getDailySalesReport(branchId, lastWeek),
    ]);

    return {
        today: todayData,
        yesterday: yesterdayData,
        lastWeek: lastWeekData,
    };
}

// ==========================================
// PROVEEDORES
// ==========================================

export async function getAllSuppliers() {
    return await db.query.suppliers.findMany({
        where: eq(suppliers.isActive, true),
        orderBy: [asc(suppliers.name)],
    });
}

export async function getSupplierById(supplierId: number) {
    return await db.query.suppliers.findFirst({
        where: eq(suppliers.id, supplierId),
        with: {
            products: {
                where: eq(products.isActive, true),
            },
            purchaseOrders: {
                limit: 10,
                orderBy: [desc(purchaseOrders.createdAt)],
            },
        },
    });
}

// ==========================================
// SINCRONIZACIÓN
// ==========================================

export async function getUnsyncedSales(branchId: number) {
    return await db.query.sales.findMany({
        where: and(
            eq(sales.branchId, branchId),
            eq(sales.synced, false)
        ),
        with: {
            items: true,
        },
        orderBy: [asc(sales.createdAt)],
    });
}

export async function getUnsyncedMovements(branchId: number) {
    return await db.query.inventoryMovements.findMany({
        where: and(
            eq(inventoryMovements.branchId, branchId),
            eq(inventoryMovements.synced, false)
        ),
        orderBy: [asc(inventoryMovements.createdAt)],
    });
}

export async function markSalesAsSynced(saleIds: number[]) {
    return await db
        .update(sales)
        .set({
            synced: true,
            syncedAt: new Date()
        })
        .where(sql`${sales.id} = ANY(${saleIds})`);
}

export async function markMovementsAsSynced(movementIds: number[]) {
    return await db
        .update(inventoryMovements)
        .set({
            synced: true,
            syncedAt: new Date()
        })
        .where(sql`${inventoryMovements.id} = ANY(${movementIds})`);
}
