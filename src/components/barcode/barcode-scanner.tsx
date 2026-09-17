"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import { Camera, AlertCircle, SwitchCamera, Upload, CheckCircle2, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface BarcodeScannerProps {
  onScan: (code: string) => void;
  lastScannedCode?: string | null;
}

export function BarcodeScanner({ onScan, lastScannedCode }: BarcodeScannerProps) {
  const [isScanning, setIsScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<{ id: string; label: string }[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>("");
  const [lastRead, setLastRead] = useState<string | null>(null);
  const [readSuccessFlash, setReadSuccessFlash] = useState(false);
  const [starting, setStarting] = useState(false);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScannedTimeRef = useRef<number>(0);
  const lastScannedTextRef = useRef<string>("");
  const readerElementId = useRef(`hkn-reader-${Math.random().toString(36).slice(2, 8)}`).current;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const getAudioContext = useCallback(() => {
    if (typeof window === "undefined") return null;
    if (!audioCtxRef.current) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        audioCtxRef.current = new AudioCtx();
      }
    }
    if (audioCtxRef.current && audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const playBeep = useCallback(() => {
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(1400, ctx.currentTime);
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.18);
    } catch (e) {
      console.warn("Audio play error:", e);
    }
  }, [getAudioContext]);

  const handleDecodedText = useCallback((decodedText: string) => {
    const clean = decodedText.trim();
    if (!clean) return;
    const now = Date.now();
    const minGap = lastScannedTextRef.current === clean ? 1500 : 500;
    if (now - lastScannedTimeRef.current < minGap) return;
    lastScannedTimeRef.current = now;
    lastScannedTextRef.current = clean;
    setLastRead(clean);
    setReadSuccessFlash(true);
    setTimeout(() => setReadSuccessFlash(false), 800);
    playBeep();
    onScan(clean);
  }, [onScan, playBeep]);

  useEffect(() => {
    Html5Qrcode.getCameras()
      .then((devices) => {
        if (devices && devices.length > 0) {
          setCameras(devices);
          const back = devices.find((d) => /back|rear|arka|environment/i.test(d.label));
          setSelectedCameraId(back ? back.id : devices[0].id);
        }
      })
      .catch(() => {});
  }, []);

  const startScanner = async () => {
    setError(null);
    setStarting(true);

    try {
      if (scannerRef.current) {
        try { if (scannerRef.current.isScanning) await scannerRef.current.stop(); } catch {}
        scannerRef.current = null;
      }

      const el = document.getElementById(readerElementId);
      if (!el) {
        setError("Kamera alanı yüklenemedi. Sayfayı yenileyip tekrar deneyin.");
        setStarting(false);
        return;
      }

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

      const camConfig: any = selectedCameraId ? selectedCameraId : { facingMode: "environment" };

      await scannerRef.current.start(
        camConfig,
        { fps: 10, qrbox: { width: 280, height: 160 } },
        handleDecodedText,
        () => {}
      );
      setIsScanning(true);
    } catch {
      // Fallback: ön kamera
      try {
        if (scannerRef.current) {
          await scannerRef.current.start(
            { facingMode: "user" },
            { fps: 10, qrbox: { width: 250, height: 150 } },
            handleDecodedText,
            () => {}
          );
          setIsScanning(true);
          setStarting(false);
          return;
        }
      } catch {}
      setError("Kamera açılamadı. Tarayıcıda kamera iznini kontrol edin: Adres çubuğundaki kilit ikonuna tıklayın → Kamera → İzin Ver.");
    } finally {
      setStarting(false);
    }
  };

  const stopScanner = async () => {
    if (scannerRef.current && isScanning) {
      try { await scannerRef.current.stop(); } catch {}
    }
    setIsScanning(false);
  };

  useEffect(() => {
    return () => {
      if (scannerRef.current && scannerRef.current.isScanning) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const tmpId = `tmp-scan-${Date.now()}`;
      const tmpEl = document.createElement("div");
      tmpEl.id = tmpId;
      tmpEl.style.display = "none";
      document.body.appendChild(tmpEl);
      const tmp = new Html5Qrcode(tmpId);
      const result = await tmp.scanFile(file, true);
      document.body.removeChild(tmpEl);
      handleDecodedText(result);
    } catch {
      setError("Görselde net bir barkod / QR kod bulunamadı.");
    }
    e.target.value = "";
  };

  return (
    <div className="flex flex-col items-center justify-center w-full max-w-sm mx-auto space-y-3">
      {cameras.length > 1 && (
        <div className="w-full flex items-center gap-2">
          <SwitchCamera className="w-4 h-4 text-slate-500 flex-shrink-0" />
          <select
            value={selectedCameraId}
            onChange={(e) => setSelectedCameraId(e.target.value)}
            disabled={isScanning}
            className="w-full h-9 text-xs rounded-lg bg-white border border-slate-200 px-2 text-slate-700 outline-none"
          >
            {cameras.map((cam) => (
              <option key={cam.id} value={cam.id}>
                {cam.label || `Kamera ${cam.id.slice(0, 6)}`}
              </option>
            ))}
          </select>
        </div>
      )}

      <div
        className={`relative w-full rounded-2xl overflow-hidden bg-slate-950 border-2 transition-all duration-300 ${
          readSuccessFlash ? "border-emerald-500 shadow-lg shadow-emerald-500/30"
          : isScanning ? "border-orange-400"
          : "border-slate-200"
        }`}
        style={{ minHeight: "270px" }}
      >
        <div
          id={readerElementId}
          className="w-full [&_video]:w-full [&_video]:object-cover"
          style={{ minHeight: "270px" }}
        />

        {!isScanning && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-slate-900/95">
            <div className="h-14 w-14 rounded-2xl bg-white/10 flex items-center justify-center mb-3 text-white">
              <Camera className="w-7 h-7" />
            </div>
            <p className="text-sm font-bold text-white">Kamera Kapalı</p>
            <p className="text-xs text-slate-400 mt-1 max-w-xs">
              Barkod veya QR okutmak için aşağıdaki butona basın.
            </p>
          </div>
        )}

        {isScanning && (
          <div className="absolute top-3 right-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/80 text-emerald-400 text-[11px] font-mono border border-emerald-500/40 backdrop-blur-sm">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
            CANLI
          </div>
        )}

        {(lastRead || lastScannedCode) && (
          <div className="absolute bottom-3 left-3 right-3 p-2.5 rounded-xl bg-slate-900/90 text-white text-xs font-mono flex items-center justify-between border border-white/20 backdrop-blur-sm">
            <div className="flex items-center gap-2 truncate">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              <span className="truncate">Son: <strong>{lastRead || lastScannedCode}</strong></span>
            </div>
            <span className="text-[10px] text-emerald-400 font-bold uppercase ml-2 flex-shrink-0">OKUNDU</span>
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2 text-xs text-rose-700 bg-rose-50 p-3 rounded-xl border border-rose-200 w-full">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span className="flex-1">{error}</span>
          <button onClick={() => setError(null)} className="flex-shrink-0">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 w-full">
        {!isScanning ? (
          <Button
            type="button"
            onClick={startScanner}
            disabled={starting}
            className="w-full h-11 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs gap-2 disabled:opacity-60"
          >
            <Camera className="w-4 h-4" />
            {starting ? "Açılıyor..." : "Kamerayı Aç"}
          </Button>
        ) : (
          <Button
            type="button"
            onClick={stopScanner}
            className="w-full h-11 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs gap-2"
          >
            <X className="w-4 h-4" />
            Kapat
          </Button>
        )}

        <Button
          type="button"
          variant="outline"
          onClick={() => fileInputRef.current?.click()}
          className="w-full h-11 bg-white hover:bg-slate-50 border-slate-200 text-slate-700 font-semibold rounded-xl text-xs gap-2"
        >
          <Upload className="w-4 h-4 text-slate-500" />
          Resimden Oku
        </Button>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleFileUpload}
        />
      </div>
    </div>
  );
}
