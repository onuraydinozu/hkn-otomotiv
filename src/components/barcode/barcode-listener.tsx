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
  minChars = 4,
  maxIntervalMs = 50,
}: BarcodeListenerProps) {
  const bufferRef = useRef<string>("");
  const lastKeyTimeRef = useRef<number>(0);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Eğer kullanıcı aktif bir metin kutusunda yazı yazıyorsa araya girme
      const activeElement = document.activeElement;
      const isInput =
        activeElement instanceof HTMLInputElement ||
        activeElement instanceof HTMLTextAreaElement;

      // El terminalleri genellikle 'Enter' tuşu ile sonlandırır
      if (e.key === "Enter") {
        if (bufferRef.current.length >= minChars) {
          e.preventDefault();
          const scanned = bufferRef.current.trim();
          bufferRef.current = "";
          onScan(scanned);
        }
        return;
      }

      // Sadece yazdırılabilir karakterleri yakala
      if (e.key.length === 1) {
        const currentTime = Date.now();
        const diff = currentTime - lastKeyTimeRef.current;

        // Barkod okuyucular tuşları insan yazımından katbekat hızlı yollar
        if (diff > maxIntervalMs && bufferRef.current.length > 0) {
          // Çok yavaşsa buffer'ı temizle (insan klavye tuşlaması)
          if (!isInput) {
            bufferRef.current = "";
          }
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
