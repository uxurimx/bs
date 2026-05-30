// src/db/init-employee.ts
// Script para crear empleado para el usuario actual
import { db } from './index';
import { employees, branches } from './schema';

async function initEmployee() {
    console.log('👤 Initializing employee...');

    // Obtener el ID del usuario desde .env
    const userId = process.env.NEXT_PUBLIC_SUPER_ADMIN_ID;

    if (!userId) {
        console.error('❌ NEXT_PUBLIC_SUPER_ADMIN_ID not found in .env');
        process.exit(1);
    }

    // Obtener la primera sucursal (Centro)
    const branch = await db.query.branches.findFirst({
        where: (branches, { eq }) => eq(branches.code, 'CTR'),
    });

    if (!branch) {
        console.error('❌ No branches found. Run db_seed_pos first!');
        process.exit(1);
    }

    // Verificar si ya existe
    const existing = await db.query.employees.findFirst({
        where: (employees, { eq }) => eq(employees.clerkUserId, userId),
    });

    if (existing) {
        console.log('✅ Employee already exists:', existing.firstName, existing.lastName);
        process.exit(0);
    }

    // Crear empleado admin
    const [employee] = await db.insert(employees).values({
        clerkUserId: userId,
        firstName: 'Admin',
        lastName: 'Principal',
        email: 'admin@kairos.com',
        branchId: branch.id,
        role: 'admin',
        permissions: {
            canRefund: true,
            canDiscount: true,
            canEditPrices: true,
            canManageInventory: true,
            canViewReports: true,
            maxDiscountPercent: 100,
        },
        isActive: true,
        hireDate: new Date().toISOString().split('T')[0],
    }).returning();

    console.log('✅ Employee created:', employee.firstName, employee.lastName);
    console.log('📍 Branch:', branch.name);
    console.log('👑 Role: admin');
}

initEmployee()
    .then(() => {
        console.log('✅ Initialization completed');
        process.exit(0);
    })
    .catch((error) => {
        console.error('❌ Initialization failed:', error);
        process.exit(1);
    });
