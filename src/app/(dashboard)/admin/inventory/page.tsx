"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  flexRender,
  ColumnDef,
} from "@tanstack/react-table";
import { MOCK_PARTS } from "@/lib/mock-data";
import {
  getPartsWithInventory,
  getCachedParts,
  getStoredPartsCache,
  createPartInDb,
  createCounterTransaction,
  getTransactionHistory,
  TransactionHistoryItem,
  subscribeToPartsUpdates,
  updatePartStockInDb,
} from "@/lib/supabase/db-service";
import { PartWithInventory } from "@/types/inventory";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Package,
  Search,
  Plus,
  AlertTriangle,
  ArrowUpDown,
  Download,
  MapPin,
  X,
  CheckCircle2,
  Eye,
  PlusCircle,
  MinusCircle,
  Sparkles,
  History,
  ArrowDownRight,
  ArrowUpRight,
  ShoppingCart,
  RefreshCw,
  ChevronRight,
  Clock,
  Printer,
  Store,
  Truck,
  Building2,
} from "lucide-react";
import {
  HKN_STORAGE_KEY,
  YEDPA_STORAGE_KEY,
  SALI_CUMA_STORAGE_KEY,
  StockLocationType,
  readStorageMap,
  writeStorageMap,
  getPartLocationStocks,
  getStockForLocation,
  updateLocationStock,
} from "@/lib/stock-locations";

// ─── Yardımcı: İşlem tipi için renk ve ikon ──────────────────────────────────
function TxBadge({ type }: { type: string }) {
  if (type === "SATIS")
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <ShoppingCart className="w-3 h-3" /> SATIŞ
      </span>
    );
  if (type === "GIRIS")
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
        <ArrowUpRight className="w-3 h-3" /> GİRİŞ
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
      <ArrowDownRight className="w-3 h-3" /> {type}
    </span>
  );
}

// ─── Yardımcı: Tarihi Türkçe formatla ────────────────────────────────────────
function formatDate(iso: string) {
  try {
    const d = new Date(iso);
    const date = d.toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric" });
    const time = d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
    return { date, time };
  } catch {
    return { date: "-", time: "-" };
  }
}

export default function AdminInventoryPage() {
  const [data, setData] = useState<PartWithInventory[]>(() => getCachedParts() || []);
  const [loading, setLoading] = useState<boolean>(() => !getCachedParts());
  const [globalFilter, setGlobalFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [locationFilter, setLocationFilter] = useState<StockLocationType>("ALL");
  const [onlyCritical, setOnlyCritical] = useState(false);

  // 3 Ayrı Bağımsız Depo / Şube Stok Haritaları (HKN Merkez, Yedpa Şube, Salı-Cuma)
  const [hknStocks, setHknStocks] = useState<Record<string, number>>(() => readStorageMap(HKN_STORAGE_KEY));
  const [yedpaStocks, setYedpaStocks] = useState<Record<string, number>>(() => readStorageMap(YEDPA_STORAGE_KEY));
  const [saliCumaStocks, setSaliCumaStocks] = useState<Record<string, number>>(() => readStorageMap(SALI_CUMA_STORAGE_KEY));

  // Hareket Geçmişi Panel State
  const [showHistory, setShowHistory] = useState(false);
  const [transactions, setTransactions] = useState<TransactionHistoryItem[]>([]);
  const [txFilter, setTxFilter] = useState<"ALL" | "SATIS" | "GIRIS">("ALL");
  const [txLoading, setTxLoading] = useState(false);

  // Canlı Supabase Verilerini Yükle + Realtime Cross-PC Sync
  useEffect(() => {
    async function fetchLiveInventory() {
      const liveParts = await getPartsWithInventory(true);
      if (liveParts && liveParts.length > 0) {
        setData(liveParts);
      }
      setLoading(false);
    }
    fetchLiveInventory();

    const handleSyncLocationMaps = () => {
      setHknStocks(readStorageMap(HKN_STORAGE_KEY));
      setYedpaStocks(readStorageMap(YEDPA_STORAGE_KEY));
      setSaliCumaStocks(readStorageMap(SALI_CUMA_STORAGE_KEY));
    };

    // Realtime senkronizasyon: başka PC'den stok değişince envanter otomatik güncellenir
    const unsubscribe = subscribeToPartsUpdates((freshParts) => {
      setData(freshParts);
      handleSyncLocationMaps();
    });

    const handleStorage = (e: StorageEvent) => {
      if (e.key === "hkn_parts_cache") {
        const cached = getStoredPartsCache();
        if (cached && cached.length > 0) {
          setData(cached);
        }
      }
      if (
        e.key === HKN_STORAGE_KEY ||
        e.key === YEDPA_STORAGE_KEY ||
        e.key === SALI_CUMA_STORAGE_KEY
      ) {
        handleSyncLocationMaps();
      }
    };

    const handleLocationStockUpdated = () => {
      handleSyncLocationMaps();
    };

    window.addEventListener("storage", handleStorage);
    window.addEventListener("hkn_location_stocks_updated", handleLocationStockUpdated);
    window.addEventListener("hkn_stock_updated", handleLocationStockUpdated);

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        bc = new BroadcastChannel("hkn_stock_channel");
        bc.onmessage = (ev) => {
          if (ev.data?.type === "LOCATION_STOCK_CHANGED" || ev.data?.type === "STOCK_SYNC") {
            handleSyncLocationMaps();
          }
        };
      } catch {}
    }

    return () => {
      unsubscribe();
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("hkn_location_stocks_updated", handleLocationStockUpdated);
      window.removeEventListener("hkn_stock_updated", handleLocationStockUpdated);
      if (bc) bc.close();
    };
  }, []);

  // Hareket geçmişini yükle (panel açıldığında)
  const loadTransactions = async () => {
    setTxLoading(true);
    const history = await getTransactionHistory(200);
    setTransactions(history);
    setTxLoading(false);
  };

  const handleToggleHistory = () => {
    const next = !showHistory;
    setShowHistory(next);
    if (next && transactions.length === 0) {
      loadTransactions();
    }
  };

  // Modallar
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedPart, setSelectedPart] = useState<PartWithInventory | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Dışa Aktarma (Excel & PDF) Filtre Modalı State'leri
  const [isExportFilterModalOpen, setIsExportFilterModalOpen] = useState(false);
  const [exportTargetType, setExportTargetType] = useState<"EXCEL" | "PDF">("EXCEL");
  const [exportStockFilterMode, setExportStockFilterMode] = useState<"ALL" | "EXACT_1" | "EXACT_2" | "EXACT_3" | "CRITICAL" | "OUT" | "CUSTOM">("ALL");
  const [exportCustomQty, setExportCustomQty] = useState<number | "">(1);

  // Yeni Parça Ekleme Form State
  const [newPart, setNewPart] = useState({
    name: "",
    brand: "",
    oem_number: "",
    hkn_sku: "",
    category: "Genel / Diğer",
    shelf: "",
    quantity: "" as number | "",
    critical_threshold: 3 as number | "",
    sale_price: "" as number | "",
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Dışa Aktarma Filtresini Uygula (Seçilen stok adedine göre)
  const getExportItems = (mode: string, customVal: number | "") => {
    return filteredData.filter((item) => {
      const stock = item.available_stock;
      if (mode === "EXACT_1") return stock === 1;
      if (mode === "EXACT_2") return stock === 2;
      if (mode === "EXACT_3") return stock === 3;
      if (mode === "CRITICAL") return stock > 0 && stock <= (item.critical_stock_threshold || 3);
      if (mode === "OUT") return stock === 0;
      if (mode === "CUSTOM") {
        const target = Number(customVal) || 0;
        return stock === target;
      }
      return true; // "ALL"
    });
  };

  // ── Gerçek Excel (.xlsx) İndirme ─────────────────────────────────────────
  const handleExportExcel = async (overrideItems?: typeof filteredData, filterLabel?: string) => {
    const items = overrideItems || filteredData;
    try {
      const XLSX = await import("xlsx");

      const wsData = [
        // Başlık satırı
        [
          "HKN SKU",
          "Parça Adı",
          "Marka",
          "OEM Numarası",
          "Kategori",
          "Raf Konumu",
          "Merkez (HKN) Stoğu",
          "Yedpa Şube Stoğu",
          "Salı - Cuma Stoğu",
          "Toplam Mevcut Stok",
          "Karantina Stok",
          "Kritik Eşik",
          "Satış Fiyatı (TL)",
          "Maliyet Fiyatı (TL)",
          "Barkodlar",
          "Eklenme Tarihi",
        ],
        // Veri satırları
        ...items.map((item) => {
          const loc = getPartLocationStocks(item, hknStocks, yedpaStocks, saliCumaStocks);
          return [
            item.sku || item.hkn_sku,
            item.name,
            item.brand,
            item.oem_number,
            item.category,
            item.locations[0]?.location_code ?? "GENEL",
            loc.hkn,
            loc.yedpa,
            loc.sali_cuma,
            loc.total,
            item.quarantine_stock,
            item.critical_stock_threshold,
            item.sale_price_try || item.sale_price,
            item.cost_price || item.purchase_price_eur,
            (item.barcodes || []).join(", "),
            item.created_at ? new Date(item.created_at).toLocaleDateString("tr-TR") : "-",
          ];
        }),
      ];

      const ws = XLSX.utils.aoa_to_sheet(wsData);

      // Kolon genişlikleri
      ws["!cols"] = [
        { wch: 14 }, { wch: 36 }, { wch: 18 }, { wch: 18 },
        { wch: 18 }, { wch: 12 }, { wch: 16 }, { wch: 16 },
        { wch: 16 }, { wch: 16 }, { wch: 12 }, { wch: 12 },
        { wch: 18 }, { wch: 18 }, { wch: 28 }, { wch: 14 },
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Stok Envanteri");

      // Hareket geçmişi sayfası (varsa)
      if (transactions.length > 0) {
        const txData = [
          ["Tarih", "Saat", "İşlem Tipi", "Parça Adı", "SKU", "OEM", "Adet", "Birim Fiyat (TL)", "Toplam (TL)", "Ödeme", "Not"],
          ...transactions.map((tx) => {
            const { date, time } = formatDate(tx.created_at);
            return [
              date, time, tx.type, tx.part_name, tx.part_sku, tx.part_oem,
              tx.quantity, tx.unit_price, tx.total_price, tx.payment_method, tx.notes || "",
            ];
          }),
        ];
        const wsTx = XLSX.utils.aoa_to_sheet(txData);
        wsTx["!cols"] = [
          { wch: 12 }, { wch: 8 }, { wch: 10 }, { wch: 32 }, { wch: 14 },
          { wch: 16 }, { wch: 8 }, { wch: 16 }, { wch: 14 }, { wch: 18 }, { wch: 30 },
        ];
        XLSX.utils.book_append_sheet(wb, wsTx, "Hareket Geçmişi");
      }

      const fileName = `HKN_Otomotiv_Envanter_${new Date().toISOString().slice(0, 10)}.xlsx`;
      XLSX.writeFile(wb, fileName);
      showToast(`Envanter listesi (${items.length} parça${filterLabel ? ` - ${filterLabel}` : ""}) "${fileName}" olarak indirildi.`);
    } catch (err) {
      console.error("Excel export error:", err);
      showToast("Excel indirme hatası. Lütfen tekrar deneyin.");
    }
  };

  // ── Profesyonel A4 PDF Yazdır / Döküm Al ─────────────────────────────────
  const handlePrintPDF = (overrideItems?: typeof filteredData, filterLabel?: string) => {
    const items = overrideItems || filteredData;
    const printWindow = window.open("", "_blank", "width=1050,height=800");
    if (!printWindow) {
      window.print();
      return;
    }

    const todayStr = new Date().toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric" });
    const timeStr = new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
    const reportNo = `HKN-ENV-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(100 + Math.random() * 900)}`;

    const totalItems = items.length;
    const totalQty = items.reduce((sum, p) => sum + getPartLocationStocks(p, hknStocks, yedpaStocks, saliCumaStocks).total, 0);
    const totalHknQty = items.reduce((sum, p) => sum + getPartLocationStocks(p, hknStocks, yedpaStocks, saliCumaStocks).hkn, 0);
    const totalYedpaQty = items.reduce((sum, p) => sum + getPartLocationStocks(p, hknStocks, yedpaStocks, saliCumaStocks).yedpa, 0);
    const totalSaliCumaQty = items.reduce((sum, p) => sum + getPartLocationStocks(p, hknStocks, yedpaStocks, saliCumaStocks).sali_cuma, 0);
    const totalValue = items.reduce((sum, p) => sum + getPartLocationStocks(p, hknStocks, yedpaStocks, saliCumaStocks).total * (p.sale_price_try || p.sale_price || 0), 0);

    const rowsHtml = items
      .map((p, idx) => {
        const loc = getPartLocationStocks(p, hknStocks, yedpaStocks, saliCumaStocks);
        const price = p.sale_price_try || p.sale_price || 0;
        const lineTotal = loc.total * price;
        return `
        <tr>
          <td style="text-align:center;font-weight:bold;color:#64748b;">${idx + 1}</td>
          <td style="font-family:monospace;font-weight:700;color:#0f172a;">${p.sku || p.hkn_sku || "-"}</td>
          <td style="font-family:monospace;color:#475569;">${p.oem_number || "-"}</td>
          <td style="font-weight:600;color:#0f172a;">${p.name}</td>
          <td style="color:#334155;">${p.brand || "-"}</td>
          <td style="color:#64748b;">${p.category || "Genel"}</td>
          <td style="text-align:center;font-family:monospace;color:#4f46e5;font-weight:700;">${loc.hkn}</td>
          <td style="text-align:center;font-family:monospace;color:#0284c7;font-weight:700;">${loc.yedpa}</td>
          <td style="text-align:center;font-family:monospace;color:#059669;font-weight:700;">${loc.sali_cuma}</td>
          <td style="text-align:center;font-family:monospace;font-weight:900;background:#f8fafc;color:#0f172a;">
            ${loc.total}
          </td>
          <td style="text-align:right;font-family:monospace;font-weight:600;color:#0f172a;">
            ${price.toLocaleString("tr-TR")} ₺
          </td>
          <td style="text-align:right;font-family:monospace;font-weight:700;color:#0f172a;">
            ${lineTotal.toLocaleString("tr-TR")} ₺
          </td>
        </tr>
      `;
      })
      .join("");

    const docHtml = `
      <!DOCTYPE html>
      <html lang="tr">
      <head>
        <meta charset="UTF-8" />
        <title>Merkez Envanter Raporu - HKN Otomotiv</title>
        <style>
          @page { size: A4 portrait; margin: 12mm 12mm 15mm 12mm; }
          * { box-sizing: border-box; }
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 0; padding: 15px; font-size: 11px; }
          .no-print-bar { background: #f1f5f9; border: 1px solid #cbd5e1; padding: 10px 14px; border-radius: 8px; margin-bottom: 15px; display: flex; justify-content: space-between; align-items: center; }
          .btn-print { background: #0f172a; color: white; border: none; padding: 8px 16px; border-radius: 8px; font-weight: 700; font-size: 12px; cursor: pointer; }
          .btn-close { background: #e2e8f0; color: #334155; border: none; padding: 8px 14px; border-radius: 8px; font-weight: 600; font-size: 12px; cursor: pointer; margin-left: 8px; }
          .header-box { border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: flex-start; }
          .company-title { font-size: 18px; font-weight: 900; letter-spacing: -0.5px; color: #0f172a; margin: 0 0 3px 0; }
          .sub-title { font-size: 13px; font-weight: 800; color: #ea580c; margin: 0 0 4px 0; }
          .company-desc { font-size: 10px; color: #64748b; margin: 0; }
          .meta-box { text-align: right; font-size: 10px; color: #475569; }
          .meta-box strong { color: #0f172a; }
          .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
          .kpi-card { background: #f8fafc; border: 1px solid #e2e8f0; padding: 10px 12px; border-radius: 8px; }
          .kpi-label { font-size: 10px; text-transform: uppercase; font-weight: 700; color: #64748b; }
          .kpi-val { font-size: 15px; font-weight: 900; color: #0f172a; font-family: monospace; margin-top: 2px; }
          table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 10px; }
          thead { display: table-header-group; }
          th { background: #f1f5f9; color: #334155; font-weight: 800; text-transform: uppercase; font-size: 9px; border: 1px solid #cbd5e1; padding: 7px 6px; text-align: left; }
          td { border: 1px solid #e2e8f0; padding: 6px; vertical-align: middle; }
          tr:nth-child(even) td { background: #f8fafc; }
          tfoot tr td { background: #e2e8f0; font-weight: 800; border: 1px solid #cbd5e1; padding: 8px; font-size: 10px; }
          .sign-area { display: grid; grid-template-columns: 1fr 1fr; gap: 30px; margin-top: 30px; page-break-inside: avoid; }
          .sign-card { border: 1px dashed #94a3b8; border-radius: 8px; padding: 12px 16px; min-height: 80px; }
          .sign-title { font-size: 10px; font-weight: 800; color: #0f172a; margin-bottom: 4px; }
          .sign-subtitle { font-size: 9px; color: #64748b; }
          .footer-note { margin-top: 20px; text-align: center; font-size: 8.5px; color: #94a3b8; border-top: 1px solid #f1f5f9; padding-top: 8px; }
          @media print { .no-print-bar { display: none !important; } body { padding: 0; } }
        </style>
      </head>
      <body>
        <div class="no-print-bar">
          <div>
            <strong style="font-size:13px;color:#0f172a;">Merkez & Şubeler Envanter Raporu</strong>
            <span style="font-size:11px;color:#64748b;margin-left:8px;">Yazdırma penceresi otomatik açılmazsa butona tıklayın:</span>
          </div>
          <div>
            <button class="btn-print" onclick="window.print()">🖨️ PDF / Yazdır</button>
            <button class="btn-close" onclick="window.close()">Kapat</button>
          </div>
        </div>

        <div class="header-box">
          <div>
            <h1 class="company-title">HKN OTOMOTİV SAN. VE TİC. LTD. ŞTİ.</h1>
            <div class="sub-title">MERKEZ & TÜM ŞUBELER STOK VE ENVANTER RAPORU</div>
            <p class="company-desc">Genel Merkez / İstanbul • Tel: (0216) 555 01 00</p>
          </div>
          <div class="meta-box">
            <div>Rapor No: <strong>${reportNo}</strong></div>
            <div>Tarih: <strong>${todayStr}</strong></div>
            <div>Saat: <strong>${timeStr}</strong></div>
            <div>Filtre: <strong>${filterLabel || "Tüm Envanter"}</strong></div>
          </div>
        </div>

        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Toplam Kalem</div>
            <div class="kpi-val">${totalItems} Çeşit</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Merkez (HKN)</div>
            <div class="kpi-val" style="color:#4f46e5;">${totalHknQty.toLocaleString("tr-TR")} Adet</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Yedpa Şube</div>
            <div class="kpi-val" style="color:#0284c7;">${totalYedpaQty.toLocaleString("tr-TR")} Adet</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Salı-Cuma / Toplam</div>
            <div class="kpi-val" style="color:#059669;">${totalQty.toLocaleString("tr-TR")} Adet</div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width:25px;text-align:center;">#</th>
              <th style="width:85px;">SKU</th>
              <th style="width:95px;">OEM No</th>
              <th>Parça Adı</th>
              <th style="width:75px;">Marka</th>
              <th style="width:80px;">Kategori</th>
              <th style="width:55px;text-align:center;">Merkez</th>
              <th style="width:55px;text-align:center;">Yedpa</th>
              <th style="width:55px;text-align:center;">Salı-Cuma</th>
              <th style="width:55px;text-align:center;">Toplam</th>
              <th style="width:75px;text-align:right;">Birim Fiyat</th>
              <th style="width:85px;text-align:right;">Toplam Tutar</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || `<tr><td colspan="12" style="text-align:center;padding:24px;color:#94a3b8;">Kayıt bulunamadı.</td></tr>`}
          </tbody>
          <tfoot>
            <tr>
              <td colspan="6" style="text-align:right;">GENEL TOPLAMLAR:</td>
              <td style="text-align:center;font-family:monospace;font-weight:900;color:#4f46e5;">${totalHknQty.toLocaleString("tr-TR")}</td>
              <td style="text-align:center;font-family:monospace;font-weight:900;color:#0284c7;">${totalYedpaQty.toLocaleString("tr-TR")}</td>
              <td style="text-align:center;font-family:monospace;font-weight:900;color:#059669;">${totalSaliCumaQty.toLocaleString("tr-TR")}</td>
              <td style="text-align:center;font-family:monospace;font-weight:900;background:#cbd5e1;">${totalQty.toLocaleString("tr-TR")}</td>
              <td></td>
              <td style="text-align:right;font-family:monospace;font-weight:900;">${totalValue.toLocaleString("tr-TR")} ₺</td>
            </tr>
          </tfoot>
        </table>

        <div class="sign-area">
          <div class="sign-card">
            <div class="sign-title">Düzenleyen / Envanter Sorumlusu</div>
            <div class="sign-subtitle">Ad Soyad: .....................................................</div>
            <div class="sign-subtitle" style="margin-top:20px;">İmza:</div>
          </div>
          <div class="sign-card">
            <div class="sign-title">Onaylayan / Genel Müdür</div>
            <div class="sign-subtitle">Kaşe & İmza:</div>
          </div>
        </div>

        <div class="footer-note">
          İşbu envanter dökümü HKN Otomotiv B2B Otomasyon Sistemi üzerinden anlık canlı veritabanı kayıtlarıyla üretilmiştir.
        </div>

        <script>
          setTimeout(() => {
            window.print();
          }, 350);
        </script>
      </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(docHtml);
    printWindow.document.close();
  };

  // ── Yeni Parça Ekleme ────────────────────────────────────────────────────
  const handleAddPartSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPart.name || !newPart.oem_number) return;

    const sku = newPart.hkn_sku.trim() || `HKN-${Math.floor(1000 + Math.random() * 9000)}`;
    const created: PartWithInventory = {
      id: `p-${Date.now()}`,
      sku: sku,
      barcode: null,
      hkn_sku: sku,
      name: newPart.name,
      description: (newPart as any).description || "Yeni eklenen stok kartı.",
      brand: newPart.brand || "Orijinal / Muadil",
      oem_number: newPart.oem_number.toUpperCase().trim(),
      superseded_by_id: null,
      category: newPart.category,
      condition: "NEW_AFTERMARKET",
      unit: "ADET",
      purchase_price_eur: Number((newPart as any).cost_price) || Math.round(Number(newPart.sale_price) * 0.65),
      sale_price_try: Number(newPart.sale_price),
      cost_price: Number((newPart as any).cost_price) || Math.round(Number(newPart.sale_price) * 0.65),
      sale_price: Number(newPart.sale_price),
      stock_quantity: Number(newPart.quantity) || 0,
      critical_stock_threshold: Number(newPart.critical_threshold) || 3,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      total_stock: Number(newPart.quantity) || 0,
      available_stock: Number(newPart.quantity) || 0,
      quarantine_stock: 0,
      barcodes: [],
      location_id: null,
      locations: [
        {
          location_id: `loc-${Date.now()}`,
          location_code: (newPart.shelf.trim() || "GENEL").toUpperCase(),
          quantity: Number(newPart.quantity) || 0,
          status: "AVAILABLE",
        },
      ],
      compatibility: [],
    };

    const targetShelf = (newPart.shelf.trim() || "GENEL").toUpperCase();

    const res = await createPartInDb({
      hkn_sku: sku,
      oem_number: newPart.oem_number.toUpperCase().trim(),
      name: newPart.name.trim(),
      brand: newPart.brand?.trim() || "Orijinal / Muadil",
      category: newPart.category,
      shelf_code: targetShelf,
      initial_quantity: Number(newPart.quantity),
      critical_threshold: Number(newPart.critical_threshold),
      sale_price: Number(newPart.sale_price),
      barcode: newPart.oem_number.toUpperCase().trim(),
    });

    if (res.success && res.data) {
      created.id = res.data.id;
      created.stock_quantity = res.data.stock_quantity ?? Number(newPart.quantity);
      created.available_stock = res.data.stock_quantity ?? Number(newPart.quantity);
      created.total_stock = res.data.stock_quantity ?? Number(newPart.quantity);
    }

    setData((prev) => [created, ...prev.filter(p => p.id !== created.id && p.sku !== sku)]);
    setIsAddModalOpen(false);
    setNewPart({ name: "", brand: "", oem_number: "", hkn_sku: "", category: "Fren Sistemi", shelf: "", quantity: 10, critical_threshold: 3, sale_price: 750 });
    showToast(`"${created.name}" envantere başarıyla eklendi (Raf: ${targetShelf}, Stok: ${created.available_stock}).`);
  };

  // ── Hızlı Stok Güncelleme ────────────────────────────────────────────────
  const handleStockUpdate = async (partId: string, delta: number) => {
    const part = data.find((p) => p.id === partId);
    if (!part) return;

    const targetLoc: "HKN" | "YEDPA" | "SALI_CUMA" =
      locationFilter === "YEDPA"
        ? "YEDPA"
        : locationFilter === "SALI_CUMA"
        ? "SALI_CUMA"
        : "HKN";

    const curLoc = getPartLocationStocks(part, hknStocks, yedpaStocks, saliCumaStocks);
    const curLocQty = targetLoc === "YEDPA" ? curLoc.yedpa : targetLoc === "SALI_CUMA" ? curLoc.sali_cuma : curLoc.hkn;
    const newLocQty = Math.max(0, curLocQty + delta);
    const updatedLocs = updateLocationStock(partId, targetLoc, newLocQty);

    const updated = { 
      ...part, 
      available_stock: updatedLocs.total, 
      total_stock: updatedLocs.total, 
      stock_quantity: updatedLocs.total 
    };
    if (selectedPart?.id === partId) setSelectedPart(updated);
    setData((prev) => prev.map((item) => (item.id === partId ? updated : item)));

    // Supabase ve tüm sekmelere önbellek üzerinden kesin yeni stoğu yayınla
    await updatePartStockInDb(partId, updatedLocs.total, {
      sku: part.sku || part.hkn_sku,
      oem_number: part.oem_number,
    });

    await createCounterTransaction({
      part_id: part.id,
      sku: part.sku || part.hkn_sku,
      oem_number: part.oem_number,
      type: delta > 0 ? "GIRIS" : "OUT",
      payment_method: "NAKIT_KART",
      quantity: Math.abs(delta),
      unit_price: part.sale_price_try || part.sale_price || 0,
      total_price: 0,
      shelf_code: targetLoc,
      notes: `Hızlı Stok Düzeltme (${targetLoc})`,
      target_stock: updatedLocs.total,
    });

    showToast(`Stok güncellendi: ${part.name} [${targetLoc}: ${newLocQty} Adet, Toplam: ${updatedLocs.total}]`);
  };

  // ── Filtreleme ────────────────────────────────────────────────────────────
  const filteredData = useMemo(() => {
    return data.filter((item) => {
      const matchCategory = categoryFilter === "ALL" || item.category === categoryFilter;
      const effectiveStock = getStockForLocation(item, locationFilter, hknStocks, yedpaStocks, saliCumaStocks);

      const matchLocation = locationFilter === "ALL" || effectiveStock > 0;
      const matchCritical = onlyCritical ? effectiveStock <= (item.critical_stock_threshold || 3) : true;
      return matchCategory && matchLocation && matchCritical;
    });
  }, [data, categoryFilter, locationFilter, onlyCritical, hknStocks, yedpaStocks, saliCumaStocks]);

  const filteredTransactions = useMemo(() => {
    if (txFilter === "ALL") return transactions;
    return transactions.filter((tx) => tx.type === txFilter);
  }, [transactions, txFilter]);

  const categories = ["ALL", "Fren Sistemi", "Filtre Grubu", "Motor Parçaları", "Süspansiyon"];

  // ── Tablo Sütunları ───────────────────────────────────────────────────────
  const columns = useMemo<ColumnDef<PartWithInventory>[]>(
    () => [
      {
        id: "sku_and_barcode",
        header: "SKU / Barkod",
        accessorFn: (row) => `${row.sku || row.hkn_sku || ""} ${row.barcode || ""} ${row.barcodes?.join(" ") || ""}`,
        cell: ({ row }) => (
          <div className="flex flex-col gap-0.5">
            <span className="font-mono font-bold text-xs text-slate-900 px-2 py-0.5 rounded-md bg-white/80 border border-slate-200 shadow-sm w-fit">
              {row.original.sku || row.original.hkn_sku || "-"}
            </span>
            {row.original.barcode ? (
              <span className="font-mono text-[10px] text-slate-500 font-medium">
                {row.original.barcode}
              </span>
            ) : null}
          </div>
        ),
      },
      {
        id: "name_col",
        header: "Parça Adı & Kategori",
        accessorFn: (row) => `${row.name} ${row.brand} ${row.category} ${row.oem_number}`,
        cell: ({ row }) => (
          <div>
            <button
              type="button"
              onClick={() => setSelectedPart(row.original)}
              className="font-bold text-slate-900 text-sm hover:text-orange-600 transition-colors text-left block"
            >
              {row.original.name}
            </button>
            <span className="text-xs text-slate-500">
              {row.original.category} • <strong className="text-slate-700 font-medium">{row.original.brand}</strong>
            </span>
          </div>
        ),
      },
      {
        accessorKey: "oem_number",
        header: "OEM Numarası",
        cell: (info) => (
          <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md bg-white/70 text-slate-800 border border-slate-200 shadow-sm">
            {info.getValue() as string}
          </span>
        ),
      },
      {
        id: "location_breakdown",
        header: "Depo & Şube Stok Dağılımı",
        cell: ({ row }) => {
          const loc = getPartLocationStocks(row.original, hknStocks, yedpaStocks, saliCumaStocks);
          return (
            <div className="flex flex-wrap items-center gap-1 font-mono text-[11px]">
              <span
                className={`px-2 py-0.5 rounded border font-semibold ${
                  locationFilter === "HKN"
                    ? "bg-indigo-600 text-white border-indigo-700 shadow-sm"
                    : "bg-indigo-50 text-indigo-700 border-indigo-200"
                }`}
                title="Merkez (HKN) Stoğu"
              >
                Merkez: {loc.hkn}
              </span>
              <span
                className={`px-2 py-0.5 rounded border font-semibold ${
                  locationFilter === "YEDPA"
                    ? "bg-blue-600 text-white border-blue-700 shadow-sm"
                    : "bg-blue-50 text-blue-700 border-blue-200"
                }`}
                title="Yedpa Şube Stoğu"
              >
                Yedpa: {loc.yedpa}
              </span>
              <span
                className={`px-2 py-0.5 rounded border font-semibold ${
                  locationFilter === "SALI_CUMA"
                    ? "bg-emerald-600 text-white border-emerald-700 shadow-sm"
                    : "bg-emerald-50 text-emerald-700 border-emerald-200"
                }`}
                title="Salı - Cuma Şube Stoğu"
              >
                Salı-Cuma: {loc.sali_cuma}
              </span>
            </div>
          );
        },
      },
      {
        accessorKey: "available_stock",
        header: ({ column }) => (
          <button
            className="flex items-center gap-1.5 font-bold text-xs text-slate-600 hover:text-slate-900"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            <span>
              {locationFilter === "ALL"
                ? "Toplam Stok"
                : locationFilter === "HKN"
                ? "Merkez Stoğu"
                : locationFilter === "YEDPA"
                ? "Yedpa Stoğu"
                : "Salı-Cuma Stoğu"}
            </span>
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
          </button>
        ),
        cell: ({ row }) => {
          const loc = getPartLocationStocks(row.original, hknStocks, yedpaStocks, saliCumaStocks);
          const stock = getStockForLocation(row.original, locationFilter, hknStocks, yedpaStocks, saliCumaStocks);
          const critical = row.original.critical_stock_threshold || 3;
          const isCritical = stock <= critical;
          const isOut = stock === 0;
          return (
            <div className="flex items-center gap-2">
              <span className="font-mono font-extrabold text-sm text-slate-900">
                {stock} <span className="text-xs text-slate-500 font-normal">{row.original.unit || "ADET"}</span>
              </span>
              {isOut ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">Tükendi</span>
              ) : isCritical ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                  <AlertTriangle className="w-3 h-3 text-amber-600" /> Kritik
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">Yeterli</span>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "sale_price",
        header: ({ column }) => (
          <button
            className="flex items-center gap-1.5 font-bold text-xs text-slate-600 hover:text-slate-900"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            <span>Satış Fiyatı</span>
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
          </button>
        ),
        cell: (info) => (
          <span className="font-mono font-extrabold text-sm text-slate-900">
            {(info.getValue() as number).toLocaleString("tr-TR", { minimumFractionDigits: 2 })} ₺
          </span>
        ),
      },
      {
        id: "actions",
        header: "İşlem",
        cell: ({ row }) => (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setSelectedPart(row.original)}
            className="h-8 px-2.5 text-xs font-semibold gap-1.5 bg-white hover:bg-slate-50 border-slate-200"
          >
            <Eye className="w-3.5 h-3.5 text-slate-600" />
            <span>İncele</span>
          </Button>
        ),
      },
    ],
    [locationFilter, hknStocks, yedpaStocks, saliCumaStocks]
  );

  const table = useReactTable({
    data: filteredData,
    columns,
    state: { globalFilter },
    initialState: {
      pagination: {
        pageSize: 50,
      },
    },
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col lg:flex-row gap-6 max-w-[1600px] mx-auto pb-12 relative">
      {/* ── ANA İÇERİK ────────────────────────────────────────────────────── */}
      <div className="flex-1 min-w-0 space-y-6 transition-all duration-300">
        {/* Toast Bildirim */}
        {toastMessage && (
          <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-slate-900 text-white shadow-2xl animate-in slide-in-from-bottom-5 max-w-sm">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
            <span className="text-xs font-semibold">{toastMessage}</span>
          </div>
        )}

        {/* Üst Başlık */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-50 border border-orange-200/80 text-orange-700 text-xs font-semibold mb-2">
              <Sparkles className="w-3.5 h-3.5" />
              <span>YÖNETİCİ ENVANTER KONTROLÜ</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 flex items-center gap-3">
              <Package className="w-7 h-7 text-slate-900" />
              Yedek Parça Stok Envanteri
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Toplam <strong className="text-slate-900">{filteredData.length}</strong> parça •{" "}
              <strong className="text-amber-700">{data.filter((d) => d.available_stock <= (d.critical_stock_threshold || 3)).length}</strong> kritik seviyede
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Hareket Geçmişi Toggle */}
            <Button
              type="button"
              variant="outline"
              onClick={handleToggleHistory}
              className={`gap-2 text-xs font-semibold h-11 px-4 rounded-xl transition-all active:scale-[0.98] ${
                showHistory
                  ? "bg-slate-900 text-white border-slate-900 hover:bg-slate-800"
                  : "bg-white/80 hover:bg-white border-slate-200/80 text-slate-700 shadow-sm"
              }`}
            >
              <History className="w-4 h-4" />
              <span>Hareket Geçmişi</span>
              {showHistory && <X className="w-3.5 h-3.5 ml-1" />}
            </Button>

            {/* Excel İndir */}
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setExportTargetType("EXCEL");
                setExportStockFilterMode("ALL");
                setIsExportFilterModalOpen(true);
              }}
              className="gap-2 text-xs font-semibold h-11 px-4 rounded-xl bg-white/80 hover:bg-white border-slate-200/80 text-slate-700 shadow-sm transition-all active:scale-[0.98]"
              title="Envanteri Excel (.xlsx) Olarak İndir (Filtre Seçenekli)"
            >
              <Download className="w-4 h-4 text-emerald-600" />
              <span>Excel İndir (.xlsx)</span>
            </Button>

            {/* PDF İndir / Yazdır */}
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setExportTargetType("PDF");
                setExportStockFilterMode("ALL");
                setIsExportFilterModalOpen(true);
              }}
              className="gap-2 text-xs font-semibold h-11 px-4 rounded-xl bg-white/80 hover:bg-white border-slate-200/80 text-slate-700 shadow-sm transition-all active:scale-[0.98]"
              title="Envanteri PDF / A4 Belgesi Olarak Yazdır (Filtre Seçenekli)"
            >
              <Printer className="w-4 h-4 text-indigo-600" />
              <span>PDF / Yazdır</span>
            </Button>

            {/* Yeni Parça */}
            <Button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="gap-2 text-xs font-bold h-11 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white shadow-md shadow-slate-900/10 transition-all active:scale-[0.98]"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Yeni Parça Ekle</span>
            </Button>
          </div>
        </div>

        {/* Arama ve Filtre Çubuğu */}
        <div className="p-4 rounded-2xl liquid-glass-card space-y-3">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-96">
              <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
              <Input
                placeholder="Parça adı, OEM no, SKU veya marka ara..."
                value={globalFilter ?? ""}
                onChange={(e) => setGlobalFilter(e.target.value)}
                className="pl-10 h-10 text-xs liquid-glass-input rounded-xl text-slate-900 placeholder:text-slate-400"
              />
            </div>
            <button
              type="button"
              onClick={() => setOnlyCritical(!onlyCritical)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                onlyCritical
                  ? "bg-amber-500 text-black shadow-sm font-bold"
                  : "bg-white/80 text-slate-600 border border-slate-200/80 hover:bg-white"
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Kritik Seviyeler ({data.filter((d) => d.available_stock <= (d.critical_stock_threshold || 3)).length})</span>
            </button>
          </div>

          {/* Depo & Şube Filtresi */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
            <span className="text-[11px] font-bold text-slate-400 mr-1 uppercase">Depo / Şube:</span>
            {[
              { id: "ALL", label: "🌐 Tüm Depolar & Şubeler", activeClass: "bg-slate-900 text-white shadow-sm" },
              { id: "HKN", label: "🏢 HKN Merkez Depo", activeClass: "bg-indigo-600 text-white shadow-sm" },
              { id: "YEDPA", label: "🏪 Yedpa Şubesi", activeClass: "bg-blue-600 text-white shadow-sm" },
              { id: "SALI_CUMA", label: "🚚 Salı - Cuma Şubesi", activeClass: "bg-emerald-600 text-white shadow-sm" },
            ].map((locBtn) => (
              <button
                key={locBtn.id}
                type="button"
                onClick={() => setLocationFilter(locBtn.id as any)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  locationFilter === locBtn.id
                    ? locBtn.activeClass
                    : "bg-white/70 text-slate-600 hover:bg-white hover:text-slate-900 border border-slate-200/80"
                }`}
              >
                {locBtn.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
            <span className="text-[11px] font-bold text-slate-400 mr-1 uppercase">Kategori:</span>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                  categoryFilter === cat
                    ? "bg-slate-900 text-white shadow-sm"
                    : "bg-white/60 text-slate-600 hover:bg-white hover:text-slate-900 border border-slate-200/60"
                }`}
              >
                {cat === "ALL" ? "Tüm Kategoriler" : cat}
              </button>
            ))}
          </div>
        </div>

        {/* Tablo */}
        <div className="rounded-2xl liquid-glass-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/70 border-b border-slate-200/60 text-xs font-bold text-slate-600">
                {table.getHeaderGroups().map((headerGroup) => (
                  <tr key={headerGroup.id}>
                    {headerGroup.headers.map((header) => (
                      <th key={header.id} className="px-5 py-3.5">
                        {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-slate-100">
                {table.getRowModel().rows.map((row) => (
                  <tr key={row.id} className="hover:bg-white/90 transition-colors">
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-5 py-3.5">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
                {loading && data.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-12 text-sm text-slate-400">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="w-5 h-5 animate-spin text-orange-500" />
                        <span className="text-xs font-semibold">Stok envanteri yükleniyor...</span>
                      </div>
                    </td>
                  </tr>
                ) : table.getRowModel().rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-12 text-sm text-slate-400">
                      Arama kriterlerine uygun parça bulunamadı.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>

        {/* Sayfalama */}
        <div className="flex items-center justify-between text-xs text-slate-500 pt-2 px-1">
          <div>
            Sayfa <span className="text-slate-900 font-bold">{table.getState().pagination.pageIndex + 1}</span> / {table.getPageCount() || 1}
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              className="bg-white hover:bg-slate-50 border-slate-200 text-slate-700 rounded-xl"
            >
              Önceki
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
              className="bg-white hover:bg-slate-50 border-slate-200 text-slate-700 rounded-xl"
            >
              Sonraki
            </Button>
          </div>
        </div>
      </div>

      {/* ── HAREKET GEÇMİŞİ YAN PANELİ ──────────────────────────────────── */}
      {showHistory && (
        <aside className="w-full lg:w-80 xl:w-96 flex-shrink-0 animate-in slide-in-from-right-5 duration-200">
          <div className="sticky top-24 rounded-2xl liquid-glass-card overflow-hidden flex flex-col max-h-[75vh] lg:max-h-[calc(100vh-7rem)]">
            {/* Panel Başlığı */}
            <div className="p-4 border-b border-slate-200/60 flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-xl bg-slate-900">
                  <History className="w-4 h-4 text-orange-400" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">Hareket Geçmişi</h3>
                  <p className="text-[10px] text-slate-500">Son {transactions.length} işlem</p>
                </div>
              </div>
              <button
                type="button"
                onClick={loadTransactions}
                disabled={txLoading}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors"
                title="Yenile"
              >
                <RefreshCw className={`w-4 h-4 ${txLoading ? "animate-spin" : ""}`} />
              </button>
            </div>

            {/* Filtre Butonları */}
            <div className="p-3 border-b border-slate-100 flex-shrink-0">
              <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-bold gap-1">
                {(["ALL", "SATIS", "GIRIS"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setTxFilter(f)}
                    className={`flex-1 py-1.5 rounded-lg transition-all ${
                      txFilter === f ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    {f === "ALL" ? "Tümü" : f === "SATIS" ? "Satış" : "Giriş"}
                  </button>
                ))}
              </div>
            </div>

            {/* İşlem Listesi */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {txLoading ? (
                <div className="flex flex-col items-center justify-center py-12 text-slate-400">
                  <RefreshCw className="w-6 h-6 animate-spin mb-2" />
                  <span className="text-xs">Yükleniyor...</span>
                </div>
              ) : filteredTransactions.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-slate-400 text-center">
                  <History className="w-8 h-8 mb-2 opacity-40" />
                  <p className="text-xs font-medium">Henüz hareket kaydı yok.</p>
                  <p className="text-[10px] mt-1 opacity-70">Supabase counter_transactions tablosu boş veya bağlantı yok.</p>
                </div>
              ) : (
                filteredTransactions.map((tx) => {
                  const { date, time } = formatDate(tx.created_at);
                  return (
                    <div
                      key={tx.id}
                      className="p-3 rounded-xl bg-white/80 border border-slate-200/80 shadow-sm space-y-1.5 hover:border-slate-300 transition-colors"
                    >
                      {/* Üst satır: badge + tarih/saat */}
                      <div className="flex items-center justify-between">
                        <TxBadge type={tx.type} />
                        <div className="flex items-center gap-1 text-[10px] text-slate-400 font-mono">
                          <Clock className="w-3 h-3" />
                          <span>{time}</span>
                          <span className="text-slate-300">•</span>
                          <span>{date}</span>
                        </div>
                      </div>

                      {/* Parça adı */}
                      <p className="text-xs font-bold text-slate-900 leading-tight">{tx.part_name}</p>
                      <p className="text-[10px] text-slate-500 font-mono">{tx.part_sku} • {tx.part_oem}</p>

                      {/* Adet + Fiyat */}
                      <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                        <span className="text-xs font-mono font-extrabold text-slate-900">
                          {tx.type === "SATIS" ? "-" : "+"}{tx.quantity} Adet
                        </span>
                        {tx.total_price > 0 && (
                          <span className="text-xs font-mono font-bold text-slate-700">
                            {tx.total_price.toLocaleString("tr-TR")} ₺
                          </span>
                        )}
                      </div>

                      {/* Not (varsa) */}
                      {tx.notes && (
                        <p className="text-[10px] text-slate-400 italic truncate">{tx.notes}</p>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Panel Alt */}
            {filteredTransactions.length > 0 && (
              <div className="p-3 border-t border-slate-100 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => handleExportExcel()}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Geçmişi Excel'e Aktar
                </button>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* ── YENİ PARÇA EKLEME MODALI ──────────────────────────────────────── */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl liquid-glass-modal p-5 sm:p-8 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-slate-900 text-white">
                  <Plus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900">Yeni Parça Kartı Aç</h3>
                  <p className="text-xs text-slate-500">Envantere yeni parça ve raf lokasyonu ekleyin</p>
                </div>
              </div>
              <button type="button" onClick={() => setIsAddModalOpen(false)} className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddPartSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Parça Adı *</label>
                  <Input required placeholder="Örn: Arka Fren Diski" value={newPart.name} onChange={(e) => setNewPart({ ...newPart, name: e.target.value })} className="h-10 liquid-glass-input text-xs" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">OEM Numarası *</label>
                  <Input required placeholder="Örn: 1K0615601AA" value={newPart.oem_number} onChange={(e) => setNewPart({ ...newPart, oem_number: e.target.value })} className="h-10 liquid-glass-input text-xs font-mono uppercase" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Marka</label>
                  <Input placeholder="Örn: Brembo, Bosch" value={newPart.brand} onChange={(e) => setNewPart({ ...newPart, brand: e.target.value })} className="h-10 liquid-glass-input text-xs" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Kategori</label>
                  <select value={newPart.category} onChange={(e) => setNewPart({ ...newPart, category: e.target.value })} className="w-full h-10 rounded-xl liquid-glass-input px-3 text-xs text-slate-800 outline-none">
                    <option value="Genel / Diğer">Genel / Diğer</option>
                    <option value="Fren Sistemi">Fren Sistemi</option>
                    <option value="Filtre Grubu">Filtre Grubu</option>
                    <option value="Motor Parçaları">Motor Parçaları</option>
                    <option value="Süspansiyon">Süspansiyon</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Hedef Raf (Opsiyonel)</label>
                  <Input placeholder="Örn: D1-A-04-02" value={newPart.shelf} onChange={(e) => setNewPart({ ...newPart, shelf: e.target.value })} className="h-10 liquid-glass-input text-xs font-mono uppercase" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Özel SKU (Opsiyonel)</label>
                  <Input placeholder="Boş bırakılırsa oto üretilir" value={newPart.hkn_sku} onChange={(e) => setNewPart({ ...newPart, hkn_sku: e.target.value })} className="h-10 liquid-glass-input text-xs font-mono uppercase" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Başlangıç Stoğu</label>
                  <Input type="number" min="0" value={newPart.quantity} onFocus={(e) => e.target.select()} onChange={(e) => setNewPart({ ...newPart, quantity: e.target.value === "" ? "" : Number(e.target.value) })} className="h-10 liquid-glass-input text-xs font-mono" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Kritik Eşik</label>
                  <Input type="number" min="1" value={newPart.critical_threshold} onFocus={(e) => e.target.select()} onChange={(e) => setNewPart({ ...newPart, critical_threshold: e.target.value === "" ? "" : Number(e.target.value) })} className="h-10 liquid-glass-input text-xs font-mono" />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Satış Fiyatı (TL) *</label>
                <Input type="number" min="0" value={newPart.sale_price} onFocus={(e) => e.target.select()} onChange={(e) => setNewPart({ ...newPart, sale_price: e.target.value === "" ? "" : Number(e.target.value) })} className="h-10 liquid-glass-input text-xs font-mono" required />
              </div>
              <div className="flex gap-2 pt-3 border-t border-slate-200">
                <Button type="button" variant="outline" onClick={() => setIsAddModalOpen(false)} className="w-1/2 h-11 rounded-xl bg-white border-slate-200">Vazgeç</Button>
                <Button type="submit" className="w-1/2 h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold">Parçayı Kaydet</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── PARÇA DETAY MODALI ────────────────────────────────────────────── */}
      {selectedPart && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl liquid-glass-modal p-5 sm:p-8 space-y-6">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <span className="px-2.5 py-0.5 rounded bg-slate-100 text-slate-800 font-mono text-xs font-bold">{selectedPart.hkn_sku}</span>
                <h3 className="text-lg font-bold text-slate-900 mt-1.5">{selectedPart.name}</h3>
                <p className="text-xs text-slate-500 font-mono mt-0.5">OEM: {selectedPart.oem_number}</p>
              </div>
              <button type="button" onClick={() => setSelectedPart(null)} className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {(() => {
              const loc = getPartLocationStocks(selectedPart, hknStocks, yedpaStocks, saliCumaStocks);
              return (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="p-2.5 rounded-2xl bg-indigo-50/80 border border-indigo-200 text-center">
                      <span className="text-[10px] text-indigo-700 block font-bold uppercase">🏢 Merkez</span>
                      <span className="text-xl font-black font-mono text-indigo-950">{loc.hkn}</span>
                    </div>
                    <div className="p-2.5 rounded-2xl bg-blue-50/80 border border-blue-200 text-center">
                      <span className="text-[10px] text-blue-700 block font-bold uppercase">🏪 Yedpa</span>
                      <span className="text-xl font-black font-mono text-blue-950">{loc.yedpa}</span>
                    </div>
                    <div className="p-2.5 rounded-2xl bg-emerald-50/80 border border-emerald-200 text-center">
                      <span className="text-[10px] text-emerald-700 block font-bold uppercase">🚚 Salı-Cuma</span>
                      <span className="text-xl font-black font-mono text-emerald-950">{loc.sali_cuma}</span>
                    </div>
                    <div className="p-2.5 rounded-2xl bg-slate-100 border border-slate-200 text-center">
                      <span className="text-[10px] text-slate-600 block font-bold uppercase">🌐 Toplam</span>
                      <span className="text-xl font-black font-mono text-slate-900">{loc.total}</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-700">
                        Canlı Stok Adedi Ayarla ({locationFilter === "ALL" ? "Merkez / Genel" : locationFilter === "HKN" ? "Merkez" : locationFilter === "YEDPA" ? "Yedpa" : "Salı-Cuma"})
                      </label>
                      <span className="text-[11px] text-slate-400 font-mono">
                        Seçili Konum: <strong>{locationFilter === "ALL" ? "HKN (Merkez)" : locationFilter}</strong>
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-100/80 border border-slate-200">
                      <button type="button" onClick={() => handleStockUpdate(selectedPart.id, -1)} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-rose-600 hover:bg-rose-50 border border-slate-200 font-bold text-xs shadow-sm active:scale-95 transition-all">
                        <MinusCircle className="w-4 h-4" />
                        <span>1 Eksilt</span>
                      </button>
                      <div className="text-center font-mono">
                        <span className="text-2xl font-black text-slate-900">{loc.total}</span>
                        <span className="text-xs text-slate-500 ml-1">{selectedPart.unit || "ADET"} (Toplam)</span>
                      </div>
                      <button type="button" onClick={() => handleStockUpdate(selectedPart.id, 1)} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 font-bold text-xs shadow-sm active:scale-95 transition-all">
                        <PlusCircle className="w-4 h-4" />
                        <span>1 Ekle</span>
                      </button>
                    </div>
                  </div>
                </>
              );
            })()}

            {selectedPart.compatibility.length > 0 && (
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-700 block">Uyumlu Araçlar</span>
                <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                  {selectedPart.compatibility.map((comp, i) => (
                    <div key={i} className="flex items-center justify-between p-2 rounded-xl bg-white border border-slate-200 text-xs">
                      <span className="font-semibold text-slate-900">{comp.make} {comp.model}</span>
                      <span className="font-mono text-slate-500 text-[11px]">{comp.years} ({comp.engine_code ?? "Genel"})</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <Button type="button" onClick={() => setSelectedPart(null)} className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold">
              Tamam
            </Button>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* DIŞA AKTARMA ÖNCESİ STOK ADEDİ FİLTRELEME MODALI (EXCEL & PDF) */}
      {/* ------------------------------------------------------------- */}
      {isExportFilterModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-white shadow-2xl border border-slate-200 p-5 sm:p-8 space-y-6">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className={`p-2.5 rounded-2xl ${
                  exportTargetType === "EXCEL" ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-indigo-50 text-indigo-700 border border-indigo-200"
                }`}>
                  {exportTargetType === "EXCEL" ? <Download className="w-5 h-5" /> : <Printer className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900">
                    {exportTargetType === "EXCEL" ? "Excel (.xlsx) İndirme Filtresi" : "PDF / Yazdırma Filtresi"}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">İndirmeden önce stok adedine göre filtre uygulayın</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsExportFilterModalOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Filtre Seçenekleri */}
            <div className="space-y-3">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                Hangi Stoklar Döküme Dahil Edilsin?
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[
                  { id: "ALL", label: "Tüm Stoklar (Filtresiz)", desc: "Mevcut tüm liste" },
                  { id: "EXACT_1", label: "Sadece 1 Adet Kalanlar", desc: "Stoğu tam 1 olanlar" },
                  { id: "EXACT_2", label: "Sadece 2 Adet Kalanlar", desc: "Stoğu tam 2 olanlar" },
                  { id: "EXACT_3", label: "Sadece 3 Adet Kalanlar", desc: "Stoğu tam 3 olanlar" },
                  { id: "CRITICAL", label: "Kritik Seviyedekiler", desc: "Kritik eşiğin altında" },
                  { id: "OUT", label: "Tükenenler (0 Adet)", desc: "Stoğu sıfır olanlar" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setExportStockFilterMode(opt.id as any)}
                    className={`p-3 rounded-2xl border text-left transition-all ${
                      exportStockFilterMode === opt.id
                        ? "bg-orange-50 border-orange-500 ring-2 ring-orange-500/20 text-orange-900 font-bold"
                        : "bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100 font-medium"
                    }`}
                  >
                    <div className="text-xs font-bold">{opt.label}</div>
                    <div className="text-[10px] text-slate-400">{opt.desc}</div>
                  </button>
                ))}
              </div>

              {/* Özel Adet Seçeneği */}
              <div
                onClick={() => setExportStockFilterMode("CUSTOM")}
                className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
                  exportStockFilterMode === "CUSTOM"
                    ? "bg-orange-50 border-orange-500 ring-2 ring-orange-500/20"
                    : "bg-slate-50/70 border-slate-200 hover:bg-slate-100"
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900">Özel Stok Adedi Gir</div>
                    <div className="text-[10px] text-slate-500">İstediğiniz tam adet sayısına göre filtreleyin</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      min="0"
                      value={exportCustomQty}
                      onFocus={() => setExportStockFilterMode("CUSTOM")}
                      onChange={(e) => {
                        setExportStockFilterMode("CUSTOM");
                        setExportCustomQty(e.target.value === "" ? "" : Number(e.target.value));
                      }}
                      className="w-20 h-9 text-xs font-mono font-bold bg-white text-center rounded-xl"
                      placeholder="Adet"
                    />
                    <span className="text-xs font-bold text-slate-500">Adet</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Seçim Önizleme Bilgisi */}
            {(() => {
              const matchedCount = getExportItems(exportStockFilterMode, exportCustomQty).length;
              return (
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                  <span className="text-slate-600 font-medium">Filtreye Uyan Parça Sayısı:</span>
                  <span className="font-mono font-black text-orange-600 text-sm">{matchedCount} Parça</span>
                </div>
              );
            })()}

            {/* Aksiyon Butonları */}
            <div className="flex gap-2 pt-3 border-t border-slate-100">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsExportFilterModalOpen(false)}
                className="w-1/2 h-11 rounded-xl bg-white border-slate-200 text-xs font-bold"
              >
                Vazgeç
              </Button>
              <Button
                type="button"
                onClick={() => {
                  const items = getExportItems(exportStockFilterMode, exportCustomQty);
                  const labelMap: Record<string, string> = {
                    ALL: "Tüm Stoklar",
                    EXACT_1: "1 Adet Kalanlar",
                    EXACT_2: "2 Adet Kalanlar",
                    EXACT_3: "3 Adet Kalanlar",
                    CRITICAL: "Kritik Stoktakiler",
                    OUT: "Tükenenler",
                    CUSTOM: `${exportCustomQty || 0} Adet Olanlar`,
                  };
                  const label = labelMap[exportStockFilterMode] || "Filtreli";

                  setIsExportFilterModalOpen(false);
                  if (exportTargetType === "EXCEL") {
                    handleExportExcel(items, label);
                  } else {
                    handlePrintPDF(items, label);
                  }
                }}
                className={`w-1/2 h-11 rounded-xl text-white text-xs font-bold shadow-md ${
                  exportTargetType === "EXCEL" ? "bg-emerald-600 hover:bg-emerald-700" : "bg-indigo-600 hover:bg-indigo-700"
                }`}
              >
                {exportTargetType === "EXCEL" ? "Excel Olarak İndir" : "PDF Olarak Aç / Yazdır"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
