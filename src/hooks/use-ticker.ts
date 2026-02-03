import { useState, useEffect, useRef } from 'react';

type TickerData = {
    last: number;
    percentChange: number;
    volume: number;
};

export function useTicker(symbol: string) {
    const [ticker, setTicker] = useState<TickerData | null>(null);
    const wsRef = useRef<WebSocket | null>(null);

    useEffect(() => {
        // Clean symbol for Binance (remove '/' and lowercase) e.g., BTC/USDT -> btcusdt
        const cleanSymbol = symbol.replace('/', '').toLowerCase();
        const url = `wss://stream.binance.com:9443/ws/${cleanSymbol}@ticker`;

        wsRef.current = new WebSocket(url);

        wsRef.current.onmessage = (event) => {
            const data = JSON.parse(event.data);
            // Binance Ticker Payload:
            // c: Last Price, P: Price change percent, v: Total Traded Volume
            setTicker({
                last: parseFloat(data.c),
                percentChange: parseFloat(data.P),
                volume: parseFloat(data.v),
            });
        };

        return () => {
            if (wsRef.current) {
                wsRef.current.close();
            }
        };
    }, [symbol]);

    return ticker;
}
