"use client";

import React, { useState } from "react";
import { Upload, FileSpreadsheet, CheckCircle2, AlertCircle, X, Loader2, ArrowRight } from "lucide-react";
import { PartWithInventory } from "@/types/inventory";
import { savePartsToLocalCache } from "@/lib/supabase/db-service";

interface PreviewChange {
  partId: string;
  name: string;
  sku: string;
  oldPrice: number;
  newPrice?: number;
  oldStock: number;
  newStock?: number;
}

function pickCol(row: Record<string, any>, candidates: string[]): any {
  const keys = Object.keys(row);
  for (const cand of candidates) {
    const found = keys.find((k) => k.toLowerCase().trim() === cand.toLowerCase());
    if (found && row[found] !== undefined && row[found] !== "") return row[found];
  }
  for (const cand of candidates) {
    const found = keys.find((k) => k.toLowerCase().includes(cand.toLowerCase()));
    if (found && row[found] !== undefined && row[found] !== "") return row[found];
  }
  return undefined;
}

function parseNumber(val: any): number | undefined {
  if (val === undefined || val === null || val === "") return undefined;
  if (typeof val === "number" && !Number.isNaN(val)) return val;
  const cleaned = String(val)
    .replace(/[₺\s]/g, "")
    .replace(/\.(?=\d{3}(\D|$))/g, "")
    .replace(",", ".");
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : undefined;
}

export function ExcelImportModal({
  parts,
  onClose,
  onApplied,
}: {
  parts: PartWithInventory[];
  onClose: () => void;
  onApplied: (updatedParts: PartWithInventory[], count: number) => void;
}) {
  const [fileName, setFileName] = useState<string>("");
  const [changes, setChanges] = useState<PreviewChange[]>([]);
  const [unmatchedCount, setUnmatchedCount] = useState(0);
  const [parsing, setParsing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setFileName(file.name);
    setParsing(true);
    try {
      const XLSX = await import("xlsx");
      const data = await file.arrayBuffer();
      const wb = XLSX.read(data, { type: "array" });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, any>>(firstSheet, { defval: "" });

      if (!rows || rows.length === 0) {
        setError("Excel dosyasında okunabilir satır bulunamadı.");
        setChanges([]);
        setUnmatchedCount(0);
        setParsing(false);
        return;
      }

      const bySku = new Map<string, PartWithInventory>();
      const byOem = new Map<string, PartWithInventory>();
      const byBarcode = new Map<string, PartWithInventory>();
      const byName = new Map<string, PartWithInventory>();

      for (const p of parts) {
        if (p.sku) bySku.set(p.sku.trim().toUpperCase(), p);
        if (p.hkn_sku) bySku.set(p.hkn_sku.trim().toUpperCase(), p);
        if (p.oem_number) byOem.set(p.oem_number.trim().toUpperCase(), p);
        if (p.barcode) byBarcode.set(p.barcode.trim().toUpperCase(), p);
        if (p.name) byName.set(p.name.trim().toLowerCase(), p);
      }

      const matchedMap = new Map<string, PreviewChange>();
      let unmatched = 0;

      for (const row of rows) {
        const skuVal = String(pickCol(row, ["hkn kodu", "sku", "stok kodu", "kod"]) || "").trim().toUpperCase();
        const oemVal = String(pickCol(row, ["oem", "oem no", "oem numarası"]) || "").trim().toUpperCase();
        const bcVal = String(pickCol(row, ["barkod", "barcode"]) || "").trim().toUpperCase();
        const nameVal = String(pickCol(row, ["parça adı", "parca adi", "ürün adı", "ad", "name"]) || "").trim().toLowerCase();

        const part =
          (skuVal && bySku.get(skuVal)) ||
          (oemVal && byOem.get(oemVal)) ||
          (bcVal && byBarcode.get(bcVal)) ||
          (nameVal && byName.get(nameVal)) ||
          null;

        if (!part) {
          unmatched++;
          continue;
        }

        const newPrice = parseNumber(pickCol(row, ["satış fiyatı", "satis fiyati", "fiyat", "sale_price", "price"]));
        const newStockRaw = parseNumber(pickCol(row, ["stok", "toplam stok", "adet", "miktar", "stock"]));
        const newStock = newStockRaw !== undefined ? Math.max(0, Math.round(newStockRaw)) : undefined;

        const oldPrice = Number(part.sale_price ?? part.sale_price_try ?? 0);
        const oldStock = Number(part.available_stock ?? part.stock_quantity ?? 0);

        const priceChanged = newPrice !== undefined && newPrice >= 0 && newPrice !== oldPrice;
        const stockChanged = newStock !== undefined && newStock !== oldStock;

        if (priceChanged || stockChanged) {
          matchedMap.set(part.id, {
            partId: part.id,
            name: part.name,
            sku: part.sku || part.hkn_sku || "-",
            oldPrice,
            newPrice: priceChanged ? newPrice : undefined,
            oldStock,
            newStock: stockChanged ? newStock : undefined,
          });
        }
      }

      setChanges(Array.from(matchedMap.values()));
      setUnmatchedCount(unmatched);
    } catch (err: any) {
      setError(err?.message || "Excel dosyası okunamadı.");
    } finally {
      setParsing(false);
    }
  };

  const handleApply = async () => {
    if (changes.length === 0) return;
    setApplying(true);
    setError(null);
    try {
      const changeMap = new Map(changes.map((c) => [c.partId, c]));
      const nextParts = parts.map((p) => {
        const ch = changeMap.get(p.id);
        if (!ch) return p;
        const nextPrice = ch.newPrice !== undefined ? ch.newPrice : p.sale_price;
        const nextStock = ch.newStock !== undefined ? ch.newStock : p.available_stock ?? p.stock_quantity ?? 0;
        return {
          ...p,
          sale_price: nextPrice,
          sale_price_try: ch.newPrice !== undefined ? ch.newPrice : p.sale_price_try,
          stock_quantity: nextStock,
          total_stock: nextStock,
          available_stock: nextStock,
          locations:
            p.locations && p.locations.length > 0 && ch.newStock !== undefined
              ? p.locations.map((l) => ({ ...l, quantity: nextStock }))
              : p.locations,
        };
      });

      savePartsToLocalCache(nextParts);

      const res = await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "parts", action: "saveAll", payload: nextParts }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => null);
        throw new Error(j?.error || "Bulut senkronizasyonu başarısız (yönetici yetkisi gerekli).");
      }

      onApplied(nextParts, changes.length);
      onClose();
    } catch (err: any) {
      setError(err?.message || "Güncelleme uygulanamadı.");
    } finally {
      setApplying(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Excel ile Toplu Fiyat ve Stok Güncelle"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 max-h-[88vh] flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900">Excel (.xlsx) ile Toplu Fiyat & Stok Güncelle</h2>
              <p className="text-xs text-slate-500">
                SKU, OEM veya Barkod sütunlarıyla mevcut parçaları eşleştirir; onaylamadan önce önizleme gösterir.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            title="Kapat"
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <label className="flex flex-col items-center justify-center gap-2 p-6 rounded-2xl border-2 border-dashed border-slate-300 hover:border-emerald-400 bg-slate-50/70 hover:bg-emerald-50/30 cursor-pointer transition">
          <Upload className="w-6 h-6 text-emerald-600" />
          <span className="text-xs font-bold text-slate-700">
            {fileName ? `Seçili Dosya: ${fileName}` : "Excel (.xlsx, .xls, .csv) dosyasını seçmek için tıklayın"}
          </span>
          <span className="text-[11px] text-slate-400">
            Örnek sütunlar: HKN Kodu / SKU, OEM, Barkod, Fiyat, Stok
          </span>
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleFileChange}
            className="hidden"
          />
        </label>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {parsing && (
          <div className="py-6 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
            <span>Excel analiz ediliyor...</span>
          </div>
        )}

        {!parsing && fileName && (
          <div className="flex items-center justify-between text-xs px-1">
            <span className="font-bold text-emerald-700">
              Güncellenecek Parça: {changes.length}
            </span>
            {unmatchedCount > 0 && (
              <span className="text-slate-400">Eşleşmeyen satır: {unmatchedCount}</span>
            )}
          </div>
        )}

        {changes.length > 0 && (
          <div className="flex-1 overflow-y-auto border border-slate-200 rounded-2xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500 sticky top-0">
                <tr>
                  <th className="py-2 px-3">Parça</th>
                  <th className="py-2 px-3">Fiyat Değişimi</th>
                  <th className="py-2 px-3">Stok Değişimi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {changes.slice(0, 100).map((c) => (
                  <tr key={c.partId}>
                    <td className="py-2 px-3">
                      <div className="font-bold text-slate-800 truncate max-w-[240px]">{c.name}</div>
                      <div className="text-[10px] font-mono text-slate-400">{c.sku}</div>
                    </td>
                    <td className="py-2 px-3 font-mono">
                      {c.newPrice !== undefined ? (
                        <span className="inline-flex items-center gap-1">
                          <span className="text-slate-400 line-through">{c.oldPrice.toLocaleString("tr-TR")} ₺</span>
                          <ArrowRight className="w-3 h-3 text-emerald-600" />
                          <strong className="text-emerald-700">{c.newPrice.toLocaleString("tr-TR")} ₺</strong>
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-2 px-3 font-mono">
                      {c.newStock !== undefined ? (
                        <span className="inline-flex items-center gap-1">
                          <span className="text-slate-400">{c.oldStock}</span>
                          <ArrowRight className="w-3 h-3 text-blue-600" />
                          <strong className="text-blue-700">{c.newStock}</strong>
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
          >
            Vazgeç
          </button>
          <button
            type="button"
            disabled={changes.length === 0 || applying}
            onClick={handleApply}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-2 disabled:opacity-50"
          >
            {applying ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>{applying ? "Uygulanıyor..." : `${changes.length} Parçayı Güncelle`}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
