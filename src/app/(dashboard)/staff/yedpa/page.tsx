"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { BarcodeScanner } from "@/components/barcode/barcode-scanner";
import { BarcodeListener } from "@/components/barcode/barcode-listener";
import {
  getPartsWithInventory,
  createCounterTransaction,
  matchPart,
  createPartInDb,
  deletePartFromDb,
  updatePartStockInDb,
  subscribeToPartsUpdates,
} from "@/lib/supabase/db-service";
import { PartWithInventory } from "@/types/inventory";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Package,
  QrCode,
  Search,
  Store,
  Plus,
  Minus,
  CheckCircle2,
  RefreshCcw,
  Camera,
  Layers,
  ArrowDownRight,
  ArrowUpRight,
  Sparkles,
  MapPin,
  Flame,
  PlusCircle,
  X,
  History,
  FileSpreadsheet,
  Trash2,
  Download,
  Printer,
  Truck,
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

export default function YedpaBranchPage() {
  const [catalog, setCatalog] = useState<PartWithInventory[]>([]);
  const [manualCode, setManualCode] = useState<string>("");
  const [activePart, setActivePart] = useState<PartWithInventory | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showScanner, setShowScanner] = useState(false); // Kamera tarayıcı
  const [customQty, setCustomQty] = useState<number | "">(1);
  const activePartCardRef = useRef<HTMLDivElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // 3 Ayrı Bağımsız Depo / Şube Stok Haritası (HKN Merkez, Yedpa Şube, Salı-Cuma)
  const [hknStocks, setHknStocks] = useState<Record<string, number>>(() => readStorageMap(HKN_STORAGE_KEY));
  const [yedpaStocks, setYedpaStocks] = useState<Record<string, number>>(() => readStorageMap(YEDPA_STORAGE_KEY));
  const [saliCumaStocks, setSaliCumaStocks] = useState<Record<string, number>>(() => readStorageMap(SALI_CUMA_STORAGE_KEY));

  // Liste Arama ve Filtre State
  const [listSearch, setListSearch] = useState("");
  const [listFilter, setListFilter] = useState<"ALL" | "IN_STOCK" | "OUT_OF_STOCK">("ALL");
  const [locationFilter, setLocationFilter] = useState<StockLocationType>("YEDPA");

  // Dışa Aktarma (PDF / Excel) Öncesi Stok Adet Filtresi Modalı
  const [isExportFilterModalOpen, setIsExportFilterModalOpen] = useState(false);
  const [exportTargetType, setExportTargetType] = useState<"PDF" | "EXCEL">("PDF");
  const [exportStockFilterMode, setExportStockFilterMode] = useState<"ALL" | "EXACT_1" | "EXACT_2" | "EXACT_3" | "CRITICAL" | "OUT" | "CUSTOM">("ALL");
  const [exportCustomQty, setExportCustomQty] = useState<number | "">(1);

  // Yeni Parça Ekleme Modalı
  const [isAddPartModalOpen, setIsAddPartModalOpen] = useState(false);
  const [newPartForm, setNewPartForm] = useState({
    name: "",
    brand: "",
    oem_number: "",
    category: "Genel / Diğer",
    salePrice: "" as number | "",
    initialYedpaQty: 5 as number | "",
  });

  // Yedpa Hareket Günlüğü
  const [movementLogs, setMovementLogs] = useState<
    Array<{
      id: string;
      time: string;
      partName: string;
      type: "GIRIS" | "CIKIS";
      qty: number;
      newStock: number;
    }>
  >([]);

  // Güvenilir ve kesintisiz Bip sesi
  const playBeep = useCallback(() => {
    try {
      if (typeof window === "undefined") return;
      if (!audioCtxRef.current) {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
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
      console.warn("playBeep notice:", e);
    }
  }, []);

  const showToast = (msg: string) => {
    setActionMessage(msg);
    setTimeout(() => setActionMessage(null), 4000);
  };

  // Canlı Supabase Verilerini Çek (activePart bağımlılığı kaldırıldı -> kendi kendine yenilenme döngüsü engellendi)
  // Canlı Supabase Verilerini Çek
  const loadData = useCallback(async (force = false) => {
    setIsLoading(true);
    try {
      const parts = await getPartsWithInventory(force);
      if (parts) {
        setCatalog(parts);
        setActivePart((prev) => {
          if (!prev) return null;
          const match = parts.find((p) => p.id === prev.id);
          return match || null;
        });
      }
    } catch (e) {
      console.error("Yedpa load error:", e);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Sayfa açıldığında ve diğer bilgisayarlardan (PC'lerden) parça/stok eklendiğinde ANINDA EŞİTLE
  useEffect(() => {
    loadData(true);

    const handleSyncLocationMaps = () => {
      setHknStocks(readStorageMap(HKN_STORAGE_KEY));
      setYedpaStocks(readStorageMap(YEDPA_STORAGE_KEY));
      setSaliCumaStocks(readStorageMap(SALI_CUMA_STORAGE_KEY));
    };

    const handleFreshParts = (freshParts: PartWithInventory[]) => {
      if (!freshParts || freshParts.length === 0) return;
      setCatalog(freshParts);
      setActivePart((prev) => {
        if (!prev) return null;
        return freshParts.find((p) => p.id === prev.id) || null;
      });
      handleSyncLocationMaps();
    };

    const unsubscribe = subscribeToPartsUpdates((freshParts) => {
      handleFreshParts(freshParts);
    });

    const handleStorage = (e: StorageEvent) => {
      if (
        e.key === HKN_STORAGE_KEY ||
        e.key === YEDPA_STORAGE_KEY ||
        e.key === SALI_CUMA_STORAGE_KEY
      ) {
        handleSyncLocationMaps();
      }
    };

    const handleStockUpdate = () => {
      handleSyncLocationMaps();
      loadData(true);
    };

    const handlePartsUpdatedEvent = (e: any) => {
      if (e?.detail) {
        handleFreshParts(e.detail);
      } else {
        loadData(true);
      }
    };

    window.addEventListener("storage", handleStorage);
    window.addEventListener("hkn_stock_updated", handleStockUpdate);
    window.addEventListener("hkn_location_stocks_updated", handleSyncLocationMaps);
    window.addEventListener("hkn_parts_updated", handlePartsUpdatedEvent);

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        bc = new BroadcastChannel("hkn_stock_channel");
        bc.onmessage = (ev) => {
          if (ev.data?.type === "LOCATION_STOCK_CHANGED" || ev.data?.type === "STOCK_SYNC") {
            handleSyncLocationMaps();
            loadData(true);
          }
        };
      } catch {}
    }

    return () => {
      unsubscribe();
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("hkn_stock_updated", handleStockUpdate);
      window.removeEventListener("hkn_location_stocks_updated", handleSyncLocationMaps);
      window.removeEventListener("hkn_parts_updated", handlePartsUpdatedEvent);
      if (bc) bc.close();
    };
  }, [loadData]);

  // 3 Ayrı Depo / Şube Stoğunu Getir (HKN, Yedpa, Salı-Cuma)
  const getLocStocks = useCallback(
    (part: PartWithInventory) => {
      return getPartLocationStocks(part, hknStocks, yedpaStocks, saliCumaStocks);
    },
    [hknStocks, yedpaStocks, saliCumaStocks]
  );

  // Yedpa şube stoğunu oku (Ayrı bağımsız Yedpa havuzundan)
  const getYedpaStock = useCallback((part: PartWithInventory): number => {
    return getLocStocks(part).yedpa;
  }, [getLocStocks]);

  // Seçilen parçayı aktifleştir ve karta yumuşakça odaklan
  const handleSelectPart = (part: PartWithInventory) => {
    setActivePart(part);
    playBeep();
    showToast(`"${part.name}" seçildi. Yukarıdaki panelden şube stoğunu yönetebilirsiniz.`);
    setTimeout(() => {
      activePartCardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 50);
  };

  // Parçayı ve Stoğu KALICI Olarak Silme (Sayfa yenilense de ASLA geri gelmez)
  const handleDeletePart = async (part: PartWithInventory) => {
    const confirmMsg = `"${part.name}" (${part.oem_number}) parçasını ve tüm kayıtlarını sistemden KALICI OLARAK SİLMEK istediğinize emin misiniz?\n\nBu işlem geri alınamaz ve sayfa yenilendiğinde parça tekrar gelmeyecektir.`;
    if (!window.confirm(confirmMsg)) return;

    try {
      // 1. Supabase / db-service'ten ve kara listeden kalıcı sil
      await deletePartFromDb(part.id);

      // 2. Lokal katalogdan derhal çıkar
      setCatalog((prev) => prev.filter((p) => p.id !== part.id));

      // 3. Stok haritalarından temizle
      const updatedHkn = { ...hknStocks };
      delete updatedHkn[part.id];
      setHknStocks(updatedHkn);
      writeStorageMap(HKN_STORAGE_KEY, updatedHkn);

      const updatedYedpa = { ...yedpaStocks };
      delete updatedYedpa[part.id];
      setYedpaStocks(updatedYedpa);
      writeStorageMap(YEDPA_STORAGE_KEY, updatedYedpa);

      const updatedSaliCuma = { ...saliCumaStocks };
      delete updatedSaliCuma[part.id];
      setSaliCumaStocks(updatedSaliCuma);
      writeStorageMap(SALI_CUMA_STORAGE_KEY, updatedSaliCuma);

      // 4. Eğer aktif parça buysa kapat
      if (activePart?.id === part.id) {
        setActivePart(null);
      }

      playBeep();
      showToast(`"${part.name}" kalıcı olarak silindi.`);
    } catch (e: any) {
      showToast(`Silme sırasında hata: ${e?.message || "Bilinmeyen hata"}`);
    }
  };

  // Şube Stoğunu Sıfırla (0 Yap - Merkez ve Salı-Cuma stoklarına dokunmadan sadece Yedpa stoğunu boşaltır)
  const handleZeroStock = async (part: PartWithInventory) => {
    const confirmMsg = `"${part.name}" (${part.oem_number}) parçasının Yedpa şube stoğunu SIFIRLAMAK (0 Adet) istediğinize emin misiniz?\n\n(Merkez ve Salı-Cuma depolarındaki stoklar korunur, sadece Yedpa şube stoğu 0 yapılır)`;
    if (!window.confirm(confirmMsg)) return;

    try {
      const curLoc = getLocStocks(part);
      const updated = updateLocationStock(part.id, "YEDPA", 0);
      setYedpaStocks(readStorageMap(YEDPA_STORAGE_KEY));

      // Supabase veritabanında toplam stoğu güncelle
      await updatePartStockInDb(part.id, updated.total);

      // Stok çıkış hareketi yaz
      if (curLoc.yedpa > 0) {
        try {
          await createCounterTransaction({
            part_id: part.id,
            sku: part.sku || part.hkn_sku,
            oem_number: part.oem_number,
            type: "SATIS",
            payment_method: "NAKIT_KART",
            quantity: curLoc.yedpa,
            unit_price: part.sale_price || part.sale_price_try || 0,
            total_price: (part.sale_price || 0) * curLoc.yedpa,
            shelf_code: "YEDPA",
            notes: `Yedpa Şubesi Stoğu Sıfırlandı (-${curLoc.yedpa})`,
            target_stock: updated.total,
          });
        } catch (err) {}
      }

      // Lokal katalog state güncelle
      setCatalog((prev) =>
        prev.map((p) =>
          p.id === part.id ? { ...p, stock_quantity: updated.total, available_stock: updated.total, total_stock: updated.total } : p
        )
      );

      if (activePart?.id === part.id) {
        setActivePart((prev) => (prev ? { ...prev, stock_quantity: updated.total, available_stock: updated.total, total_stock: updated.total } : null));
      }

      playBeep();
      showToast(`"${part.name}" Yedpa şube stoğu başarıyla sıfırlandı (0 Adet).`);
    } catch (e: any) {
      showToast(`Hata: ${e?.message || "İşlem başarısız"}`);
    }
  };

  // Yedpa Şube Stok Artır / Azalt (Bağımsız Yedpa Stoğu)
  const handleYedpaStock = async (delta: number, specificPart?: PartWithInventory) => {
    const targetPart = specificPart || activePart;
    if (!targetPart) {
      showToast("Lütfen önce bir parça seçin.");
      return;
    }

    const curLoc = getLocStocks(targetPart);
    const newYedpa = Math.max(0, curLoc.yedpa + delta);
    if (newYedpa === curLoc.yedpa && delta < 0) {
      showToast("Yedpa şube stoğu zaten 0 adet, daha fazla düşürülemez.");
      return;
    }

    try {
      // Bağımsız Yedpa stok havuzunu güncelle (Merkez ve Salı-Cuma stokları korunur)
      const updated = updateLocationStock(targetPart.id, "YEDPA", newYedpa);
      setYedpaStocks(readStorageMap(YEDPA_STORAGE_KEY));

      // Supabase'deki toplam stoğu senkronize et
      await updatePartStockInDb(targetPart.id, updated.total);

      try {
        await createCounterTransaction({
          part_id: targetPart.id,
          sku: targetPart.sku || targetPart.hkn_sku,
          oem_number: targetPart.oem_number,
          type: delta < 0 ? "SATIS" : "GIRIS",
          payment_method: delta < 0 ? "CASH" : "TEDARIKCI_FATURA",
          quantity: Math.abs(delta),
          unit_price: targetPart.sale_price || targetPart.sale_price_try || 0,
          total_price: (targetPart.sale_price || 0) * Math.abs(delta),
          shelf_code: "YEDPA",
          notes: `Yedpa Şube Stok ${delta > 0 ? `Girişi (+${delta})` : `Çıkışı (${delta})`}`,
          target_stock: updated.total,
        });
      } catch {}

      const updatedPart: PartWithInventory = {
        ...targetPart,
        stock_quantity: updated.total,
        available_stock: updated.total,
        total_stock: updated.total,
      };

      setCatalog((prev) =>
        prev.map((p) => (p.id === targetPart.id ? updatedPart : p))
      );
      if (activePart?.id === targetPart.id) {
        setActivePart(updatedPart);
      }

      playBeep();
      showToast(
        `${delta > 0 ? `+${delta}` : delta} adet güncellendi. Yeni Yedpa Stoğu: ${newYedpa} Adet (Toplam: ${updated.total})`
      );
    } catch (e: any) {
      showToast(`Stok güncelleme hatası: ${e?.message || "Bilinmeyen hata"}`);
    }
  };

  // Dışa Aktarma Filtresini Uygula (Seçilen stok adedine göre)
  const getExportItems = (mode: string, customVal: number | "") => {
    return filteredCatalog.filter((p) => {
      const stock = getYedpaStock(p);
      if (mode === "EXACT_1") return stock === 1;
      if (mode === "EXACT_2") return stock === 2;
      if (mode === "EXACT_3") return stock === 3;
      if (mode === "CRITICAL") return stock > 0 && stock <= (p.critical_stock_threshold || 3);
      if (mode === "OUT") return stock === 0;
      if (mode === "CUSTOM") {
        const target = Number(customVal) || 0;
        return stock === target;
      }
      return true; // "ALL"
    });
  };

  // Excel (CSV UTF-8 BOM) İndir
  const handleExportExcel = (overrideItems?: typeof filteredCatalog, filterLabel?: string) => {
    const items = overrideItems || filteredCatalog;
    const headers = [
      "Parça Adı",
      "Marka",
      "OEM No",
      "SKU / Barkod",
      "Kategori",
      "Yedpa Şube Stoğu",
      "Salı - Cuma Stoğu",
      "Merkez (HKN) Stoğu",
      "Toplam Mevcut Stok",
      "Satış Fiyatı (TL)",
    ];
    const rows = items.map((p) => {
      const loc = getLocStocks(p);
      return [
        `"${p.name.replace(/"/g, '""')}"`,
        `"${p.brand.replace(/"/g, '""')}"`,
        p.oem_number,
        p.sku || p.hkn_sku,
        `"${(p.category || "Genel / Diğer").replace(/"/g, '""')}"`,
        loc.yedpa,
        loc.sali_cuma,
        loc.hkn,
        loc.total,
        p.sale_price || p.sale_price_try || 0,
      ];
    });

    const csvContent = "\uFEFF" + [headers.join(";"), ...rows.map((r) => r.join(";"))].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `HKN_Yedpa_Sube_Stok_Listesi_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast(`Yedpa şube stok listesi (${items.length} parça${filterLabel ? ` - ${filterLabel}` : ""}) Excel formatında indirildi.`);
  };

  // PDF / Resmi A4 Envanter Listesi Yazdır (Ekran görüntüsü yerine profesyonel A4 döküm penceresi)
  const handlePrintPDF = (overrideItems?: typeof filteredCatalog, filterLabel?: string) => {
    const items = overrideItems || filteredCatalog;
    const printWindow = window.open("", "_blank", "width=1050,height=800");
    if (!printWindow) {
      window.print();
      return;
    }

    const todayStr = new Date().toLocaleDateString("tr-TR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
    const timeStr = new Date().toLocaleTimeString("tr-TR", {
      hour: "2-digit",
      minute: "2-digit",
    });
    const reportNo = `HKN-YDP-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(100 + Math.random() * 900)}`;

    const totalItems = items.length;
    const totalYedpaQty = items.reduce((sum, p) => sum + getLocStocks(p).yedpa, 0);
    const totalAllQty = items.reduce((sum, p) => sum + getLocStocks(p).total, 0);
    const totalValue = items.reduce(
      (sum, p) => sum + getLocStocks(p).yedpa * (p.sale_price || p.sale_price_try || 0),
      0
    );

    const rowsHtml = items
      .map((p, idx) => {
        const loc = getLocStocks(p);
        const price = p.sale_price || p.sale_price_try || 0;
        const lineTotal = loc.yedpa * price;
        return `
        <tr>
          <td style="text-align:center;font-weight:bold;color:#64748b;">${idx + 1}</td>
          <td style="font-family:monospace;font-weight:700;color:#0f172a;">${p.oem_number || "-"}</td>
          <td style="font-family:monospace;color:#475569;">${p.sku || p.hkn_sku || "-"}</td>
          <td style="font-weight:600;color:#0f172a;">${p.name}</td>
          <td style="color:#334155;">${p.brand || "-"}</td>
          <td style="color:#64748b;">${p.category || "Genel"}</td>
          <td style="text-align:center;font-family:monospace;font-weight:bold;font-size:12px;color:${loc.yedpa > 0 ? "#0284c7" : "#e11d48"};">
            ${loc.yedpa}
          </td>
          <td style="text-align:center;font-family:monospace;color:#059669;font-weight:600;">
            ${loc.sali_cuma}
          </td>
          <td style="text-align:center;font-family:monospace;color:#4f46e5;font-weight:600;">
            ${loc.hkn}
          </td>
          <td style="text-align:center;font-family:monospace;font-weight:800;color:#0f172a;background:#f8fafc;">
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
        <title>Yedpa Şubesi Stok Raporu - HKN Otomotiv</title>
        <style>
          @page {
            size: A4 portrait;
            margin: 12mm 12mm 15mm 12mm;
          }
          * {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
            color: #0f172a;
            background: #fff;
            margin: 0;
            padding: 24px;
            font-size: 11px;
            line-height: 1.4;
          }
          .no-print-bar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 12px 18px;
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 12px;
            margin-bottom: 20px;
          }
          .btn-print {
            background: #1e293b;
            color: #fff;
            border: none;
            padding: 8px 18px;
            border-radius: 8px;
            font-weight: 700;
            font-size: 13px;
            cursor: pointer;
          }
          .btn-close {
            background: #e2e8f0;
            color: #334155;
            border: none;
            padding: 8px 14px;
            border-radius: 8px;
            font-weight: 600;
            font-size: 12px;
            cursor: pointer;
            margin-left: 8px;
          }
          .header-box {
            border-bottom: 2px solid #0f172a;
            padding-bottom: 12px;
            margin-bottom: 14px;
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
          }
          .company-title {
            font-size: 18px;
            font-weight: 900;
            letter-spacing: -0.5px;
            color: #0f172a;
            margin: 0 0 3px 0;
          }
          .sub-title {
            font-size: 13px;
            font-weight: 800;
            color: #2563eb;
            margin: 0 0 4px 0;
          }
          .company-desc {
            font-size: 10px;
            color: #64748b;
            margin: 0;
          }
          .meta-box {
            text-align: right;
            font-size: 10px;
            color: #475569;
          }
          .meta-box strong {
            color: #0f172a;
          }
          .kpi-grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 12px;
            margin-bottom: 16px;
          }
          .kpi-card {
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            padding: 10px 14px;
            border-radius: 8px;
          }
          .kpi-label {
            font-size: 10px;
            text-transform: uppercase;
            font-weight: 700;
            color: #64748b;
          }
          .kpi-val {
            font-size: 16px;
            font-weight: 900;
            color: #0f172a;
            font-family: monospace;
            margin-top: 2px;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 8px;
            font-size: 10.5px;
          }
          thead {
            display: table-header-group;
          }
          th {
            background: #f1f5f9;
            color: #334155;
            font-weight: 800;
            text-transform: uppercase;
            font-size: 9.5px;
            border: 1px solid #cbd5e1;
            padding: 7px 8px;
            text-align: left;
          }
          td {
            border: 1px solid #e2e8f0;
            padding: 6px 8px;
            vertical-align: middle;
          }
          tr:nth-child(even) td {
            background: #f8fafc;
          }
          tfoot tr td {
            background: #e2e8f0;
            font-weight: 800;
            border: 1px solid #cbd5e1;
            padding: 8px;
            font-size: 11px;
          }
          .sign-area {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 40px;
            margin-top: 36px;
            page-break-inside: avoid;
          }
          .sign-card {
            border: 1px dashed #94a3b8;
            border-radius: 8px;
            padding: 14px 18px;
            min-height: 85px;
          }
          .sign-title {
            font-size: 11px;
            font-weight: 800;
            color: #0f172a;
            margin-bottom: 4px;
          }
          .sign-subtitle {
            font-size: 9.5px;
            color: #64748b;
          }
          .footer-note {
            margin-top: 24px;
            text-align: center;
            font-size: 9px;
            color: #94a3b8;
            border-top: 1px solid #f1f5f9;
            padding-top: 10px;
          }
          @media print {
            .no-print-bar {
              display: none !important;
            }
            body {
              padding: 0;
            }
          }
        </style>
      </head>
      <body>
        <div class="no-print-bar">
          <div>
            <strong style="font-size:13px;color:#0f172a;">Yedpa Şubesi Stok & Envanter Raporu</strong>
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
            <div class="sub-title">YEDPA TİCARET MERKEZİ ŞUBE ENVANTER & STOK RAPORU</div>
            <p class="company-desc">Yedpa Ticaret Merkezi / Ataşehir / İstanbul • Tel: (0216) 555 01 00</p>
          </div>
          <div class="meta-box">
            <div>Rapor No: <strong>${reportNo}</strong></div>
            <div>Tarih: <strong>${todayStr}</strong></div>
            <div>Saat: <strong>${timeStr}</strong></div>
            <div>Filtre: <strong>${listFilter === "ALL" ? "Tüm Liste" : listFilter === "IN_STOCK" ? "Sadece Stoktakiler" : "Tükenenler"}</strong></div>
          </div>
        </div>

        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Toplam Kalem Çeşidi</div>
            <div class="kpi-val">${totalItems} Çeşit</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Yedpa Şube Stoğu</div>
            <div class="kpi-val">${totalYedpaQty.toLocaleString("tr-TR")} Adet</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Genel Toplam (Tüm Depolar)</div>
            <div class="kpi-val">${totalAllQty.toLocaleString("tr-TR")} Adet</div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width:30px;text-align:center;">#</th>
              <th style="width:105px;">OEM No</th>
              <th style="width:95px;">SKU / Barkod</th>
              <th>Parça Adı</th>
              <th style="width:80px;">Marka</th>
              <th style="width:85px;">Kategori</th>
              <th style="width:65px;text-align:center;">Yedpa</th>
              <th style="width:65px;text-align:center;">Salı-Cuma</th>
              <th style="width:65px;text-align:center;">Merkez</th>
              <th style="width:65px;text-align:center;">Toplam</th>
              <th style="width:80px;text-align:right;">Birim Fiyat</th>
              <th style="width:90px;text-align:right;">Yedpa Tutar</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || `<tr><td colspan="12" style="text-align:center;padding:24px;color:#94a3b8;">Kayıt bulunamadı.</td></tr>`}
          </tbody>
          <tfoot>
            <tr>
              <td colspan="6" style="text-align:right;">GENEL TOPLAMLAR:</td>
              <td style="text-align:center;font-family:monospace;font-weight:900;color:#0284c7;">${totalYedpaQty.toLocaleString("tr-TR")}</td>
              <td colspan="2"></td>
              <td style="text-align:center;font-family:monospace;font-weight:900;background:#cbd5e1;">${totalAllQty.toLocaleString("tr-TR")}</td>
              <td></td>
              <td style="text-align:right;font-family:monospace;font-weight:900;">${totalValue.toLocaleString("tr-TR")} ₺</td>
            </tr>
          </tfoot>
        </table>

        <div class="sign-area">
          <div class="sign-card">
            <div class="sign-title">Düzenleyen / Şube Personeli</div>
            <div class="sign-subtitle">Ad Soyad: .....................................................</div>
            <div class="sign-subtitle" style="margin-top:20px;">İmza:</div>
          </div>
          <div class="sign-card">
            <div class="sign-title">Kontrol Eden / Şube Sorumlusu</div>
            <div class="sign-subtitle">Kaşe & İmza:</div>
          </div>
        </div>

        <div class="footer-note">
          İşbu envanter dökümü HKN Otomotiv B2B & Yedpa Şube Entegre Otomasyon Sistemi üzerinden anlık kayıtlarla üretilmiştir.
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

  // Yeni Parça Tanımla ve Yedpa Şubesine Ekle
  const handleCreateNewPart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPartForm.name || !newPartForm.oem_number) return;

    const price = Number(newPartForm.salePrice) || 0;
    const initialQty = Number(newPartForm.initialYedpaQty) || 0;
    const cleanOem = newPartForm.oem_number.trim().toUpperCase();
    const sku = `HKN-${Math.floor(1000 + Math.random() * 9000)}`;

    const res = await createPartInDb({
      hkn_sku: sku,
      oem_number: cleanOem,
      name: newPartForm.name.trim(),
      brand: newPartForm.brand.trim() || "Orijinal / Muadil",
      category: newPartForm.category,
      shelf_code: "YEDPA",
      initial_quantity: initialQty,
      critical_threshold: 2,
      sale_price: price,
      barcode: cleanOem,
    });

    const newId = res.data?.id || `p-${Date.now()}`;
    const newPartObj: PartWithInventory = {
      id: newId,
      sku: sku,
      hkn_sku: sku,
      name: newPartForm.name.trim(),
      brand: newPartForm.brand.trim() || "Orijinal / Muadil",
      oem_number: cleanOem,
      barcode: cleanOem,
      barcodes: [cleanOem],
      category: newPartForm.category,
      condition: "NEW_AFTERMARKET",
      unit: "ADET",
      sale_price: price,
      sale_price_try: price,
      cost_price: Math.round(price * 0.65),
      purchase_price_eur: Math.round((price * 0.65) / 38),
      critical_stock_threshold: 2,
      location_id: "loc-yedpa",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      stock_quantity: initialQty,
      total_stock: initialQty,
      available_stock: initialQty,
      quarantine_stock: 0,
      superseded_by_id: null,
      locations: [
        {
          location_id: `loc-yedpa-${Date.now()}`,
          location_code: "YEDPA",
          quantity: initialQty,
          status: "AVAILABLE",
        },
      ],
      compatibility: [],
    };

    const updatedCatalog = [newPartObj, ...catalog];
    setCatalog(updatedCatalog);
    setActivePart(newPartObj);

    // Yedpa stok haritasına kaydet
    updateLocationStock(newId, "YEDPA", initialQty);
    setYedpaStocks(readStorageMap(YEDPA_STORAGE_KEY));

    setIsAddPartModalOpen(false);
    setNewPartForm({
      name: "",
      brand: "",
      oem_number: "",
      category: "Genel / Diğer",
      salePrice: "",
      initialYedpaQty: 5,
    });

    showToast(`"${newPartObj.name}" Yedpa şube envanterine eklendi! (Stok: ${initialQty})`);
  };

  // Barkod / OEM Arama (el terminali ve kamera tarayıcıdan tetiklenir)
  const lookupBarcode = useCallback((code: string) => {
    if (!code) return;
    const cleanCode = code.trim();

    const match = catalog.find((p) => matchPart(p, cleanCode));

    if (match) {
      setActivePart(match);
      playBeep();
      showToast(`Barkod Eşleşti: ${match.name} (Şube Stoğu: ${getYedpaStock(match)})`);
      setTimeout(() => {
        activePartCardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 50);
    } else {
      setActivePart(null);
      showToast(`Parça bulunamadı: "${cleanCode}". Dilerseniz yeni ekleyebilirsiniz.`);
      setNewPartForm((prev) => ({
        ...prev,
        oem_number: cleanCode.toUpperCase(),
      }));
    }
  }, [catalog, getYedpaStock]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (manualCode.trim()) {
      lookupBarcode(manualCode);
      setManualCode("");
      setShowScanner(false);
    }
  };

  // Filtrelenmiş Yedpa Stok Listesi (Seçili Depo / Şube ve Durum Filtresine göre)
  const filteredCatalog = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return catalog.filter((p) => {
      const effectiveStock = getStockForLocation(p, locationFilter, hknStocks, yedpaStocks, saliCumaStocks);

      if (listFilter === "IN_STOCK" && effectiveStock <= 0) return false;
      if (listFilter === "OUT_OF_STOCK" && effectiveStock > 0) return false;

      if (!q) return true;
      return (
        (p.name && p.name.toLowerCase().includes(q)) ||
        (p.oem_number && p.oem_number.toLowerCase().includes(q)) ||
        (p.sku && p.sku.toLowerCase().includes(q)) ||
        (p.brand && p.brand.toLowerCase().includes(q)) ||
        (p.category && p.category.toLowerCase().includes(q))
      );
    });
  }, [catalog, listSearch, listFilter, locationFilter, hknStocks, yedpaStocks, saliCumaStocks]);

  // Yedpa Şubesi İstatistikleri
  const totalYedpaStockCount = useMemo(() => {
    return catalog.reduce((sum, p) => sum + getYedpaStock(p), 0);
  }, [catalog, getYedpaStock]);

  const totalYedpaActiveItems = useMemo(() => {
    return catalog.filter((p) => getYedpaStock(p) > 0).length;
  }, [catalog, getYedpaStock]);

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      {/* El Terminali & Barkod Dinleyici */}
      <BarcodeListener onScan={lookupBarcode} />

      {/* Sayfa Başlığı ve Aksiyonlar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-100 border border-blue-200 text-blue-800 text-xs font-bold mb-2">
            <Store className="w-3.5 h-3.5 text-blue-600" />
            <span>MÜSTAKİL ŞUBE YÖNETİMİ</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 flex items-center gap-3">
            Hakan Otomotiv <span className="text-blue-700">Yedpa Şubesi</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Yedpa şubesine özel bağımsız stok kontrolü, kamera/el terminali ile barkod okutma, stok ekleme/çıkarma ve tam liste takibi.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Button
            type="button"
            variant="outline"
            onClick={() => setShowScanner(!showScanner)}
            className={`gap-2 text-xs font-bold h-11 px-4 rounded-xl shadow-sm transition-all ${
              showScanner ? "bg-rose-50 text-rose-700 border-rose-200" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            <Camera className="w-4 h-4 text-blue-600" />
            <span>{showScanner ? "Kamerayı Kapat" : "Kamerayı Aç"}</span>
          </Button>

          <Button
            type="button"
            onClick={() => setIsAddPartModalOpen(true)}
            className="gap-2 text-xs font-bold h-11 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white shadow-md shadow-blue-700/20"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Yeni Ürün Tanımla</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() => loadData()}
            disabled={isLoading}
            className="gap-2 text-xs font-bold h-11 px-3.5 bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-xl"
            title="Veritabanını Yenile"
          >
            <RefreshCcw className={`w-4 h-4 text-slate-600 ${isLoading ? "animate-spin" : ""}`} />
            <span>Yenile</span>
          </Button>
        </div>
      </div>

      {/* ŞUBE ÖZET KARTLARI */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-3xl liquid-glass-card border-l-4 border-blue-600 space-y-1">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Yedpa Toplam Stok Miktarı</span>
          <div className="flex items-center justify-between">
            <span className="text-3xl font-black text-blue-700 font-mono">{totalYedpaStockCount} ADET</span>
            <span className="p-2.5 rounded-2xl bg-blue-50 text-blue-700">
              <Package className="w-5 h-5" />
            </span>
          </div>
          <p className="text-[11px] text-slate-400">Yedpa şubesinde fiziksel bulunan tüm parça adedi</p>
        </div>

        <div className="p-5 rounded-3xl liquid-glass-card border-l-4 border-emerald-600 space-y-1">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Stoktaki Kalem Çeşidi</span>
          <div className="flex items-center justify-between">
            <span className="text-3xl font-black text-emerald-700 font-mono">{totalYedpaActiveItems} Çeşit</span>
            <span className="p-2.5 rounded-2xl bg-emerald-50 text-emerald-700">
              <Layers className="w-5 h-5" />
            </span>
          </div>
          <p className="text-[11px] text-slate-400">Yedpa şubesinde stoğu sıfırdan büyük olan modeller</p>
        </div>

        <div className="p-5 rounded-3xl liquid-glass-card border-l-4 border-purple-600 space-y-1">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Şube Konumu</span>
          <div className="flex items-center justify-between">
            <span className="text-lg font-black text-purple-800">Yedpa Ticaret Merkezi</span>
            <span className="p-2.5 rounded-2xl bg-purple-50 text-purple-700">
              <Store className="w-5 h-5" />
            </span>
          </div>
          <p className="text-[11px] text-slate-400">Merkez depodan ayrı bağımsız şube stoğu</p>
        </div>
      </div>

      {/* KAMERA BARKOD TARAYICI */}
      {showScanner && (
        <div className="p-6 rounded-3xl liquid-glass-card space-y-3 animate-in fade-in-50">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <Camera className="w-5 h-5 text-blue-600" />
              <h3 className="text-sm font-bold text-slate-900">Yedpa Şubesi Kamera ile Barkod Okutma</h3>
            </div>
            <button
              type="button"
              onClick={() => setShowScanner(false)}
              className="p-1 rounded-lg hover:bg-slate-100 text-slate-400"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <BarcodeScanner onScan={lookupBarcode} />
          <p className="text-xs text-slate-500 text-center">
            Kamerayı parça barkoduna veya QR koduna tutun. Otomatik olarak okunup listelenecektir.
          </p>
        </div>
      )}

      {/* HIZLI ARAMA / EL TERMİNALİ ÇUBUĞU */}
      <div className="rounded-2xl liquid-glass-card p-4">
        <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-3.5 w-5 h-5 text-slate-400" />
            <Input
              autoFocus
              placeholder="El terminaliyle barkod okutun veya parça adı / OEM no yazın..."
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              className="pl-10 h-12 rounded-xl border-slate-300 text-sm font-semibold shadow-inner"
            />
          </div>
          <Button type="submit" className="h-12 px-6 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold">
            Sorgula
          </Button>
        </form>
      </div>

      {/* BİLDİRİM / TOAST */}
      {actionMessage && (
        <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 text-blue-950 flex items-center justify-between shadow-sm animate-in slide-in-from-top-3">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-blue-600" />
            <span className="font-bold text-sm">{actionMessage}</span>
          </div>
          <button type="button" onClick={() => setActionMessage(null)} className="text-blue-500 hover:text-blue-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* SEÇİLİ / OKUTULAN PARÇA VE YEDPA ŞUBE STOK İŞLEM KARTI */}
      {activePart && (
        <div ref={activePartCardRef} className="rounded-3xl p-6 sm:p-8 border-2 border-blue-300 shadow-xl bg-gradient-to-br from-blue-50/70 to-white space-y-6 animate-in fade-in-50 duration-200 scroll-mt-24">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-blue-100 pb-5">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="px-2.5 py-0.5 rounded-md bg-blue-100 text-blue-800 text-xs font-bold">
                  {activePart.brand}
                </span>
                <span className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-medium">
                  {activePart.category}
                </span>
              </div>
              <h2 className="text-2xl font-black text-slate-900">{activePart.name}</h2>
              <p className="text-xs text-slate-500 font-mono mt-1">
                OEM: <strong className="text-slate-900">{activePart.oem_number}</strong> | SKU:{" "}
                <strong className="text-slate-900">{activePart.hkn_sku}</strong>
              </p>
            </div>

            <div className="flex items-center gap-4">
              <div className="text-left sm:text-right">
                <span className="text-[11px] text-slate-400 block uppercase font-bold">Fiyat</span>
                <span className="text-2xl font-black font-mono text-emerald-600">
                  {(activePart.sale_price || activePart.sale_price_try || 0).toLocaleString("tr-TR")} ₺
                </span>
              </div>

              <div className="flex items-center gap-1.5 border-l border-blue-200 pl-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleDeletePart(activePart)}
                  className="h-10 px-3 rounded-xl text-xs font-bold text-rose-600 border-rose-200 hover:bg-rose-50 hover:border-rose-300 gap-1.5"
                  title="Parçayı ve Stoğu Sistemden Sil"
                >
                  <Trash2 className="w-4 h-4" />
                  <span className="hidden sm:inline">Stoğu Sil</span>
                </Button>

                <button
                  type="button"
                  onClick={() => setActivePart(null)}
                  className="p-2 rounded-xl hover:bg-slate-200/70 text-slate-400 hover:text-slate-700 transition-colors"
                  title="Kartı Kapat"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          {/* Şube Stok Paneli ve İşlem Butonları */}
          {(() => {
            const loc = getLocStocks(activePart);
            return (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-center">
                <div className="p-6 rounded-2xl bg-white border border-blue-100 shadow-sm space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <span className="text-xs font-bold text-blue-700 uppercase tracking-wider block mb-1">
                        🏪 Yedpa Şubesi Stoğu
                      </span>
                      <div className="flex items-baseline gap-2">
                        <span className="text-5xl font-black font-mono text-blue-800">
                          {loc.yedpa}
                        </span>
                        <span className="text-base font-bold text-slate-500 uppercase">{activePart.unit || "ADET"}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleZeroStock(activePart)}
                      className="px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 font-bold text-xs hover:bg-amber-100 transition-colors"
                      title="Yedpa Stoğunu Sıfırla (0 Yap)"
                    >
                      Yedpa'yı 0 Yap
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <div className="p-2.5 rounded-xl bg-indigo-50/70 border border-indigo-100 text-center">
                      <span className="text-[10px] uppercase font-bold text-indigo-700 block">🏢 HKN Merkez</span>
                      <span className="text-base font-black font-mono text-indigo-900">{loc.hkn}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-100 text-center">
                      <span className="text-[10px] uppercase font-bold text-emerald-700 block">🚚 Salı - Cuma</span>
                      <span className="text-base font-black font-mono text-emerald-900">{loc.sali_cuma}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-100 border border-slate-200 text-center">
                      <span className="text-[10px] uppercase font-bold text-slate-600 block">🌐 Toplam</span>
                      <span className="text-base font-black font-mono text-slate-900">{loc.total}</span>
                    </div>
                  </div>
                </div>

                {/* Hızlı Ekle / Çıkar ve Özel Miktar */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleYedpaStock(-1)}
                      className="flex-1 h-14 rounded-2xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold flex items-center justify-center gap-2 shadow-sm active:scale-95 transition-all text-sm"
                      title="Yedpa'dan 1 Adet Çıkar"
                    >
                      <Minus className="w-5 h-5 stroke-[2.5]" />
                      <span>Yedpa -1</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleYedpaStock(1)}
                      className="flex-1 h-14 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center justify-center gap-2 shadow-md shadow-blue-600/20 active:scale-95 transition-all text-sm"
                      title="Yedpa'ya 1 Adet Ekle"
                    >
                      <Plus className="w-5 h-5 stroke-[2.5]" />
                      <span>Yedpa +1</span>
                    </button>
                  </div>

                  {/* Özel Miktar Ekle / Çıkar */}
                  <div className="flex items-center gap-2 p-2 bg-white rounded-2xl border border-slate-200">
                    <Input
                      type="number"
                      min="1"
                      placeholder="Miktar"
                      value={customQty}
                      onChange={(e) => setCustomQty(e.target.value === "" ? "" : Number(e.target.value))}
                      className="w-24 h-10 font-bold font-mono text-center text-sm"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => handleYedpaStock(-Number(customQty || 1))}
                      className="flex-1 h-10 text-xs font-bold text-rose-600 border-rose-200 hover:bg-rose-50"
                    >
                      <Minus className="w-3.5 h-3.5 mr-1" />
                      Yedpa'dan Düş
                    </Button>
                    <Button
                      type="button"
                      onClick={() => handleYedpaStock(Number(customQty || 1))}
                      className="flex-1 h-10 text-xs font-bold bg-blue-700 hover:bg-blue-800 text-white"
                    >
                      <Plus className="w-3.5 h-3.5 mr-1" />
                      Yedpa'ya Ekle
                    </Button>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* YEDPA ŞUBESİ TAM STOK LİSTESİ (Entegre Şube Kataloğu)         */}
      {/* ───────────────────────────────────────────────────────────── */}
      <div className="rounded-3xl liquid-glass-card overflow-hidden">
        <div className="p-5 border-b border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
          <div className="flex items-center gap-2.5">
            <Store className="w-5 h-5 text-blue-700" />
            <h2 className="text-base font-extrabold text-slate-900">Yedpa Şubesi Stok Listesi</h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800">
              {filteredCatalog.length} Parça
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setExportTargetType("EXCEL");
                setExportStockFilterMode("ALL");
                setIsExportFilterModalOpen(true);
              }}
              className="h-9 px-3 rounded-xl gap-1.5 text-xs font-bold text-slate-700 bg-white border-slate-200 hover:bg-slate-50 shadow-sm"
              title="Yedpa Stoklarını Excel Olarak İndir (Filtre Seçenekli)"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span>Excel İndir</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setExportTargetType("PDF");
                setExportStockFilterMode("ALL");
                setIsExportFilterModalOpen(true);
              }}
              className="h-9 px-3 rounded-xl gap-1.5 text-xs font-bold text-slate-700 bg-white border-slate-200 hover:bg-slate-50 shadow-sm"
              title="Yedpa Stoklarını Yazdır / PDF (Filtre Seçenekli)"
            >
              <Printer className="w-3.5 h-3.5 text-indigo-600" />
              <span>PDF / Yazdır</span>
            </Button>

            {/* Depo / Şube Filtresi */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-2xl border border-slate-200">
              {[
                { id: "YEDPA", label: "🏪 Yedpa", activeClass: "bg-blue-600 text-white shadow-sm" },
                { id: "SALI_CUMA", label: "🚚 Salı-Cuma", activeClass: "bg-emerald-600 text-white shadow-sm" },
                { id: "HKN", label: "🏢 Merkez", activeClass: "bg-indigo-600 text-white shadow-sm" },
                { id: "ALL", label: "🌐 Tümü", activeClass: "bg-slate-900 text-white shadow-sm" },
              ].map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setLocationFilter(btn.id as any)}
                  className={`px-2.5 py-1 rounded-xl text-xs font-bold transition-all ${
                    locationFilter === btn.id
                      ? btn.activeClass
                      : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            <div className="relative w-48 sm:w-56">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
              <Input
                placeholder="Liste içinde ara..."
                value={listSearch}
                onChange={(e) => setListSearch(e.target.value)}
                className="pl-9 h-9 text-xs rounded-xl"
              />
            </div>

            <div className="flex items-center gap-1">
              {[
                { id: "ALL", label: "Tümü" },
                { id: "IN_STOCK", label: "Stokta Var" },
                { id: "OUT_OF_STOCK", label: "Tükenen" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setListFilter(tab.id as any)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    listFilter === tab.id
                      ? "bg-blue-700 text-white shadow-sm"
                      : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/80 border-b border-slate-200 text-xs font-bold text-slate-600">
              <tr>
                <th className="px-5 py-3.5">Parça Adı & Marka</th>
                <th className="px-5 py-3.5">OEM / Barkod</th>
                <th className="px-5 py-3.5">Kategori</th>
                <th className="px-5 py-3.5">Yedpa Stoğu</th>
                <th className="px-5 py-3.5">Tüm Depolar Dağılımı</th>
                <th className="px-5 py-3.5">Satış Fiyatı</th>
                <th className="px-5 py-3.5 text-right">Hızlı İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCatalog.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-slate-400 text-xs">
                    Aranan kriterlere uygun ürün bulunamadı.
                  </td>
                </tr>
              ) : (
                filteredCatalog.map((part) => {
                  const loc = getLocStocks(part);
                  const isSelected = activePart?.id === part.id;

                  return (
                    <tr
                      key={part.id}
                      className={`hover:bg-blue-50/40 transition-colors ${
                        isSelected ? "bg-blue-50/80 font-medium" : "bg-white/40"
                      }`}
                    >
                      <td className="px-5 py-4 cursor-pointer" onClick={() => handleSelectPart(part)}>
                        <span className="font-extrabold text-slate-900 block">{part.name}</span>
                        <span className="text-xs text-slate-500">{part.brand}</span>
                      </td>

                      <td className="px-5 py-4 font-mono text-xs text-slate-800">
                        <span className="px-2 py-1 rounded bg-slate-100 font-bold border border-slate-200">
                          {part.oem_number}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-xs text-slate-600">
                        {part.category || "Genel / Diğer"}
                      </td>

                      <td className="px-5 py-4 font-mono">
                        <span
                          className={`text-base font-black ${
                            loc.yedpa > 0 ? "text-blue-700" : "text-rose-600"
                          }`}
                        >
                          {loc.yedpa} {part.unit || "ADET"}
                        </span>
                        {loc.yedpa === 0 && (
                          <span className="block text-[10px] text-rose-500 font-sans font-bold">Yedpa'da Yok</span>
                        )}
                      </td>

                      <td className="px-5 py-4 font-mono">
                        <div className="flex flex-wrap items-center gap-1 text-[11px]">
                          <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold" title="Merkez (HKN) Depo Stoğu">
                            Merkez: {loc.hkn}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold" title="Salı - Cuma Şube Stoğu">
                            Salı-Cuma: {loc.sali_cuma}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 border border-slate-200 font-black" title="Tüm Depolar Toplam Stoğu">
                            Toplam: {loc.total}
                          </span>
                        </div>
                      </td>

                      <td className="px-5 py-4 font-mono font-bold text-slate-900 text-xs">
                        {(part.sale_price || part.sale_price_try || 0).toLocaleString("tr-TR")} ₺
                      </td>

                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setActivePart(part);
                              handleYedpaStock(-1, part);
                            }}
                            className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 flex items-center justify-center font-bold text-xs"
                            title="Yedpa'dan 1 Çıkar"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setActivePart(part);
                              handleYedpaStock(1, part);
                            }}
                            className="w-8 h-8 rounded-lg bg-blue-600 text-white hover:bg-blue-700 flex items-center justify-center font-bold text-xs"
                            title="Yedpa'ya 1 Ekle"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleZeroStock(part)}
                            className="h-8 px-2 rounded-lg bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200 font-bold text-[11px] transition-colors"
                            title="Yedpa Şube Stoğunu Sıfırla (0 Yap)"
                          >
                            0 Yap
                          </button>

                          <Button
                            size="sm"
                            type="button"
                            variant={isSelected ? "default" : "outline"}
                            onClick={() => handleSelectPart(part)}
                            className={`h-8 px-3 text-xs font-bold rounded-lg ${
                              isSelected
                                ? "bg-blue-700 hover:bg-blue-800 text-white"
                                : "border-slate-300 hover:bg-blue-50 text-slate-700"
                            }`}
                          >
                            {isSelected ? "Seçildi ✓" : "Seç"}
                          </Button>

                          <button
                            type="button"
                            onClick={() => handleDeletePart(part)}
                            className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors"
                            title="Bu Parçayı ve Stoğu Sil"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* YENİ ÜRÜN TANIMLAMA MODALI */}
      {isAddPartModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl liquid-glass-modal p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Yedpa Şubesi İçin Yeni Parça Tanımla</h3>
                <p className="text-xs text-slate-500">Parçayı sisteme kaydedip doğrudan Yedpa şube stoğuna ekleyin</p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddPartModalOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateNewPart} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Parça Adı *</label>
                <Input
                  required
                  placeholder="Örn: Ön Fren Balatası veya Yağ Filtresi"
                  value={newPartForm.name}
                  onChange={(e) => setNewPartForm({ ...newPartForm, name: e.target.value })}
                  className="h-10 liquid-glass-input text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">OEM / Barkod No *</label>
                  <Input
                    required
                    placeholder="Örn: 5Q0698151B"
                    value={newPartForm.oem_number}
                    onChange={(e) => setNewPartForm({ ...newPartForm, oem_number: e.target.value })}
                    className="h-10 liquid-glass-input text-xs font-mono uppercase"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Marka</label>
                  <Input
                    placeholder="Örn: Bosch, Valeo, Febi"
                    value={newPartForm.brand}
                    onChange={(e) => setNewPartForm({ ...newPartForm, brand: e.target.value })}
                    className="h-10 liquid-glass-input text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Kategori</label>
                  <select
                    value={newPartForm.category}
                    onChange={(e) => setNewPartForm({ ...newPartForm, category: e.target.value })}
                    className="w-full h-10 rounded-xl liquid-glass-input px-3 text-xs outline-none"
                  >
                    <option value="Genel / Diğer">Genel / Diğer</option>
                    <option value="Fren Sistemi">Fren Sistemi</option>
                    <option value="Filtre Grubu">Filtre Grubu</option>
                    <option value="Motor Mekanik">Motor Mekanik</option>
                    <option value="Süspansiyon & Yürüyen">Süspansiyon & Yürüyen</option>
                    <option value="Ateşleme & Elektrik">Ateşleme & Elektrik</option>
                    <option value="Sıvı & Bakım">Sıvı & Bakım</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Satış Fiyatı (TL)</label>
                  <Input
                    type="number"
                    placeholder="0.00"
                    value={newPartForm.salePrice}
                    onChange={(e) => setNewPartForm({ ...newPartForm, salePrice: e.target.value === "" ? "" : Number(e.target.value) })}
                    className="h-10 liquid-glass-input text-xs font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Yedpa Şubesi Başlangıç Stoğu (Adet)</label>
                <Input
                  type="number"
                  min="0"
                  value={newPartForm.initialYedpaQty}
                  onChange={(e) => setNewPartForm({ ...newPartForm, initialYedpaQty: e.target.value === "" ? "" : Number(e.target.value) })}
                  className="h-11 liquid-glass-input text-base font-mono font-bold"
                />
              </div>

              <div className="flex gap-2 pt-3 border-t border-slate-200">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsAddPartModalOpen(false)}
                  className="w-1/2 h-11 rounded-xl bg-white border-slate-200"
                >
                  Vazgeç
                </Button>
                <Button
                  type="submit"
                  className="w-1/2 h-11 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold"
                >
                  Yedpa Stoğuna Kaydet
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* DIŞA AKTARMA ÖNCESİ STOK ADEDİ FİLTRELEME MODALI (PDF & EXCEL) */}
      {/* ------------------------------------------------------------- */}
      {isExportFilterModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-white shadow-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className={`p-2.5 rounded-2xl ${
                  exportTargetType === "EXCEL" ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-indigo-50 text-indigo-700 border border-indigo-200"
                }`}>
                  {exportTargetType === "EXCEL" ? <Download className="w-5 h-5" /> : <Printer className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900">
                    {exportTargetType === "EXCEL" ? "Excel (.csv) İndirme Filtresi" : "PDF / Yazdırma Filtresi"}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">İndirmeden önce stok adedine göre döküm alın</p>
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
                  { id: "CRITICAL", label: "Kritik Seviyedekiler", desc: "Eşik değerinin altında" },
                  { id: "OUT", label: "Tükenenler (0 Adet)", desc: "Stoğu sıfır olanlar" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setExportStockFilterMode(opt.id as any)}
                    className={`p-3 rounded-2xl border text-left transition-all ${
                      exportStockFilterMode === opt.id
                        ? "bg-blue-50 border-blue-500 ring-2 ring-blue-500/20 text-blue-900 font-bold"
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
                    ? "bg-blue-50 border-blue-500 ring-2 ring-blue-500/20"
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
                  <span className="font-mono font-black text-blue-700 text-sm">{matchedCount} Parça</span>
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
