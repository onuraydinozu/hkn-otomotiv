"use client";

import { useEffect, useRef } from "react";

interface BarcodeListenerProps {
  onScan: (barcode: string) => void;
  minChars?: number;
  maxIntervalMs?: number; // Barkod okuyucular tuşları çok hızlı (genelde <50ms) basar
}

/**
 * Fiziksel El Terminali ve USB/Bluetooth Barkod Okuyucu Dinleyicisi (HID Keyboard Wedge)
 */
export function BarcodeListener({
  onScan,
  minChars = 3,
  maxIntervalMs = 80,
}: BarcodeListenerProps) {
  const bufferRef = useRef<string>("");
  const lastKeyTimeRef = useRef<number>(0);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // El terminalleri ve barkod okuyucular Enter tuşu ile sonlandırır
      if (e.key === "Enter") {
        if (bufferRef.current.length >= minChars) {
          const scanned = bufferRef.current.trim();
          bufferRef.current = "";
          onScan(scanned);
        } else {
          bufferRef.current = "";
        }
        return;
      }

      // Sadece yazdırılabilir tek karakterleri yakala
      if (e.key.length === 1) {
        const currentTime = Date.now();
        const diff = currentTime - lastKeyTimeRef.current;

        // Eğer son iki tuş arası süre maxIntervalMs'ten (80ms) uzunsa bu insan tuşlamasıdır.
        // İnsan yavaş yazıyorsa veya yeni barkoda başlandıysa hafızadaki (buffer) eski yazıyı sil!
        if (diff > maxIntervalMs) {
          bufferRef.current = "";
        }

        bufferRef.current += e.key;
        lastKeyTimeRef.current = currentTime;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onScan, minChars, maxIntervalMs]);

  return null;
}
