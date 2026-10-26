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
  createAccountInDb,
  adjustAccountBalance,
  matchPart,
  scorePartMatch,
  formatShelfLocation,
  updatePartStockInDb,
  updatePartPriceInDb,
  subscribeToPartsUpdates,
} from "@/lib/supabase/db-service";
import { appendCustomLedgerTransaction } from "@/lib/account-ledger-service";
import { recordPayment } from "@/lib/cash-service";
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
  Edit3,
  SlidersHorizontal,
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

  // 3 Ayrı Bağımsız Depo / Şube Stok Haritaları
  const [hknStocks, setHknStocks] = useState<Record<string, number>>(() => readStorageMap(HKN_STORAGE_KEY));
  const [yedpaStocks, setYedpaStocks] = useState<Record<string, number>>(() => readStorageMap(YEDPA_STORAGE_KEY));
  const [saliCumaStocks, setSaliCumaStocks] = useState<Record<string, number>>(() => readStorageMap(SALI_CUMA_STORAGE_KEY));
  const [locationFilter, setLocationFilter] = useState<StockLocationType>("ALL");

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
  const loadData = async (force = false) => {
    const [fetchedParts, fetchedAccounts] = await Promise.all([
      getPartsWithInventory(force),
      getAccounts(),
    ]);
    if (fetchedParts && fetchedParts.length > 0) {
      setPartsCatalog(fetchedParts);
      setActivePart((prev) => {
        const initial = prev ? prev : fetchedParts[0];
        setRootOemPart(initial);
        return initial;
      });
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
    // İlk yüklemede Supabase'den taze veri çek
    loadData(true);

    const handleSyncLocationMaps = () => {
      setHknStocks(readStorageMap(HKN_STORAGE_KEY));
      setYedpaStocks(readStorageMap(YEDPA_STORAGE_KEY));
      setSaliCumaStocks(readStorageMap(SALI_CUMA_STORAGE_KEY));
    };

    // Realtime çapraz-PC senkronizasyonu: başka bir hesap/bilgisayar stok değiştirince burası da güncellenir
    const unsubscribe = subscribeToPartsUpdates((freshParts) => {
      setPartsCatalog(freshParts);
      handleSyncLocationMaps();
      // Aktif parça varsa stoğunu güncelle
      setActivePart((prev) => {
        if (!prev) return prev;
        const found = freshParts.find((p) => p.id === prev.id || (prev.sku && p.sku === prev.sku));
        return found ? { ...prev, ...found } : prev;
      });
    });

    const handleAccountsUpdate = async () => {
      const live = await getAccounts();
      if (live && live.length > 0) {
        setLiveAccounts(live);
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === "hkn_accounts_cache") {
        handleAccountsUpdate();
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

    window.addEventListener("hkn_accounts_updated", handleAccountsUpdate);
    window.addEventListener("hkn_location_stocks_updated", handleLocationStockUpdated);
    window.addEventListener("hkn_stock_updated", handleLocationStockUpdated);
    window.addEventListener("storage", handleStorage);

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
      window.removeEventListener("hkn_accounts_updated", handleAccountsUpdate);
      window.removeEventListener("hkn_location_stocks_updated", handleLocationStockUpdated);
      window.removeEventListener("hkn_stock_updated", handleLocationStockUpdated);
      window.removeEventListener("storage", handleStorage);
      if (bc) bc.close();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Orijinal aranan parça ve seçili muadil takibi
  const [rootOemPart, setRootOemPart] = useState<PartWithInventory | null>(null);
  const [selectedMuadilId, setSelectedMuadilId] = useState<string | null>(null);

  // Yetkili Stok Düzeltme Modalı State'leri
  const [isStockAdjustModalOpen, setIsStockAdjustModalOpen] = useState(false);
  const [stockAdjustNewQty, setStockAdjustNewQty] = useState<number>(1);
  const [stockAdjustReason, setStockAdjustReason] = useState("Sayım Farkı / Raf Düzeltmesi");

  // Satış Modal State'i
  const [isSaleModalOpen, setIsSaleModalOpen] = useState(false);
  const [saleQty, setSaleQty] = useState<number | "">(1);
  const [paymentChoice, setPaymentChoice] = useState<"CASH" | "USTA" | null>(null);
  const [selectedUsta, setSelectedUsta] = useState("");
  const [isCariPopoverOpen, setIsCariPopoverOpen] = useState(false);
  const [cariSearchTerm, setCariSearchTerm] = useState("");
  const [isAddingNewCari, setIsAddingNewCari] = useState(false);
  const [newCariName, setNewCariName] = useState("");
  const [newCariPhone, setNewCariPhone] = useState("");

  // Kısayol Tuşları Dinleyicisi (Enter: Nakit Satış, F2: Cari Satış, Esc: Kapat)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsCariPopoverOpen(false);
        setIsStockAdjustModalOpen(false);
        return;
      }

      if (e.key === "F2") {
        e.preventDefault();
        const currentActiveLocStock = activePart ? getStockForLocation(activePart, locationFilter, hknStocks, yedpaStocks, saliCumaStocks) : 0;
        if (activePart && currentActiveLocStock > 0) {
          setIsCariPopoverOpen((prev) => !prev);
        }
        return;
      }

      // Enter Tuşu Güvenliği: Arama kutusundayken veya herhangi bir form alanındayken ASLA satış yapma!
      const target = e.target as HTMLElement;
      const tagName = target?.tagName?.toUpperCase();
      const isInteractiveInput =
        tagName === "INPUT" ||
        tagName === "TEXTAREA" ||
        tagName === "SELECT" ||
        target?.isContentEditable ||
        Boolean(target?.closest("input, textarea, select"));

      if (isInteractiveInput) {
        return; // Arama yaparken veya yazı yazarken Enter sadece arama/seçim içindir
      }

      if (isCariPopoverOpen && e.key === "Enter") {
        e.preventDefault();
        handleConfirmSale("USTA");
        setIsCariPopoverOpen(false);
        return;
      }

      // Kısayol satışı yalnızca bilinçli Ctrl+Enter / Cmd+Enter ile çalışır (Yanlışlıkla Enter basınca stok düşmez)
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        const currentActiveLocStock = activePart ? getStockForLocation(activePart, locationFilter, hknStocks, yedpaStocks, saliCumaStocks) : 0;
        if (!isStockAdjustModalOpen && activePart && currentActiveLocStock >= (Number(saleQty) || 1)) {
          e.preventDefault();
          handleConfirmSale("CASH");
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activePart, saleQty, isCariPopoverOpen, isStockAdjustModalOpen, selectedUsta, salePriceOverride, locationFilter, hknStocks, yedpaStocks, saliCumaStocks]);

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
  const handleSearchChange = (val: string, forcedLoc?: StockLocationType) => {
    setSearchQuery(val);
    setNotFoundBarcode(null);
    const clean = val.trim();
    if (!clean) {
      setMatchedParts([]);
      setSelectedIndex(0);
      return;
    }

    const loc = forcedLoc || locationFilter;
    let matches = partsCatalog.filter((p) => matchPart(p, clean));

    if (loc !== "ALL") {
      matches = matches.filter((p) => getStockForLocation(p, loc, hknStocks, yedpaStocks, saliCumaStocks) > 0);
    }
    
    if (selectedCategory !== "ALL") {
      if (selectedCategory === "IN_STOCK") {
        matches = matches.filter((p) => getStockForLocation(p, loc, hknStocks, yedpaStocks, saliCumaStocks) > 0);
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
    if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      if (matchedParts.length > 0) {
        const chosen = matchedParts[selectedIndex] || matchedParts[0];
        selectPart(chosen);
      }
      return;
    }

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

  // Yetkili Stok Düzeltmesi (Acil Durum Envanter Güncelleme)
  const handleConfirmStockAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePart) return;

    const targetLoc: "HKN" | "YEDPA" | "SALI_CUMA" =
      locationFilter === "YEDPA"
        ? "YEDPA"
        : locationFilter === "SALI_CUMA"
        ? "SALI_CUMA"
        : "HKN";

    const curLoc = getPartLocationStocks(activePart, hknStocks, yedpaStocks, saliCumaStocks);
    const curLocQty = targetLoc === "YEDPA" ? curLoc.yedpa : targetLoc === "SALI_CUMA" ? curLoc.sali_cuma : curLoc.hkn;
    const diff = stockAdjustNewQty - curLocQty;
    const updatedLocs = updateLocationStock(activePart.id, targetLoc, stockAdjustNewQty);
    const newStock = updatedLocs.total;
    const cost = activePart.cost_price || Math.round((activePart.sale_price || 0) * 0.65) || 0;
    const shelf = formatShelfLocation(activePart.locations?.[0]?.location_code, activePart.sku, activePart.oem_number);

    const updated = {
      ...activePart,
      available_stock: newStock,
      total_stock: newStock,
      stock_quantity: newStock,
    };

    setActivePart(updated);
    if (rootOemPart?.id === activePart.id) {
      setRootOemPart(updated);
    }
    setPartsCatalog((prev) =>
      prev.map((p) => (p.id === activePart.id ? updated : p))
    );

    await updatePartStockInDb(activePart.id, newStock, {
      sku: activePart.sku || activePart.hkn_sku,
      oem_number: activePart.oem_number,
    });

    await createCounterTransaction({
      part_id: activePart.id,
      sku: activePart.sku || activePart.hkn_sku,
      oem_number: activePart.oem_number,
      type: diff >= 0 ? "GIRIS" : "OUT",
      payment_method: "TEDARIKCI_FATURA",
      quantity: Math.abs(diff),
      unit_price: cost,
      total_price: cost * Math.abs(diff),
      shelf_code: shelf,
      notes: `Yetkili Stok Düzeltmesi [${targetLoc}] (${stockAdjustReason})`,
      target_stock: newStock,
    });

    const now = new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
    const newTx: TransactionLog = {
      id: `tx-${Date.now()}`,
      time: now,
      partName: activePart.name,
      sku: activePart.sku || activePart.hkn_sku || "",
      oem: activePart.oem_number,
      shelf: shelf,
      qty: Math.abs(diff),
      totalPrice: 0,
      type: "GIRIS",
      paymentMethod: "NAKIT_KART",
      accountName: stockAdjustReason,
    };
    setTransactions((prev) => [newTx, ...prev]);

    playBeep();
    showToast(`Stok güncellendi: ${activePart.name} (${stockAdjustNewQty} Adet - ${targetLoc === "YEDPA" ? "Yedpa" : targetLoc === "SALI_CUMA" ? "Salı-Cuma" : "Merkez"})`);
    setIsStockAdjustModalOpen(false);
  };

  // Doğrudan Hızlı Stok Arttırma / Azaltma (+1 / -1 / +5 / -5 vb.)
  const handleQuickStockChange = async (delta: number) => {
    if (!activePart) return;

    const targetLoc: "HKN" | "YEDPA" | "SALI_CUMA" =
      locationFilter === "YEDPA"
        ? "YEDPA"
        : locationFilter === "SALI_CUMA"
        ? "SALI_CUMA"
        : "HKN";

    const curLoc = getPartLocationStocks(activePart, hknStocks, yedpaStocks, saliCumaStocks);
    const curLocQty = targetLoc === "YEDPA" ? curLoc.yedpa : targetLoc === "SALI_CUMA" ? curLoc.sali_cuma : curLoc.hkn;
    const newLocQty = Math.max(0, curLocQty + delta);
    if (newLocQty === curLocQty && delta < 0) return;

    const diff = newLocQty - curLocQty;
    const updatedLocs = updateLocationStock(activePart.id, targetLoc, newLocQty);
    const newStock = updatedLocs.total;

    const cost = activePart.cost_price || Math.round((activePart.sale_price || 0) * 0.65) || 0;
    const shelf = formatShelfLocation(activePart.locations?.[0]?.location_code, activePart.sku, activePart.oem_number);

    // 1. İyimser anında state güncellemesi
    const updated: PartWithInventory = {
      ...activePart,
      available_stock: newStock,
      total_stock: newStock,
      stock_quantity: newStock,
    };

    setActivePart(updated);
    if (rootOemPart?.id === activePart.id) {
      setRootOemPart(updated);
    }
    setPartsCatalog((prev) =>
      prev.map((p) => (p.id === activePart.id ? updated : p))
    );

    // 2. Supabase ve diğer bilgisayarlara anında yayınla
    await updatePartStockInDb(activePart.id, newStock, {
      sku: activePart.sku || activePart.hkn_sku,
      oem_number: activePart.oem_number,
    });

    // 3. Hareket kaydı oluştur (target_stock ile kilitli)
    await createCounterTransaction({
      part_id: activePart.id,
      sku: activePart.sku || activePart.hkn_sku,
      oem_number: activePart.oem_number,
      type: diff >= 0 ? "GIRIS" : "OUT",
      payment_method: "TEDARIKCI_FATURA",
      quantity: Math.abs(diff),
      unit_price: cost,
      total_price: cost * Math.abs(diff),
      shelf_code: targetLoc,
      notes: `Hızlı Stok [${targetLoc}] ${diff >= 0 ? "Arttırma" : "Azaltma"} (${diff > 0 ? `+${diff}` : diff} Adet)`,
      target_stock: newStock,
    });

    const now = new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
    const newTx: TransactionLog = {
      id: `tx-${Date.now()}`,
      time: now,
      partName: activePart.name,
      sku: activePart.sku || activePart.hkn_sku || "",
      oem: activePart.oem_number,
      shelf: shelf,
      qty: Math.abs(diff),
      totalPrice: 0,
      type: diff >= 0 ? "GIRIS" : "SATIS",
      paymentMethod: "NAKIT_KART",
      accountName: diff >= 0 ? "Hızlı Stok Ekleme" : "Hızlı Stok Düşme",
    };
    setTransactions((prev) => [newTx, ...prev]);

    playBeep();
    showToast(`Stok ${diff > 0 ? `+${diff}` : diff} güncellendi: ${activePart.name} (Yeni Stok: ${newStock})`);
  };

  const selectPart = (part: PartWithInventory, isAlternative: boolean = false) => {
    setActivePart(part);
    if (!isAlternative) {
      setRootOemPart(part);
      setSelectedMuadilId(null);
    } else {
      setSelectedMuadilId(part.id);
    }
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
      const shelf = formatShelfLocation(match.locations?.[0]?.location_code, match.sku, match.oem_number);
      showToast(`Barkod Okundu: ${match.name} (Raf: ${shelf}, Stok: ${match.available_stock})`);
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
    const targetLoc: "HKN" | "YEDPA" | "SALI_CUMA" =
      locationFilter === "YEDPA"
        ? "YEDPA"
        : locationFilter === "SALI_CUMA"
        ? "SALI_CUMA"
        : "HKN";

    const curLoc = getPartLocationStocks(activePart, hknStocks, yedpaStocks, saliCumaStocks);
    const curLocQty = targetLoc === "YEDPA" ? curLoc.yedpa : targetLoc === "SALI_CUMA" ? curLoc.sali_cuma : curLoc.hkn;

    if (curLocQty < numSaleQty) {
      showToast(`Yetersiz stok! ${targetLoc === "YEDPA" ? "Yedpa Şubesi" : targetLoc === "SALI_CUMA" ? "Salı-Cuma Şubesi" : "Merkez (HKN)"} stoğunda sadece ${curLocQty} adet mevcut.`);
      return;
    }

    const finalPrice = Number(salePriceOverride) || Number(activePart.sale_price) || Number(activePart.sale_price_try) || 0;
    
    // Eğer fiyat 0 TL ise ve kullanıcı bilerek 0 bırakmadıysa uyarı ver
    if (finalPrice <= 0) {
      const proceedZero = window.confirm(
        `"${activePart.name}" parçasının birim satış fiyatı 0 ₺ olarak tanımlı.\n\nBedelsiz (0 ₺) olarak işleme devam etmek istiyor musunuz?\n\n(Fiyat girmek için İptal'e basıp Tezgâh Satış Fiyatı kutusuna tutarı yazabilirsiniz.)`
      );
      if (!proceedZero) return;
    }

    const total = finalPrice * numSaleQty;
    const now = new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
    const shelf = formatShelfLocation(activePart.locations?.[0]?.location_code, activePart.sku, activePart.oem_number);

    let matchedAccount: AccountRecord | undefined;
    let customerName = (selectedUsta || "").trim();

    if (method === "USTA") {
      if (!customerName) {
        showToast("Lütfen borç yazılacak cariyi seçin veya adını yazın.");
        return;
      }

      // 1. Mevcut carilerde isim veya ID ile ara
      matchedAccount = liveAccounts.find(
        (a) =>
          a.name.toLowerCase().trim() === customerName.toLowerCase() ||
          a.id === customerName
      );

      // 2. Eğer kayıtlı cari yoksa, hemen Supabase'de ve bellekte yeni cari hesabı aç!
      if (!matchedAccount) {
        const newAccCode = `CAR-${Math.floor(1000 + Math.random() * 9000)}`;
        const res = await createAccountInDb({
          code: newAccCode,
          name: customerName,
          type: "CUSTOMER",
          phone: newCariPhone.trim() || undefined,
          balance: 0,
        });

        matchedAccount = {
          id: res.account?.id || `acc-${Date.now()}`,
          code: newAccCode,
          name: customerName,
          type: "CUSTOMER",
          phone: newCariPhone.trim() || null,
          city: null,
          tax_number: null,
          balance: 0,
          last_movement_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
        };

        setLiveAccounts((prev) => [matchedAccount!, ...prev.filter((a) => a.id !== matchedAccount!.id)]);
      }
    }

    // 1. Yeni stoğu ilgili şube havuzundan düşerek hesapla
    const newLocQty = Math.max(0, curLocQty - numSaleQty);
    const updatedLocs = updateLocationStock(activePart.id, targetLoc, newLocQty);
    const newStock = updatedLocs.total;

    const updated = {
      ...activePart,
      sale_price: finalPrice > 0 ? finalPrice : activePart.sale_price,
      sale_price_try: finalPrice > 0 ? finalPrice : activePart.sale_price_try,
      available_stock: newStock,
      total_stock: newStock,
      stock_quantity: newStock,
    };

    setActivePart(updated);
    if (rootOemPart?.id === activePart.id) {
      setRootOemPart(updated);
    }
    setPartsCatalog((prev) => prev.map((p) => (p.id === activePart.id ? updated : p)));

    // 2. Supabase ve diğer tüm bilgisayarlara yeni stoğu anında yansıt
    await updatePartStockInDb(activePart.id, newStock, {
      sku: activePart.sku || activePart.hkn_sku,
      oem_number: activePart.oem_number,
      sale_price: finalPrice > 0 ? finalPrice : undefined,
    });

    // Eğer yeni bir satış fiyatı girildiyse veritabanında kalıcı güncelle
    if (finalPrice > 0 && finalPrice !== activePart.sale_price) {
      updatePartPriceInDb(activePart.id, finalPrice, {
        sku: activePart.sku || activePart.hkn_sku,
        oem_number: activePart.oem_number,
      });
    }

    // 3. Eğer Usta Carisine Satış ise bakiyeyi doğrudan artır ve ekstreye ekle
    if (method === "USTA" && matchedAccount) {
      await adjustAccountBalance(matchedAccount.id, total);
      const newBal = Number(matchedAccount.balance || 0) + total;

      appendCustomLedgerTransaction({
        id: `tx-sale-${Date.now()}`,
        accountId: matchedAccount.id,
        date: new Date().toISOString().slice(0, 10),
        time: now,
        type: "SATIS",
        title: `${activePart.name} (${numSaleQty} Adet)`,
        description: `Tezgâhtan veresiye satış - SKU: ${activePart.sku || activePart.hkn_sku} (Birim: ${finalPrice.toLocaleString("tr-TR")} ₺)`,
        documentNo: `ST-${Date.now().toString().slice(-6)}`,
        debit: total,
        credit: 0,
        balanceAfter: newBal,
        paymentMethod: "CARI",
      });

      // Yerel liveAccounts state'ini de güncelle
      setLiveAccounts((prev) =>
        prev.map((acc) => (acc.id === matchedAccount!.id ? { ...acc, balance: newBal } : acc))
      );
    } else if (method === "CASH" && total > 0) {
      await recordPayment({
        accountName: `Tezgâh Satışı - ${activePart.name}`,
        amount: total,
        paymentMethod: "NAKIT",
        description: `${numSaleQty} Adet × ${finalPrice.toLocaleString("tr-TR")} ₺ (${activePart.oem_number || activePart.sku || ""})`,
      });
    }

    // 4. Supabase hareket tablosuna (transactions) kaydet (target_stock ile kilitli)
    await createCounterTransaction({
      part_id: activePart.id,
      sku: activePart.sku || activePart.hkn_sku,
      oem_number: activePart.oem_number,
      account_id: method === "USTA" ? matchedAccount?.id : null,
      type: "SATIS",
      payment_method: method === "CASH" ? "NAKIT_KART" : "USTA_CARI",
      quantity: numSaleQty,
      unit_price: finalPrice,
      total_price: total,
      shelf_code: shelf,
      notes: method === "USTA" ? `${customerName} Carisine Satış` : "Tezgâh Nakit/Kart Satış",
      target_stock: newStock,
    });

    const newTx: TransactionLog = {
      id: `tx-${Date.now()}`,
      time: now,
      partName: activePart.name,
      sku: activePart.sku || activePart.hkn_sku || "",
      oem: activePart.oem_number,
      shelf: shelf,
      qty: numSaleQty,
      totalPrice: total,
      type: "SATIS",
      paymentMethod: method === "CASH" ? "NAKIT_KART" : "USTA_CARI",
      accountName: method === "USTA" ? customerName : undefined,
    };

    setTransactions((prev) => [newTx, ...prev]);
    playBeep();
    showToast(
      `SATIŞ BAŞARILI: ${numSaleQty} Adet satıldı. Kalan Stok: ${newStock}${
        method === "USTA"
          ? ` (${customerName} carisine +${total.toLocaleString("tr-TR")} ₺ borç kaydedildi)`
          : ""
      }`
    );
    setIsSaleModalOpen(false);
    setIsCariPopoverOpen(false);
    resetSearchAndFocus();
  };

  // Yeni Cari Hızlı Ekleme (Tezgâhtan İsim Yazarak)
  const handleAddNewCari = async () => {
    const cleanName = newCariName.trim();
    if (!cleanName) return;

    const newAcc = {
      code: `CAR-${Math.floor(1000 + Math.random() * 9000)}`,
      name: cleanName,
      type: "CUSTOMER" as const,
      phone: newCariPhone.trim() || undefined,
      balance: 0,
    };

    const res = await createAccountInDb(newAcc);
    const createdAccount: AccountRecord = {
      id: res.account?.id || (res as any).data?.id || `acc-${Date.now()}`,
      code: newAcc.code,
      name: newAcc.name,
      type: "CUSTOMER",
      phone: newAcc.phone || null,
      city: null,
      tax_number: null,
      balance: 0,
      last_movement_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    };

    setLiveAccounts((prev) => [createdAccount, ...prev.filter((a) => a.id !== createdAccount.id)]);
    setSelectedUsta(cleanName);
    setIsAddingNewCari(false);
    setNewCariName("");
    setNewCariPhone("");
    showToast(`"${cleanName}" yeni cari hesabı açıldı ve seçildi.`);
  };

  // 2. Stok Girişi Onayı (Mal Kabul)
  const handleConfirmStockEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const numEntryQty = Number(entryQty) || 1;
    if (!activePart || numEntryQty <= 0) return;

    const targetLoc: "HKN" | "YEDPA" | "SALI_CUMA" =
      locationFilter === "YEDPA"
        ? "YEDPA"
        : locationFilter === "SALI_CUMA"
        ? "SALI_CUMA"
        : "HKN";

    const curLoc = getPartLocationStocks(activePart, hknStocks, yedpaStocks, saliCumaStocks);
    const curLocQty = targetLoc === "YEDPA" ? curLoc.yedpa : targetLoc === "SALI_CUMA" ? curLoc.sali_cuma : curLoc.hkn;
    const newLocQty = curLocQty + numEntryQty;
    const updatedLocs = updateLocationStock(activePart.id, targetLoc, newLocQty);
    const newStock = updatedLocs.total;

    const supplierDisplay = entrySupplier.trim() || "Genel Tedarikçi";
    const targetShelf = entryShelf.trim()
      ? entryShelf.trim().toUpperCase()
      : formatShelfLocation(activePart.locations?.[0]?.location_code, activePart.sku, activePart.oem_number);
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
      notes: `Mal Kabul [${targetLoc}] - ${supplierDisplay} (Belge: ${entryDocNo || "-"})`,
      target_stock: newStock,
    });

    if (!res.success) {
      showToast(`Mal kabul hatası: ${(res as any).error || "İşlem tamamlanamadı"}`);
      return;
    }

    const updated = {
      ...activePart,
      available_stock: newStock,
      total_stock: newStock,
      stock_quantity: newStock,
    };

    setActivePart(updated);
    setPartsCatalog((prev) => prev.map((p) => (p.id === activePart.id ? updated : p)));

    // ✅ Supabase'e ve diğer tüm PC/hesaplara yeni stoğu yansıt
    await updatePartStockInDb(activePart.id, newStock);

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
      purchase_price_eur: 0,
      location_id: "loc-genel",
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

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          {/* HIZLI YENİ PARÇA / STOK EKLE BUTONU (HER AN GÖRÜNÜR) */}
          <Button
            type="button"
            onClick={() => setIsQuickAddOpen(true)}
            className="h-11 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs gap-1.5 shadow-md shadow-orange-600/20 flex-shrink-0"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>+ Yeni Parça Ekle</span>
          </Button>

          {/* SEKME DEĞİŞTİRİCİ */}
          <div className="inline-flex p-1.5 rounded-2xl bg-white border border-slate-200/90 shadow-sm max-w-full overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab("SALES")}
              className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                activeTab === "SALES"
                  ? "bg-slate-900 text-white shadow-md"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <ShoppingCart className="w-4 h-4 flex-shrink-0" />
              <span>Stok Sorgu & Satış</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("ENTRY")}
              className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                activeTab === "ENTRY"
                  ? "bg-slate-900 text-white shadow-md"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <PackagePlus className="w-4 h-4 text-orange-500 flex-shrink-0" />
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
          {/* Depo / Şube Seçim Filtreleri */}
          <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-slate-100/90 border border-slate-200/80 w-fit max-w-full">
            <span className="text-[11px] font-bold text-slate-500 uppercase px-2">Depo / Şube:</span>
            {[
              { id: "ALL", label: "🌐 Tüm Depolar", activeClass: "bg-slate-900 text-white shadow-sm" },
              { id: "HKN", label: "🏢 Merkez (HKN)", activeClass: "bg-indigo-600 text-white shadow-sm" },
              { id: "YEDPA", label: "🏪 Yedpa Şubesi", activeClass: "bg-blue-600 text-white shadow-sm" },
              { id: "SALI_CUMA", label: "🚚 Salı - Cuma", activeClass: "bg-emerald-600 text-white shadow-sm" },
            ].map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => {
                  setLocationFilter(btn.id as StockLocationType);
                  if (searchQuery.trim()) {
                    handleSearchChange(searchQuery, btn.id as StockLocationType);
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  locationFilter === btn.id ? btn.activeClass : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          {/* Akıllı ve Sade Arama Kutusu */}
          <div className="relative">
            <form onSubmit={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (matchedParts.length > 0) {
                const chosen = matchedParts[selectedIndex] || matchedParts[0];
                selectPart(chosen);
              }
            }}>
              <div className="p-2 rounded-2xl liquid-glass-card shadow-sm flex items-center gap-2">
                <div className="relative flex-1 flex items-center min-w-0">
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
                  onClick={() => loadData()}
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
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            selectPart(p);
                          }}
                          onClick={() => selectPart(p)}
                          className={`w-full p-3.5 flex items-start sm:items-center justify-between gap-3 transition-colors text-left ${
                            isSelected
                              ? "bg-orange-50/90 border-l-4 border-orange-500 pl-3"
                              : "hover:bg-slate-50/80"
                          }`}
                        >
                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                              <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-slate-900 text-white flex-shrink-0">
                                {p.brand || "GENEL"}
                              </span>
                              <span className="font-bold text-slate-900 text-xs sm:text-sm break-words">
                                {p.name}
                              </span>
                              {p.category && (
                                <span className="text-[10px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full font-medium">
                                  {p.category}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] sm:text-xs font-mono text-slate-500">
                              <span>OEM: <strong className="text-slate-700">{p.oem_number || "-"}</strong></span>
                              {p.barcode && <span>Barkod: <strong className="text-slate-700">{p.barcode}</strong></span>}
                              <span className="flex items-center gap-1 text-slate-600">
                                <MapPin className="w-3 h-3 text-orange-500 flex-shrink-0" />
                                Raf: <strong>{formatShelfLocation(p.locations?.[0]?.location_code, p.sku, p.oem_number)}</strong>
                              </span>
                            </div>
                          </div>

                          <div className="text-right flex flex-col items-end gap-1 flex-shrink-0">
                            <span className="text-sm sm:text-base font-black font-mono text-slate-900 whitespace-nowrap">
                              {((p.sale_price || p.sale_price_try || 0)).toLocaleString("tr-TR")} ₺
                            </span>
                            {(() => {
                              const locs = getPartLocationStocks(p, hknStocks, yedpaStocks, saliCumaStocks);
                              const curStock = getStockForLocation(p, locationFilter, hknStocks, yedpaStocks, saliCumaStocks);
                              const isPositive = curStock > 0;
                              return (
                                <div className="flex flex-col items-end gap-1">
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold font-mono ${
                                      isPositive
                                        ? curStock <= (p.critical_stock_threshold || 3)
                                          ? "bg-amber-100 text-amber-800"
                                          : "bg-emerald-100 text-emerald-800"
                                        : "bg-rose-100 text-rose-800"
                                    }`}
                                  >
                                    {locationFilter === "ALL"
                                      ? `Toplam Stok: ${locs.total} ${p.unit || "Adet"}`
                                      : `${locationFilter === "HKN" ? "Merkez" : locationFilter === "YEDPA" ? "Yedpa" : "Salı-Cuma"}: ${curStock} ${p.unit || "Adet"}`}
                                  </span>
                                  <div className="flex items-center gap-1 text-[9px] font-semibold text-slate-500 font-mono">
                                    <span className="text-indigo-600">M: {locs.hkn}</span>
                                    <span>•</span>
                                    <span className="text-blue-600">Y: {locs.yedpa}</span>
                                    <span>•</span>
                                    <span className="text-emerald-600">SC: {locs.sali_cuma}</span>
                                  </div>
                                </div>
                              );
                            })()}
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
                    <span className="text-lg font-black font-mono tracking-wider text-orange-300">
                      {formatShelfLocation(activePart.locations?.[0]?.location_code, activePart.sku, activePart.oem_number)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Stok ve Fiyat Dengesi */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
                <div>
                  {(() => {
                    const curLocStock = getStockForLocation(activePart, locationFilter, hknStocks, yedpaStocks, saliCumaStocks);
                    const locs = getPartLocationStocks(activePart, hknStocks, yedpaStocks, saliCumaStocks);

                    return (
                      <>
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
                            {locationFilter === "ALL"
                              ? "Kullanılabilir Stok (Toplam)"
                              : locationFilter === "HKN"
                              ? "Kullanılabilir Stok (Merkez / HKN)"
                              : locationFilter === "YEDPA"
                              ? "Kullanılabilir Stok (Yedpa Şubesi)"
                              : "Kullanılabilir Stok (Salı - Cuma Şubesi)"}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setStockAdjustNewQty(curLocStock);
                              setIsStockAdjustModalOpen(true);
                            }}
                            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                            title="Detaylı Yetkili Stok Düzeltmesi (Neden & Fatura)"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Doğrudan Hızlı Stok Arttırma / Azaltma Butonları */}
                        <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                          <div className="flex items-center gap-1 bg-slate-50 p-1 rounded-xl border border-slate-200/80">
                            <button
                              type="button"
                              onClick={() => handleQuickStockChange(-1)}
                              disabled={curLocStock <= 0}
                              className="w-8 h-8 rounded-lg bg-white hover:bg-rose-50 hover:text-rose-600 text-slate-700 border border-slate-200 shadow-xs font-bold flex items-center justify-center transition-colors active:scale-95 disabled:opacity-30"
                              title="Stoğu 1 Azalt (-1)"
                            >
                              <Minus className="w-4 h-4 stroke-[2.5]" />
                            </button>

                            <span className={`text-2xl sm:text-3xl font-black font-mono px-2.5 min-w-[3rem] text-center ${
                              curLocStock <= (activePart.critical_stock_threshold ?? 3) ? "text-amber-600" : "text-emerald-700"
                            }`}>
                              {curLocStock}
                            </span>

                            <button
                              type="button"
                              onClick={() => handleQuickStockChange(1)}
                              className="w-8 h-8 rounded-lg bg-slate-900 hover:bg-slate-800 text-white shadow-xs font-bold flex items-center justify-center transition-colors active:scale-95"
                              title="Stoğu 1 Arttır (+1)"
                            >
                              <Plus className="w-4 h-4 stroke-[2.5]" />
                            </button>
                          </div>

                          <span className="text-xs font-bold text-slate-500 uppercase">{activePart.unit || "ADET"}</span>

                          {/* Hızlı +5 / -5 Kısayol Tuşları */}
                          <div className="flex items-center gap-1 pl-1 border-l border-slate-200">
                            <button
                              type="button"
                              onClick={() => handleQuickStockChange(-5)}
                              disabled={curLocStock < 5}
                              className="px-2 py-1 text-[11px] font-bold rounded-lg bg-slate-100 text-slate-700 hover:bg-rose-100 hover:text-rose-700 transition-colors disabled:opacity-30"
                              title="Stoğu 5 Azalt (-5)"
                            >
                              -5
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuickStockChange(5)}
                              className="px-2 py-1 text-[11px] font-bold rounded-lg bg-slate-100 text-slate-700 hover:bg-emerald-100 hover:text-emerald-700 transition-colors"
                              title="Stoğa 5 Ekle (+5)"
                            >
                              +5
                            </button>
                          </div>
                        </div>

                        {/* 3 Konum Detay Rozetleri (Merkez / Yedpa / Salı-Cuma / Toplam) */}
                        <div className="flex items-center gap-1.5 mt-2.5 flex-wrap">
                          <span className="text-[10px] font-bold text-slate-400 uppercase">Dağılım:</span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200/60">
                            Merkez: <strong className="font-mono">{locs.hkn}</strong>
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200/60">
                            Yedpa: <strong className="font-mono">{locs.yedpa}</strong>
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                            Salı-Cuma: <strong className="font-mono">{locs.sali_cuma}</strong>
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                            Toplam: <strong className="font-mono">{locs.total}</strong>
                          </span>
                        </div>
                      </>
                    );
                  })()}
                </div>

                <div className="text-right flex flex-col items-end">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Tezgâh Satış Fiyatı</span>
                    {((Number(salePriceOverride) || Number(activePart.sale_price) || 0) === 0) && (
                      <span className="text-[10px] text-amber-700 font-bold bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300 animate-pulse">
                        ⚠️ Fiyat 0 ₺!
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-end gap-1 mt-0.5">
                    <Input
                      type="number"
                      min="0"
                      value={salePriceOverride}
                      placeholder="0"
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => setSalePriceOverride(e.target.value === "" ? "" : Number(e.target.value))}
                      className="w-28 sm:w-36 h-10 text-right font-black font-mono text-2xl sm:text-3xl text-slate-900 bg-transparent border-0 border-b-2 border-slate-300 hover:border-slate-500 focus:border-emerald-600 rounded-none focus-visible:ring-0 p-0 shadow-none transition-colors"
                      title="Fiyatı değiştirmek için tıklayıp yazabilirsiniz"
                    />
                    <span className="text-2xl sm:text-3xl font-black font-mono text-slate-900">₺</span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-semibold mt-0.5">KDV Dahil Net Fiyat (Değiştirmek için tıklayın)</span>
                </div>
              </div>

              {/* 3. MUADİL (CROSS-REFERENCE) BLOĞU */}
              {(() => {
                const basePart = rootOemPart || activePart;
                const muadiller = partsCatalog.filter(
                  (p) =>
                    p.id !== basePart.id &&
                    (p.oem_number?.toLowerCase() === basePart.oem_number?.toLowerCase() ||
                      (basePart.sku && p.sku && p.sku.slice(0, 7) === basePart.sku.slice(0, 7)) ||
                      p.category === basePart.category)
                ).slice(0, 3);

                if (muadiller.length === 0) return null;

                const isMuadilActive = activePart.id !== basePart.id;

                return (
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                      <span className="flex items-center gap-1.5">
                        <Layers className="w-4 h-4 text-orange-600" />
                        <span>Alternatif / Muadil Parçalar (Cross-Reference)</span>
                      </span>
                      <div className="flex items-center gap-2">
                        {isMuadilActive && (
                          <button
                            type="button"
                            onClick={() => selectPart(basePart, false)}
                            className="text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2.5 py-1 rounded-xl transition-colors flex items-center gap-1 shadow-xs"
                          >
                            <span>↩ Orijinal Parçaya Dön ({basePart.brand} - {(basePart.sale_price || 0).toLocaleString("tr-TR")} ₺)</span>
                          </button>
                        )}
                        <span className="text-[10px] text-slate-400 font-mono">{muadiller.length} Muadil</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {muadiller.map((m) => {
                        const isSelected = activePart.id === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => selectPart(m, true)}
                            className={`p-3 rounded-2xl border text-left transition-all shadow-xs flex items-center justify-between group relative overflow-hidden ${
                              isSelected
                                ? "bg-emerald-50/80 border-emerald-500 ring-2 ring-emerald-500/30 shadow-md"
                                : "bg-white hover:bg-slate-50 border-slate-200 hover:border-emerald-400 active:scale-[0.98]"
                            }`}
                          >
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1.5">
                                <span className={`text-xs font-black block ${isSelected ? "text-emerald-950" : "text-slate-900 group-hover:text-emerald-700"}`}>
                                  {m.brand}
                                </span>
                                {isSelected && (
                                  <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-600 text-white uppercase">
                                    Seçili
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-slate-500 font-mono block">
                                Stok: {(() => {
                                  const mStock = getStockForLocation(m, locationFilter, hknStocks, yedpaStocks, saliCumaStocks);
                                  return (
                                    <strong className={mStock > 0 ? "text-emerald-700" : "text-rose-600"}>
                                      {mStock} {m.unit}
                                    </strong>
                                  );
                                })()}
                              </span>
                            </div>

                            <div className="text-right">
                              <span className={`font-mono text-sm font-black block ${isSelected ? "text-emerald-800" : "text-slate-900"}`}>
                                {(m.sale_price || m.sale_price_try || 0).toLocaleString("tr-TR")} ₺
                              </span>
                              {!isSelected && (
                                <span className="text-[10px] font-bold text-emerald-600 opacity-0 group-hover:opacity-100 transition-opacity">
                                  Bu Parçayı Seç →
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* TEK YETKİLİ SATIŞ ALANI: ADET -> NAKİT/KART SATIŞ (ENTER) -> CARİ SATIŞ (F2) */}
              <div className="relative flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                {/* 1. Adet (Miktar) Seçicisi: Inline [-] input [+] */}
                <div className="flex items-center justify-between sm:justify-start h-14 px-3 rounded-2xl bg-white border border-slate-200 shadow-sm gap-2 flex-shrink-0">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1 hidden sm:inline">Satış Adedi:</span>
                  <button
                    type="button"
                    onClick={() => setSaleQty(Math.max(1, (Number(saleQty) || 1) - 1))}
                    className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center transition-colors active:scale-95"
                    title="Adedi 1 Azalt"
                  >
                    <Minus className="w-4 h-4 stroke-[2.5]" />
                  </button>
                  <Input
                    type="number"
                    min="1"
                    value={saleQty === "" ? "" : saleQty}
                    placeholder="1"
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setSaleQty(e.target.value === "" ? "" : Math.max(1, Number(e.target.value)))}
                    className="w-16 h-10 text-center font-black font-mono text-lg rounded-xl border-0 bg-transparent text-slate-900 focus-visible:ring-0 p-0"
                  />
                  <button
                    type="button"
                    onClick={() => setSaleQty((Number(saleQty) || 1) + 1)}
                    className="w-9 h-9 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center justify-center transition-colors active:scale-95"
                    title="Adedi 1 Arttır"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                  </button>
                </div>

                {/* 2. Tek Yetkili Satış Butonu: Nakit / Kart Sat (Enter) + Cari Satış (F2) */}
                {(() => {
                  const curLocStock = getStockForLocation(activePart, locationFilter, hknStocks, yedpaStocks, saliCumaStocks);
                  const isInsufficient = curLocStock < (Number(saleQty) || 1);

                  return (
                    <div className="flex-1 flex items-stretch min-h-[3.5rem] rounded-2xl overflow-hidden shadow-lg shadow-emerald-900/10 border border-emerald-700 bg-emerald-600">
                      {/* Sol Ana Buton: Nakit / Kart Satışı (Enter) */}
                      <button
                        type="button"
                        onClick={() => handleConfirmSale("CASH")}
                        disabled={isInsufficient}
                        className="flex-1 flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-6 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs sm:text-sm transition-all active:scale-[0.99] disabled:opacity-40"
                        title="Nakit veya Kart Satışı Tamamla (Ctrl+Enter)"
                      >
                        <Banknote className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-200 stroke-[2.5] flex-shrink-0" />
                        <span className="leading-tight whitespace-nowrap">
                          {isInsufficient ? "Stok Yetersiz" : "Nakit / Kart Sat"}
                        </span>
                        <span className="hidden md:inline-block text-[10px] px-1.5 py-0.5 rounded bg-emerald-800/60 text-emerald-100 font-mono font-bold border border-emerald-500/40">
                          Ctrl+Enter
                        </span>
                        <span className="font-mono text-xs sm:text-sm px-2 py-1 rounded-lg bg-emerald-900/40 text-white font-black ml-1 border border-emerald-400/30 whitespace-nowrap">
                          {((salePriceOverride || activePart.sale_price || 0) * (Number(saleQty) || 1)).toLocaleString("tr-TR")} ₺
                        </span>
                      </button>

                      <div className="w-[1px] bg-emerald-700/60" />

                      {/* Sağ Açılır Buton: Cari (Veresiye) Satış (F2) */}
                      <button
                        type="button"
                        onClick={() => setIsCariPopoverOpen(!isCariPopoverOpen)}
                        disabled={isInsufficient}
                        className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors active:scale-[0.98] disabled:opacity-40 flex-shrink-0"
                        title="Cari Hesaba Yaz (F2)"
                      >
                        <Building2 className="w-4 h-4 text-purple-400 flex-shrink-0" />
                        <span className="leading-tight whitespace-nowrap">Cari Satış</span>
                        <span className="hidden md:inline-block text-[10px] px-1.5 py-0.5 rounded bg-purple-500/30 text-purple-300 font-mono font-bold border border-purple-500/40">
                          F2
                        </span>
                        <ChevronDown className={`w-3.5 h-3.5 transition-transform flex-shrink-0 ${isCariPopoverOpen ? "rotate-180 text-orange-400" : "text-slate-400"}`} />
                      </button>
                    </div>
                  );
                })()}

                {/* Gelişmiş Cari / Usta Arama & Serbest İsim Yazarak Anında Borç Yazma Popover'ı */}
                {isCariPopoverOpen && (
                  <div className="absolute left-0 right-0 sm:left-auto sm:right-0 bottom-full mb-3 w-full sm:w-96 rounded-2xl bg-white p-4 shadow-2xl border border-slate-200 z-40 space-y-3 animate-in fade-in-50 zoom-in-95">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                      <div className="flex items-center gap-2 text-xs font-black text-slate-800">
                        <Building2 className="w-4 h-4 text-purple-600" />
                        <span>Cari / Usta Borçlandırma (F2)</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsCariPopoverOpen(false)}
                        className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Müşteri Arama veya Serbest İsim Yazma */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-slate-700">
                          Müşteri / Cari Adı:
                        </label>
                        <span className="text-[10px] text-purple-600 font-semibold">
                          Yazıp seçebilir veya yeni yazabilirsiniz
                        </span>
                      </div>
                      
                      <div className="relative">
                        <Input
                          type="text"
                          placeholder="Müşteri adı yazın veya arayın..."
                          value={selectedUsta}
                          onChange={(e) => {
                            setSelectedUsta(e.target.value);
                            setCariSearchTerm(e.target.value);
                          }}
                          className="h-10 text-xs font-bold text-slate-900 pr-8 bg-slate-50 focus:bg-white border-slate-300"
                          autoFocus
                        />
                        {selectedUsta && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedUsta("");
                              setCariSearchTerm("");
                            }}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Hızlı Eşleşen Cariler Listesi */}
                    {(() => {
                      const customers = liveAccounts.filter((a) => a.type === "CUSTOMER");
                      const filterText = (selectedUsta || cariSearchTerm).toLowerCase().trim();
                      const filtered = customers.filter(
                        (c) =>
                          c.name.toLowerCase().includes(filterText) ||
                          (c.phone && c.phone.includes(filterText))
                      );
                      const exactMatch = customers.some(
                        (c) => c.name.toLowerCase() === filterText
                      );

                      return (
                        <div className="space-y-2">
                          <div className="max-h-36 overflow-y-auto space-y-1 border border-slate-200/80 rounded-xl p-1 bg-slate-50/60">
                            {filtered.length > 0 ? (
                              filtered.slice(0, 6).map((u) => {
                                const isSelected = selectedUsta === u.name;
                                return (
                                  <button
                                    key={u.id}
                                    type="button"
                                    onClick={() => {
                                      setSelectedUsta(u.name);
                                      setCariSearchTerm(u.name);
                                    }}
                                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                                      isSelected
                                        ? "bg-purple-600 text-white font-bold"
                                        : "hover:bg-slate-200/70 text-slate-800"
                                    }`}
                                  >
                                    <span className="truncate mr-2">
                                      {u.name} {u.phone ? `(${u.phone})` : ""}
                                    </span>
                                    <span
                                      className={`font-mono font-bold text-[11px] whitespace-nowrap px-1.5 py-0.5 rounded ${
                                        isSelected
                                          ? "bg-purple-800 text-purple-100"
                                          : u.balance > 0
                                          ? "bg-rose-100 text-rose-700"
                                          : "bg-emerald-100 text-emerald-700"
                                      }`}
                                    >
                                      {u.balance.toLocaleString("tr-TR")} ₺ {u.balance > 0 ? "Borç" : ""}
                                    </span>
                                  </button>
                                );
                              })
                            ) : (
                              <div className="p-2 text-center text-xs text-slate-500 font-medium">
                                Kayıtlı cari bulunamadı. &quot;{selectedUsta}&quot; adına yeni cari açılacak.
                              </div>
                            )}
                          </div>

                          {/* Eğer serbest bir isim yazıldıysa ve listede yoksa bilgi kartı */}
                          {filterText && !exactMatch && (
                            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-purple-50 border border-purple-200 text-xs text-purple-900">
                              <Sparkles className="w-3.5 h-3.5 text-purple-600 flex-shrink-0" />
                              <span className="truncate">
                                <strong>&quot;{selectedUsta}&quot;</strong> yeni cari hesabı olarak açılacak ve bakiye işlenecek.
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Birim Satış Fiyatı Kutusu */}
                    <div className="space-y-1 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-slate-700">
                          Birim Satış Fiyatı:
                        </label>
                        {((Number(salePriceOverride) || Number(activePart.sale_price) || 0) === 0) && (
                          <span className="text-[10px] text-amber-700 font-bold bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300 animate-pulse">
                            ⚠️ Fiyat 0 ₺!
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Input
                          type="number"
                          min="0"
                          value={salePriceOverride}
                          placeholder="0"
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => setSalePriceOverride(e.target.value === "" ? "" : Math.max(0, Number(e.target.value)))}
                          className="h-9 text-xs font-black font-mono text-slate-900 bg-white border-slate-300"
                        />
                        <span className="text-xs font-black text-slate-700 font-mono">₺</span>
                      </div>
                    </div>

                    {/* Satış Tutarı Özeti */}
                    <div className="p-2.5 rounded-xl bg-purple-50/80 border border-purple-200/80 text-xs text-purple-950 flex items-center justify-between font-mono">
                      <span>Satılacak Tutar ({saleQty} Adet):</span>
                      <strong className="text-sm">
                        {((Number(salePriceOverride) || Number(activePart.sale_price) || 0) * (Number(saleQty) || 1)).toLocaleString("tr-TR")} ₺
                      </strong>
                    </div>

                    <Button
                      type="button"
                      onClick={() => {
                        handleConfirmSale("USTA");
                      }}
                      disabled={!selectedUsta.trim() || getStockForLocation(activePart, locationFilter, hknStocks, yedpaStocks, saliCumaStocks) < (Number(saleQty) || 1)}
                      className="w-full h-11 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs gap-2 shadow-sm disabled:opacity-50"
                    >
                      <Check className="w-4 h-4 stroke-[2.5]" />
                      <span className="truncate">
                        {selectedUsta.trim()
                          ? `"${selectedUsta.trim().slice(0, 16)}" Carisine ${((Number(salePriceOverride) || Number(activePart.sale_price) || 0) * (Number(saleQty) || 1)).toLocaleString("tr-TR")} ₺ Borç Yaz`
                          : "Cari Seçiniz veya Yazınız"}
                      </span>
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
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-slate-700">Müşteri / Cari Adı:</label>
                        <span className="text-[10px] text-purple-600 font-semibold">İsim yazabilir veya listeden seçebilirsiniz</span>
                      </div>
                      <Input
                        type="text"
                        placeholder="Müşteri adı arayın veya yeni isim yazın..."
                        value={selectedUsta}
                        onChange={(e) => setSelectedUsta(e.target.value)}
                        className="h-10 text-xs font-bold text-slate-900 bg-slate-50 focus:bg-white border-slate-300"
                        autoFocus
                      />
                    </div>

                    {/* Müşteri Listesi */}
                    {(() => {
                      const customers = liveAccounts.filter((a) => a.type === "CUSTOMER");
                      const filterText = (selectedUsta || "").toLowerCase().trim();
                      const filtered = customers.filter((c) =>
                        c.name.toLowerCase().includes(filterText) || (c.phone && c.phone.includes(filterText))
                      );
                      const exactMatch = customers.some((c) => c.name.toLowerCase() === filterText);

                      return (
                        <div className="space-y-2">
                          <div className="max-h-36 overflow-y-auto space-y-1 border border-slate-200/80 rounded-xl p-1 bg-slate-50/60">
                            {filtered.length > 0 ? (
                              filtered.slice(0, 6).map((u) => {
                                const isSelected = selectedUsta === u.name;
                                return (
                                  <button
                                    key={u.id}
                                    type="button"
                                    onClick={() => setSelectedUsta(u.name)}
                                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                                      isSelected
                                        ? "bg-purple-600 text-white font-bold"
                                        : "hover:bg-slate-200/70 text-slate-800"
                                    }`}
                                  >
                                    <span className="truncate mr-2">
                                      {u.name} {u.phone ? `(${u.phone})` : ""}
                                    </span>
                                    <span
                                      className={`font-mono font-bold text-[11px] whitespace-nowrap px-1.5 py-0.5 rounded ${
                                        isSelected
                                          ? "bg-purple-800 text-purple-100"
                                          : u.balance > 0
                                          ? "bg-rose-100 text-rose-700"
                                          : "bg-emerald-100 text-emerald-700"
                                      }`}
                                    >
                                      {u.balance.toLocaleString("tr-TR")} ₺ {u.balance > 0 ? "Borç" : ""}
                                    </span>
                                  </button>
                                );
                              })
                            ) : (
                              <div className="p-2 text-center text-xs text-slate-500 font-medium">
                                Kayıtlı cari bulunamadı. &quot;{selectedUsta}&quot; adına yeni cari açılacak.
                              </div>
                            )}
                          </div>

                          {filterText && !exactMatch && (
                            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-purple-50 border border-purple-200 text-xs text-purple-900">
                              <Sparkles className="w-3.5 h-3.5 text-purple-600 flex-shrink-0" />
                              <span className="truncate">
                                <strong>&quot;{selectedUsta}&quot;</strong> yeni cari hesabı olarak açılacak ve bakiye işlenecek.
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    <Button
                      type="button"
                      onClick={() => handleConfirmSale("USTA")}
                      disabled={!selectedUsta.trim()}
                      className="w-full h-11 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs shadow-sm disabled:opacity-50"
                    >
                      {selectedUsta.trim()
                        ? `"${selectedUsta.trim().slice(0, 18)}" Carisine ${((salePriceOverride || activePart.sale_price || 0) * (Number(saleQty) || 1)).toLocaleString("tr-TR")} ₺ Borç Yaz ve Tamamla`
                        : "Cari Seçiniz veya Yazınız"}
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
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-5 sm:p-7 shadow-2xl border border-slate-200 space-y-5">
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

      {/* YETKİLİ STOK DÜZELTME MODALI (ACİL DURUM) */}
      {isStockAdjustModalOpen && activePart && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-5 sm:p-7 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-2xl bg-slate-100 text-slate-800">
                  <Edit3 className="w-5 h-5 text-slate-700" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Yetkili Stok Düzeltmesi</h3>
                  <p className="text-xs text-slate-500">Tezgâh acil envanter eşitleme</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsStockAdjustModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-1 text-xs">
              <div className="font-extrabold text-slate-900">{activePart.name}</div>
              <div className="text-slate-500 font-mono">
                SKU: {activePart.sku || activePart.hkn_sku} • OEM: {activePart.oem_number}
              </div>
              <div className="text-slate-700 pt-1 font-semibold flex items-center justify-between">
                <span>
                  Mevcut Stok ({locationFilter === "ALL" ? "Merkez / Genel" : locationFilter === "HKN" ? "Merkez" : locationFilter === "YEDPA" ? "Yedpa" : "Salı-Cuma"}):
                </span>
                <strong className="font-mono text-slate-900">
                  {getStockForLocation(activePart, locationFilter, hknStocks, yedpaStocks, saliCumaStocks)} {activePart.unit}
                </strong>
              </div>
            </div>

            <form onSubmit={handleConfirmStockAdjustment} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Yeni Gerçek Stok Miktarı (Adet) *</label>
                <Input
                  type="number"
                  min="0"
                  value={stockAdjustNewQty}
                  onChange={(e) => setStockAdjustNewQty(e.target.value === "" ? 0 : Math.max(0, Number(e.target.value)))}
                  className="h-11 text-lg font-black font-mono rounded-xl"
                  required
                  autoFocus
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Düzeltme Nedeni *</label>
                <select
                  value={stockAdjustReason}
                  onChange={(e) => setStockAdjustReason(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs text-slate-800 outline-none bg-white font-semibold"
                >
                  <option value="Sayım Farkı / Raf Düzeltmesi">Sayım Farkı / Raf Düzeltmesi</option>
                  <option value="Hasarlı Ürün / Fire Ayrıldı">Hasarlı Ürün / Fire Ayrıldı</option>
                  <option value="İade Girişi (Faturasız)">İade Girişi (Faturasız)</option>
                  <option value="Hatalı Giriş Düzeltmesi">Hatalı Giriş Düzeltmesi</option>
                </select>
              </div>

              <div className="flex gap-2 pt-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsStockAdjustModalOpen(false)}
                  className="w-1/2 h-10 rounded-xl text-xs font-bold text-slate-700"
                >
                  Vazgeç
                </Button>
                <Button
                  type="submit"
                  className="w-1/2 h-10 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                >
                  Stoku Güncelle
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
