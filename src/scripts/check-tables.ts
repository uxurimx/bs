import { db } from '../db';
import { sql } from 'drizzle-orm';

async function main() {
    try {
        const result = await db.execute(sql`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_name = 'trading_accounts';
    `);

        console.log('Tables found:', result.rows);
        if (result.rows.length > 0) {
            console.log('✅ Success: trading_accounts table exists.');
        } else {
            console.log('❌ Error: trading_accounts table MISSING.');
        }
        process.exit(0);
    } catch (err) {
        console.error('Check failed:', err);
        process.exit(1);
    }
}

main();
