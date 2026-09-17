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
} from "lucide-react";

const YEDPA_STORAGE_KEY = "hkn_yedpa_stocks";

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

  // Yedpa Şube Ayrı Stok Haritası (partId -> quantity)
  const [yedpaStocks, setYedpaStocks] = useState<Record<string, number>>(() => {
    if (typeof window === "undefined") return {};
    try {
      const stored = localStorage.getItem(YEDPA_STORAGE_KEY);
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  });

  // Liste Arama ve Filtre State
  const [listSearch, setListSearch] = useState("");
  const [listFilter, setListFilter] = useState<"ALL" | "IN_STOCK" | "OUT_OF_STOCK">("ALL");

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
  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const parts = await getPartsWithInventory();
      if (parts && parts.length > 0) {
        setCatalog(parts);
        setActivePart((prev) => {
          if (!prev) return null;
          const match = parts.find((p) => p.id === prev.id);
          return match || prev;
        });
      }
    } catch (e) {
      console.error("Yedpa load error:", e);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Yedpa şube stoğunu oku
  const getYedpaStock = useCallback((part: PartWithInventory): number => {
    if (yedpaStocks[part.id] !== undefined) {
      return yedpaStocks[part.id];
    }
    const loc = part.locations?.find((l) => l.location_code === "YEDPA");
    return loc?.quantity ?? 0;
  }, [yedpaStocks]);

  // Seçilen parçayı aktifleştir ve karta yumuşakça odaklan
  const handleSelectPart = (part: PartWithInventory) => {
    setActivePart(part);
    playBeep();
    showToast(`"${part.name}" seçildi. Yukarıdaki panelden şube stoğunu yönetebilirsiniz.`);
    setTimeout(() => {
      activePartCardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 50);
  };

  // Parçayı / Stoğu Silme İşlemi
  const handleDeletePart = async (part: PartWithInventory) => {
    const confirmMsg = `"${part.name}" (${part.oem_number}) parçasını ve Yedpa şubesindeki tüm stoğunu silmek istediğinize emin misiniz?`;
    if (!window.confirm(confirmMsg)) return;

    try {
      // 1. Supabase / db-service'ten sil
      await deletePartFromDb(part.id);

      // 2. Lokal katalogdan çıkar
      setCatalog((prev) => prev.filter((p) => p.id !== part.id));

      // 3. Yedpa stocks haritasından çıkar
      const updatedStocks = { ...yedpaStocks };
      delete updatedStocks[part.id];
      setYedpaStocks(updatedStocks);
      localStorage.setItem(YEDPA_STORAGE_KEY, JSON.stringify(updatedStocks));

      // 4. Eğer aktif parça buysa kapat
      if (activePart?.id === part.id) {
        setActivePart(null);
      }

      showToast(`"${part.name}" başarıyla silindi.`);
    } catch (e: any) {
      showToast(`Silme sırasında hata oluştu: ${e?.message || "Bilinmeyen hata"}`);
    }
  };

  // Excel (CSV UTF-8 BOM) İndir
  const handleExportExcel = () => {
    const headers = ["Parça Adı", "Marka", "OEM No", "SKU / Barkod", "Kategori", "Yedpa Şube Stoğu", "Merkez Depo Stoğu", "Satış Fiyatı (TL)"];
    const rows = filteredCatalog.map((p) => [
      `"${p.name.replace(/"/g, '""')}"`,
      `"${p.brand.replace(/"/g, '""')}"`,
      p.oem_number,
      p.sku || p.hkn_sku,
      `"${(p.category || "Genel / Diğer").replace(/"/g, '""')}"`,
      getYedpaStock(p),
      p.available_stock || 0,
      p.sale_price || p.sale_price_try || 0,
    ]);

    const csvContent = "\uFEFF" + [headers.join(";"), ...rows.map((r) => r.join(";"))].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `HKN_Yedpa_Sube_Stok_Listesi_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast("Yedpa şube stok listesi Excel formatında başarıyla indirildi.");
  };

  // PDF / Yazdır
  const handlePrintPDF = () => {
    window.print();
  };

  // Barkod / OEM Arama
  const lookupBarcode = useCallback((code: string) => {
    if (!code) return;
    const cleanCode = code.trim();

    const match = catalog.find((p) => matchPart(p, cleanCode));

    if (match) {
      setActivePart(match);
      playBeep();
      showToast(`Barkod Eşleşti: ${match.name} (Yedpa Şube Stoğu: ${getYedpaStock(match)})`);
    } else {
      setActivePart(null);
      showToast(`Parça bulunamadı: "${cleanCode}". Dilerseniz yeni ekleyebilirsiniz.`);
      // Formu doldur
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

  // Yedpa Şubesi Stok Ekleme / Çıkarma
  const handleYedpaStock = async (delta: number) => {
    if (!activePart) return;
    const currentQty = getYedpaStock(activePart);

    if (delta < 0 && currentQty < Math.abs(delta)) {
      showToast("Yedpa şubesinde yeterli stok yok!");
      return;
    }

    const newQty = Math.max(0, currentQty + delta);
    const absQty = Math.abs(delta);

    // 1. Supabase hareket tablosuna şube işlemi olarak yaz
    try {
      createCounterTransaction({
        part_id: activePart.id,
        type: delta > 0 ? "GIRIS" : "SATIS",
        payment_method: "NAKIT_KART",
        quantity: absQty,
        unit_price: activePart.sale_price || activePart.sale_price_try || 0,
        total_price: (activePart.sale_price || 0) * absQty,
        shelf_code: "YEDPA",
        notes: delta > 0 ? `Yedpa Şubesine Giriş (+${absQty})` : `Yedpa Şubesinden Çıkış (-${absQty})`,
      });
    } catch (err) {
      console.warn("Yedpa transaction error:", err);
    }

    // 2. Yedpa şube stok haritasını güncelle ve kaydet
    const updatedStocks = {
      ...yedpaStocks,
      [activePart.id]: newQty,
    };
    setYedpaStocks(updatedStocks);
    localStorage.setItem(YEDPA_STORAGE_KEY, JSON.stringify(updatedStocks));

    // 3. Günlük hareket ekle
    const nowTime = new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
    setMovementLogs((prev) => [
      {
        id: `ym-${Date.now()}`,
        time: nowTime,
        partName: activePart.name,
        type: delta > 0 ? "GIRIS" : "CIKIS",
        qty: absQty,
        newStock: newQty,
      },
      ...prev,
    ]);

    playBeep();
    showToast(
      delta > 0
        ? `+${absQty} Adet Yedpa stoğuna eklendi! Güncel Yedpa Stoğu: ${newQty}`
        : `-${absQty} Adet Yedpa stoğundan düşüldü! Güncel Yedpa Stoğu: ${newQty}`
    );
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
    const updatedStocks = {
      ...yedpaStocks,
      [newId]: initialQty,
    };
    setYedpaStocks(updatedStocks);
    localStorage.setItem(YEDPA_STORAGE_KEY, JSON.stringify(updatedStocks));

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

  // Filtrelenmiş Yedpa Stok Listesi
  const filteredCatalog = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return catalog.filter((p) => {
      const stock = getYedpaStock(p);

      if (listFilter === "IN_STOCK" && stock <= 0) return false;
      if (listFilter === "OUT_OF_STOCK" && stock > 0) return false;

      if (!q) return true;
      return (
        (p.name && p.name.toLowerCase().includes(q)) ||
        (p.oem_number && p.oem_number.toLowerCase().includes(q)) ||
        (p.sku && p.sku.toLowerCase().includes(q)) ||
        (p.brand && p.brand.toLowerCase().includes(q)) ||
        (p.category && p.category.toLowerCase().includes(q))
      );
    });
  }, [catalog, listSearch, listFilter, getYedpaStock]);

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
            onClick={loadData}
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
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-center">
            <div className="p-6 rounded-2xl bg-white border border-blue-100 shadow-sm flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1">
                  Yedpa Şubesi Mevcut Stoğu
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="text-5xl font-black font-mono text-blue-800">
                    {getYedpaStock(activePart)}
                  </span>
                  <span className="text-base font-bold text-slate-500 uppercase">{activePart.unit || "ADET"}</span>
                </div>
              </div>

              <div className="text-right">
                <span className="text-[11px] text-slate-400 block">Merkez Depo Stoğu</span>
                <span className="text-lg font-bold font-mono text-slate-600">
                  {activePart.available_stock} {activePart.unit}
                </span>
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
                  <span>1 Çıkar</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleYedpaStock(1)}
                  className="flex-1 h-14 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center justify-center gap-2 shadow-md shadow-blue-600/20 active:scale-95 transition-all text-sm"
                  title="Yedpa'ya 1 Adet Ekle"
                >
                  <Plus className="w-5 h-5 stroke-[2.5]" />
                  <span>1 Ekle</span>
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
                  Miktar Çıkar
                </Button>
                <Button
                  type="button"
                  onClick={() => handleYedpaStock(Number(customQty || 1))}
                  className="flex-1 h-10 text-xs font-bold bg-blue-700 hover:bg-blue-800 text-white"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  Miktar Ekle
                </Button>
              </div>
            </div>
          </div>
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
              onClick={handleExportExcel}
              className="h-9 px-3 rounded-xl gap-1.5 text-xs font-bold text-slate-700 bg-white border-slate-200 hover:bg-slate-50 shadow-sm"
              title="Yedpa Stoklarını Excel Olarak İndir"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span>Excel İndir</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handlePrintPDF}
              className="h-9 px-3 rounded-xl gap-1.5 text-xs font-bold text-slate-700 bg-white border-slate-200 hover:bg-slate-50 shadow-sm"
              title="Yedpa Stoklarını Yazdır / PDF"
            >
              <Printer className="w-3.5 h-3.5 text-indigo-600" />
              <span>PDF / Yazdır</span>
            </Button>

            <div className="relative w-48 sm:w-60">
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
                <th className="px-5 py-3.5">Yedpa Şube Stoğu</th>
                <th className="px-5 py-3.5">Satış Fiyatı</th>
                <th className="px-5 py-3.5 text-right">Hızlı İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCatalog.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-slate-400 text-xs">
                    Aranan kriterlere uygun ürün bulunamadı.
                  </td>
                </tr>
              ) : (
                filteredCatalog.map((part) => {
                  const stock = getYedpaStock(part);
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
                            stock > 0 ? "text-blue-700" : "text-rose-600"
                          }`}
                        >
                          {stock} {part.unit || "ADET"}
                        </span>
                        {stock === 0 && (
                          <span className="block text-[10px] text-rose-500 font-sans font-bold">Tükendi</span>
                        )}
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
                              handleYedpaStock(-1);
                            }}
                            className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 flex items-center justify-center font-bold text-xs"
                            title="1 Çıkar"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setActivePart(part);
                              handleYedpaStock(1);
                            }}
                            className="w-8 h-8 rounded-lg bg-blue-600 text-white hover:bg-blue-700 flex items-center justify-center font-bold text-xs"
                            title="1 Ekle"
                          >
                            <Plus className="w-3.5 h-3.5" />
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
          <div className="relative w-full max-w-lg rounded-3xl liquid-glass-modal p-6 sm:p-8 space-y-5">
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

              <div className="grid grid-cols-2 gap-3">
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

              <div className="grid grid-cols-2 gap-3">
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
    </div>
  );
}
