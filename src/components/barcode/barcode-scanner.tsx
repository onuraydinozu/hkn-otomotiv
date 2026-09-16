"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import { Camera, AlertCircle, SwitchCamera, Upload, CheckCircle2, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";

interface BarcodeScannerProps {
  onScan: (code: string) => void;
  fps?: number;
  qrbox?: number;
  lastScannedCode?: string | null;
}

export function BarcodeScanner({
  onScan,
  fps = 24,
  qrbox = 240,
  lastScannedCode,
}: BarcodeScannerProps) {
  const [isScanning, setIsScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<{ id: string; label: string }[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>("");
  const [lastRead, setLastRead] = useState<string | null>(null);
  const [readSuccessFlash, setReadSuccessFlash] = useState(false);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScannedTimeRef = useRef<number>(0);
  const lastScannedTextRef = useRef<string>("");
  const readerElementId = useRef(`hkn-reader-${Math.random().toString(36).slice(2, 8)}`).current;
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Ses geri bildirimi
  const playBeep = () => {
    try {
      const audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(1400, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.12);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.12);
    } catch {}
  };

  // Kameraları tespit et
  useEffect(() => {
    Html5Qrcode.getCameras()
      .then((devices) => {
        if (devices && devices.length > 0) {
          setCameras(devices);
          const backCam = devices.find(
            (d) => d.label.toLowerCase().includes("back") || d.label.toLowerCase().includes("arka") || d.label.toLowerCase().includes("environment")
          );
          setSelectedCameraId(backCam ? backCam.id : devices[0].id);
        }
      })
      .catch(() => {});
  }, []);

  // Debounce edilmiş güvenli okuma callback'i
  const handleDecodedText = useCallback((decodedText: string) => {
    const cleanText = decodedText.trim();
    if (!cleanText) return;

    const now = Date.now();
    // Aynı kod arka arkaya geliyorsa en az 1.5 saniye bekle; farklı kodsa en az 600ms bekle
    const minInterval = lastScannedTextRef.current === cleanText ? 1500 : 600;
    if (now - lastScannedTimeRef.current < minInterval) {
      return; // Titremeyi ve loop'u önle
    }

    lastScannedTimeRef.current = now;
    lastScannedTextRef.current = cleanText;

    setLastRead(cleanText);
    setReadSuccessFlash(true);
    setTimeout(() => setReadSuccessFlash(false), 900);

    playBeep();
    onScan(cleanText);
  }, [onScan]);

  const startScanner = async () => {
    setError(null);
    try {
      if (!scannerRef.current) {
        scannerRef.current = new Html5Qrcode(readerElementId, {
          formatsToSupport: [
            Html5QrcodeSupportedFormats.QR_CODE,
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.UPC_A,
          ],
          verbose: false,
        });
        
        // Gelişmiş tarama hızlandırmaları için
        try {
          if ('BarcodeDetector' in window) {
             console.log('Yerel BarcodeDetector devrede!');
          }
        } catch(e) {}
      }

      const cameraConfig = selectedCameraId ? { deviceId: selectedCameraId, advanced: [{ focusMode: "continuous" }] } : { facingMode: { exact: "environment" }, advanced: [{ focusMode: "continuous" }] };

      await scannerRef.current.start(
        cameraConfig,
        {
          fps,
          qrbox: function(viewfinderWidth, viewfinderHeight) {
              const width = Math.min(viewfinderWidth * 0.8, 350);
              const height = Math.min(viewfinderHeight * 0.4, 200);
              return { width, height }; // 1D barkodlar için dikdörtgen vizör
            },
        },
        handleDecodedText,
        () => {} // tarama arayüzü frame hatalarını sessize al
      );

      setIsScanning(true);
    } catch (err: unknown) {
      console.warn("Kamera başlatma hatası:", err);
      try {
        if (scannerRef.current) {
          await scannerRef.current.start(
            { facingMode: "user" },
            { fps, qrbox: function(viewfinderWidth, viewfinderHeight) {
              const width = Math.min(viewfinderWidth * 0.8, 350);
              const height = Math.min(viewfinderHeight * 0.4, 200);
              return { width, height }; // 1D barkodlar için dikdörtgen vizör
            } },
            handleDecodedText,
            () => {}
          );
          setIsScanning(true);
          return;
        }
      } catch {
        setError("Kamera başlatılamadı. Lütfen tarayıcınızdan kamera izni verin.");
      }
    }
  };

  const stopScanner = async () => {
    if (scannerRef.current && isScanning) {
      try {
        await scannerRef.current.stop();
        setIsScanning(false);
      } catch (err) {
        console.error("Durdurma hatası:", err);
      }
    }
  };

  // Temizleme (unmount)
  useEffect(() => {
    return () => {
      if (scannerRef.current && scannerRef.current.isScanning) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  // Fotoğraftan Barkod Oku
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const html5QrCode = new Html5Qrcode(`temp-${readerElementId}`);
      const result = await html5QrCode.scanFile(file, true);
      handleDecodedText(result);
    } catch {
      setError("Görselde net bir barkod / QR kod algılanamadı.");
    }
  };

  return (
    <div className="flex flex-col items-center justify-center w-full max-w-sm mx-auto space-y-3">
      <div id={`temp-${readerElementId}`} className="hidden" />

      {/* Kamera Seçimi */}
      {cameras.length > 1 && (
        <div className="w-full flex items-center gap-2">
          <SwitchCamera className="w-4 h-4 text-slate-500 flex-shrink-0" />
          <select
            value={selectedCameraId}
            onChange={(e) => setSelectedCameraId(e.target.value)}
            disabled={isScanning}
            className="w-full h-8 text-xs rounded-lg bg-white border border-slate-200 px-2 text-slate-700 outline-none"
          >
            {cameras.map((cam) => (
              <option key={cam.id} value={cam.id}>
                {cam.label || `Kamera ${cam.id.slice(0, 5)}`}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Kamera Ekranı (Sabit Boyut - Titremesiz) */}
      <div className={`relative w-full aspect-square rounded-2xl overflow-hidden bg-slate-950 flex items-center justify-center border-2 transition-all ${
        readSuccessFlash ? "border-emerald-500 shadow-lg shadow-emerald-500/20" : "border-slate-200"
      }`}>
        <div
          id={readerElementId}
          className="w-full h-full [&_video]:w-full [&_video]:h-full [&_video]:object-cover"
        />

        {!isScanning && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-slate-400 bg-slate-900/95">
            <div className="h-12 w-12 rounded-2xl bg-white/10 flex items-center justify-center mb-2.5 text-white shadow-inner">
              <Camera className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-white">Kamera Kapalı</p>
            <p className="text-xs text-slate-400 mt-1 max-w-xs">
              Barkod ve QR kodu okutmak için aşağıdaki butona basın.
            </p>
          </div>
        )}

        {isScanning && (
          <div className="absolute top-3 right-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/80 text-emerald-400 text-[11px] font-mono border border-emerald-500/40 shadow-sm backdrop-blur-md">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
            <span>CANLI OKUYUCU</span>
          </div>
        )}

        {/* Son Okunan Bilgi Rozeti */}
        {(lastRead || lastScannedCode) && (
          <div className="absolute bottom-3 left-3 right-3 p-2.5 rounded-xl bg-slate-900/90 text-white text-xs font-mono flex items-center justify-between border border-white/20 shadow-lg backdrop-blur-md">
            <div className="flex items-center gap-2 truncate">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              <span className="truncate">Son: <strong>{lastRead || lastScannedCode}</strong></span>
            </div>
            <span className="text-[10px] text-emerald-400 font-bold uppercase">OKUNDU</span>
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 p-2.5 rounded-xl border border-rose-200 w-full">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Kontrol Butonları */}
      <div className="grid grid-cols-2 gap-2 w-full">
        {!isScanning ? (
          <Button
            type="button"
            onClick={startScanner}
            className="w-full h-10 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs gap-2"
          >
            <Camera className="w-4 h-4" />
            <span>Kamerayı Aç</span>
          </Button>
        ) : (
          <Button
            type="button"
            onClick={stopScanner}
            className="w-full h-10 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs gap-2"
          >
            <span>Kamerayı Kapat</span>
          </Button>
        )}

        <Button
          type="button"
          variant="outline"
          onClick={() => fileInputRef.current?.click()}
          className="w-full h-10 bg-white hover:bg-slate-50 border-slate-200 text-slate-700 font-semibold rounded-xl text-xs gap-2"
        >
          <Upload className="w-4 h-4 text-slate-500" />
          <span>Resimden Oku</span>
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileUpload}
        />
      </div>
    </div>
  );
}
