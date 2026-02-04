import { useState, useEffect, useRef } from 'react';

type KlineData = {
    interval: string;
    trend: 'bullish' | 'bearish' | 'neutral' | 'strong_bullish' | 'strong_bearish';
    price: number;
};

export function useBybitKlines(symbol: string) {
    const [analysis, setAnalysis] = useState<Record<string, KlineData>>({});
    const wsRef = useRef<WebSocket | null>(null);

    // Helper to map Bybit intervals to our Matrix timeframes
    const intervals = {
        '1': '1m',
        '5': '5m',
        '15': '15m',
        '60': '1h',
        '240': '4h',
        'D': '1d'
    };

    useEffect(() => {
        if (!symbol) return;

        const cleanSymbol = symbol.replace('/', '').toUpperCase();
        // Bybit V5 Public Linear WebSocket
        const url = `wss://stream.bybit.com/v5/public/linear`;

        wsRef.current = new WebSocket(url);

        wsRef.current.onopen = () => {
            const subscribeMsg = {
                op: 'subscribe',
                args: Object.keys(intervals).map(itv => `kline.${itv}.${cleanSymbol}`)
            };
            wsRef.current?.send(JSON.stringify(subscribeMsg));
        };

        wsRef.current.onmessage = (event) => {
            const msg = JSON.parse(event.data);
            if (msg.topic && msg.topic.startsWith('kline.')) {
                const parts = msg.topic.split('.');
                const itvKey = parts[1];
                const tf = (intervals as any)[itvKey];

                const kline = msg.data[0];
                const close = parseFloat(kline.close);
                const open = parseFloat(kline.open);

                let trend: any = 'neutral';
                if (close > open) trend = 'bullish';
                if (close < open) trend = 'bearish';

                setAnalysis(prev => ({
                    ...prev,
                    [tf]: {
                        interval: tf,
                        trend,
                        price: close
                    }
                }));
            }
        };

        return () => {
            if (wsRef.current) {
                wsRef.current.close();
            }
        };
    }, [symbol]);

    return analysis;
}
