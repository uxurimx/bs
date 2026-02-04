const ccxt = require('ccxt');
const fs = require('fs');
require('dotenv').config();

const keys = {
    apiKey: "b0NOJAT5zX1M0fEliX",
    secret: "zUgSli0WYfAhQE6KdkUKR3zITD72OLcfTC37"
};

async function diagnostic() {
    const exchange = new ccxt.bybit({
        apiKey: keys.apiKey,
        secret: keys.secret,
        enableRateLimit: true,
        options: { defaultType: 'swap' }
    });

    const report = { timestamp: new Date().toISOString(), results: [] };

    try {
        console.log("Testing CCXT Standard Methods...");

        try {
            const orders = await exchange.fetchOpenOrders();
            report.results.push({ step: "ccxt.fetchOpenOrders", success: true, count: orders.length });
        } catch (e) {
            report.results.push({ step: "ccxt.fetchOpenOrders", success: false, error: e.message });
        }

        try {
            const positions = await exchange.fetchPositions();
            report.results.push({ step: "ccxt.fetchPositions", success: true, count: positions.length });
        } catch (e) {
            report.results.push({ step: "ccxt.fetchPositions", success: false, error: e.message });
        }

        try {
            const trades = await exchange.fetchMyTrades();
            report.results.push({ step: "ccxt.fetchMyTrades", success: true, count: trades.length });
        } catch (e) {
            report.results.push({ step: "ccxt.fetchMyTrades", success: false, error: e.message });
        }

    } catch (e) {
        report.results.push({ step: "GLOBAL", success: false, error: e.message });
    }

    fs.writeFileSync('DIAGNOSTIC_RESULT_STANDARD.json', JSON.stringify(report, null, 2));
    console.log("Done.");
}

diagnostic();
