const ccxt = require('ccxt');
require('dotenv').config();

async function debug() {
    const exchange = new ccxt.bybit({
        apiKey: process.env.MIRRORQ_BYBIT_API_KEY,
        secret: process.env.MIRRORQ_BYBIT_API_SECRET,
        enableRateLimit: true,
        options: { defaultType: 'swap' }
    });

    try {
        console.log("Checking Balance...");
        const bal = await exchange.fetchBalance({ accountType: 'UNIFIED' });
        console.log("Balance Keys:", Object.keys(bal.total).filter(k => bal.total[k] > 0));

        const categories = ['linear', 'inverse', 'spot'];
        for (const category of categories) {
            console.log(`\n--- CATEGORY: ${category} ---`);
            const params = { category };
            if (category === 'linear') params.settleCoin = 'USDT';
            if (category === 'inverse') params.settleCoin = 'BTC';

            try {
                const orders = await exchange.v5PrivateGetOrderRealtime(params);
                console.log(`${category} Orders:`, orders.result.list.length);
                if (orders.result.list.length > 0) console.log("Sample Order:", orders.result.list[0].symbol);
            } catch (e) {
                console.log(`${category} Orders Error:`, e.message);
            }

            try {
                const positions = await exchange.v5PrivateGetPositionList(params);
                const active = positions.result.list.filter(p => parseFloat(p.size) > 0);
                console.log(`${category} Active Positions:`, active.length);
            } catch (e) {
                console.log(`${category} Positions Error:`, e.message);
            }

            try {
                const history = await exchange.v5PrivateGetExecutionList({ category, limit: 10, ...(params.settleCoin ? { settleCoin: params.settleCoin } : {}) });
                console.log(`${category} History:`, history.result.list.length);
            } catch (e) {
                console.log(`${category} History Error:`, e.message);
            }
        }
    } catch (e) {
        console.error("GLOBAL ERROR:", e.message);
    }
}

debug();
