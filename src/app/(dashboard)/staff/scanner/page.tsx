"use client";

import React, { useState, useEffect } from "react";
import { BarcodeScanner } from "@/components/barcode/barcode-scanner";
import { MOCK_PARTS } from "@/lib/mock-data";
import { getPartsWithInventory, getCachedParts, createCounterTransaction, createPartInDb, addBarcodeToPart, matchPart } from "@/lib/supabase/db-service";
import { PartWithInventory } from "@/types/inventory";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Package,
  QrCode,
  ArrowDownRight,
  ArrowUpRight,
  AlertOctagon,
  CheckCircle2,
  Search,
  MapPin,
  Clock,
  History,
  Sparkles,
  Plus,
  Minus,
  PlusCircle,
  Link2,
  AlertCircle,
  Check,
  Store,
  Building2,
  CalendarDays,
  HelpCircle,
  X,
} from "lucide-react";
import {
  HKN_STORAGE_KEY,
  YEDPA_STORAGE_KEY,
  SALI_CUMA_STORAGE_KEY,
  StockLocationType,
  readStorageMap,
  getPartLocationStocks,
  updateLocationStock,
} from "@/lib/stock-locations";

interface LogEntry {
  id: string;
  time: string;
  partName: string;
  sku: string;
  action: "GİRİŞ" | "ÇIKIŞ" | "KARANTİNA";
  qty: number;
  branchName?: string;
}

export default function StaffScannerPage() {
  const [catalog, setCatalog] = useState<PartWithInventory[]>(() => getCachedParts() || []);
  const [manualCode, setManualCode] = useState<string>("");
  const [activePart, setActivePart] = useState<PartWithInventory | null>(null);
  const [unknownScannedCode, setUnknownScannedCode] = useState<string | null>(null);
  const [matchMode, setMatchMode] = useState<"NEW_PART" | "ATTACH_EXISTING">("NEW_PART");
  const [newCardForm, setNewCardForm] = useState<{
    name: string;
    brand: string;
    category: string;
    shelf: string;
    initialQty: number | string;
    salePrice: number | string;
    targetBranch: "HKN" | "YEDPA" | "SALI_CUMA";
  }>({
    name: "",
    brand: "",
    category: "Genel / Diğer",
    shelf: "",
    initialQty: 1,
    salePrice: 500,
    targetBranch: "HKN",
  });
  const [selectedExistingId, setSelectedExistingId] = useState<string>("");
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionQty, setActionQty] = useState<number>(1);
  const [recentLogs, setRecentLogs] = useState<LogEntry[]>([]);

  // Şube Seçim Uyarısı / Modalı State'leri
  const [isBranchSelectModalOpen, setIsBranchSelectModalOpen] = useState(false);
  const [selectedBranch, setSelectedBranch] = useState<"HKN" | "YEDPA" | "SALI_CUMA">("HKN");
  const [pendingActionType, setPendingActionType] = useState<"IN" | null>(null);

  // Canlı Supabase Verilerini Çek
  const loadLiveParts = async () => {
    const parts = await getPartsWithInventory();
    if (parts && parts.length > 0) {
      setCatalog(parts);
    }
  };

  useEffect(() => {
    loadLiveParts();
  }, []);

  const lookupBarcode = (code: string) => {
    if (!code) return;
    const cleanCode = code.trim();
    setActionMessage(null);

    const match = catalog.find((p) => matchPart(p, cleanCode));

    if (match) {
      setActivePart({ ...match });
      setUnknownScannedCode(null);
      setActionQty(1);
    } else {
      setActivePart(null);
      setUnknownScannedCode(cleanCode.toUpperCase());
      setNewCardForm((prev) => ({
        ...prev,
        name: "",
        shelf: "",
      }));
    }
  };

  // 1. Yeni Parça Kartı Oluşturup Stoğa Al
  const handleCreateNewCardWithBarcode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unknownScannedCode || !newCardForm.name.trim()) return;

    const sku = `HKN-${Math.floor(1000 + Math.random() * 9000)}`;
    const shelfCode = (newCardForm.shelf.trim() || "GENEL").toUpperCase();
    const initQty = Number(newCardForm.initialQty) || 1;
    const salePrice = Number(newCardForm.salePrice) || 500;

    const created: PartWithInventory = {
      id: `p-${Date.now()}`,
      sku: sku,
      hkn_sku: sku,
      name: newCardForm.name.trim(),
      description: "Hızlı barkod kaydı",
      brand: newCardForm.brand.trim() || "Orijinal / Muadil",
      oem_number: unknownScannedCode,
      barcode: unknownScannedCode,
      superseded_by_id: null,
      category: newCardForm.category,
      condition: "NEW_AFTERMARKET",
      unit: "ADET",
      cost_price: Math.round(salePrice * 0.65),
      purchase_price_eur: 0,
      location_id: "loc-genel",
      sale_price: salePrice,
      sale_price_try: salePrice,
      critical_stock_threshold: 3,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      stock_quantity: initQty,
      total_stock: initQty,
      available_stock: initQty,
      quarantine_stock: 0,
      barcodes: [unknownScannedCode],
      locations: [
        {
          location_id: `loc-${Date.now()}`,
          location_code: shelfCode,
          quantity: initQty,
          status: "AVAILABLE",
        },
      ],
      compatibility: [],
    };

    // Supabase'e kaydet
    const res = await createPartInDb({
      hkn_sku: sku,
      oem_number: unknownScannedCode,
      name: newCardForm.name.trim(),
      brand: newCardForm.brand.trim() || "Orijinal / Muadil",
      category: newCardForm.category,
      shelf_code: shelfCode,
      initial_quantity: initQty,
      critical_threshold: 3,
      sale_price: salePrice,
      barcode: unknownScannedCode,
    });

    if (res.success && res.data) {
      created.id = res.data.id;
      created.stock_quantity = res.data.stock_quantity ?? initQty;
      created.available_stock = res.data.stock_quantity ?? initQty;
      created.total_stock = res.data.stock_quantity ?? initQty;
    }

    // Seçilen şubeye stok yaz
    updateLocationStock(created.id, newCardForm.targetBranch, initQty);

    const targetBranchLabel = getBranchLabel(newCardForm.targetBranch);

    setCatalog((prev) => [created, ...prev]);
    setActivePart(created);
    setUnknownScannedCode(null);
    setActionMessage(`Yeni parça kartı açıldı ve [${targetBranchLabel}] stoğuna işlendi! (Barkod: ${unknownScannedCode}, Raf: ${shelfCode}, Miktar: ${initQty})`);
  };

  // 2. Mevcut Parçaya Ek Barkod Olarak Bağla
  const handleAttachBarcodeToExisting = async () => {
    if (!unknownScannedCode || !selectedExistingId) return;

    const targetPart = catalog.find((p) => p.id === selectedExistingId);
    if (!targetPart) return;

    const res = await addBarcodeToPart(targetPart.id, unknownScannedCode);
    if (!res.success) {
      setActionMessage(`Barkod bağlama hatası: ${res.error}`);
      return;
    }

    const updatedPart = {
      ...targetPart,
      barcode: unknownScannedCode,
      barcodes: Array.from(new Set([...(targetPart.barcodes || []), unknownScannedCode])),
    };

    setCatalog((prev) => prev.map((p) => (p.id === selectedExistingId ? updatedPart : p)));
    setActivePart(updatedPart);
    setUnknownScannedCode(null);
    setActionMessage(`"${unknownScannedCode}" barkodu "${targetPart.name}" parçasına başarıyla bağlandı.`);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (manualCode.trim()) {
      lookupBarcode(manualCode);
      setManualCode("");
    }
  };

  // Şube İsimleri Yardımcısı
  const getBranchLabel = (branch: "HKN" | "YEDPA" | "SALI_CUMA") => {
    switch (branch) {
      case "HKN":
        return "HKN Merkez Depo";
      case "YEDPA":
        return "Yedpa Şubesi";
      case "SALI_CUMA":
        return "Salı - Cuma Şubesi";
    }
  };

  // Stok Girişini Seçilen Şubeye İşle
  const executeStockIn = async (branch: "HKN" | "YEDPA" | "SALI_CUMA") => {
    if (!activePart || actionQty <= 0) return;

    const now = new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
    const branchLabel = getBranchLabel(branch);

    // 1. Şubeye özel local storage ve kanalı güncelle
    const locStocks = getPartLocationStocks(activePart);
    const currentLocQty = branch === "HKN" ? locStocks.hkn : branch === "YEDPA" ? locStocks.yedpa : locStocks.sali_cuma;
    const newLocQty = currentLocQty + actionQty;
    const updatedStocks = updateLocationStock(activePart.id, branch, newLocQty);

    // 2. Supabase genel hareketi kaydet
    const res = await createCounterTransaction({
      part_id: activePart.id,
      type: "GIRIS",
      payment_method: "TEDARIKCI_FATURA",
      quantity: actionQty,
      unit_price: activePart.cost_price || 0,
      total_price: (activePart.cost_price || 0) * actionQty,
      shelf_code: activePart.locations[0]?.location_code ?? "GENEL",
      notes: `Barkod Girişi [${branchLabel}]`,
    });

    const newQty = res.newStock !== undefined ? res.newStock : (activePart.available_stock + actionQty);
    const updated = {
      ...activePart,
      available_stock: updatedStocks.total > 0 ? updatedStocks.total : newQty,
      total_stock: updatedStocks.total > 0 ? updatedStocks.total : newQty,
      stock_quantity: updatedStocks.total > 0 ? updatedStocks.total : newQty,
    };

    setActivePart(updated);
    setCatalog((prev) => prev.map((p) => (p.id === activePart.id ? updated : p)));

    setRecentLogs((prev) => [
      {
        id: `log-${Date.now()}`,
        time: now,
        partName: activePart.name,
        sku: activePart.sku || activePart.hkn_sku || "",
        action: "GİRİŞ",
        qty: actionQty,
        branchName: branchLabel,
      },
      ...prev,
    ]);

    setIsBranchSelectModalOpen(false);
    setActionMessage(`Başarılı: +${actionQty} ${activePart.unit} "${activePart.name}" ${branchLabel} stoğuna başarıyla eklendi!`);
  };

  const handleStockAction = async (type: "IN" | "OUT" | "QUARANTINE") => {
    if (!activePart || actionQty <= 0) return;

    const now = new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });

    if (type === "IN") {
      // Kullanıcı isteği: Stok girişi yaparken uyarı/modal çıksın ve şube seçilsin
      setPendingActionType("IN");
      setIsBranchSelectModalOpen(true);
      return;
    }

    if (type === "OUT") {
      if (activePart.available_stock < actionQty) {
        setActionMessage(`Yetersiz stok! Mevcut serbest stok: ${activePart.available_stock}`);
        return;
      }

      // Supabase kaydet
      const res = await createCounterTransaction({
        part_id: activePart.id,
        type: "SATIS",
        payment_method: "NAKIT_KART",
        quantity: actionQty,
        unit_price: activePart.sale_price || activePart.sale_price_try || 0,
        total_price: (activePart.sale_price || activePart.sale_price_try || 0) * actionQty,
        shelf_code: activePart.locations[0]?.location_code ?? "GENEL",
        notes: "Barkod Terminali Hızlı Çıkış",
      });

      if (!res.success) {
        setActionMessage(`Çıkış hatası: ${(res as any).error || "İşlem tamamlanamadı"}`);
        return;
      }

      const newQty = res.newStock !== undefined ? res.newStock : Math.max(0, activePart.available_stock - actionQty);
      const updated = {
        ...activePart,
        available_stock: newQty,
        total_stock: newQty,
        stock_quantity: newQty,
      };

      setActivePart(updated);
      setCatalog((prev) => prev.map((p) => (p.id === activePart.id ? updated : p)));

      setRecentLogs((prev) => [
        {
          id: `log-${Date.now()}`,
          time: now,
          partName: activePart.name,
          sku: activePart.sku || activePart.hkn_sku || "",
          action: "ÇIKIŞ",
          qty: actionQty,
        },
        ...prev,
      ]);
      setActionMessage(`Başarılı: ${actionQty} ${activePart.unit} ${activePart.name} çıkışı yapıldı. Kalan stok: ${newQty}`);
    } else if (type === "QUARANTINE") {
      if (activePart.available_stock < actionQty) {
        setActionMessage("Karantinaya alınacak serbest stok yetersiz!");
        return;
      }
      setActivePart((prev) =>
        prev
          ? {
              ...prev,
              available_stock: prev.available_stock - actionQty,
              quarantine_stock: prev.quarantine_stock + actionQty,
            }
          : null
      );
      setRecentLogs((prev) => [
        {
          id: `log-${Date.now()}`,
          time: now,
          partName: activePart.name,
          sku: activePart.sku || activePart.hkn_sku || "",
          action: "KARANTİNA",
          qty: actionQty,
        },
        ...prev,
      ]);
      setActionMessage(`${actionQty} ${activePart.unit} incelenmek üzere KARANTİNA rafına ayrıldı.`);
    }
  };

  const activePartLocStocks = activePart ? getPartLocationStocks(activePart) : null;

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      {/* Sayfa Başlığı */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-200/70 border border-slate-300/80 text-slate-800 text-xs font-semibold mb-2">
            <Sparkles className="w-3.5 h-3.5 text-orange-600" />
            <span>SAHA & DEPO BARKOD TERMİNALİ</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 flex items-center gap-3">
            <QrCode className="w-7 h-7 text-slate-900" />
            Hızlı Barkod & Raf Yönlendirme
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            USB/Bluetooth el terminali ile okutun, raf konumu anında gelsin.
          </p>
        </div>

        {/* Manuel Arama Çubuğu */}
        <form onSubmit={handleManualSubmit} className="flex gap-2 w-full sm:w-80">
          <Input
            placeholder="Manuel OEM / Barkod..."
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            className="h-11 liquid-glass-input text-xs font-mono uppercase text-slate-900 rounded-xl"
          />
          <Button type="submit" size="sm" className="px-4 h-11 bg-slate-900 hover:bg-slate-800 text-white rounded-xl">
            <Search className="w-4 h-4" />
          </Button>
        </form>
      </div>

      {/* Grid: Sol Kamera / Sağ Parça Detayı */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Sol Kolon: Kamera Tarayıcı */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl liquid-glass-card p-4">
            <BarcodeScanner onScan={lookupBarcode} lastScannedCode={activePart?.oem_number ?? null} />
          </div>

          <div className="p-4 rounded-2xl liquid-glass-card text-xs text-slate-600 space-y-2.5">
            <span className="font-bold text-slate-900 block">Hızlı Test Kodları (Tıklanabilir):</span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => lookupBarcode("5Q0698151B")}
                className="px-2.5 py-1.5 bg-white/80 hover:bg-white hover:text-orange-600 rounded-lg font-mono text-xs text-slate-800 transition-all border border-slate-200/80 shadow-sm"
              >
                5Q0698151B (Fren Balata)
              </button>
              <button
                type="button"
                onClick={() => lookupBarcode("03N115562B")}
                className="px-2.5 py-1.5 bg-white/80 hover:bg-white hover:text-orange-600 rounded-lg font-mono text-xs text-slate-800 transition-all border border-slate-200/80 shadow-sm"
              >
                03N115562B (Yağ Filtresi)
              </button>
              <button
                type="button"
                onClick={() => lookupBarcode("04L198119A")}
                className="px-2.5 py-1.5 bg-white/80 hover:bg-white hover:text-orange-600 rounded-lg font-mono text-xs text-slate-800 transition-all border border-slate-200/80 shadow-sm"
              >
                04L198119A (Triger Seti)
              </button>
            </div>
          </div>
        </div>

        {/* Sağ Kolon: Bulunan Parça & Raf Bilgisi */}
        <div className="lg:col-span-7 space-y-4">
          {activePart ? (
            <div className="rounded-3xl liquid-glass-card p-6 sm:p-7 space-y-6 animate-in fade-in-50 duration-200">
              {/* Üst Başlık & Raf Konumu Vurgusu */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200/70 pb-5">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-md bg-white border border-slate-200 text-slate-800 text-xs font-bold shadow-sm">
                      {activePart.brand}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-md bg-white border border-slate-200 text-slate-600 text-xs shadow-sm">
                      {activePart.category}
                    </span>
                  </div>
                  <h2 className="text-xl font-extrabold text-slate-900 mt-1">{activePart.name}</h2>
                  <p className="text-xs text-slate-500 font-mono">
                    SKU: <strong className="text-slate-900">{activePart.sku || activePart.hkn_sku}</strong> | OEM: <strong className="text-slate-900">{activePart.oem_number}</strong>
                    {activePart.barcode ? (
                      <> | Barkod: <strong className="text-slate-900">{activePart.barcode}</strong></>
                    ) : null}
                  </p>
                </div>

                {/* GÖZ YORMAYAN RAF KONUMU ETİKETİ */}
                <div className="flex flex-col items-end justify-center bg-slate-900 text-white rounded-2xl px-6 py-3.5 shadow-lg">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-300 uppercase font-bold tracking-wider">
                    <MapPin className="w-3.5 h-3.5 text-orange-400" />
                    <span>HEDEF RAF</span>
                  </div>
                  <span className="text-2xl font-black font-mono tracking-widest mt-0.5 text-white">
                    {activePart.locations[0]?.location_code ?? "TANIMSIZ"}
                  </span>
                </div>
              </div>

              {/* Stok Miktarları */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3.5 rounded-2xl bg-white/90 border border-slate-200 shadow-sm text-center">
                  <span className="text-xs text-slate-500 block font-bold">Mevcut Toplam</span>
                  <span className="text-2xl font-black font-mono text-emerald-700">
                    {activePart.available_stock} <span className="text-xs font-normal text-slate-500">{activePart.unit}</span>
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-white/90 border border-slate-200 shadow-sm text-center">
                  <span className="text-xs text-slate-500 block font-bold">Karantina</span>
                  <span className="text-2xl font-black font-mono text-amber-700">
                    {activePart.quarantine_stock} <span className="text-xs font-normal text-slate-500">{activePart.unit}</span>
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-white/90 border border-slate-200 shadow-sm text-center">
                  <span className="text-xs text-slate-500 block font-bold">Kritik Eşik</span>
                  <span className="text-2xl font-black font-mono text-slate-700">
                    {activePart.critical_stock_threshold} <span className="text-xs font-normal text-slate-500">{activePart.unit}</span>
                  </span>
                </div>
              </div>

              {/* Şube Bazlı Stok Dağılımı */}
              {activePartLocStocks && (
                <div className="p-3.5 rounded-2xl bg-white/90 border border-slate-200/90 shadow-sm space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-slate-500" />
                      Şube Bazlı Stok Durumu:
                    </span>
                    <span className="text-[11px] text-slate-400 font-mono">
                      Toplam: {activePartLocStocks.total} {activePart.unit}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
                      <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-slate-600 uppercase">
                        <Building2 className="w-3 h-3 text-slate-500" />
                        <span>HKN Merkez</span>
                      </div>
                      <span className="text-base font-black font-mono text-slate-800 mt-0.5 block">
                        {activePartLocStocks.hkn} <span className="text-[10px] font-normal text-slate-400">{activePart.unit}</span>
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-blue-50/70 border border-blue-200/70 text-center">
                      <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-blue-700 uppercase">
                        <Store className="w-3 h-3 text-blue-600" />
                        <span>Yedpa Şube</span>
                      </div>
                      <span className="text-base font-black font-mono text-blue-900 mt-0.5 block">
                        {activePartLocStocks.yedpa} <span className="text-[10px] font-normal text-blue-400">{activePart.unit}</span>
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-purple-50/70 border border-purple-200/70 text-center">
                      <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-purple-700 uppercase">
                        <CalendarDays className="w-3 h-3 text-purple-600" />
                        <span>Salı - Cuma</span>
                      </div>
                      <span className="text-base font-black font-mono text-purple-900 mt-0.5 block">
                        {activePartLocStocks.sali_cuma} <span className="text-[10px] font-normal text-purple-400">{activePart.unit}</span>
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Miktar Belirleme (+ / -) */}
              <div className="flex items-center justify-between p-3 rounded-2xl bg-white/70 border border-slate-200/80">
                <span className="text-xs font-bold text-slate-700">İşlem Yapılacak Miktar:</span>
                <div className="flex items-center gap-2 font-mono">
                  <button
                    type="button"
                    onClick={() => setActionQty(Math.max(1, actionQty - 1))}
                    className="h-8 w-8 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition-colors"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-8 text-center font-black text-slate-900">{actionQty}</span>
                  <button
                    type="button"
                    onClick={() => setActionQty(actionQty + 1)}
                    className="h-8 w-8 rounded-lg bg-slate-900 hover:bg-slate-800 flex items-center justify-center text-white transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Hızlı Depo Aksiyon Butonları (Aktif) */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                  Hızlı Stok İşlemleri:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Button
                    type="button"
                    onClick={() => handleStockAction("OUT")}
                    className="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-bold h-12 rounded-xl gap-2 shadow-sm text-xs active:scale-[0.98]"
                  >
                    <ArrowDownRight className="w-4 h-4 stroke-[2.5]" />
                    {actionQty} Çıkış Yap
                  </Button>

                  <Button
                    type="button"
                    onClick={() => handleStockAction("IN")}
                    className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold h-12 rounded-xl gap-2 shadow-sm text-xs active:scale-[0.98]"
                  >
                    <ArrowUpRight className="w-4 h-4 stroke-[2.5]" />
                    {actionQty} Giriş Yap
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleStockAction("QUARANTINE")}
                    className="w-full border-slate-300 hover:bg-amber-50 hover:border-amber-300 text-amber-800 font-bold h-12 rounded-xl gap-2 text-xs active:scale-[0.98]"
                  >
                    <AlertOctagon className="w-4 h-4 text-amber-600" />
                    Karantinaya Al
                  </Button>
                </div>
              </div>

              {/* Bildirim Mesajı */}
              {actionMessage && (
                <div className="p-3.5 rounded-2xl bg-slate-100 border border-slate-200 text-xs text-slate-800 flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-600" />
                  <span className="font-semibold">{actionMessage}</span>
                </div>
              )}
            </div>
          ) : unknownScannedCode ? (
            <div className="rounded-3xl liquid-glass-card p-6 sm:p-7 space-y-6 animate-in fade-in-50 duration-200 border-2 border-orange-300 shadow-xl bg-white/90">
              {/* Üst Başlık & Okunan Barkod Rozeti */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200/80 pb-5">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-100 text-orange-800 text-xs font-bold border border-orange-200">
                    <Sparkles className="w-3.5 h-3.5 text-orange-600" />
                    <span>BARKOD OKUNDU • YENİ KART</span>
                  </div>
                  <h2 className="text-xl font-black text-slate-900 mt-1">Parça Kartı Oluşturun</h2>
                  <p className="text-xs text-slate-500">
                    Bu barkod sistemde henüz kayıtlı değil. 5 saniyede kartını açıp stoğa alabilirsiniz.
                  </p>
                </div>

                {/* Okunan Kod Rozeti */}
                <div className="flex flex-col items-end bg-slate-900 text-white rounded-2xl px-5 py-3 shadow-md">
                  <span className="text-[10px] text-orange-400 uppercase font-bold tracking-wider">Okunan Barkod</span>
                  <span className="text-xl font-black font-mono tracking-wider text-white mt-0.5">
                    {unknownScannedCode}
                  </span>
                </div>
              </div>

              {/* Seçim Sekmeleri */}
              <div className="flex flex-col sm:flex-row rounded-xl bg-slate-100 p-1 text-xs font-bold gap-1">
                <button
                  type="button"
                  onClick={() => setMatchMode("NEW_PART")}
                  className={`flex-1 py-2.5 rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                    matchMode === "NEW_PART"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  <PlusCircle className="w-4 h-4 text-orange-600" />
                  <span>Sıfırdan Yeni Parça Kartı Aç</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMatchMode("ATTACH_EXISTING")}
                  className={`flex-1 py-2.5 rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                    matchMode === "ATTACH_EXISTING"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  <Link2 className="w-4 h-4 text-emerald-600" />
                  <span>Mevcut Parçaya Ek Barkod Yap</span>
                </button>
              </div>

              {matchMode === "NEW_PART" ? (
                <form onSubmit={handleCreateNewCardWithBarcode} className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Parça Adı *</label>
                    <Input
                      autoFocus
                      required
                      placeholder="Örn: Ön Fren Balata Takımı, Yağ Filtresi..."
                      value={newCardForm.name}
                      onChange={(e) => setNewCardForm({ ...newCardForm, name: e.target.value })}
                      className="h-11 liquid-glass-input text-sm font-semibold rounded-xl"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">Marka (Opsiyonel)</label>
                      <Input
                        placeholder="Örn: Bosch, Valeo, Febi..."
                        value={newCardForm.brand}
                        onChange={(e) => setNewCardForm({ ...newCardForm, brand: e.target.value })}
                        className="h-10 liquid-glass-input text-xs rounded-xl"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">Kategori</label>
                      <select
                        value={newCardForm.category}
                        onChange={(e) => setNewCardForm({ ...newCardForm, category: e.target.value })}
                        className="w-full h-10 rounded-xl liquid-glass-input px-3 text-xs font-semibold text-slate-900 outline-none"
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
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">Depo Rafı (Opsiyonel)</label>
                      <Input
                        placeholder="Örn: B-02 (Opsiyonel)"
                        value={newCardForm.shelf}
                        onChange={(e) => setNewCardForm({ ...newCardForm, shelf: e.target.value })}
                        className="h-10 liquid-glass-input text-xs font-mono uppercase rounded-xl"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-xs font-bold text-slate-700">Başlangıç Stok ({unknownScannedCode ? "Adet" : "Miktar"})</label>
                          <Input
                            type="number"
                            min="0"
                            placeholder="0"
                            value={newCardForm.initialQty}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => setNewCardForm({ ...newCardForm, initialQty: e.target.value === "" ? "" : Number(e.target.value) })}
                            className="h-10 liquid-glass-input text-xs font-mono font-bold rounded-xl"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-bold text-slate-700">Satış Fiyatı (TL)</label>
                          <Input
                            type="number"
                            min="0"
                            placeholder="0"
                            value={newCardForm.salePrice}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => setNewCardForm({ ...newCardForm, salePrice: e.target.value === "" ? "" : Number(e.target.value) })}
                            className="h-10 liquid-glass-input text-xs font-mono font-bold rounded-xl"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Giriş Yapılacak Şube Seçimi */}
                  <div className="space-y-1.5 p-3 rounded-xl bg-slate-100/70 border border-slate-200/80">
                    <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-slate-600" />
                      Stoğun Ekleneceği Şube:
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setNewCardForm({ ...newCardForm, targetBranch: "HKN" })}
                        className={`py-2 px-2 rounded-lg text-xs font-bold transition-all border ${
                          newCardForm.targetBranch === "HKN"
                            ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                            : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        🏢 HKN Merkez
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewCardForm({ ...newCardForm, targetBranch: "YEDPA" })}
                        className={`py-2 px-2 rounded-lg text-xs font-bold transition-all border ${
                          newCardForm.targetBranch === "YEDPA"
                            ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                            : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        🏪 Yedpa Şube
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewCardForm({ ...newCardForm, targetBranch: "SALI_CUMA" })}
                        className={`py-2 px-2 rounded-lg text-xs font-bold transition-all border ${
                          newCardForm.targetBranch === "SALI_CUMA"
                            ? "bg-purple-600 text-white border-purple-600 shadow-xs"
                            : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        🚚 Salı - Cuma
                      </button>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    className="w-full h-12 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-black text-sm shadow-md gap-2 transition-all active:scale-[0.99]"
                  >
                    <Plus className="w-5 h-5 stroke-[2.5]" />
                    <span>Bu Barkodla Yeni Parça Kartı Aç ve Stoğa Al</span>
                  </Button>
                </form>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Mevcut Parçalardan Seçin</label>
                    <select
                      value={selectedExistingId}
                      onChange={(e) => setSelectedExistingId(e.target.value)}
                      className="w-full h-11 rounded-xl liquid-glass-input px-3 text-xs font-semibold text-slate-900 outline-none"
                    >
                      <option value="">-- Envanterden Parça Seçiniz --</option>
                      {catalog.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.brand}) • OEM: {p.oem_number} • Raf: {p.locations[0]?.location_code ?? "GENEL"}
                        </option>
                      ))}
                    </select>
                  </div>

                  <Button
                    type="button"
                    disabled={!selectedExistingId}
                    onClick={handleAttachBarcodeToExisting}
                    className="w-full h-12 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-sm shadow-md gap-2 disabled:opacity-50 transition-all active:scale-[0.99]"
                  >
                    <Link2 className="w-5 h-5" />
                    <span>{unknownScannedCode} Barkodunu Seçili Parçaya Bağla</span>
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="h-72 rounded-3xl liquid-glass-card flex flex-col items-center justify-center p-8 text-center">
              <div className="p-4 rounded-2xl bg-white shadow-sm text-slate-400 mb-3 border border-slate-100">
                <Package className="w-10 h-10" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Parça Okutulması Bekleniyor</h3>
              <p className="text-xs text-slate-500 max-w-sm mt-1">
                El terminali veya USB barkod okuyucu ile barkodu okutun, ya da sol taraftaki test kodlarından birine tıklayarak hemen deneyebilirsiniz.
              </p>
            </div>
          )}

          {/* Son Hareketler Günlüğü (Liquid Glass) */}
          <div className="p-5 rounded-3xl liquid-glass-card space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <History className="w-4 h-4 text-slate-500" />
              <span>Son Depo Hareketleri (Canlı Log)</span>
            </div>
            <div className="space-y-2">
              {recentLogs.map((log) => (
                <div key={log.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-white/80 border border-slate-200/80 text-xs shadow-sm">
                  <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      log.action === "ÇIKIŞ" ? "bg-emerald-50 text-emerald-700 border border-emerald-200" :
                      log.action === "GİRİŞ" ? "bg-blue-50 text-blue-700 border border-blue-200" : "bg-amber-50 text-amber-700 border border-amber-200"
                    }`}>
                      {log.action}
                    </span>
                    <span className="font-semibold text-slate-800">{log.partName}</span>
                    <span className="font-mono text-slate-400 text-[11px]">({log.sku})</span>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-3 font-mono text-[11px] text-slate-500 border-t border-slate-100/50 sm:border-0 pt-2 sm:pt-0 w-full sm:w-auto">
                    <span className="font-bold text-slate-800">{log.qty} Adet</span>
                    <span>{log.time}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Şube Seçim Uyarısı ve Onay Modalı */}
      {isBranchSelectModalOpen && activePart && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in-50">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-lg max-h-[90vh] overflow-y-auto w-full shadow-2xl border border-slate-100 space-y-5 animate-in zoom-in-95 duration-150">
            {/* Modal Başlık */}
            <div className="flex items-start justify-between">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-bold border border-amber-200">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                  <span>ŞUBE SEÇİMİ ZORUNLUDUR</span>
                </div>
                <h3 className="text-xl font-black text-slate-900 mt-1">Stok Girişi Yapılacak Şubeyi Seçiniz</h3>
                <p className="text-xs text-slate-500">
                  <strong>+{actionQty} {activePart.unit} "{activePart.name}"</strong> girişi yapılacak. Bu stoğun hangi şubenin envanterine kaydedileceğini seçiniz:
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsBranchSelectModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Şube Seçim Kartları */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setSelectedBranch("HKN")}
                className={`w-full p-4 rounded-2xl border-2 text-left transition-all flex items-center justify-between ${
                  selectedBranch === "HKN"
                    ? "border-emerald-600 bg-emerald-50/50 shadow-sm"
                    : "border-slate-200 hover:border-slate-300 bg-slate-50/50"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl ${selectedBranch === "HKN" ? "bg-emerald-600 text-white" : "bg-white text-slate-600 border border-slate-200"}`}>
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-bold text-sm text-slate-900">🏢 HKN Merkez Ana Depo</div>
                    <div className="text-xs text-slate-500">Merkez depolama ve toptan sevkiyat</div>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs text-slate-400 block font-medium">Mevcut</span>
                  <span className="text-sm font-black font-mono text-slate-800">
                    {getPartLocationStocks(activePart).hkn} {activePart.unit}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedBranch("YEDPA")}
                className={`w-full p-4 rounded-2xl border-2 text-left transition-all flex items-center justify-between ${
                  selectedBranch === "YEDPA"
                    ? "border-blue-600 bg-blue-50/50 shadow-sm"
                    : "border-slate-200 hover:border-slate-300 bg-slate-50/50"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl ${selectedBranch === "YEDPA" ? "bg-blue-600 text-white" : "bg-white text-slate-600 border border-slate-200"}`}>
                    <Store className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-bold text-sm text-slate-900">🏪 Yedpa Şubesi</div>
                    <div className="text-xs text-slate-500">Yedpa Ticaret Merkezi şube stoğu</div>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs text-slate-400 block font-medium">Mevcut</span>
                  <span className="text-sm font-black font-mono text-blue-900">
                    {getPartLocationStocks(activePart).yedpa} {activePart.unit}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedBranch("SALI_CUMA")}
                className={`w-full p-4 rounded-2xl border-2 text-left transition-all flex items-center justify-between ${
                  selectedBranch === "SALI_CUMA"
                    ? "border-purple-600 bg-purple-50/50 shadow-sm"
                    : "border-slate-200 hover:border-slate-300 bg-slate-50/50"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl ${selectedBranch === "SALI_CUMA" ? "bg-purple-600 text-white" : "bg-white text-slate-600 border border-slate-200"}`}>
                    <CalendarDays className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-bold text-sm text-slate-900">🚚 Salı - Cuma Şubesi</div>
                    <div className="text-xs text-slate-500">Salı ve Cuma günleri özel sevkiyat envanteri</div>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs text-slate-400 block font-medium">Mevcut</span>
                  <span className="text-sm font-black font-mono text-purple-900">
                    {getPartLocationStocks(activePart).sali_cuma} {activePart.unit}
                  </span>
                </div>
              </button>
            </div>

            {/* Aksiyon Butonları */}
            <div className="flex items-center gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsBranchSelectModalOpen(false)}
                className="flex-1 h-12 rounded-xl text-slate-600 font-semibold"
              >
                Vazgeç
              </Button>
              <Button
                type="button"
                onClick={() => executeStockIn(selectedBranch)}
                className="flex-1 h-12 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-sm shadow-md gap-2"
              >
                <Check className="w-4 h-4 stroke-[3]" />
                <span>+{actionQty} {getBranchLabel(selectedBranch)}'ye Ekle</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
