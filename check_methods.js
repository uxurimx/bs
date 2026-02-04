const ccxt = require('ccxt');

async function test() {
    const exchange = new ccxt.bybit();
    const v5Methods = Object.keys(exchange).filter(k => k.toLowerCase().includes('v5') && k.toLowerCase().includes('order'));
    console.log("V5 Order Methods:", v5Methods);

    const realtimeMethods = Object.keys(exchange).filter(k => k.toLowerCase().includes('realtime'));
    console.log("Realtime Methods:", realtimeMethods);

    const posMethods = Object.keys(exchange).filter(k => k.toLowerCase().includes('v5') && k.toLowerCase().includes('position'));
    console.log("V5 Position Methods:", posMethods);
}

test();
