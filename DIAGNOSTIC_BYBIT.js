const ccxt = require('ccxt');
const fs = require('fs');
require('dotenv').config();

// MAPPING FROM .env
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

    console.log("Starting Diagnostic for Bybit V5...");

    try {
        console.log("1. Testing Account Info...");
        const info = await exchange.v5PrivateGetAccountInfo();
        report.results.push({ step: "Account Info", success: true, data: info.result });
    } catch (e) {
        report.results.push({ step: "Account Info", success: false, error: e.message });
    }

    try {
        console.log("2. Testing Open Orders (Linear)...");
        const orders = await exchange.v5PrivateGetOrderRealtime({ category: 'linear', settleCoin: 'USDT' });
        report.results.push({ step: "Orders Linear", success: true, count: orders.result.list.length });
    } catch (e) {
        report.results.push({ step: "Orders Linear", success: false, error: e.message });
    }

    try {
        console.log("3. Testing Positions (Linear)...");
        const pos = await exchange.v5PrivateGetPositionList({ category: 'linear', settleCoin: 'USDT' });
        report.results.push({ step: "Positions Linear", success: true, count: pos.result.list.length });
    } catch (e) {
        report.results.push({ step: "Positions Linear", success: false, error: e.message });
    }

    fs.writeFileSync('DIAGNOSTIC_RESULT.json', JSON.stringify(report, null, 2));
    console.log("Diagnostic complete. Results in DIAGNOSTIC_RESULT.json");
}

diagnostic();
