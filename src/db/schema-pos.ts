// src/db/schema-pos.ts
// Schema completo para Sistema POS Cafetería-Librería
import { pgTable, serial, text, timestamp, boolean, json, integer, date, pgEnum, unique, index } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// ==========================================
// ENUMS
// ==========================================

export const productTypeEnum = pgEnum('product_type', [
    'book', 'coffee', 'food', 'supply', 'other'
]);

export const roleEnum = pgEnum('employee_role', [
    'admin', 'manager', 'cashier', 'barista', 'warehouse'
]);

export const saleStatusEnum = pgEnum('sale_status', [
    'completed', 'cancelled', 'refunded', 'pending'
]);

export const paymentMethodEnum = pgEnum('payment_method', [
    'cash', 'card', 'transfer', 'points', 'mixed'
]);

export const movementTypeEnum = pgEnum('movement_type', [
    'sale', 'purchase', 'transfer', 'adjustment', 'return', 'waste'
]);

export const loyaltyTierEnum = pgEnum('loyalty_tier', [
    'bronze', 'silver', 'gold', 'platinum'
]);

export const purchaseStatusEnum = pgEnum('purchase_status', [
    'draft', 'sent', 'received', 'cancelled'
]);

// ==========================================
// SUCURSALES & EMPLEADOS
// ==========================================

export const branches = pgTable('branches', {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    code: text('code').notNull().unique(), // 'CTR', 'NOR', 'SUR'

    // Ubicación
    address: text('address'),
    city: text('city'),
    state: text('state'),
    zipCode: text('zip_code'),
    phone: text('phone'),
    email: text('email'),

    // Gerencia
    managerId: text('manager_id'), // Clerk user ID

    // Configuración
    timezone: text('timezone').default('America/Mexico_City'),
    currency: text('currency').default('MXN'),

    // Dispositivos POS registrados
    posDevices: json('pos_devices').$type<{
        deviceId: string;
        deviceName: string;
        lastSeen: string;
    }[]>().default([]),

    // Flags
    isMain: boolean('is_main').default(false),
    isActive: boolean('is_active').default(true),

    // Sincronización
    lastSync: timestamp('last_sync'),
    syncStatus: text('sync_status').default('synced'), // 'synced' | 'pending' | 'error'
    offlineMode: boolean('offline_mode').default(false),

    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
});

export const employees = pgTable('employees', {
    id: serial('id').primaryKey(),
    clerkUserId: text('clerk_user_id').notNull().unique(),

    // Info Personal
    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    email: text('email').notNull(),
    phone: text('phone'),

    // Asignación
    branchId: integer('branch_id').references(() => branches.id),
    role: roleEnum('role').notNull(),

    // Permisos granulares
    permissions: json('permissions').$type<{
        canRefund: boolean;
        canDiscount: boolean;
        canEditPrices: boolean;
        canManageInventory: boolean;
        canViewReports: boolean;
        maxDiscountPercent: number;
    }>().default({
        canRefund: false,
        canDiscount: false,
        canEditPrices: false,
        canManageInventory: false,
        canViewReports: false,
        maxDiscountPercent: 0,
    }),

    // Métricas
    salesCount: integer('sales_count').default(0),
    totalSales: integer('total_sales').default(0), // en centavos
    avgTicket: integer('avg_ticket').default(0),

    // Status
    isActive: boolean('is_active').default(true),
    hireDate: date('hire_date'),

    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
});

export const shifts = pgTable('shifts', {
    id: serial('id').primaryKey(),
    employeeId: integer('employee_id').references(() => employees.id).notNull(),
    branchId: integer('branch_id').references(() => branches.id).notNull(),

    // Tiempos
    startTime: timestamp('start_time').notNull(),
    endTime: timestamp('end_time'),

    // Efectivo
    openingCash: integer('opening_cash').notNull(), // centavos
    closingCash: integer('closing_cash'),
    expectedCash: integer('expected_cash'),
    difference: integer('difference'), // closing - expected

    // Métricas del turno
    salesCount: integer('sales_count').default(0),
    totalSales: integer('total_sales').default(0),
    cashSales: integer('cash_sales').default(0),
    cardSales: integer('card_sales').default(0),

    // Notas
    openingNotes: text('opening_notes'),
    closingNotes: text('closing_notes'),

    createdAt: timestamp('created_at').defaultNow(),
});

// ==========================================
// PROVEEDORES
// ==========================================

export const suppliers = pgTable('suppliers', {
    id: serial('id').primaryKey(),

    // Info Básica
    name: text('name').notNull(),
    companyName: text('company_name'),
    taxId: text('tax_id'), // RFC

    // Contacto
    contactPerson: text('contact_person'),
    phone: text('phone'),
    email: text('email'),
    website: text('website'),

    // Dirección
    address: text('address'),
    city: text('city'),
    state: text('state'),
    zipCode: text('zip_code'),
    country: text('country').default('MX'),

    // Términos Comerciales
    paymentTerms: text('payment_terms'), // "30 días", "Contado"
    deliveryDays: integer('delivery_days').default(7),
    minOrderAmount: integer('min_order_amount').default(0),
    discountRate: integer('discount_rate').default(0), // porcentaje * 100

    // Productos que surte
    productCategories: json('product_categories').$type<string[]>().default([]),

    // Evaluación
    rating: integer('rating').default(5), // 1-5 estrellas
    notes: text('notes'),

    // Status
    isActive: boolean('is_active').default(true),

    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
});

// ==========================================
// PRODUCTOS & CATALOGACIÓN
// ==========================================

export const products = pgTable('products', {
    id: serial('id').primaryKey(),

    // Identificadores
    sku: text('sku').notNull().unique(),
    barcode: text('barcode').unique(),
    type: productTypeEnum('type').notNull(),

    // Info Básica
    name: text('name').notNull(),
    description: text('description'),
    images: json('images').$type<string[]>().default([]),

    // Específico para LIBROS
    isbn: text('isbn'),
    author: text('author'),
    publisher: text('publisher'),
    publishYear: integer('publish_year'),
    genre: text('genre'),
    pages: integer('pages'),
    language: text('language').default('es'),

    // Específico para CAFÉ/COMIDA
    recipeId: integer('recipe_id'),
    ingredients: json('ingredients').$type<{
        productId: number;
        quantity: number;
        unit: string;
    }[]>(),
    preparationTime: integer('preparation_time'), // minutos
    calories: integer('calories'),
    allergens: json('allergens').$type<string[]>(),

    // Pricing (en centavos)
    costPrice: integer('cost_price').notNull(),
    salePrice: integer('sale_price').notNull(),
    compareAtPrice: integer('compare_at_price'),
    margin: integer('margin'), // porcentaje * 100

    // Impuestos
    taxRate: integer('tax_rate').default(1600), // 16% = 1600
    taxIncluded: boolean('tax_included').default(true),

    // Inventario
    trackInventory: boolean('track_inventory').default(true),
    allowNegative: boolean('allow_negative').default(false),

    // Proveedor
    supplierId: integer('supplier_id').references(() => suppliers.id),

    // IA Metadata
    aiCataloged: boolean('ai_cataloged').default(false),
    aiConfidence: integer('ai_confidence'), // 0-100
    aiSource: text('ai_source'), // 'google_books' | 'openlibrary' | 'gemini'
    lastAiUpdate: timestamp('last_ai_update'),

    // Flags
    isActive: boolean('is_active').default(true),
    isFeatured: boolean('is_featured').default(false),

    // SEO & Tags
    tags: json('tags').$type<string[]>().default([]),
    searchKeywords: text('search_keywords'),

    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
}, (table) => ({
    barcodeIdx: index('products_barcode_idx').on(table.barcode),
    skuIdx: index('products_sku_idx').on(table.sku),
    typeIdx: index('products_type_idx').on(table.type),
}));

export const inventory = pgTable('inventory', {
    id: serial('id').primaryKey(),
    productId: integer('product_id').references(() => products.id).notNull(),
    branchId: integer('branch_id').references(() => branches.id).notNull(),

    // Cantidades
    quantity: integer('quantity').notNull().default(0),
    reservedQuantity: integer('reserved_quantity').default(0),
    availableQuantity: integer('available_quantity').default(0),

    // Reorden
    minStock: integer('min_stock').default(5),
    maxStock: integer('max_stock').default(100),
    reorderPoint: integer('reorder_point').default(10),
    reorderQuantity: integer('reorder_quantity').default(20),

    // Ubicación física
    location: text('location'),

    // Conteo
    lastCountDate: timestamp('last_count_date'),
    lastCountBy: integer('last_count_by'),

    // Alertas
    needsReorder: boolean('needs_reorder').default(false),

    updatedAt: timestamp('updated_at').defaultNow(),
}, (table) => ({
    uniqueProductBranch: unique().on(table.productId, table.branchId),
    productBranchIdx: index('inventory_product_branch_idx').on(table.productId, table.branchId),
    reorderIdx: index('inventory_reorder_idx').on(table.needsReorder),
}));

export const inventoryMovements = pgTable('inventory_movements', {
    id: serial('id').primaryKey(),

    productId: integer('product_id').references(() => products.id).notNull(),
    branchId: integer('branch_id').references(() => branches.id).notNull(),

    type: movementTypeEnum('type').notNull(),

    // Cantidades
    quantity: integer('quantity').notNull(),

    // Para transferencias
    fromBranchId: integer('from_branch_id').references(() => branches.id),
    toBranchId: integer('to_branch_id').references(() => branches.id),

    // Costos
    unitCost: integer('unit_cost'),
    totalCost: integer('total_cost'),

    // Referencias
    referenceType: text('reference_type'),
    referenceId: integer('reference_id'),

    // Auditoría
    employeeId: integer('employee_id').references(() => employees.id),
    notes: text('notes'),

    // Sincronización
    synced: boolean('synced').default(false),
    syncedAt: timestamp('synced_at'),

    createdAt: timestamp('created_at').defaultNow(),
}, (table) => ({
    syncedIdx: index('movements_synced_idx').on(table.synced),
}));

// ==========================================
// CLIENTES & FIDELIZACIÓN
// ==========================================

export const customers = pgTable('customers', {
    id: serial('id').primaryKey(),

    // Identificación
    phone: text('phone').notNull().unique(),
    email: text('email'),

    // Info Personal
    firstName: text('first_name'),
    lastName: text('last_name'),
    birthday: date('birthday'),

    // Fidelización
    points: integer('points').default(0),
    tier: loyaltyTierEnum('tier').default('bronze'),

    // Métricas
    totalPurchases: integer('total_purchases').default(0),
    totalSpent: integer('total_spent').default(0),
    avgTicket: integer('avg_ticket').default(0),
    visitFrequency: integer('visit_frequency').default(0),

    // Preferencias
    favoriteProducts: json('favorite_products').$type<number[]>().default([]),
    preferredBranchId: integer('preferred_branch_id').references(() => branches.id),
    preferredPaymentMethod: paymentMethodEnum('preferred_payment_method'),

    // Última actividad
    lastVisit: timestamp('last_visit'),
    lastPurchase: timestamp('last_purchase'),

    // Marketing
    acceptsMarketing: boolean('accepts_marketing').default(false),
    acceptsNotifications: boolean('accepts_notifications').default(false),
    tags: json('tags').$type<string[]>().default([]),

    // Notas
    notes: text('notes'),

    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
}, (table) => ({
    phoneIdx: index('customers_phone_idx').on(table.phone),
}));

export const loyaltyTransactions = pgTable('loyalty_transactions', {
    id: serial('id').primaryKey(),
    customerId: integer('customer_id').references(() => customers.id).notNull(),

    // Puntos
    pointsChange: integer('points_change').notNull(),
    balanceAfter: integer('balance_after').notNull(),

    // Razón
    reason: text('reason').notNull(),
    description: text('description'),

    // Referencias
    saleId: integer('sale_id'),
    employeeId: integer('employee_id').references(() => employees.id),

    createdAt: timestamp('created_at').defaultNow(),
});

export const loyaltyRules = pgTable('loyalty_rules', {
    id: serial('id').primaryKey(),
    tier: loyaltyTierEnum('tier').notNull().unique(),

    // Puntos
    pointsPerPeso: integer('points_per_peso').notNull(),
    minPurchaseForPoints: integer('min_purchase_for_points').default(0),

    // Bonos
    birthdayBonus: integer('birthday_bonus').default(0),
    referralBonus: integer('referral_bonus').default(0),

    // Beneficios
    benefits: json('benefits').$type<{
        discountPercent?: number;
        freeShipping?: boolean;
        earlyAccess?: boolean;
        specialEvents?: boolean;
    }>(),

    // Requisitos
    minTotalSpent: integer('min_total_spent').default(0),
    minPurchases: integer('min_purchases').default(0),

    isActive: boolean('is_active').default(true),
    createdAt: timestamp('created_at').defaultNow(),
});

// ==========================================
// VENTAS & POS
// ==========================================

export const sales = pgTable('sales', {
    id: serial('id').primaryKey(),
    ticketNumber: text('ticket_number').notNull().unique(),

    // Relaciones
    branchId: integer('branch_id').references(() => branches.id).notNull(),
    employeeId: integer('employee_id').references(() => employees.id).notNull(),
    customerId: integer('customer_id').references(() => customers.id),
    shiftId: integer('shift_id').references(() => shifts.id),

    // Totales (en centavos)
    subtotal: integer('subtotal').notNull(),
    tax: integer('tax').notNull(),
    discount: integer('discount').default(0),
    tip: integer('tip').default(0),
    total: integer('total').notNull(),

    // Descuentos
    discountReason: text('discount_reason'),
    discountPercent: integer('discount_percent'),
    couponCode: text('coupon_code'),

    // Pago
    paymentMethod: paymentMethodEnum('payment_method').notNull(),
    paymentDetails: json('payment_details').$type<{
        cardLast4?: string;
        cardBrand?: string;
        transactionId?: string;
        cashReceived?: number;
        cashChange?: number;
        pointsUsed?: number;
    }>(),

    // Puntos de fidelización
    pointsEarned: integer('points_earned').default(0),
    pointsRedeemed: integer('points_redeemed').default(0),

    // Status
    status: saleStatusEnum('status').default('completed'),

    // Notas
    notes: text('notes'),

    // Sincronización
    synced: boolean('synced').default(false),
    syncedAt: timestamp('synced_at'),

    // Timestamps
    createdAt: timestamp('created_at').defaultNow(),
    completedAt: timestamp('completed_at'),
    cancelledAt: timestamp('cancelled_at'),
    refundedAt: timestamp('refunded_at'),
}, (table) => ({
    branchDateIdx: index('sales_branch_date_idx').on(table.branchId, table.createdAt),
    customerIdx: index('sales_customer_idx').on(table.customerId),
    syncedIdx: index('sales_synced_idx').on(table.synced),
}));

export const saleItems = pgTable('sale_items', {
    id: serial('id').primaryKey(),
    saleId: integer('sale_id').references(() => sales.id, { onDelete: 'cascade' }).notNull(),
    productId: integer('product_id').references(() => products.id).notNull(),

    // Cantidades
    quantity: integer('quantity').notNull(),

    // Precios
    unitPrice: integer('unit_price').notNull(),
    unitCost: integer('unit_cost'),
    discount: integer('discount').default(0),
    tax: integer('tax').notNull(),
    total: integer('total').notNull(),

    // Snapshot
    productSnapshot: json('product_snapshot').$type<{
        name: string;
        sku: string;
        type: string;
    }>(),

    // Notas
    notes: text('notes'),

    createdAt: timestamp('created_at').defaultNow(),
});

export const cartSessions = pgTable('cart_sessions', {
    id: serial('id').primaryKey(),
    employeeId: integer('employee_id').references(() => employees.id).notNull(),
    branchId: integer('branch_id').references(() => branches.id).notNull(),

    // Items
    items: json('items').$type<{
        productId: number;
        quantity: number;
        notes?: string;
    }[]>().default([]),

    // Cliente
    customerId: integer('customer_id').references(() => customers.id),

    // Expiración
    createdAt: timestamp('created_at').defaultNow(),
    expiresAt: timestamp('expires_at').notNull(),
});

// ==========================================
// COMPRAS
// ==========================================

export const purchaseOrders = pgTable('purchase_orders', {
    id: serial('id').primaryKey(),
    orderNumber: text('order_number').notNull().unique(),

    supplierId: integer('supplier_id').references(() => suppliers.id).notNull(),
    branchId: integer('branch_id').references(() => branches.id).notNull(),
    employeeId: integer('employee_id').references(() => employees.id).notNull(),

    // Totales
    subtotal: integer('subtotal').notNull(),
    tax: integer('tax').notNull(),
    shipping: integer('shipping').default(0),
    discount: integer('discount').default(0),
    total: integer('total').notNull(),

    // Status
    status: purchaseStatusEnum('status').default('draft'),

    // Fechas
    orderDate: timestamp('order_date').notNull(),
    expectedDate: timestamp('expected_date'),
    receivedDate: timestamp('received_date'),

    // IA
    invoiceScanUrl: text('invoice_scan_url'),
    aiProcessed: boolean('ai_processed').default(false),
    aiConfidence: integer('ai_confidence'),

    // Notas
    notes: text('notes'),

    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
});

export const purchaseItems = pgTable('purchase_items', {
    id: serial('id').primaryKey(),
    purchaseOrderId: integer('purchase_order_id').references(() => purchaseOrders.id, { onDelete: 'cascade' }).notNull(),
    productId: integer('product_id').references(() => products.id).notNull(),

    // Cantidades
    quantityOrdered: integer('quantity_ordered').notNull(),
    quantityReceived: integer('quantity_received').default(0),

    // Precios
    unitCost: integer('unit_cost').notNull(),
    total: integer('total').notNull(),

    createdAt: timestamp('created_at').defaultNow(),
});

// ==========================================
// RELACIONES
// ==========================================

export const branchesRelations = relations(branches, ({ many }) => ({
    employees: many(employees),
    inventory: many(inventory),
    sales: many(sales),
    shifts: many(shifts),
}));

export const employeesRelations = relations(employees, ({ one, many }) => ({
    branch: one(branches, {
        fields: [employees.branchId],
        references: [branches.id],
    }),
    sales: many(sales),
    shifts: many(shifts),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
    supplier: one(suppliers, {
        fields: [products.supplierId],
        references: [suppliers.id],
    }),
    inventory: many(inventory),
    saleItems: many(saleItems),
}));

export const inventoryRelations = relations(inventory, ({ one }) => ({
    product: one(products, {
        fields: [inventory.productId],
        references: [products.id],
    }),
    branch: one(branches, {
        fields: [inventory.branchId],
        references: [branches.id],
    }),
}));

export const customersRelations = relations(customers, ({ many }) => ({
    sales: many(sales),
    loyaltyTransactions: many(loyaltyTransactions),
}));

export const salesRelations = relations(sales, ({ one, many }) => ({
    branch: one(branches, {
        fields: [sales.branchId],
        references: [branches.id],
    }),
    employee: one(employees, {
        fields: [sales.employeeId],
        references: [employees.id],
    }),
    customer: one(customers, {
        fields: [sales.customerId],
        references: [customers.id],
    }),
    items: many(saleItems),
}));

export const saleItemsRelations = relations(saleItems, ({ one }) => ({
    sale: one(sales, {
        fields: [saleItems.saleId],
        references: [sales.id],
    }),
    product: one(products, {
        fields: [saleItems.productId],
        references: [products.id],
    }),
}));

export const suppliersRelations = relations(suppliers, ({ many }) => ({
    products: many(products),
    purchaseOrders: many(purchaseOrders),
}));

export const purchaseOrdersRelations = relations(purchaseOrders, ({ one, many }) => ({
    supplier: one(suppliers, {
        fields: [purchaseOrders.supplierId],
        references: [suppliers.id],
    }),
    branch: one(branches, {
        fields: [purchaseOrders.branchId],
        references: [branches.id],
    }),
    items: many(purchaseItems),
}));
