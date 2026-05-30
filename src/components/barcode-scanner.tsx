'use client';

import { useState, useRef, useEffect } from 'react';
import { Camera, X, CheckCircle2, AlertCircle } from 'lucide-react';

interface BarcodeScannerProps {
    onScan: (barcode: string) => void;
    onClose: () => void;
}

export function BarcodeScanner({ onScan, onClose }: BarcodeScannerProps) {
    const [isScanning, setIsScanning] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [lastScan, setLastScan] = useState<string | null>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const streamRef = useRef<MediaStream | null>(null);

    useEffect(() => {
        startCamera();
        return () => {
            stopCamera();
        };
    }, []);

    const startCamera = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'environment' }, // Cámara trasera en móviles
            });

            if (videoRef.current) {
                videoRef.current.srcObject = stream;
                streamRef.current = stream;
                setIsScanning(true);
            }
        } catch (err) {
            setError('No se pudo acceder a la cámara. Por favor verifica los permisos.');
            console.error('Camera error:', err);
        }
    };

    const stopCamera = () => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        }
        setIsScanning(false);
    };

    const handleManualInput = () => {
        const barcode = prompt('Ingresa el código de barras manualmente:');
        if (barcode) {
            handleScan(barcode);
        }
    };

    const handleScan = (barcode: string) => {
        setLastScan(barcode);
        onScan(barcode);

        // Feedback visual
        setTimeout(() => {
            setLastScan(null);
        }, 2000);
    };

    return (
        <div className="fixed inset-0 bg-black/90 z-50 flex flex-col">
            {/* Header */}
            <div className="bg-zinc-900 p-4 flex items-center justify-between">
                <h2 className="text-white font-semibold text-lg">Escanear Código de Barras</h2>
                <button
                    onClick={onClose}
                    className="text-white hover:text-gray-300 transition-colors"
                >
                    <X className="w-6 h-6" />
                </button>
            </div>

            {/* Camera View */}
            <div className="flex-1 relative flex items-center justify-center">
                {error ? (
                    <div className="text-center p-8">
                        <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
                        <p className="text-white mb-4">{error}</p>
                        <button
                            onClick={handleManualInput}
                            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                        >
                            Ingresar Manualmente
                        </button>
                    </div>
                ) : (
                    <>
                        <video
                            ref={videoRef}
                            autoPlay
                            playsInline
                            className="max-w-full max-h-full"
                        />

                        {/* Scan Frame */}
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <div className="w-64 h-40 border-4 border-blue-500 rounded-lg relative">
                                <div className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-white rounded-tl-lg"></div>
                                <div className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-white rounded-tr-lg"></div>
                                <div className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-white rounded-bl-lg"></div>
                                <div className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-white rounded-br-lg"></div>

                                {/* Scanning Line Animation */}
                                {isScanning && (
                                    <div className="absolute inset-x-0 h-1 bg-blue-500 animate-scan"></div>
                                )}
                            </div>
                        </div>

                        {/* Success Feedback */}
                        {lastScan && (
                            <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 bg-green-500 text-white px-6 py-4 rounded-lg flex items-center gap-3 shadow-xl">
                                <CheckCircle2 className="w-6 h-6" />
                                <div>
                                    <p className="font-semibold">¡Código detectado!</p>
                                    <p className="text-sm">{lastScan}</p>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>

            {/* Footer */}
            <div className="bg-zinc-900 p-4 space-y-3">
                <p className="text-white text-center text-sm">
                    Coloca el código de barras dentro del marco
                </p>
                <button
                    onClick={handleManualInput}
                    className="w-full px-6 py-3 bg-zinc-800 text-white rounded-lg hover:bg-zinc-700 transition-colors"
                >
                    Ingresar Código Manualmente
                </button>
            </div>

            <style jsx>{`
        @keyframes scan {
          0% { top: 0; }
          50% { top: 100%; }
          100% { top: 0; }
        }
        .animate-scan {
          animation: scan 2s linear infinite;
        }
      `}</style>
        </div>
    );
}

// Componente simplificado para input manual con botón de cámara
export function BarcodeInput({
    value,
    onChange,
    onScan
}: {
    value: string;
    onChange: (value: string) => void;
    onScan?: (barcode: string) => void;
}) {
    const [showScanner, setShowScanner] = useState(false);

    const handleScan = (barcode: string) => {
        onChange(barcode);
        onScan?.(barcode);
        setShowScanner(false);
    };

    return (
        <>
            <div className="relative">
                <input
                    type="text"
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    placeholder="Código de barras o ISBN"
                    className="w-full px-4 py-3 pr-12 border border-gray-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-900 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                <button
                    type="button"
                    onClick={() => setShowScanner(true)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-gray-500 hover:text-blue-600 transition-colors"
                    title="Escanear código de barras"
                >
                    <Camera className="w-5 h-5" />
                </button>
            </div>

            {showScanner && (
                <BarcodeScanner
                    onScan={handleScan}
                    onClose={() => setShowScanner(false)}
                />
            )}
        </>
    );
}
