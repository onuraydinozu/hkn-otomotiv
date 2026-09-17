"use client";

import React, { useState, useEffect, useRef } from "react";
import { MOCK_PARTS } from "@/lib/mock-data";
import {
  getPartsWithInventory,
  getCachedParts,
  getAccounts,
  AccountRecord,
  createCounterTransaction,
  createPartInDb,
  matchPart,
  scorePartMatch
} from "@/lib/supabase/db-service";
import { PartWithInventory } from "@/types/inventory";
import { BarcodeScanner } from "@/components/barcode/barcode-scanner";
import { BarcodeListener } from "@/components/barcode/barcode-listener";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Search,
  QrCode,
  MapPin,
  CheckCircle2,
  AlertCircle,
  Banknote,
  UserCheck,
  Building2,
  X,
  ArrowDownRight,
  ArrowUpRight,
  PackagePlus,
  ShoppingCart,
  Layers,
  Sparkles,
  Camera,
  History,
  Tag,
  Plus,
  Minus,
  ChevronDown,
  Check,
  Car,
  Store,
  RefreshCcw,
  Zap,
} from "lucide-react";

interface TransactionLog {
  id: string;
  time: string;
  partName: string;
  sku: string;
  oem: string;
  shelf: string;
  qty: number;
  totalPrice: number;
  type: "SATIS" | "GIRIS";
  accountName?: string;
  paymentMethod?: "NAKIT_KART" | "USTA_CARI";
}

export default function CounterAndStockEntryPage() {
  // Aktif Sekme: "SALES" (Stok Sorgu & Satış) veya "ENTRY" (Stok Girişi & Mal Kabul)
  const [activeTab, setActiveTab] = useState<"SALES" | "ENTRY">("SALES");

  // Parçalar Kataloğu (Supabase Entegreli - Canlı bellek önbelleğinden anında yüklenir)
  const [partsCatalog, setPartsCatalog] = useState<PartWithInventory[]>(() => getCachedParts() || []);
  const [liveAccounts, setLiveAccounts] = useState<AccountRecord[]>([]);

  // Arama ve Parça State'i
  const [searchQuery, setSearchQuery] = useState("");
  const [activePart, setActivePart] = useState<PartWithInventory | null>(() => {
    const cached = getCachedParts();
    return cached && cached.length > 0 ? cached[0] : null;
  });
  const [matchedParts, setMatchedParts] = useState<PartWithInventory[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [notFoundBarcode, setNotFoundBarcode] = useState<string | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [salePriceOverride, setSalePriceOverride] = useState<number | "">(() => {
    const cached = getCachedParts();
    return cached && cached.length > 0 ? (cached[0].sale_price || cached[0].sale_price_try || 0) : "";
  });

  // Supabase'den Canlı Verileri Çek
  const loadData = async () => {
    const [fetchedParts, fetchedAccounts] = await Promise.all([
      getPartsWithInventory(),
      getAccounts(),
    ]);
    if (fetchedParts && fetchedParts.length > 0) {
      setPartsCatalog(fetchedParts);
      setActivePart((prev) => prev ? prev : fetchedParts[0]);
      setSalePriceOverride((prev) => prev !== "" && prev !== undefined ? prev : (fetchedParts[0].sale_price || fetchedParts[0].sale_price_try || 0));
    }
    if (fetchedAccounts && fetchedAccounts.length > 0) {
      setLiveAccounts(fetchedAccounts);
      const firstCustomer = fetchedAccounts.find(a => a.type === "CUSTOMER");
      if (firstCustomer) setSelectedUsta(firstCustomer.name);
      const firstSupplier = fetchedAccounts.find(a => a.type === "SUPPLIER");
      if (firstSupplier) setEntrySupplier(firstSupplier.name);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Satış Modal State'i
  const [isSaleModalOpen, setIsSaleModalOpen] = useState(false);
  const [saleQty, setSaleQty] = useState<number | "">(1);
  const [paymentChoice, setPaymentChoice] = useState<"CASH" | "USTA" | null>(null);
  const [selectedUsta, setSelectedUsta] = useState("Öztürk Kardeşler Oto Servis");
  const [isCariPopoverOpen, setIsCariPopoverOpen] = useState(false);

  // F2 Kısayol Tuşu Dinleyicisi (Cari Satış Popover)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        setIsCariPopoverOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Stok Girişi State'i (Yan Sekme)
  const [entryQty, setEntryQty] = useState<number | "">(5);
  const [entrySupplier, setEntrySupplier] = useState("");
  const [entryShelf, setEntryShelf] = useState("");
  const [entryDocNo, setEntryDocNo] = useState("");

  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Hızlı Yeni Parça Tanımlama Modalı
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [quickPartForm, setQuickPartForm] = useState({
    name: "",
    brand: "",
    oem_number: "",
    category: "Genel / Diğer",
    shelf: "",
    quantity: 10,
    critical_threshold: 3,
    sale_price: 750,
  });

  const ustalar = [
    "Öztürk Kardeşler Oto Servis",
    "Marmara Filo Bakım Merkezi",
    "Usta Ahmet Motor Yenileme",
    "Kardeşler Bosch Car Service",
  ];

  const suppliers = [
    "Bosch Fren Sistemleri Tedarik A.Ş.",
    "Continental ContiTech Distribütör",
    "Mann-Filter Türkiye Ana Depo",
    "Doğuş Otomotiv Orijinal Parça",
  ];

  const [transactions, setTransactions] = useState<TransactionLog[]>([
    {
      id: "tx-1",
      time: "12:30",
      partName: "Ön Fren Balata Takımı",
      sku: "HKN-FRN-001",
      oem: "5Q0698151B",
      shelf: "D1-A-04-02",
      qty: 1,
      totalPrice: 1150.0,
      type: "SATIS",
      paymentMethod: "NAKIT_KART",
    },
  ]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  const playBeep = () => {
    try {
      const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.setValueAtTime(1200, ctx.currentTime);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    } catch {}
  };

  // Otomatik Temizleme ve Arama Çubuğuna Odaklanma (Option 6)
  const resetSearchAndFocus = () => {
    setTimeout(() => {
      setSearchQuery("");
      setMatchedParts([]);
      const inputEl = document.getElementById("main-search-input");
      if (inputEl) inputEl.focus();
    }, 1200);
  };

  // Anlık Arama ve Akıllı Araç/Model/Barkod Arama
  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    setNotFoundBarcode(null);
    const clean = val.trim();
    if (!clean) {
      setMatchedParts([]);
      setSelectedIndex(0);
      return;
    }

    let matches = partsCatalog.filter((p) => matchPart(p, clean));
    
    if (selectedCategory !== "ALL") {
      if (selectedCategory === "IN_STOCK") {
        matches = matches.filter((p) => (p.available_stock || 0) > 0);
      } else {
        matches = matches.filter((p) => 
          (p.category || "").toLowerCase().includes(selectedCategory.toLowerCase())
        );
      }
    }

    matches.sort((a, b) => scorePartMatch(b, clean) - scorePartMatch(a, clean));

    setMatchedParts(matches);
    setSelectedIndex(0);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (matchedParts.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % matchedParts.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + matchedParts.length) % matchedParts.length);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setSearchQuery("");
      setMatchedParts([]);
    }
  };

  // Hızlı Stok Girişi (+1, +5) (Option 1)
  const handleQuickAddStock = async (qty: number) => {
    if (!activePart) return;
    const cost = activePart.cost_price || Math.round((activePart.sale_price || 0) * 0.65) || 0;
    
    const res = await createCounterTransaction({
      part_id: activePart.id,
      type: "GIRIS",
      payment_method: "TEDARIKCI_FATURA",
      quantity: qty,
      unit_price: cost,
      total_price: cost * qty,
      shelf_code: activePart.locations[0]?.location_code ?? "GENEL",
      notes: "Hızlı Stok Girişi",
    });

    if (!res.success) {
      showToast(`Stok girişi hatası: ${res.error}`);
      return;
    }

    const newQty = res.newStock !== undefined ? res.newStock : (activePart.available_stock + qty);
    const updated = {
      ...activePart,
      available_stock: newQty,
      total_stock: newQty,
      stock_quantity: newQty,
    };

    setActivePart(updated);
    setPartsCatalog((prev) =>
      prev.map((p) => (p.id === activePart.id ? updated : p))
    );
    playBeep();
    showToast(`+${qty} stok eklendi! Yeni Stok: ${newQty}`);
    resetSearchAndFocus();
  };

  const selectPart = (part: PartWithInventory) => {
    setActivePart(part);
    setSearchQuery("");
    setMatchedParts([]);
    setNotFoundBarcode(null);
    setSelectedIndex(0);
    setSaleQty(1);
    setEntryQty(5);
    setSalePriceOverride(part.sale_price || part.sale_price_try || 0);
  };

  // Barkod veya QR Okutulduğunda (Kamera veya Fiziksel Okuyucu)
  const handleBarcodeScanned = (code: string) => {
    if (!code) return;
    const clean = code.trim();
    if (!clean) return;

    const matches = partsCatalog
      .filter((p) => matchPart(p, clean))
      .sort((a, b) => scorePartMatch(b, clean) - scorePartMatch(a, clean));

    if (matches.length > 0) {
      const match = matches[0];
      selectPart(match);
      playBeep();
      showToast(`Barkod Okundu: ${match.name} (Raf: ${match.locations[0]?.location_code ?? "GENEL"}, Stok: ${match.available_stock})`);
    } else {
      playBeep();
      setNotFoundBarcode(clean);
      showToast(`⚠️ "${clean}" kodlu barkod sistemde bulunamadı.`);
    }
  };

  // 1. Satış Onayı (Nakit veya Usta Carisi)
  const handleConfirmSale = async (method: "CASH" | "USTA") => {
    if (!activePart) return;

    const numSaleQty = Number(saleQty) || 1;
    if (activePart.available_stock < numSaleQty) {
      showToast("Yetersiz stok! Satış yapılamaz.");
      return;
    }

    // Seçili carinin Supabase ID'sini bul
    const matchedAccount = liveAccounts.find((a) => a.name === selectedUsta);

    const finalPrice = Number(salePriceOverride) || Number(activePart.sale_price) || Number(activePart.sale_price_try) || 0;

    // Supabase trigger'ını tetikle
    const res = await createCounterTransaction({
      part_id: activePart.id,
      account_id: method === "USTA" ? matchedAccount?.id : null,
      type: "SATIS",
      payment_method: method === "CASH" ? "NAKIT_KART" : "USTA_CARI",
      quantity: numSaleQty,
      unit_price: finalPrice,
      total_price: finalPrice * numSaleQty,
      shelf_code: activePart.locations[0]?.location_code ?? "GENEL",
      notes: method === "USTA" ? `${selectedUsta} Carisine Satış` : "Tezgâh Nakit/Kart Satış",
    });

    if (!res.success) {
      showToast(`Satış hatası: ${res.error}`);
      return;
    }

    const newStock = res.newStock !== undefined ? res.newStock : Math.max(0, activePart.available_stock - numSaleQty);
    const updated = {
      ...activePart,
      available_stock: newStock,
      total_stock: newStock,
      stock_quantity: newStock,
    };

    setActivePart(updated);
    setPartsCatalog((prev) => prev.map((p) => (p.id === activePart.id ? updated : p)));

    const now = new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
    const total = finalPrice * numSaleQty;

    const newTx: TransactionLog = {
      id: `tx-${Date.now()}`,
      time: now,
      partName: activePart.name,
      sku: activePart.sku || activePart.hkn_sku || "",
      oem: activePart.oem_number,
      shelf: activePart.locations[0]?.location_code ?? "GENEL",
      qty: numSaleQty,
      totalPrice: total,
      type: "SATIS",
      paymentMethod: method === "CASH" ? "NAKIT_KART" : "USTA_CARI",
      accountName: method === "USTA" ? selectedUsta : undefined,
    };

    setTransactions((prev) => [newTx, ...prev]);
    playBeep();
    showToast(`SATIŞ BAŞARILI: ${numSaleQty} Adet ${activePart.name} satıldı. Kalan: ${newStock}`);
    setIsSaleModalOpen(false);
    resetSearchAndFocus();
  };

  // 2. Stok Girişi Onayı (Mal Kabul)
  const handleConfirmStockEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const numEntryQty = Number(entryQty) || 1;
    if (!activePart || numEntryQty <= 0) return;

    const supplierDisplay = entrySupplier.trim() || "Genel Tedarikçi";
    const targetShelf = entryShelf.trim()
      ? entryShelf.trim().toUpperCase()
      : (activePart.locations[0]?.location_code ?? "GENEL");
    const matchedSupplier = liveAccounts.find(
      (a) => a.name.toLowerCase() === entrySupplier.trim().toLowerCase()
    );

    const cost = activePart.cost_price || Math.round((activePart.sale_price || activePart.sale_price_try || 0) * 0.65) || 0;

    // Supabase trigger'ını tetikle
    const res = await createCounterTransaction({
      part_id: activePart.id,
      account_id: matchedSupplier?.id ?? null,
      type: "GIRIS",
      payment_method: "TEDARIKCI_FATURA",
      quantity: numEntryQty,
      unit_price: cost,
      total_price: cost * numEntryQty,
      shelf_code: targetShelf,
      notes: `Mal Kabul - ${supplierDisplay} (Belge: ${entryDocNo || "-"})`,
    });

    if (!res.success) {
      showToast(`Mal kabul hatası: ${res.error}`);
      return;
    }

    const newStock = res.newStock !== undefined ? res.newStock : (activePart.available_stock + numEntryQty);
    const updated = {
      ...activePart,
      available_stock: newStock,
      total_stock: newStock,
      stock_quantity: newStock,
    };

    setActivePart(updated);
    setPartsCatalog((prev) => prev.map((p) => (p.id === activePart.id ? updated : p)));

    const now = new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
    const total = cost * numEntryQty;

    const newTx: TransactionLog = {
      id: `tx-${Date.now()}`,
      time: now,
      partName: activePart.name,
      sku: activePart.sku || activePart.hkn_sku || "",
      oem: activePart.oem_number,
      shelf: targetShelf,
      qty: numEntryQty,
      totalPrice: total,
      type: "GIRIS",
      accountName: supplierDisplay,
    };

    setTransactions([newTx, ...transactions]);
    playBeep();
    showToast(`+${numEntryQty} adet ${activePart.name} stoğa alındı (Raf: ${targetShelf}, Tedarikçi: ${supplierDisplay})`);
    setEntryQty(1);
    setEntryDocNo("");
  };

  // 3. Hızlı Yeni Parça Ekleme (Doğrudan Tezgâhtan)
  const handleQuickAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPartForm.name || !quickPartForm.oem_number) return;

    const sku = `HKN-${Math.floor(1000 + Math.random() * 9000)}`;
    const targetShelf = quickPartForm.shelf.trim() ? quickPartForm.shelf.trim().toUpperCase() : "GENEL";
    const initQty = Number(quickPartForm.quantity) || 0;
    const sPrice = Number(quickPartForm.sale_price) || 0;
    const cleanOem = quickPartForm.oem_number.toUpperCase().trim();

    const newPartRecord: PartWithInventory = {
      id: `p-${Date.now()}`,
      sku: sku,
      hkn_sku: sku,
      name: quickPartForm.name.trim(),
      description: "Hızlı tezgâh kaydı",
      brand: quickPartForm.brand?.trim() || "Orijinal / Muadil",
      oem_number: cleanOem,
      barcode: cleanOem,
      superseded_by_id: null,
      category: quickPartForm.category,
      condition: "NEW_AFTERMARKET",
      unit: "ADET",
      cost_price: Math.round(sPrice * 0.65),
      sale_price: sPrice,
      sale_price_try: sPrice,
      critical_stock_threshold: Number(quickPartForm.critical_threshold) || 3,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      stock_quantity: initQty,
      total_stock: initQty,
      available_stock: initQty,
      quarantine_stock: 0,
      barcodes: [cleanOem],
      locations: [
        {
          location_id: `loc-${Date.now()}`,
          location_code: targetShelf,
          quantity: initQty,
          status: "AVAILABLE",
        },
      ],
      compatibility: [],
    };

    // Supabase kaydet
    const res = await createPartInDb({
      hkn_sku: sku,
      oem_number: cleanOem,
      name: quickPartForm.name.trim(),
      brand: quickPartForm.brand?.trim() || "Orijinal / Muadil",
      category: quickPartForm.category,
      shelf_code: targetShelf,
      initial_quantity: initQty,
      critical_threshold: Number(quickPartForm.critical_threshold) || 3,
      sale_price: sPrice,
      barcode: cleanOem,
    });

    if (res.success && res.data) {
      newPartRecord.id = res.data.id;
      newPartRecord.stock_quantity = res.data.stock_quantity ?? initQty;
      newPartRecord.available_stock = res.data.stock_quantity ?? initQty;
      newPartRecord.total_stock = res.data.stock_quantity ?? initQty;
    }

    setPartsCatalog((prev) => [newPartRecord, ...prev]);
    setActivePart(newPartRecord);
    setIsQuickAddOpen(false);
    showToast(`"${newPartRecord.name}" eklendi ve seçildi (Raf: ${targetShelf}, Stok: ${newPartRecord.available_stock})`);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      <BarcodeListener onScan={handleBarcodeScanned} />
      
      {/* Toast Bildirim */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-slate-900 text-white shadow-2xl animate-in slide-in-from-bottom-5">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
          <span className="text-xs font-semibold">{toastMsg}</span>
        </div>
      )}

      {/* ÜST GEZİNME VE İKİ ANA SEKME (Stok Sorgu vs Stok Girişi) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Tezgâh & Depo Operasyonu
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Hızlı stok sorgulama, tezgâhtan satış ve barkodlu mal kabul.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* HIZLI YENİ PARÇA / STOK EKLE BUTONU (HER AN GÖRÜNÜR) */}
          <Button
            type="button"
            onClick={() => setIsQuickAddOpen(true)}
            className="h-11 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs gap-1.5 shadow-md shadow-orange-600/20"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>+ Yeni Parça Ekle</span>
          </Button>

          {/* SEKME DEĞİŞTİRİCİ */}
          <div className="inline-flex p-1.5 rounded-2xl bg-white border border-slate-200/90 shadow-sm">
            <button
              type="button"
              onClick={() => setActiveTab("SALES")}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === "SALES"
                  ? "bg-slate-900 text-white shadow-md"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <ShoppingCart className="w-4 h-4" />
              <span>Stok Sorgu & Satış</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("ENTRY")}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === "ENTRY"
                  ? "bg-slate-900 text-white shadow-md"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <PackagePlus className="w-4 h-4 text-orange-500" />
              <span>Mal Kabul (Giriş)</span>
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SEKME 1: STOK SORGU & TEZGÂH SATIŞ                                       */}
      {/* ========================================================================= */}
      {activeTab === "SALES" && (
        <div className="space-y-6">
          {/* Akıllı ve Sade Arama Kutusu */}
          <div className="relative">
            <form onSubmit={(e) => {
              e.preventDefault();
              if (matchedParts.length > 0) {
                const chosen = matchedParts[selectedIndex] || matchedParts[0];
                selectPart(chosen);
              }
            }}>
              <div className="p-2 rounded-2xl liquid-glass-card shadow-sm flex items-center gap-2">
                <div className="relative flex-1 flex items-center">
                  <Search className="absolute left-4 w-5 h-5 text-slate-400" />
                  <Input
                    id="main-search-input"
                    type="text"
                    placeholder="Araç modeli (Örn: Golf 7 balata), OEM, parça adı veya barkod... (F2)"
                    value={searchQuery}
                    onChange={(e) => handleSearchChange(e.target.value)}
                    onKeyDown={handleSearchKeyDown}
                    className="w-full pl-12 pr-4 h-12 text-sm font-semibold rounded-xl bg-transparent border-0 focus-visible:ring-0 text-slate-900 placeholder:text-slate-400 font-mono"
                    autoFocus
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setMatchedParts([]);
                        setSelectedIndex(0);
                      }}
                      className="p-2 mr-2 text-slate-400 hover:text-slate-700"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsCameraOpen(!isCameraOpen)}
                  title={isCameraOpen ? "Kamerayı Kapat" : "Kamera ile Barkod Okut"}
                  className={`h-12 w-12 p-0 flex-shrink-0 rounded-xl border-slate-200 transition-colors ${
                    isCameraOpen
                      ? "bg-rose-50 text-rose-600 border-rose-300"
                      : "bg-white text-slate-600 hover:text-orange-600 hover:border-orange-200"
                  }`}
                >
                  {isCameraOpen ? <X className="w-5 h-5" /> : <Camera className="w-5 h-5" />}
                </Button>
                
                <Button
                  type="button"
                  variant="outline"
                  onClick={loadData}
                  title="Canlı Stok Verisini Yenile"
                  className="h-12 w-12 p-0 flex-shrink-0 rounded-xl bg-white border-slate-200 text-slate-600 hover:text-orange-600 hover:border-orange-200 transition-colors"
                >
                  <RefreshCcw className="w-5 h-5" />
                </Button>
              </div>
            </form>

            {/* Kamera Barkod Okuyucu Alanı */}
            {isCameraOpen && (
              <div className="mt-3 p-4 rounded-2xl bg-white border-2 border-orange-300 shadow-xl animate-in fade-in">
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100 text-xs font-bold text-slate-700">
                  <span className="flex items-center gap-2">
                    <Camera className="w-4 h-4 text-orange-600 animate-pulse" />
                    Kamera Barkod Okuyucu Aktif - Barkodu kameraya gösterin
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setIsCameraOpen(false)}
                    className="h-7 px-2 text-slate-500 hover:text-slate-800"
                  >
                    <X className="w-4 h-4" /> Kapat
                  </Button>
                </div>
                <div className="max-w-md mx-auto rounded-xl overflow-hidden shadow-inner">
                  <BarcodeScanner
                    onScan={(code) => {
                      handleBarcodeScanned(code);
                      setIsCameraOpen(false);
                    }}
                  />
                </div>
              </div>
            )}

            {/* Arama Sonuçları Listesi */}
            {searchQuery.trim().length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-2 rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden z-40 max-h-96 flex flex-col">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[11px] font-bold text-slate-500">
                  <span>
                    {matchedParts.length > 0
                      ? `${matchedParts.length} parça bulundu`
                      : "Sonuç bulunamadı"}
                  </span>
                  <span className="text-slate-400 font-mono hidden sm:inline">
                    ↑ ↓ Gezin • Enter Seç • Esc Kapat
                  </span>
                </div>

                {matchedParts.length > 0 ? (
                  <div className="overflow-y-auto divide-y divide-slate-100">
                    {matchedParts.map((p, idx) => {
                      const isSelected = selectedIndex === idx;
                      const hasStock = (p.available_stock || 0) > 0;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            selectPart(p);
                          }}
                          onClick={() => selectPart(p)}
                          className={`w-full p-3.5 flex items-center justify-between transition-colors text-left ${
                            isSelected
                              ? "bg-orange-50/90 border-l-4 border-orange-500 pl-3"
                              : "hover:bg-slate-50/80"
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-slate-900 text-white">
                                {p.brand || "GENEL"}
                              </span>
                              <span className="font-bold text-slate-900 text-sm">
                                {p.name}
                              </span>
                              {p.category && (
                                <span className="text-[10px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full font-medium">
                                  {p.category}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-3 text-xs font-mono text-slate-500">
                              <span>OEM: <strong className="text-slate-700">{p.oem_number || "-"}</strong></span>
                              {p.barcode && <span>Barkod: <strong className="text-slate-700">{p.barcode}</strong></span>}
                              <span className="flex items-center gap-1 text-slate-600">
                                <MapPin className="w-3 h-3 text-orange-500" />
                                Raf: <strong>{p.locations?.[0]?.location_code || "GENEL"}</strong>
                              </span>
                            </div>
                          </div>

                          <div className="text-right flex flex-col items-end gap-1">
                            <span className="text-base font-black font-mono text-slate-900">
                              {((p.sale_price || p.sale_price_try || 0)).toLocaleString("tr-TR")} ₺
                            </span>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold font-mono ${
                                hasStock
                                  ? p.available_stock <= (p.critical_stock_threshold || 3)
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-emerald-100 text-emerald-800"
                                  : "bg-rose-100 text-rose-800"
                              }`}
                            >
                              {hasStock ? `Stok: ${p.available_stock} ${p.unit || "Adet"}` : "Tükendi (0)"}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-8 text-center space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                      <Search className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-800 text-sm">
                        "{searchQuery}" ile eşleşen parça bulunamadı
                      </div>
                      <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                        Farklı bir araç modeli, OEM numarası veya parça adı deneyebilirsiniz.
                      </p>
                    </div>
                    <Button
                      type="button"
                      onClick={() => {
                        setQuickPartForm((prev) => ({
                          ...prev,
                          name: searchQuery.trim(),
                          oem_number: "",
                        }));
                        setIsQuickAddOpen(true);
                      }}
                      className="h-10 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs gap-1.5 shadow-md shadow-orange-600/20"
                    >
                      <Plus className="w-4 h-4 stroke-[3]" />
                      <span>Bu İsimle Yeni Parça Kartı Tanımla</span>
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bulunamayan Barkod Bildirim Şeridi */}
          {notFoundBarcode && (
            <div className="flex items-center justify-between p-3.5 bg-amber-50 border border-amber-200 rounded-2xl text-amber-900 text-xs font-semibold animate-in fade-in">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                <span><strong>"{notFoundBarcode}"</strong> barkodlu ürün sistemde bulunamadı.</span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => {
                    setQuickPartForm((prev) => ({
                      ...prev,
                      oem_number: notFoundBarcode.toUpperCase(),
                      barcode: notFoundBarcode,
                    }));
                    setIsQuickAddOpen(true);
                    setNotFoundBarcode(null);
                  }}
                  className="bg-orange-600 hover:bg-orange-700 text-white font-bold h-8 text-xs rounded-xl"
                >
                  + Yeni Parça Kartı Aç
                </Button>
                <button
                  onClick={() => setNotFoundBarcode(null)}
                  className="p-1 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Kategori Filtreleme & Hızlı Seçim */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { label: "Tümü", key: "ALL" },
                { label: "Fren Grubu", key: "fren" },
                { label: "Filtre", key: "filtre" },
                { label: "Motor & Mekanik", key: "motor" },
                { label: "Sıvı & Yağ", key: "yağ" },
                { label: "Sadece Stoktakiler", key: "IN_STOCK" },
              ].map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat.key);
                    if (searchQuery.trim()) {
                      handleSearchChange(searchQuery);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    selectedCategory === cat.key
                      ? "bg-slate-900 text-white shadow-sm"
                      : "bg-white text-slate-600 border border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-400 uppercase mr-1">Hızlı Seç:</span>
              {partsCatalog.slice(0, 3).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => selectPart(p)}
                  className="px-2.5 py-1 rounded-lg bg-white text-xs font-mono font-medium text-slate-700 border border-slate-200 shadow-xs hover:border-orange-300 hover:text-orange-600 transition-colors"
                >
                  {p.oem_number || p.sku} ({p.name.slice(0, 15)}...)
                </button>
              ))}
            </div>
          </div>

          {/* DÜZENLİ, ŞIK VE SADE PARÇA KARTI */}
          {activePart && (
            <div className="rounded-3xl liquid-glass-card p-6 sm:p-7 space-y-6 border border-slate-200/90 shadow-lg">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200/60 pb-5">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-md bg-slate-900 text-white font-bold text-xs">
                      {activePart.brand}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium text-xs">
                      {activePart.category}
                    </span>
                  </div>
                  <h2 className="text-2xl font-black text-slate-900 tracking-tight">
                    {activePart.name}
                  </h2>
                  <div className="flex items-center gap-3 text-xs font-mono text-slate-500">
                    <span>SKU: <strong className="text-slate-900">{(activePart.sku || activePart.hkn_sku || "")}</strong></span>
                    <span>•</span>
                    <span>OEM: <strong className="text-slate-900">{activePart.oem_number}</strong></span>
                  </div>

                  {/* 4. ARAÇ UYUMLULUK ÖZETİ (Grip etiketler) */}
                  {activePart.compatibility && activePart.compatibility.length > 0 && (
                    <div className="pt-2 flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        <Car className="w-3.5 h-3.5 text-blue-600" />
                        <span>Uyumlu Araçlar:</span>
                      </span>
                      {activePart.compatibility.map((c, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 rounded-md bg-slate-100/90 text-slate-700 text-[11px] font-medium border border-slate-200/80"
                        >
                          {c.make} {c.model} {c.years ? `(${c.years})` : ""} {c.engine_code ? `• ${c.engine_code}` : ""}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* ŞIK VE NET RAF ROZETİ */}
                <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-slate-900 text-white shadow-sm flex-shrink-0">
                  <MapPin className="w-4 h-4 text-orange-400" />
                  <div>
                    <span className="text-[10px] text-slate-300 block uppercase font-bold tracking-wider">Depo Rafı</span>
                    <span className="text-lg font-black font-mono tracking-wider">
                      {activePart.locations[0]?.location_code ?? "B-02"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Stok ve Fiyat Dengesi */}
              <div className="grid grid-cols-2 gap-4 p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
                <div>
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Kullanılabilir Stok</span>
                  <span className={`text-2xl sm:text-3xl font-black font-mono mt-0.5 block ${
                    activePart.available_stock <= activePart.critical_stock_threshold ? "text-amber-600" : "text-emerald-700"
                  }`}>
                    {activePart.available_stock} <span className="text-xs font-normal text-slate-500">{activePart.unit}</span>
                  </span>
                </div>

                <div className="text-right flex flex-col items-end">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Tezgâh Satış Fiyatı</span>
                  <div className="flex items-center justify-end gap-1 mt-0.5">
                    <Input
                      type="number"
                      min="0"
                      value={salePriceOverride}
                      placeholder="0"
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => setSalePriceOverride(e.target.value === "" ? "" : Number(e.target.value))}
                      className="w-28 sm:w-32 h-10 text-right font-black font-mono text-2xl sm:text-3xl text-slate-900 bg-transparent border-0 border-b-2 border-transparent hover:border-slate-200 focus:border-slate-900 rounded-none focus-visible:ring-0 p-0 shadow-none"
                    />
                    <span className="text-2xl sm:text-3xl font-black font-mono text-slate-900">₺</span>
                  </div>
                </div>
              </div>

              {/* HIZLI İŞLEM EYLEM BUTONLARI (Option 1: Tek Tıkla Stok Girişi / Satış) */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 p-3.5 rounded-2xl bg-slate-900 text-white shadow-md">
                <span className="text-xs font-bold text-orange-400 flex items-center gap-1.5 uppercase tracking-wider">
                  <Zap className="w-4 h-4 fill-orange-400" />
                  <span>Hızlı Eylem:</span>
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleQuickAddStock(1)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
                  >
                    <Plus className="w-4 h-4 stroke-[3]" />
                    <span>+1 Stok Ekle</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickAddStock(5)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
                  >
                    <Plus className="w-4 h-4 stroke-[3]" />
                    <span>+5 Stok Ekle</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmSale("CASH")}
                    disabled={activePart.available_stock < 1}
                    className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition-all disabled:opacity-40"
                  >
                    <Minus className="w-4 h-4 stroke-[3]" />
                    <span>-1 Tezgâhtan Sat</span>
                  </button>
                </div>
              </div>

              {/* 3. MUADİL (CROSS-REFERENCE) BLOĞU */}
              {(() => {
                const muadiller = partsCatalog.filter(
                  (p) =>
                    p.id !== activePart.id &&
                    (p.oem_number.toLowerCase() === activePart.oem_number.toLowerCase() ||
                      p.category === activePart.category)
                ).slice(0, 3);

                if (muadiller.length === 0) return null;

                return (
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                      <span className="flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-orange-600" />
                        <span>Alternatif / Muadil Parçalar (Cross-Reference)</span>
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">{muadiller.length} Muadil</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {muadiller.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => selectPart(m)}
                          className="p-2.5 rounded-xl bg-white hover:bg-orange-50/60 border border-slate-200 hover:border-orange-300 text-left transition-all shadow-xs flex items-center justify-between group"
                        >
                          <div>
                            <span className="text-xs font-bold text-slate-900 group-hover:text-orange-700 block">
                              {m.brand}
                            </span>
                            <span className="text-[11px] text-slate-500 font-mono">
                              Stok: <strong className={m.available_stock > 0 ? "text-emerald-700" : "text-rose-600"}>{m.available_stock} {m.unit}</strong>
                            </span>
                          </div>
                          <div className="text-right font-mono text-xs font-black text-slate-900">
                            {m.sale_price.toLocaleString("tr-TR")} ₺
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* 1. VE 2. MADDELER: ADET SEÇİCİSİ & SPLIT SATIŞ BUTONU + F2 CARİ POPOVER */}
              <div className="relative flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                {/* 1. Adet (Miktar) Seçicisi: Inline [-] input [+] */}
                <div className="flex items-center justify-between sm:justify-start h-14 px-3 rounded-2xl bg-white border border-slate-200 shadow-sm gap-2 flex-shrink-0">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1 hidden sm:inline">Adet:</span>
                  <button
                    type="button"
                    onClick={() => setSaleQty(Math.max(1, saleQty - 1))}
                    className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center transition-colors active:scale-95"
                  >
                    <Minus className="w-4 h-4 stroke-[2.5]" />
                  </button>
                  <Input
                    type="number"
                    min="1"
                    max={activePart.available_stock || 1}
                    value={saleQty === 0 ? "" : saleQty}
                    placeholder="1"
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setSaleQty(e.target.value === "" ? 0 : Math.max(1, Number(e.target.value)))}
                    className="w-16 h-10 text-center font-black font-mono text-lg rounded-xl border-0 bg-transparent text-slate-900 focus-visible:ring-0 p-0"
                  />
                  <button
                    type="button"
                    onClick={() => setSaleQty(Math.min(activePart.available_stock, saleQty + 1))}
                    disabled={saleQty >= activePart.available_stock}
                    className="w-9 h-9 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center justify-center transition-colors active:scale-95 disabled:opacity-40"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                  </button>
                </div>

                {/* 2. Split Satış Butonu: Sol (Nakit/POS Satışı) + Sağ (Cari Hesaba Yaz F2) */}
                <div className="flex-1 flex items-stretch h-14 rounded-2xl overflow-hidden shadow-md shadow-slate-900/10 border border-slate-900 bg-slate-900">
                  {/* Sol Ana Buton: Nakit / Kart Satışı */}
                  <button
                    type="button"
                    onClick={() => handleConfirmSale("CASH")}
                    disabled={activePart.available_stock < saleQty}
                    className="flex-1 flex items-center justify-center gap-1.5 sm:gap-2.5 px-2 sm:px-5 bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-[11px] sm:text-sm transition-all active:scale-[0.99] disabled:opacity-40"
                  >
                    <Banknote className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-400 stroke-[2.5]" />
                    <span className="leading-tight">Nakit / Kart Satış</span>
                    <span className="font-mono text-[10px] sm:text-sm px-1.5 sm:px-2 py-0.5 rounded-md bg-white/10 text-emerald-300 font-bold ml-1">
                      {((salePriceOverride || activePart.sale_price || 0) * saleQty).toLocaleString("tr-TR")} ₺
                    </span>
                  </button>

                  <div className="w-[1px] bg-slate-700/80" />

                  {/* Sağ Açılır Buton: Cari Hesaba Yaz (F2) */}
                  <button
                    type="button"
                    onClick={() => setIsCariPopoverOpen(!isCariPopoverOpen)}
                    disabled={activePart.available_stock < saleQty}
                    className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-4 bg-slate-800 hover:bg-slate-700 text-white text-[10px] sm:text-xs font-bold transition-colors active:scale-[0.98] disabled:opacity-40"
                    title="Cari Hesaba Yaz (F2)"
                  >
                    <span className="leading-tight">Cari (Veresiye) Satış</span>
                    <span className="text-[9px] sm:text-[10px] px-1 sm:px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-400 font-mono font-bold">F2</span>
                    <ChevronDown className={`w-3 h-3 sm:w-4 sm:h-4 transition-transform ${isCariPopoverOpen ? "rotate-180 text-orange-400" : "text-slate-400"}`} />
                  </button>
                </div>

                {/* 1 Saniyelik Mini Popover (Usta Seçimi ve Anında Borç Yazma) */}
                {isCariPopoverOpen && (
                  <div className="absolute right-0 bottom-full mb-3 w-80 rounded-2xl bg-white p-4 shadow-2xl border border-slate-200 z-40 space-y-3 animate-in fade-in-50 zoom-in-95">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                        <Building2 className="w-4 h-4 text-purple-600" />
                        <span>Usta / Müşteri Carisi Seç</span>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400">ESC ile Kapat</span>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-slate-600">Borç Yazılacak Usta:</label>
                      <select
                        value={selectedUsta}
                        onChange={(e) => setSelectedUsta(e.target.value)}
                        className="w-full h-10 rounded-xl bg-slate-50 border border-slate-200 px-3 text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-slate-900"
                        autoFocus
                      >
                        {liveAccounts && liveAccounts.length > 0 ? (
                          liveAccounts
                            .filter((a) => a.type === "CUSTOMER")
                            .map((u) => (
                              <option key={u.id} value={u.name}>
                                {u.name} ({u.balance.toLocaleString("tr-TR")} ₺ Bakiye)
                              </option>
                            ))
                        ) : (
                          ustalar.map((u) => (
                            <option key={u} value={u}>{u}</option>
                          ))
                        )}
                      </select>
                    </div>

                    <div className="p-2.5 rounded-xl bg-purple-50/80 border border-purple-200/80 text-xs text-purple-950 flex items-center justify-between font-mono">
                      <span>Satılacak Tutar:</span>
                      <strong>{(activePart.sale_price || 0 * saleQty).toLocaleString("tr-TR")} ₺</strong>
                    </div>

                    <Button
                      type="button"
                      onClick={() => {
                        handleConfirmSale("USTA");
                        setIsCariPopoverOpen(false);
                      }}
                      className="w-full h-10 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs gap-2 shadow-sm"
                    >
                      <Check className="w-4 h-4" />
                      <span>{selectedUsta?.slice(0, 18)}... Borç Yaz</span>
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}

          {!activePart && (
            <div className="rounded-3xl liquid-glass-card p-12 text-center border border-slate-200/80 shadow-sm space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center mx-auto animate-pulse">
                <Store className="w-6 h-6" />
              </div>
              <div className="font-bold text-slate-800 text-base">
                Tezgâh Satış & Stok Sorgu
              </div>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                İşlem yapmak için yukarıdaki arama kutusundan araç modeli, parça adı veya OEM arayabilir, barkod okutabilirsiniz.
              </p>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* SEKME 2: STOK GİRİŞİ & MAL KABUL (YAN SEKME & BARKOD OKUYUCULU)           */}
      {/* ========================================================================= */}
      {activeTab === "ENTRY" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Sol: Kamera Barkod Tarayıcı */}
            <div className="lg:col-span-5 space-y-4">
              <div className="p-4 rounded-3xl liquid-glass-card space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                  <Camera className="w-4 h-4 text-orange-600" />
                  <span>Kamera ile Mal Kabul Barkodu Okut</span>
                </div>
                <BarcodeScanner onScan={handleBarcodeScanned} />
              </div>
            </div>

            {/* Sağ: Mal Kabul Formu */}
            <div className="lg:col-span-7">
              {activePart ? (
                <form onSubmit={handleConfirmStockEntry} className="p-6 sm:p-7 rounded-3xl liquid-glass-card space-y-5">
                  <div className="flex items-start justify-between border-b border-slate-200/70 pb-4">
                    <div>
                      <span className="text-[10px] font-bold uppercase font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                        {(activePart.sku || activePart.hkn_sku || "")}
                      </span>
                      <h3 className="text-xl font-black text-slate-900 mt-1">{activePart.name}</h3>
                      <p className="text-xs text-slate-500 font-mono">OEM: {activePart.oem_number}</p>
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">Hedef Raf</span>
                      <span className="text-base font-black font-mono text-slate-900 bg-white px-2.5 py-1 rounded-lg border border-slate-200 shadow-xs">
                        {activePart.locations[0]?.location_code ?? "B-02"}
                      </span>
                    </div>
                  </div>

                  {/* Form Girdileri */}
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-700">Giren Miktar ({activePart.unit}) *</label>
                        <Input
                          type="number"
                          min="1"
                          value={entryQty}
                          onChange={(e) => setEntryQty(e.target.value === "" ? "" : Number(e.target.value))}
                          className="h-11 liquid-glass-input text-lg font-black font-mono text-slate-900 rounded-xl"
                          required
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-700">Hedef Raf (Opsiyonel)</label>
                        <Input
                          type="text"
                          placeholder={activePart.locations[0]?.location_code ?? "GENEL"}
                          value={entryShelf}
                          onChange={(e) => setEntryShelf(e.target.value)}
                          className="h-11 liquid-glass-input font-mono font-bold uppercase text-slate-900 rounded-xl"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">Tedarikçi Firma (Opsiyonel - Serbest Metin Girişi)</label>
                      <Input
                        type="text"
                        placeholder="Örn: Bosch Tedarik, Ekol Otomotiv, Sanayi Parça..."
                        value={entrySupplier}
                        onChange={(e) => setEntrySupplier(e.target.value)}
                        className="h-11 liquid-glass-input text-xs font-semibold text-slate-900 rounded-xl"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">İrsaliye / Fatura No (Opsiyonel)</label>
                      <Input
                        placeholder="Örn: IRS-2026-0891"
                        value={entryDocNo}
                        onChange={(e) => setEntryDocNo(e.target.value)}
                        className="h-10 liquid-glass-input text-xs font-mono uppercase rounded-xl"
                      />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    className="w-full h-13 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-sm shadow-md gap-2"
                  >
                    <ArrowUpRight className="w-5 h-5 stroke-[2.5]" />
                    <span>[+ GİRDİ] {entryQty} Adet Parçayı Stoğa Kabul Et</span>
                  </Button>
                </form>
              ) : (
                <div className="h-64 rounded-3xl liquid-glass-card flex flex-col items-center justify-center p-6 text-center text-slate-400">
                  <QrCode className="w-10 h-10 mb-2 text-slate-300" />
                  <p className="text-sm font-bold text-slate-700">Mal Kabul İçin Parça Okutun</p>
                  <p className="text-xs text-slate-400 mt-0.5">Kameradan veya el terminalinden barkodu okutun.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SATIŞ MODALI (Nakit/Kart vs Usta Carisi)                                    */}
      {/* ========================================================================= */}
      {isSaleModalOpen && activePart && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-lg rounded-3xl liquid-glass-modal p-6 sm:p-8 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <span className="text-xs font-mono font-bold text-slate-400">TEZGÂH SATIŞ VE TAHSİLAT</span>
                <h3 className="text-xl font-black text-slate-900 mt-0.5">{activePart.name}</h3>
                <p className="text-sm font-mono font-bold text-orange-600 mt-0.5">
                  Tutar: { (activePart.sale_price || 0).toLocaleString("tr-TR")} ₺
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsSaleModalOpen(false);
                  setPaymentChoice(null);
                }}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
                Ödeme Yöntemi:
              </span>

              {/* Seçenek 1: Nakit / Kart */}
              <button
                type="button"
                onClick={() => handleConfirmSale("CASH")}
                className="w-full p-4 rounded-2xl bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-500 transition-all flex items-center justify-between text-left shadow-xs"
              >
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
                    <Banknote className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="font-extrabold text-slate-900 block text-sm">Nakit / Banka Kartı</span>
                    <span className="text-xs text-slate-500">Kasaya peşin tahsilat işlenir.</span>
                  </div>
                </div>
                <span className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-bold text-xs">
                  Tahsil Et
                </span>
              </button>

              {/* Seçenek 2: Usta Carisine Yaz */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs">
                <button
                  type="button"
                  onClick={() => setPaymentChoice(paymentChoice === "USTA" ? null : "USTA")}
                  className="w-full flex items-center justify-between text-left"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-11 w-11 rounded-xl bg-purple-100 text-purple-800 flex items-center justify-center">
                      <UserCheck className="w-6 h-6" />
                    </div>
                    <div>
                      <span className="font-extrabold text-slate-900 block text-sm">Usta Carisine Yaz (Veresiye)</span>
                      <span className="text-xs text-slate-500">Müşteri / Servis hesabına borç kaydedilir.</span>
                    </div>
                  </div>
                  <span className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold text-xs">
                    {paymentChoice === "USTA" ? "Seçildi" : "Cari Seç"}
                  </span>
                </button>

                {paymentChoice === "USTA" && (
                  <div className="pt-3 border-t border-slate-100 space-y-3 animate-in fade-in-50">
                    <select
                      value={selectedUsta}
                      onChange={(e) => setSelectedUsta(e.target.value)}
                      className="w-full h-11 rounded-xl liquid-glass-input px-3 text-xs font-bold text-slate-900 outline-none"
                    >
                      {ustalar.map((u) => (
                        <option key={u} value={u}>{u}</option>
                      ))}
                    </select>

                    <Button
                      type="button"
                      onClick={() => handleConfirmSale("USTA")}
                      className="w-full h-11 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs shadow-sm"
                    >
                      {selectedUsta}&apos;ya { (activePart.sale_price || 0).toLocaleString("tr-TR")} ₺ Borç Yaz ve Tamamla
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SON İŞLEMLER AKIŞI (Canlı Tezgâh & Mal Kabul Kayıtları) */}
      <div className="p-4 sm:p-5 rounded-3xl liquid-glass-card space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs font-bold text-slate-700 gap-2">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-slate-500" />
            <span>Bugünkü Tezgâh ve Mal Kabul İşlemleri</span>
          </div>
          <span className="text-slate-400 font-mono">{transactions.length} Kayıt</span>
        </div>

        <div className="divide-y divide-slate-100">
          {transactions.map((tx) => (
            <div key={tx.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between text-xs gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                  tx.type === "SATIS" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-blue-50 text-blue-800 border border-blue-200"
                }`}>
                  {tx.type === "SATIS" ? "SATIŞ" : "MAL KABUL"}
                </span>
                <span className="font-bold text-slate-900">{tx.partName}</span>
                <span className="font-mono text-slate-400">({tx.sku})</span>
                <span className="text-slate-500 font-mono text-[10px] sm:text-xs">Raf: {tx.shelf}</span>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-3 font-mono border-t border-slate-50 sm:border-0 pt-2 sm:pt-0">
                <span className="text-slate-500 text-[10px] sm:text-xs truncate max-w-[120px] sm:max-w-none">
                  {tx.type === "SATIS"
                    ? tx.paymentMethod === "NAKIT_KART" ? "Nakit/Kart" : `Cari: ${tx.accountName?.slice(0, 15)}`
                    : `Tedarikçi: ${tx.accountName?.slice(0, 15)}`}
                </span>
                <strong className="text-slate-900 font-bold whitespace-nowrap">{tx.totalPrice.toLocaleString("tr-TR")} ₺</strong>
                <span className="text-slate-400 text-[10px] sm:text-xs whitespace-nowrap">{tx.time}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* HIZLI YENİ PARÇA / STOK EKLEME MODALI */}
      {isQuickAddOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in-50">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 sm:p-7 shadow-2xl border border-slate-200 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center font-black">
                  +
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">Yeni Stok Parçası Tanımla</h3>
                  <p className="text-[11px] text-slate-500">Doğrudan tezgâhtan veya depodan yeni parça kartı açın.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsQuickAddOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleQuickAddSubmit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">OEM / Barkod No *</label>
                  <Input
                    placeholder="Örn: 5Q0698151B"
                    value={quickPartForm.oem_number}
                    onChange={(e) => setQuickPartForm({ ...quickPartForm, oem_number: e.target.value })}
                    className="h-10 liquid-glass-input text-xs font-mono uppercase font-bold text-slate-900 rounded-xl"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Marka</label>
                  <Input
                    placeholder="Örn: Bosch, Valeo, Mann"
                    value={quickPartForm.brand}
                    onChange={(e) => setQuickPartForm({ ...quickPartForm, brand: e.target.value })}
                    className="h-10 liquid-glass-input text-xs font-medium text-slate-900 rounded-xl"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Parça Adı *</label>
                <Input
                  placeholder="Örn: Ön Fren Balata Takımı"
                  value={quickPartForm.name}
                  onChange={(e) => setQuickPartForm({ ...quickPartForm, name: e.target.value })}
                  className="h-10 liquid-glass-input text-xs font-semibold text-slate-900 rounded-xl"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Kategori</label>
                  <select
                    value={quickPartForm.category}
                    onChange={(e) => setQuickPartForm({ ...quickPartForm, category: e.target.value })}
                    className="w-full h-10 rounded-xl liquid-glass-input px-3 text-xs font-medium text-slate-900 outline-none"
                  >
                    <option value="Genel / Diğer">Genel / Diğer</option>
                    <option value="Fren Sistemi">Fren Sistemi</option>
                    <option value="Filtre Grubu">Filtre Grubu</option>
                    <option value="Motor Mekanik">Motor Mekanik</option>
                    <option value="Süspansiyon & Yürüyen">Süspansiyon & Yürüyen</option>
                    <option value="Ateşleme & Elektrik">Ateşleme & Elektrik</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Depo Rafı (Opsiyonel)</label>
                  <Input
                    placeholder="Örn: B-02, D1-A-04-02 (Opsiyonel)"
                    value={quickPartForm.shelf}
                    onChange={(e) => setQuickPartForm({ ...quickPartForm, shelf: e.target.value })}
                    className="h-10 liquid-glass-input text-xs font-mono font-bold uppercase text-slate-900 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">İlk Giriş Adedi</label>
                  <Input
                    type="number"
                    min="0"
                    value={quickPartForm.quantity}
                    onChange={(e) => setQuickPartForm({ ...quickPartForm, quantity: Number(e.target.value) })}
                    className="h-10 liquid-glass-input text-xs font-mono font-bold text-slate-900 rounded-xl"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Satış Fiyatı (TL) *</label>
                  <Input
                    type="number"
                    min="0"
                    value={quickPartForm.sale_price}
                    onChange={(e) => setQuickPartForm({ ...quickPartForm, sale_price: Number(e.target.value) })}
                    className="h-10 liquid-glass-input text-xs font-mono font-bold text-slate-900 rounded-xl"
                    required
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsQuickAddOpen(false)}
                  className="h-11 px-4 text-xs font-bold rounded-xl"
                >
                  İptal
                </Button>
                <Button
                  type="submit"
                  className="h-11 px-6 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl gap-2 shadow-sm"
                >
                  <Plus className="w-4 h-4 stroke-[3]" />
                  <span>Kaydet ve Tezgâha Al</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
