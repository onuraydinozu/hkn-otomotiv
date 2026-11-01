"use client";

import { useEffect, useRef } from "react";

interface BarcodeListenerProps {
  onScan: (barcode: string) => void;
  minChars?: number;
  maxIntervalMs?: number; // Barkod okuyucular tuşları çok hızlı (genelde 10-40ms) basar
}

/**
 * Fiziksel El Terminali ve USB/Bluetooth Barkod Okuyucu Dinleyicisi (HID Keyboard Wedge)
 * İnsan klavye yazımı ile barkod okuyucu sinyalini hız analiziyle kusursuz ayırt eder.
 */
export function BarcodeListener({
  onScan,
  minChars = 3,
  maxIntervalMs = 65,
}: BarcodeListenerProps) {
  const bufferRef = useRef<string>("");
  const lastKeyTimeRef = useRef<number>(0);
  const isScannerBurstRef = useRef<boolean>(true);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isInput =
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target as HTMLElement)?.isContentEditable;

      // Enter tuşu geldiğinde:
      if (e.key === "Enter") {
        const currentTime = Date.now();
        const diff = currentTime - lastKeyTimeRef.current;

        // Barkod okuyucu son tuş ile Enter arasını da çok kısa tutar (< 100ms)
        const isRapidScan = isScannerBurstRef.current && diff <= (isInput ? 80 : 120);

        if (bufferRef.current.length >= minChars && isRapidScan) {
          e.preventDefault();
          e.stopPropagation();
          const scanned = bufferRef.current.trim();
          bufferRef.current = "";
          isScannerBurstRef.current = true;
          onScan(scanned);
        } else {
          // İnsan yazımı veya geçersiz tarama - sıfırla, onScan çağırma!
          bufferRef.current = "";
          isScannerBurstRef.current = true;
        }
        return;
      }

      // Sadece tek yazdırılabilir karakterleri dinle
      if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
        const currentTime = Date.now();
        const diff = currentTime - lastKeyTimeRef.current;
        const maxAllowedInterval = isInput ? 50 : maxIntervalMs;

        // İki tuş arasındaki süre barkod hızından yavaşsa buffer'ı sıfırla
        if (lastKeyTimeRef.current !== 0 && diff > maxAllowedInterval) {
          bufferRef.current = "";
          isScannerBurstRef.current = false;
        }

        // İlk tuş basılıyorsa veya hızlı akış devam ediyorsa
        if (bufferRef.current === "") {
          isScannerBurstRef.current = true;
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

