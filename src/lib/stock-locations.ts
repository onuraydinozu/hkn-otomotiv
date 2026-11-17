"use client";

import { PartWithInventory } from "@/types/inventory";

export const HKN_STORAGE_KEY = "hkn_center_stocks";
export const YEDPA_STORAGE_KEY = "hkn_yedpa_stocks";
export const SALI_CUMA_STORAGE_KEY = "hkn_sali_cuma_stocks";
export const STOCK_CHANNEL_NAME = "hkn_stock_channel";

export type StockLocationType = "ALL" | "HKN" | "YEDPA" | "SALI_CUMA";

export interface PartLocationStocks {
  hkn: number;        // Merkez (HKN Ana Depo) Stoğu
  yedpa: number;      // Yedpa Şube Stoğu
  sali_cuma: number;  // Salı - Cuma Şube Stoğu
  total: number;      // Toplam Mevcut Stok
}

// ── Depolardan stok haritalarını oku ──────────────────────────────────────────
export function readStorageMap(key: string): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

// ── Depoya stok haritası yaz ─────────────────────────────────────────────────
export function writeStorageMap(key: string, map: Record<string, number>) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(map));
  } catch {}

  // Bulut (Cloud KV) ile arka planda senkronize et (Merkez, Yedpa ve Salı-Cuma)
  try {
    const center = key === HKN_STORAGE_KEY ? map : readStorageMap(HKN_STORAGE_KEY);
    const yedpa = key === YEDPA_STORAGE_KEY ? map : readStorageMap(YEDPA_STORAGE_KEY);
    const sali_cuma = key === SALI_CUMA_STORAGE_KEY ? map : readStorageMap(SALI_CUMA_STORAGE_KEY);
    fetch("/api/cloud-sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "branch_stocks",
        action: "save",
        payload: { center, yedpa, sali_cuma },
      }),
    }).catch(() => {});
  } catch {}
}

// ── Buluttan şube stoklarını çek ve yerel depolama ile eşitle ─────────────────
export async function syncBranchStocksFromCloud(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const res = await fetch("/api/cloud-sync?type=branch_stocks");
    if (!res.ok) return;
    const json = await res.json();
    if (json.success && json.data) {
      const { center, yedpa, sali_cuma } = json.data;
      let changed = false;
      if (center && typeof center === "object" && Object.keys(center).length > 0) {
        localStorage.setItem(HKN_STORAGE_KEY, JSON.stringify(center));
        changed = true;
      }
      if (yedpa && typeof yedpa === "object" && Object.keys(yedpa).length > 0) {
        localStorage.setItem(YEDPA_STORAGE_KEY, JSON.stringify(yedpa));
        changed = true;
      }
      if (sali_cuma && typeof sali_cuma === "object" && Object.keys(sali_cuma).length > 0) {
        localStorage.setItem(SALI_CUMA_STORAGE_KEY, JSON.stringify(sali_cuma));
        changed = true;
      }
      if (changed) {
        window.dispatchEvent(new CustomEvent("hkn_location_stocks_updated"));
        window.dispatchEvent(new CustomEvent("hkn_stock_updated"));
      }
    }
  } catch {}
}

// Tarayıcı ve PWA ilk açılışta ve sekmeye dönüldüğünde buluttan otomatik eşitle
if (typeof window !== "undefined") {
  setTimeout(() => {
    void syncBranchStocksFromCloud();
  }, 100);
  window.addEventListener("focus", () => {
    void syncBranchStocksFromCloud();
  });
}

// ── Tek bir parça için 3 lokasyonun stoklarını hesapla ────────────────────────
export function getPartLocationStocks(
  part: PartWithInventory,
  hknMap?: Record<string, number>,
  yedpaMap?: Record<string, number>,
  saliCumaMap?: Record<string, number>
): PartLocationStocks {
  const hMap = hknMap || readStorageMap(HKN_STORAGE_KEY);
  const yMap = yedpaMap || readStorageMap(YEDPA_STORAGE_KEY);
  const scMap = saliCumaMap || readStorageMap(SALI_CUMA_STORAGE_KEY);

  const baseDbStock =
    part.stock_quantity !== undefined
      ? part.stock_quantity
      : part.available_stock !== undefined
      ? part.available_stock
      : 0;

  // 1. Yedpa stoğu: Varsa eski Salı-Cuma bakiyesini de Yedpa'ya güvenle dahil et
  const legacySaliCuma = scMap[part.id] !== undefined ? Math.max(0, scMap[part.id]) : 0;
  const yedpa = (yMap[part.id] !== undefined ? Math.max(0, yMap[part.id]) : 0) + legacySaliCuma;

  // 2. Salı-Cuma şubesi kaldırıldığı için her zaman 0
  const sali_cuma = 0;

  // 3. HKN (Merkez) stoğu: Eğer haritada varsa haritadan, yoksa taban stoktan diğerlerini düş veya taban stoğu al
  let hkn: number;
  if (hMap[part.id] !== undefined) {
    hkn = Math.max(0, hMap[part.id]);
  } else {
    // Eğer şubeler henüz ayrılmamışsa veya harita boşsa, taban stok merkez stoğu kabul edilir
    hkn = Math.max(0, baseDbStock - yedpa);
    if (hkn === 0 && baseDbStock > 0 && yedpa === 0) {
      hkn = baseDbStock;
    }
  }

  const total = hkn + yedpa;

  return {
    hkn,
    yedpa,
    sali_cuma: 0,
    total,
  };
}

// ── Seçili lokasyon filtresine göre stok miktarını al ────────────────────────
export function getStockForLocation(
  part: PartWithInventory,
  loc: StockLocationType,
  hknMap?: Record<string, number>,
  yedpaMap?: Record<string, number>,
  saliCumaMap?: Record<string, number>
): number {
  const breakdown = getPartLocationStocks(part, hknMap, yedpaMap, saliCumaMap);
  if (loc === "HKN") return breakdown.hkn;
  if (loc === "YEDPA") return breakdown.yedpa;
  if (loc === "SALI_CUMA") return breakdown.sali_cuma;
  return breakdown.total;
}

// ── Belirli bir lokasyonun stoğunu güncelle ──────────────────────────────────
export function updateLocationStock(
  partId: string,
  location: "HKN" | "YEDPA" | "SALI_CUMA",
  newQty: number
): PartLocationStocks {
  const safeQty = Math.max(0, Math.round(Number(newQty) || 0));

  const hMap = readStorageMap(HKN_STORAGE_KEY);
  const yMap = readStorageMap(YEDPA_STORAGE_KEY);
  const scMap = readStorageMap(SALI_CUMA_STORAGE_KEY);

  if (location === "HKN") {
    hMap[partId] = safeQty;
    writeStorageMap(HKN_STORAGE_KEY, hMap);
  } else if (location === "YEDPA") {
    yMap[partId] = safeQty;
    writeStorageMap(YEDPA_STORAGE_KEY, yMap);
  } else if (location === "SALI_CUMA") {
    scMap[partId] = safeQty;
    writeStorageMap(SALI_CUMA_STORAGE_KEY, scMap);
  }

  const hkn = hMap[partId] || 0;
  const yedpa = yMap[partId] || 0;
  const sali_cuma = scMap[partId] || 0;
  const total = hkn + yedpa + sali_cuma;

  // Diğer pencerelere ve sekmelere yayın yap
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("hkn_location_stocks_updated", {
        detail: { partId, location, newQty, total },
      })
    );
    window.dispatchEvent(new CustomEvent("hkn_stock_updated"));

    if (typeof BroadcastChannel !== "undefined") {
      try {
        const bc = new BroadcastChannel(STOCK_CHANNEL_NAME);
        bc.postMessage({
          type: "LOCATION_STOCK_CHANGED",
          partId,
          location,
          newQty,
          total,
        });
        bc.close();
      } catch {}
    }
  }

  return { hkn, yedpa, sali_cuma, total };
}
