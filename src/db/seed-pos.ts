// src/db/seed-pos.ts
// Seed inicial para el sistema POS
import { db } from './index';
import { branches, loyaltyRules, suppliers } from './schema';

async function seedPOS() {
    console.log('🌱 Seeding POS data...');

    // 1. Crear sucursales
    console.log('📍 Creating branches...');
    const branchesData = await db.insert(branches).values([
        {
            name: 'Sucursal Centro',
            code: 'CTR',
            address: 'Av. Principal 123',
            city: 'Ciudad de México',
            state: 'CDMX',
            phone: '5555-1234',
            isMain: true,
            isActive: true,
        },
        {
            name: 'Sucursal Norte',
            code: 'NOR',
            address: 'Calle Norte 456',
            city: 'Ciudad de México',
            state: 'CDMX',
            phone: '5555-5678',
            isMain: false,
            isActive: true,
        },
        {
            name: 'Sucursal Sur',
            code: 'SUR',
            address: 'Av. Sur 789',
            city: 'Ciudad de México',
            state: 'CDMX',
            phone: '5555-9012',
            isMain: false,
            isActive: true,
        },
    ]).returning();

    console.log(`✅ Created ${branchesData.length} branches`);

    // 2. Crear reglas de fidelización
    console.log('🎁 Creating loyalty rules...');
    await db.insert(loyaltyRules).values([
        {
            tier: 'bronze',
            pointsPerPeso: 1, // 1 punto por cada peso
            minPurchaseForPoints: 0,
            birthdayBonus: 50,
            referralBonus: 100,
            benefits: {
                discountPercent: 0,
            },
            minTotalSpent: 0,
            minPurchases: 0,
        },
        {
            tier: 'silver',
            pointsPerPeso: 2, // 2 puntos por cada peso
            minPurchaseForPoints: 0,
            birthdayBonus: 100,
            referralBonus: 150,
            benefits: {
                discountPercent: 5,
            },
            minTotalSpent: 500000, // $5,000 MXN en centavos
            minPurchases: 10,
        },
        {
            tier: 'gold',
            pointsPerPeso: 3,
            minPurchaseForPoints: 0,
            birthdayBonus: 200,
            referralBonus: 250,
            benefits: {
                discountPercent: 10,
                earlyAccess: true,
            },
            minTotalSpent: 1500000, // $15,000 MXN
            minPurchases: 30,
        },
        {
            tier: 'platinum',
            pointsPerPeso: 5,
            minPurchaseForPoints: 0,
            birthdayBonus: 500,
            referralBonus: 500,
            benefits: {
                discountPercent: 15,
                earlyAccess: true,
                specialEvents: true,
            },
            minTotalSpent: 5000000, // $50,000 MXN
            minPurchases: 100,
        },
    ]);

    console.log('✅ Created loyalty tiers');

    // 3. Crear proveedores de ejemplo
    console.log('🏢 Creating suppliers...');
    await db.insert(suppliers).values([
        {
            name: 'Distribuidora de Libros SA',
            companyName: 'Distribuidora de Libros SA de CV',
            taxId: 'DLI123456ABC',
            contactPerson: 'Juan Pérez',
            phone: '5555-1111',
            email: 'ventas@distlibros.com',
            address: 'Calle Libros 100',
            city: 'Ciudad de México',
            state: 'CDMX',
            paymentTerms: '30 días',
            deliveryDays: 7,
            productCategories: ['book'],
            rating: 5,
        },
        {
            name: 'Café Premium Importaciones',
            companyName: 'Café Premium Importaciones SA',
            taxId: 'CPI789012DEF',
            contactPerson: 'María González',
            phone: '5555-2222',
            email: 'pedidos@cafepremium.com',
            address: 'Av. Café 200',
            city: 'Ciudad de México',
            state: 'CDMX',
            paymentTerms: 'Contado',
            deliveryDays: 3,
            productCategories: ['coffee', 'supply'],
            rating: 5,
        },
        {
            name: 'Alimentos y Bebidas del Centro',
            companyName: 'Alimentos y Bebidas del Centro SA',
            taxId: 'ABC345678GHI',
            contactPerson: 'Carlos Ramírez',
            phone: '5555-3333',
            email: 'ventas@alimentos.com',
            address: 'Calle Alimentos 300',
            city: 'Ciudad de México',
            state: 'CDMX',
            paymentTerms: '15 días',
            deliveryDays: 2,
            productCategories: ['food', 'supply'],
            rating: 4,
        },
    ]);

    console.log('✅ Created suppliers');

    console.log('🎉 POS seed completed!');
}

// Ejecutar seed
seedPOS()
    .then(() => {
        console.log('✅ Seed completed successfully');
        process.exit(0);
    })
    .catch((error) => {
        console.error('❌ Seed failed:', error);
        process.exit(1);
    });
