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
  Sparkles,
  MapPin,
  Flame,
  PlusCircle,
  X,
  History,
  FileSpreadsheet,
  Trash2,
  Printer,
  CalendarDays,
  Truck,
  AlertTriangle,
  User,
  Clock,
  Check,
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

const YEDPA_DAYS_SHIPMENTS_KEY = "hkn_yedpa_days_shipments";

// Günün otomatik olarak Salı veya Cuma sevkiyatına göre algılanması
const getAutoDetectedShipmentDay = (): "SALI" | "CUMA" => {
  const dayIndex = new Date().getDay(); // 0: Pazar, 1: Pazartesi, 2: Salı, 3: Çarşamba, 4: Perşembe, 5: Cuma, 6: Cumartesi
  if (dayIndex === 5) return "CUMA"; // Bugün Cuma
  if (dayIndex === 2) return "SALI"; // Bugün Salı
  // Salı gününü geçtikten sonra (Çarşamba, Perşembe) sıradaki sevkiyat Cuma'dır
  if (dayIndex === 3 || dayIndex === 4) return "CUMA";
  // Cuma gününü geçtikten sonra (Cumartesi, Pazar, Pazartesi) sıradaki sevkiyat Salı'dır
  return "SALI";
};

export interface YedpaShipmentLog {
  id: string;
  date: string; // YYYY-MM-DD
  dayType: "SALI" | "CUMA" | "DIGER";
  time: string; // HH:MM
  partId: string;
  partName: string;
  partOem: string;
  partSku: string;
  partBrand: string;
  quantity: number;
  receiver: string;
  documentNo?: string;
  notes?: string;
  created_at: string;
}

export default function YedpaDaysPage() {
  const [catalog, setCatalog] = useState<PartWithInventory[]>([]);
  const [activePart, setActivePart] = useState<PartWithInventory | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [activeTab, setActiveTab] = useState<"STOCK" | "SHIPMENTS">("STOCK");

  // Filtreleme State'leri
  const [listSearch, setListSearch] = useState("");
  const [listFilter, setListFilter] = useState<"ALL" | "IN_STOCK" | "CRITICAL" | "OUT_OF_STOCK">("ALL");
  const [dayFilter, setDayFilter] = useState<"ALL" | "SALI" | "CUMA">("ALL");
  const [locationFilter, setLocationFilter] = useState<StockLocationType>("SALI_CUMA");
  const [showOtherBranches, setShowOtherBranches] = useState<boolean>(false);

  // Gelen Ürün Sevkiyat Geçmişi
  const [shipments, setShipments] = useState<YedpaShipmentLog[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const stored = localStorage.getItem(YEDPA_DAYS_SHIPMENTS_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  // 3 Ayrı Bağımsız Stok Haritası (HKN Merkez, Yedpa Şubesi, Salı-Cuma)
  const [hknStocks, setHknStocks] = useState<Record<string, number>>(() => readStorageMap(HKN_STORAGE_KEY));
  const [yedpaStocks, setYedpaStocks] = useState<Record<string, number>>(() => readStorageMap(YEDPA_STORAGE_KEY));
  const [saliCumaStocks, setSaliCumaStocks] = useState<Record<string, number>>(() => readStorageMap(SALI_CUMA_STORAGE_KEY));

  // Aktif kullanıcı adı
  const [currentUserName, setCurrentUserName] = useState<string>("Personel");

  useEffect(() => {
    if (typeof document !== "undefined") {
      const savedUser = localStorage.getItem("hkn_active_user");
      if (savedUser) {
        try {
          const parsed = JSON.parse(savedUser);
          if (parsed?.name) setCurrentUserName(parsed.name);
        } catch {
          setCurrentUserName(savedUser);
        }
      }
    }
  }, []);

  // Modal State'leri
  const [isArrivalModalOpen, setIsArrivalModalOpen] = useState(false);
  const [isAddPartModalOpen, setIsAddPartModalOpen] = useState(false);

  // Gelen Ürün Formu (Otomatik Gün Algılama ile)
  const [arrivalForm, setArrivalForm] = useState({
    partId: "",
    quantity: 1 as number | "",
    dayType: getAutoDetectedShipmentDay(),
    date: new Date().toISOString().slice(0, 10),
    documentNo: "",
    notes: "",
    receiver: "",
  });

  // Yeni Ürün Tanımlama Formu (Otomatik Gün Algılama ile)
  const [newPartForm, setNewPartForm] = useState({
    name: "",
    brand: "",
    oem_number: "",
    category: "Genel / Diğer",
    salePrice: "" as number | "",
    initialQty: 5 as number | "",
    shipmentDay: getAutoDetectedShipmentDay(),
  });

  const activePartRowRef = useRef<HTMLTableRowElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Gün hesaplaması (Bugün Salı mı, Cuma mı?)
  const todayDayInfo = useMemo(() => {
    const today = new Date();
    const dayIndex = today.getDay(); // 0: Pazar, 1: Pzt, 2: Salı, 3: Çrş, 4: Prş, 5: Cuma, 6: Cmt
    if (dayIndex === 2) return { isSpecial: true, name: "Salı Sevkiyat Günü", badgeColor: "bg-blue-600 text-white" };
    if (dayIndex === 5) return { isSpecial: true, name: "Cuma Sevkiyat Günü", badgeColor: "bg-emerald-600 text-white" };
    return { isSpecial: false, name: "Normal Çalışma Günü", badgeColor: "bg-slate-100 text-slate-700" };
  }, []);

  // Kesintisiz Bip Sesi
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
      osc.frequency.setValueAtTime(1500, ctx.currentTime);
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

  // Veritabanından Canlı Verileri Yükle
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
      console.error("Yedpa Days load error:", e);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Supabase Realtime ve sekmeler arası Broadcast kanalı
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

    // Sekmeler ve PC'ler arası senkronizasyon dinleyicisi
    const handleStorageChange = (e: StorageEvent) => {
      if (
        e.key === HKN_STORAGE_KEY ||
        e.key === YEDPA_STORAGE_KEY ||
        e.key === SALI_CUMA_STORAGE_KEY
      ) {
        handleSyncLocationMaps();
      }
      if (e.key === YEDPA_DAYS_SHIPMENTS_KEY && e.newValue) {
        try {
          setShipments(JSON.parse(e.newValue));
        } catch {}
      }
    };

    const handleCustomStockUpdated = () => {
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

    window.addEventListener("storage", handleStorageChange);
    window.addEventListener("hkn_stock_updated", handleCustomStockUpdated);
    window.addEventListener("hkn_location_stocks_updated", handleSyncLocationMaps);
    window.addEventListener("hkn_parts_updated", handlePartsUpdatedEvent);

    // BroadcastChannel desteği
    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        bc = new BroadcastChannel("hkn_yedpa_days_channel");
        bc.onmessage = (ev) => {
          if (ev.data?.type === "SHIPMENT_ADDED" && ev.data?.shipment) {
            setShipments((prev) => [ev.data.shipment, ...prev]);
          }
          if (ev.data?.type === "STOCK_SYNC" || ev.data?.type === "LOCATION_STOCK_CHANGED") {
            handleSyncLocationMaps();
            loadData(true);
          }
        };
      } catch {}
    }

    return () => {
      unsubscribe();
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("hkn_stock_updated", handleCustomStockUpdated);
      window.removeEventListener("hkn_location_stocks_updated", handleSyncLocationMaps);
      window.removeEventListener("hkn_parts_updated", handlePartsUpdatedEvent);
      if (bc) bc.close();
    };
  }, [loadData]);

  // Parçanın 3 Ayrı Depo / Şube Stoğunu Getir
  const getLocStocks = useCallback(
    (part: PartWithInventory) => {
      return getPartLocationStocks(part, hknStocks, yedpaStocks, saliCumaStocks);
    },
    [hknStocks, yedpaStocks, saliCumaStocks]
  );

  // Parçaya ait son sevkiyat kaydı
  const getPartLastShipment = useCallback(
    (partId: string) => {
      return shipments.find((s) => s.partId === partId) || null;
    },
    [shipments]
  );

  // Barkod Okutulduğunda (Kamera veya El Terminali)
  const handleBarcodeScanned = useCallback(
    (scannedCode: string) => {
      if (!scannedCode) return;
      const cleanCode = scannedCode.trim();

      const matched = catalog.find((p) => matchPart(p, cleanCode));
      if (matched) {
        playBeep();
        setActivePart(matched);
        const locs = getLocStocks(matched);

        if (isArrivalModalOpen) {
          setArrivalForm((prev) => ({
            ...prev,
            partId: matched.id,
          }));
          showToast(`Gelen ürün seçildi: ${matched.name} (${cleanCode})`);
        } else {
          showToast(
            `Ürün bulundu: ${matched.name} (Salı-Cuma: ${locs.sali_cuma} | Yedpa: ${locs.yedpa} | HKN: ${locs.hkn})`
          );
          setTimeout(() => {
            activePartRowRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
          }, 60);
        }
      } else {
        showToast(`Barkod bulunamadı: "${cleanCode}". Yeni ürün olarak ekleyebilirsiniz.`);
        setNewPartForm((prev) => ({
          ...prev,
          oem_number: cleanCode.toUpperCase(),
        }));
      }
    },
    [catalog, isArrivalModalOpen, playBeep, getLocStocks]
  );

  // Hızlı Salı-Cuma Stoğu Artır / Azalt (+1 / -1)
  const handleStockDelta = async (part: PartWithInventory, delta: number) => {
    const curBreakdown = getLocStocks(part);
    const newSaliCuma = Math.max(0, curBreakdown.sali_cuma + delta);

    if (newSaliCuma === curBreakdown.sali_cuma && delta < 0) {
      showToast("Salı - Cuma stoğu zaten 0, daha fazla düşülemez.");
      return;
    }

    try {
      // 1. Ayrı Salı-Cuma stoğunu güncelle (HKN ve Yedpa stoğu hiç bozulmaz)
      const updated = updateLocationStock(part.id, "SALI_CUMA", newSaliCuma);
      setSaliCumaStocks(readStorageMap(SALI_CUMA_STORAGE_KEY));

      // 2. Supabase parçanın toplam stoğunu güncelle
      await updatePartStockInDb(part.id, updated.total);

      // 3. Transaction Kaydı
      await createCounterTransaction({
        part_id: part.id,
        sku: part.sku || part.hkn_sku,
        oem_number: part.oem_number,
        type: delta > 0 ? "GIRIS" : "SATIS",
        payment_method: delta > 0 ? "TEDARIKCI_FATURA" : "CASH",
        quantity: Math.abs(delta),
        unit_price: part.sale_price || part.sale_price_try || 0,
        total_price: (part.sale_price || part.sale_price_try || 0) * Math.abs(delta),
        shelf_code: "SALI_CUMA",
        notes: `Yedpa Salı-Cuma Şube Stok ${delta > 0 ? `Girişi (+${delta})` : `Çıkışı (${delta})`}`,
        target_stock: updated.total,
      });

      // 4. Katalog güncelle
      setCatalog((prev) =>
        prev.map((p) =>
          p.id === part.id
            ? { ...p, stock_quantity: updated.total, available_stock: updated.total, total_stock: updated.total }
            : p
        )
      );

      playBeep();
      showToast(`"${part.name}" Salı-Cuma stoğu güncellendi: ${newSaliCuma} Adet (Toplam: ${updated.total})`);
    } catch (err: any) {
      showToast(`Stok güncelleme hatası: ${err?.message || "Hata oluştu"}`);
    }
  };

  // Parça Salı-Cuma Stoğunu Sıfırla (0 Yap)
  const handleZeroStock = async (part: PartWithInventory) => {
    if (!window.confirm(`"${part.name}" parçasının SALI - CUMA şube stoğunu SIFIRLAMAK (0 Adet) istediğinize emin misiniz?\n\n(HKN Merkez ve Yedpa ana şube stokları korunur, yalnızca Salı-Cuma stoğu 0 yapılır)`)) {
      return;
    }

    try {
      const updated = updateLocationStock(part.id, "SALI_CUMA", 0);
      setSaliCumaStocks(readStorageMap(SALI_CUMA_STORAGE_KEY));

      await updatePartStockInDb(part.id, updated.total);

      await createCounterTransaction({
        part_id: part.id,
        sku: part.sku || part.hkn_sku,
        oem_number: part.oem_number,
        type: "SATIS",
        payment_method: "CASH",
        quantity: 1,
        unit_price: 0,
        total_price: 0,
        shelf_code: "SALI_CUMA",
        notes: `Yedpa Salı-Cuma Stoğu Sıfırlandı (0 Yapıldı)`,
        target_stock: updated.total,
      });

      setCatalog((prev) =>
        prev.map((p) =>
          p.id === part.id
            ? { ...p, stock_quantity: updated.total, available_stock: updated.total, total_stock: updated.total }
            : p
        )
      );

      playBeep();
      showToast(`"${part.name}" Salı-Cuma stoğu sıfırlandı.`);
    } catch (err: any) {
      showToast(`Hata: ${err?.message || "İşlem başarısız"}`);
    }
  };

  // Parçayı Kalıcı Olarak Silme
  const handleDeletePart = async (part: PartWithInventory) => {
    if (!window.confirm(`"${part.name}" (${part.oem_number}) parçasını sistemden KALICI OLARAK SİLMEK istediğinize emin misiniz?\n\nBu işlem geri alınamaz.`)) {
      return;
    }

    try {
      await deletePartFromDb(part.id);
      setCatalog((prev) => prev.filter((p) => p.id !== part.id));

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

      if (activePart?.id === part.id) setActivePart(null);

      window.dispatchEvent(new CustomEvent("hkn_stock_updated"));
      playBeep();
      showToast(`"${part.name}" kalıcı olarak silindi.`);
    } catch (err: any) {
      showToast(`Silme hatası: ${err?.message || "Hata oluştu"}`);
    }
  };

  // Gelen Ürün Girişi Kaydetme (Salı veya Cuma Sevkiyatı)
  const handleSaveArrival = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!arrivalForm.partId) {
      showToast("Lütfen gelen bir parça seçin.");
      return;
    }
    const qty = Number(arrivalForm.quantity);
    if (!qty || qty <= 0) {
      showToast("Lütfen geçerli bir adet girin (en az 1).");
      return;
    }

    const targetPart = catalog.find((p) => p.id === arrivalForm.partId);
    if (!targetPart) {
      showToast("Seçilen parça katalogda bulunamadı.");
      return;
    }

    const curBreakdown = getLocStocks(targetPart);
    const newSaliCuma = curBreakdown.sali_cuma + qty;

    try {
      // 1. Salı - Cuma stoğunu artır (HKN ve Yedpa stokları korunur)
      const updated = updateLocationStock(targetPart.id, "SALI_CUMA", newSaliCuma);
      setSaliCumaStocks(readStorageMap(SALI_CUMA_STORAGE_KEY));

      // 2. Supabase toplam stoğunu güncelle
      await updatePartStockInDb(targetPart.id, updated.total);

      // 3. İşlem transaction kaydı oluştur
      const receiver = arrivalForm.receiver.trim() || currentUserName;
      const noteText = `[YEDPA-SEVKIYAT-${arrivalForm.dayType}] ${
        arrivalForm.documentNo ? `İrsaliye: ${arrivalForm.documentNo} | ` : ""
      }Teslim Alan: ${receiver}${arrivalForm.notes ? ` | Not: ${arrivalForm.notes}` : ""}`;

      await createCounterTransaction({
        part_id: targetPart.id,
        sku: targetPart.sku || targetPart.hkn_sku,
        oem_number: targetPart.oem_number,
        type: "GIRIS",
        payment_method: "TEDARIKCI_FATURA",
        quantity: qty,
        unit_price: targetPart.sale_price || targetPart.sale_price_try || 0,
        total_price: (targetPart.sale_price || targetPart.sale_price_try || 0) * qty,
        shelf_code: "SALI_CUMA",
        notes: noteText,
        target_stock: updated.total,
      });

      // 4. Sevkiyat hareket günlüğüne ekle
      const now = new Date();
      const timeStr = now.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
      const newShipmentLog: YedpaShipmentLog = {
        id: `ship-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: arrivalForm.date,
        dayType: arrivalForm.dayType,
        time: timeStr,
        partId: targetPart.id,
        partName: targetPart.name,
        partOem: targetPart.oem_number,
        partSku: targetPart.sku || targetPart.hkn_sku || "-",
        partBrand: targetPart.brand || "-",
        quantity: qty,
        receiver: receiver,
        documentNo: arrivalForm.documentNo.trim() || undefined,
        notes: arrivalForm.notes.trim() || undefined,
        created_at: new Date().toISOString(),
      };

      const updatedShipments = [newShipmentLog, ...shipments];
      setShipments(updatedShipments);
      localStorage.setItem(YEDPA_DAYS_SHIPMENTS_KEY, JSON.stringify(updatedShipments));

      setCatalog((prev) =>
        prev.map((p) =>
          p.id === targetPart.id
            ? { ...p, stock_quantity: updated.total, available_stock: updated.total, total_stock: updated.total }
            : p
        )
      );

      playBeep();
      showToast(
        `✓ ${targetPart.name} için +${qty} Adet ${arrivalForm.dayType} sevkiyat girişi yapıldı! (Salı-Cuma: ${newSaliCuma}, Toplam: ${updated.total})`
      );

      // Modalı sıfırla ve kapat
      setIsArrivalModalOpen(false);
      setArrivalForm({
        partId: "",
        quantity: 1,
        dayType: getAutoDetectedShipmentDay(),
        date: new Date().toISOString().slice(0, 10),
        documentNo: "",
        notes: "",
        receiver: currentUserName,
      });
    } catch (err: any) {
      showToast(`Sevkiyat kaydı sırasında hata: ${err?.message || "İşlem başarısız"}`);
    }
  };

  // Yeni Ürün Tanımlama
  const handleCreateNewPart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPartForm.name.trim() || !newPartForm.oem_number.trim()) {
      showToast("Lütfen parça adı ve OEM numarasını doldurun.");
      return;
    }

    const initialQty = Number(newPartForm.initialQty) || 0;
    const price = Number(newPartForm.salePrice) || 0;
    const cleanOem = newPartForm.oem_number.trim().toUpperCase();

    // Çift kayıt engeli
    const existing = catalog.find(
      (p) => p.oem_number?.toUpperCase() === cleanOem || (p.sku && p.sku.toUpperCase() === cleanOem)
    );
    if (existing) {
      showToast(`Bu parça zaten sistemde kayıtlı: "${existing.name}". Stoğunu artırabilirsiniz.`);
      setActivePart(existing);
      setIsAddPartModalOpen(false);
      return;
    }

    const newSku = `HKN-${Math.floor(1000 + Math.random() * 9000)}`;

    try {
      // 1. Veritabanına yaz
      const created = await createPartInDb({
        hkn_sku: newSku,
        oem_number: cleanOem,
        name: newPartForm.name.trim(),
        brand: newPartForm.brand.trim() || "Muhtelif",
        category: newPartForm.category || "Genel / Diğer",
        shelf_code: "SALI_CUMA",
        initial_quantity: initialQty,
        critical_threshold: 2,
        sale_price: price,
        barcode: cleanOem,
      });

      const effectivePartId = (created as any)?.data?.id || (created as any)?.id || `hkn-ydp-${Date.now()}`;

      // 2. Salı-Cuma şube stoğuna kaydet
      updateLocationStock(effectivePartId, "SALI_CUMA", initialQty);
      setSaliCumaStocks(readStorageMap(SALI_CUMA_STORAGE_KEY));

      // 3. Eğer başlangıç stoğu > 0 ise sevkiyat kaydı oluştur
      if (initialQty > 0) {
        const now = new Date();
        const initialShipment: YedpaShipmentLog = {
          id: `ship-init-${Date.now()}`,
          date: new Date().toISOString().slice(0, 10),
          dayType: newPartForm.shipmentDay,
          time: now.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }),
          partId: effectivePartId,
          partName: newPartForm.name.trim(),
          partOem: cleanOem,
          partSku: (created as any)?.data?.sku || newSku,
          partBrand: newPartForm.brand.trim() || "Muhtelif",
          quantity: initialQty,
          receiver: currentUserName,
          notes: `İlk Tanımlama Girişi (${newPartForm.shipmentDay} Sevkiyatı)`,
          created_at: new Date().toISOString(),
        };
        const nextShipments = [initialShipment, ...shipments];
        setShipments(nextShipments);
        localStorage.setItem(YEDPA_DAYS_SHIPMENTS_KEY, JSON.stringify(nextShipments));
      }

      await loadData(true);

      window.dispatchEvent(new CustomEvent("hkn_stock_updated"));
      setIsAddPartModalOpen(false);
      setNewPartForm({
        name: "",
        brand: "",
        oem_number: "",
        category: "Genel / Diğer",
        salePrice: "",
        initialQty: 5,
        shipmentDay: getAutoDetectedShipmentDay(),
      });

      playBeep();
      showToast(`"${newPartForm.name}" sisteme eklendi ve Salı-Cuma stoğuna (${initialQty} Adet) işlendi!`);
    } catch (err: any) {
      showToast(`Ürün eklenirken hata: ${err?.message || "İşlem başarısız"}`);
    }
  };

  // Filtrelenmiş Stok Listesi
  const filteredCatalog = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return catalog.filter((p) => {
      const locQty = getStockForLocation(p, locationFilter, hknStocks, yedpaStocks, saliCumaStocks);

      // Stok durumu filtresi (seçili lokasyon filtresine göre)
      if (listFilter === "IN_STOCK" && locQty <= 0) return false;
      if (listFilter === "CRITICAL" && (locQty <= 0 || locQty > 2)) return false;
      if (listFilter === "OUT_OF_STOCK" && locQty > 0) return false;

      // Gün filtresi (Salı / Cuma sevkiyatı almış parçalar)
      if (dayFilter !== "ALL") {
        const hasDayShipment = shipments.some((s) => s.partId === p.id && s.dayType === dayFilter);
        if (!hasDayShipment) return false;
      }

      // Metin araması
      if (!q) return true;
      return (
        (p.name && p.name.toLowerCase().includes(q)) ||
        (p.oem_number && p.oem_number.toLowerCase().includes(q)) ||
        (p.sku && p.sku.toLowerCase().includes(q)) ||
        (p.brand && p.brand.toLowerCase().includes(q)) ||
        (p.category && p.category.toLowerCase().includes(q))
      );
    });
  }, [catalog, listSearch, listFilter, dayFilter, locationFilter, hknStocks, yedpaStocks, saliCumaStocks, shipments]);

  // Filtrelenmiş Sevkiyat Geçmişi
  const filteredShipments = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return shipments.filter((s) => {
      if (dayFilter !== "ALL" && s.dayType !== dayFilter) return false;
      if (!q) return true;
      return (
        s.partName.toLowerCase().includes(q) ||
        s.partOem.toLowerCase().includes(q) ||
        s.receiver.toLowerCase().includes(q) ||
        (s.documentNo && s.documentNo.toLowerCase().includes(q)) ||
        (s.notes && s.notes.toLowerCase().includes(q))
      );
    });
  }, [shipments, dayFilter, listSearch]);

  // İstatistikler
  const stats = useMemo(() => {
    const totalSaliCumaStock = catalog.reduce((sum, p) => sum + getLocStocks(p).sali_cuma, 0);
    const totalYedpaStock = catalog.reduce((sum, p) => sum + getLocStocks(p).yedpa, 0);
    const totalHknStock = catalog.reduce((sum, p) => sum + getLocStocks(p).hkn, 0);
    const activeItems = catalog.filter((p) => getLocStocks(p).sali_cuma > 0).length;

    const tuesdayShipmentCount = shipments.filter((s) => s.dayType === "SALI").reduce((sum, s) => sum + s.quantity, 0);
    const fridayShipmentCount = shipments.filter((s) => s.dayType === "CUMA").reduce((sum, s) => sum + s.quantity, 0);

    return {
      totalSaliCumaStock,
      totalYedpaStock,
      totalHknStock,
      activeItems,
      tuesdayShipmentCount,
      fridayShipmentCount,
    };
  }, [catalog, getLocStocks, shipments]);

  // ── Excel (.xlsx) İndirme ──────────────────────────────────────────────────
  const handleExportExcel = async () => {
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.utils.book_new();

      // Sayfa 1: Yedpa Salı - Cuma Stok Envanteri
      const stockData = [
        [
          "HKN SKU",
          "Parça Adı",
          "Marka",
          "OEM Numarası",
          "Kategori",
          "Salı - Cuma Stoğu",
          "Yedpa Şube Stoğu",
          "HKN Merkez Stoğu",
          "Toplam Mevcut Stok",
          "Satış Fiyatı (TL)",
          "Son Sevkiyat Tarihi",
          "Son Sevkiyat Günü",
        ],
        ...filteredCatalog.map((p) => {
          const locs = getLocStocks(p);
          const lastShip = getPartLastShipment(p.id);
          return [
            p.sku || p.hkn_sku || "-",
            p.name,
            p.brand || "-",
            p.oem_number,
            p.category || "Genel",
            locs.sali_cuma,
            locs.yedpa,
            locs.hkn,
            locs.total,
            p.sale_price || p.sale_price_try || 0,
            lastShip ? `${lastShip.date} ${lastShip.time}` : "-",
            lastShip ? lastShip.dayType : "-",
          ];
        }),
      ];
      const wsStock = XLSX.utils.aoa_to_sheet(stockData);
      wsStock["!cols"] = [
        { wch: 14 },
        { wch: 34 },
        { wch: 18 },
        { wch: 18 },
        { wch: 18 },
        { wch: 16 },
        { wch: 16 },
        { wch: 16 },
        { wch: 16 },
        { wch: 16 },
        { wch: 20 },
        { wch: 16 },
      ];
      XLSX.utils.book_append_sheet(wb, wsStock, "Yedpa Salı-Cuma Stokları");

      // Sayfa 2: Gelen Ürünler ve Sevkiyatlar Geçmişi
      if (shipments.length > 0) {
        const shipData = [
          [
            "Tarih",
            "Saat",
            "Sevkiyat Günü",
            "Parça Adı",
            "OEM Numarası",
            "Gelen Miktar (Adet)",
            "Teslim Alan Personel",
            "İrsaliye / Fiş No",
            "Açıklama / Notlar",
          ],
          ...filteredShipments.map((s) => [
            s.date,
            s.time,
            s.dayType === "SALI" ? "Salı Sevkiyatı" : s.dayType === "CUMA" ? "Cuma Sevkiyatı" : "Diğer",
            s.partName,
            s.partOem,
            s.quantity,
            s.receiver,
            s.documentNo || "-",
            s.notes || "-",
          ]),
        ];
        const wsShip = XLSX.utils.aoa_to_sheet(shipData);
        wsShip["!cols"] = [
          { wch: 14 },
          { wch: 10 },
          { wch: 18 },
          { wch: 34 },
          { wch: 18 },
          { wch: 18 },
          { wch: 22 },
          { wch: 18 },
          { wch: 30 },
        ];
        XLSX.utils.book_append_sheet(wb, wsShip, "Gelen Sevkiyatlar");
      }

      const fileName = `HKN_Yedpa_Sali_Cuma_Stok_ve_Sevkiyat_${new Date().toISOString().slice(0, 10)}.xlsx`;
      XLSX.writeFile(wb, fileName);
      showToast(`Excel (.xlsx) dosyası başarıyla indirildi: "${fileName}"`);
    } catch (err) {
      console.error("Excel export error:", err);
      showToast("Excel dosyası oluşturulurken hata oluştu.");
    }
  };

  // ── Profesyonel A4 PDF / Yazdırma Dökümü ───────────────────────────────────
  const handlePrintPDF = () => {
    const printWindow = window.open("", "_blank", "width=1100,height=850");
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
    const reportNo = `YDP-SC-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(100 + Math.random() * 900)}`;

    const totalSaliCuma = filteredCatalog.reduce((sum, p) => sum + getLocStocks(p).sali_cuma, 0);

    const rowsHtml = filteredCatalog
      .map((p, idx) => {
        const locs = getLocStocks(p);
        const price = p.sale_price || p.sale_price_try || 0;
        const lastShip = getPartLastShipment(p.id);
        return `
        <tr>
          <td style="text-align:center;font-weight:bold;color:#64748b;">${idx + 1}</td>
          <td style="font-family:monospace;font-weight:700;color:#0f172a;">${p.oem_number || "-"}</td>
          <td style="font-weight:600;color:#0f172a;">${p.name}</td>
          <td style="color:#334155;">${p.brand || "-"}</td>
          <td style="color:#64748b;">${p.category || "Genel"}</td>
          <td style="text-align:center;font-family:monospace;font-weight:bold;font-size:12px;color:#059669;">
            ${locs.sali_cuma} ADET
          </td>
          <td style="text-align:center;font-family:monospace;font-weight:600;font-size:11px;color:#7c3aed;">
            ${locs.yedpa}
          </td>
          <td style="text-align:center;font-family:monospace;font-weight:600;font-size:11px;color:#2563eb;">
            ${locs.hkn}
          </td>
          <td style="text-align:center;font-family:monospace;font-weight:700;font-size:11px;color:#0f172a;">
            ${locs.total}
          </td>
          <td style="text-align:right;font-family:monospace;font-weight:600;color:#0f172a;">
            ${price.toLocaleString("tr-TR")} ₺
          </td>
          <td style="text-align:center;font-size:10px;color:#475569;">
            ${lastShip ? `${lastShip.dayType} (${lastShip.date})` : "-"}
          </td>
        </tr>
      `;
      })
      .join("");

    const shipmentsHtml = filteredShipments
      .slice(0, 30)
      .map(
        (s, idx) => `
      <tr>
        <td style="text-align:center;font-weight:bold;color:#64748b;">${idx + 1}</td>
        <td style="font-size:10px;color:#334155;">${s.date} ${s.time}</td>
        <td style="font-weight:700;color:${s.dayType === "SALI" ? "#2563eb" : "#059669"};">${s.dayType}</td>
        <td style="font-weight:600;color:#0f172a;">${s.partName} (${s.partOem})</td>
        <td style="text-align:center;font-weight:700;color:#0284c7;">+${s.quantity} Adet</td>
        <td style="color:#334155;">${s.receiver}</td>
        <td style="font-size:10px;color:#64748b;">${s.documentNo || "-"}</td>
      </tr>
    `
      )
      .join("");

    const docHtml = `
      <!DOCTYPE html>
      <html lang="tr">
      <head>
        <meta charset="UTF-8" />
        <title>Yedpa Şube Salı - Cuma Sevkiyat ve Stok Raporu</title>
        <style>
          @page { size: A4 portrait; margin: 10mm 12mm 12mm 12mm; }
          * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; color: #0f172a; background: #fff; margin: 0; padding: 16px; font-size: 11px; line-height: 1.4; }
          .header-box { border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: flex-start; }
          .company-title { font-size: 18px; font-weight: 900; color: #0f172a; margin: 0 0 2px 0; }
          .report-badge { display: inline-block; background: #2563eb; color: #fff; padding: 3px 8px; border-radius: 4px; font-weight: 800; font-size: 10px; }
          .stats-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
          .stat-card { border: 1px solid #e2e8f0; background: #f8fafc; border-radius: 8px; padding: 8px 12px; }
          .stat-label { font-size: 9px; font-weight: bold; color: #64748b; text-transform: uppercase; }
          .stat-val { font-size: 16px; font-weight: 900; color: #0f172a; font-family: monospace; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 10.5px; }
          th { background: #f1f5f9; border-bottom: 1.5px solid #cbd5e1; padding: 6px 8px; text-align: left; font-weight: 800; color: #334155; }
          td { border-bottom: 1px solid #e2e8f0; padding: 5px 8px; }
          tr:nth-child(even) { background-color: #fafafa; }
          .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 30px; margin-top: 25px; page-break-inside: avoid; }
          .sig-box { border: 1px dashed #cbd5e1; border-radius: 8px; padding: 12px; text-align: center; }
        </style>
      </head>
      <body>
        <div class="header-box">
          <div>
            <div class="report-badge">YEDPA ŞUBESİ • SALI - CUMA SİSTEMİ</div>
            <h1 class="company-title">HAKAN OTOMOTİV SAN. VE TİC. LTD. ŞTİ.</h1>
            <p style="margin:2px 0 0 0;color:#64748b;font-size:11px;">Yedpa Ticaret Merkezi Şubesi • Salı & Cuma Sevkiyat ve Stok Durum Çizelgesi</p>
          </div>
          <div style="text-align:right;">
            <div style="font-size:10px;font-weight:700;color:#64748b;">RAPOR NO: <span style="font-family:monospace;color:#0f172a;">${reportNo}</span></div>
            <div style="font-size:10px;color:#475569;">Tarih: ${todayStr} - ${timeStr}</div>
            <div style="font-size:10px;color:#475569;">Oluşturan: ${currentUserName}</div>
          </div>
        </div>

        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-label">Toplam Kalem</div>
            <div class="stat-val">${filteredCatalog.length} Çeşit</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Toplam Salı-Cuma Stoğu</div>
            <div class="stat-val" style="color:#059669;">${totalSaliCuma} Adet</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Salı Sevkiyat Girişleri</div>
            <div class="stat-val" style="color:#2563eb;">${stats.tuesdayShipmentCount} Adet</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Cuma Sevkiyat Girişleri</div>
            <div class="stat-val" style="color:#059669;">${stats.fridayShipmentCount} Adet</div>
          </div>
        </div>

        <h3 style="font-size:12px;font-weight:800;margin:0 0 6px 0;color:#0f172a;">ŞUBE STOK ENVANTERİ</h3>
        <table>
          <thead>
            <tr>
              <th style="width:30px;text-align:center;">#</th>
              <th style="width:105px;">OEM / Barkod</th>
              <th>Parça Adı</th>
              <th style="width:80px;">Marka</th>
              <th style="width:80px;">Kategori</th>
              <th style="width:70px;text-align:center;">Salı-Cuma</th>
              <th style="width:55px;text-align:center;">Yedpa</th>
              <th style="width:55px;text-align:center;">HKN</th>
              <th style="width:55px;text-align:center;">Toplam</th>
              <th style="width:80px;text-align:right;">Birim Fiyat</th>
              <th style="width:90px;text-align:center;">Son Sevkiyat</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        ${
          shipments.length > 0
            ? `
          <h3 style="font-size:12px;font-weight:800;margin:16px 0 6px 0;color:#0f172a;page-break-before:auto;">SON GELEN SEVKİYATLAR LİSTESİ</h3>
          <table>
            <thead>
              <tr>
                <th style="width:30px;text-align:center;">#</th>
                <th style="width:90px;">Tarih</th>
                <th style="width:60px;">Gün</th>
                <th>Ürün & OEM</th>
                <th style="width:80px;text-align:center;">Gelen Miktar</th>
                <th style="width:100px;">Teslim Alan</th>
                <th style="width:100px;">İrsaliye No</th>
              </tr>
            </thead>
            <tbody>
              ${shipmentsHtml}
            </tbody>
          </table>
        `
            : ""
        }

        <div class="signatures">
          <div class="sig-box">
            <div style="font-weight:700;font-size:11px;">Sevkiyatı Teslim Eden (Merkez Depo)</div>
            <div style="margin-top:25px;border-top:1px solid #cbd5e1;padding-top:4px;font-size:9px;color:#64748b;">İsim / Kaşe / İmza</div>
          </div>
          <div class="sig-box">
            <div style="font-weight:700;font-size:11px;">Sevkiyatı Teslim Alan (Yedpa Şube Sorumlusu)</div>
            <div style="margin-top:25px;border-top:1px solid #cbd5e1;padding-top:4px;font-size:9px;color:#64748b;">${currentUserName} • Kaşe / İmza</div>
          </div>
        </div>

        <script>
          window.onload = function() { window.print(); }
        </script>
      </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(docHtml);
    printWindow.document.close();
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-16">
      {/* El Terminali Dinleyici */}
      <BarcodeListener onScan={handleBarcodeScanned} />

      {/* Bildirim / Toast */}
      {actionMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900/90 backdrop-blur-md text-white px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 border border-slate-700 animate-in fade-in slide-in-from-bottom-5">
          <Sparkles className="w-5 h-5 text-amber-400" />
          <span className="text-xs font-semibold">{actionMessage}</span>
        </div>
      )}

      {/* ÜST BAŞLIK VE EYLEMLER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100 border border-blue-200 text-blue-800 text-xs font-bold">
              <CalendarDays className="w-3.5 h-3.5 text-blue-600" />
              <span>YEDPA ŞUBESİ • SALI - CUMA SEVKİYAT SİSTEMİ</span>
            </span>
            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${todayDayInfo.badgeColor}`}>
              <Clock className="w-3 h-3" />
              <span>Bugün: {todayDayInfo.name}</span>
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 flex items-center gap-3">
            Yedpa Şube <span className="text-blue-700">Salı & Cuma</span> Yönetimi
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Salı ve Cuma günlerine özel gelen ürün sevkiyatları, anlık şube stok listesi, barkodla hızlı ürün girişi ve tüm profillerle 0 gecikmeli tam entegrasyon.
          </p>
        </div>

        {/* Buton Grubu */}
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            type="button"
            variant="outline"
            onClick={() => setShowScanner(!showScanner)}
            className={`gap-2 text-xs font-bold h-10 px-3.5 rounded-xl transition-all ${
              showScanner ? "bg-rose-50 text-rose-700 border-rose-200" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50 shadow-sm"
            }`}
          >
            <Camera className="w-4 h-4 text-blue-600" />
            <span>{showScanner ? "Kamerayı Kapat" : "Kamera / Barkod"}</span>
          </Button>

          <Button
            type="button"
            onClick={() => {
              const defaultDay = getAutoDetectedShipmentDay();
              setArrivalForm((prev) => ({
                ...prev,
                dayType: defaultDay,
                receiver: currentUserName,
                date: new Date().toISOString().slice(0, 10),
              }));
              setIsArrivalModalOpen(true);
            }}
            className="gap-2 text-xs font-bold h-10 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white shadow-md shadow-blue-700/20"
          >
            <Truck className="w-4 h-4" />
            <span>Gelen Ürün Girişi (Salı/Cuma)</span>
          </Button>

          <Button
            type="button"
            onClick={() => {
              setNewPartForm((prev) => ({
                ...prev,
                shipmentDay: getAutoDetectedShipmentDay(),
              }));
              setIsAddPartModalOpen(true);
            }}
            variant="outline"
            className="gap-2 text-xs font-bold h-10 px-3.5 rounded-xl bg-white border-slate-200 hover:bg-slate-50 text-slate-800 shadow-sm"
          >
            <PlusCircle className="w-4 h-4 text-emerald-600" />
            <span>Yeni Parça Tanımla</span>
          </Button>

          <Button
            type="button"
            onClick={handleExportExcel}
            variant="outline"
            className="gap-2 text-xs font-bold h-10 px-3 bg-white border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl shadow-sm"
            title="Excel (.xlsx) Olarak İndir"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>Excel</span>
          </Button>

          <Button
            type="button"
            onClick={handlePrintPDF}
            variant="outline"
            className="gap-2 text-xs font-bold h-10 px-3 bg-white border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl shadow-sm"
            title="PDF A4 Yazdır"
          >
            <Printer className="w-4 h-4 text-purple-600" />
            <span>Yazdır / PDF</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() => loadData(true)}
            disabled={isLoading}
            className="h-10 px-3 bg-white border-slate-200 hover:bg-slate-50 rounded-xl shadow-sm"
            title="Verileri Yenile"
          >
            <RefreshCcw className={`w-4 h-4 text-slate-600 ${isLoading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {/* KAMERA BARKOD OKUYUCU PANELİ */}
      {showScanner && (
        <div className="p-4 rounded-3xl liquid-glass-card border border-blue-200 space-y-3 bg-blue-50/20 animate-in fade-in-50">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Camera className="w-4 h-4 text-blue-700" />
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                Canlı Kamera Barkod / QR Okuyucu
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowScanner(false)}
              className="p-1.5 rounded-lg hover:bg-slate-200/50 text-slate-500"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="max-w-md mx-auto">
            <BarcodeScanner onScan={handleBarcodeScanned} />
          </div>
        </div>
      )}

      {/* SADE VE ODAKLI İSTATİSTİK KARTLARI (YALNIZCA SALI - CUMA ŞUBESİ) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Ana Salı-Cuma Stoğu */}
        <div className="p-5 rounded-3xl liquid-glass-card border-l-4 border-emerald-600 space-y-1 shadow-sm bg-gradient-to-br from-emerald-50/40 to-white">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">Salı - Cuma Şube Stoğu</span>
            <span className="p-2 rounded-xl bg-emerald-100/80 text-emerald-800">
              <Truck className="w-5 h-5" />
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl sm:text-4xl font-black text-emerald-700 font-mono">{stats.totalSaliCumaStock}</span>
            <span className="text-xs font-bold text-emerald-800 uppercase">ADET MEVCUT</span>
          </div>
          <p className="text-[11px] text-slate-500 font-medium">Yalnızca bu şubeye gelen ve teslim alınan güncel parça adedi</p>
        </div>

        {/* Toplam Sevkiyat Girişleri */}
        <div className="p-5 rounded-3xl liquid-glass-card border-l-4 border-blue-600 space-y-1 shadow-sm bg-gradient-to-br from-blue-50/40 to-white">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">Gelen Sevkiyatlar</span>
            <span className="p-2 rounded-xl bg-blue-100/80 text-blue-800">
              <CheckCircle2 className="w-5 h-5" />
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl sm:text-4xl font-black text-blue-700 font-mono">+{stats.tuesdayShipmentCount + stats.fridayShipmentCount}</span>
            <span className="text-xs font-bold text-blue-800 uppercase">ADET GİRİŞ</span>
          </div>
          <p className="text-[11px] text-slate-500 font-medium">Salı: {stats.tuesdayShipmentCount} Adet | Cuma: {stats.fridayShipmentCount} Adet teslimatı</p>
        </div>

        {/* Salı-Cuma Çeşit Sayısı */}
        <div className="p-5 rounded-3xl liquid-glass-card border-l-4 border-indigo-600 space-y-1 shadow-sm bg-gradient-to-br from-indigo-50/40 to-white">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">Stoklu Parça Çeşidi</span>
            <span className="p-2 rounded-xl bg-indigo-100/80 text-indigo-800">
              <Package className="w-5 h-5" />
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl sm:text-4xl font-black text-indigo-700 font-mono">{stats.activeItems}</span>
            <span className="text-xs font-bold text-indigo-800 uppercase">ÇEŞİT PARÇA</span>
          </div>
          <p className="text-[11px] text-slate-500 font-medium">Şubede fiilen bulunan farklı yedek parça sayısı</p>
        </div>
      </div>

      {/* SEKMELER: STOK LİSTESİ / GELEN ÜRÜNLER GEÇMİŞİ */}
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab("STOCK")}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs font-bold transition-all ${
            activeTab === "STOCK"
              ? "bg-blue-700 text-white shadow-md shadow-blue-700/20"
              : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Şube Stok Listesi ({filteredCatalog.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("SHIPMENTS")}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs font-bold transition-all ${
            activeTab === "SHIPMENTS"
              ? "bg-blue-700 text-white shadow-md shadow-blue-700/20"
              : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
          }`}
        >
          <Truck className="w-4 h-4" />
          <span>Gelen Ürünler & Sevkiyat Geçmişi ({filteredShipments.length})</span>
        </button>
      </div>

      {/* FİLTRE VE ARAMA ÇUBUĞU */}
      <div className="p-4 rounded-3xl liquid-glass-card space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Arama Input */}
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              type="text"
              placeholder="Parça adı, OEM, Barkod veya Marka ile anında ara..."
              value={listSearch}
              onChange={(e) => setListSearch(e.target.value)}
              className="pl-10 h-11 liquid-glass-input text-xs rounded-xl"
            />
            {listSearch && (
              <button
                type="button"
                onClick={() => setListSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Gün Seçici Rozetleri (Salı / Cuma) */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-bold text-slate-400 mr-1">Sevkiyat Günü:</span>
            {[
              { id: "ALL", label: "Tüm Günler" },
              { id: "SALI", label: `Salı Sevkiyatı ${new Date().getDay() === 2 ? "• (Bugün)" : ""}` },
              { id: "CUMA", label: `Cuma Sevkiyatı ${new Date().getDay() === 5 ? "• (Bugün)" : ""}` },
            ].map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setDayFilter(d.id as any)}
                className={`px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                  dayFilter === d.id
                    ? "bg-slate-900 text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        {/* Depo ve Stok Durumu Filtreleri (Yalnızca Stok Sekmesinde) */}
        {activeTab === "STOCK" && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
            {/* Depo / Lokasyon Filtresi (Sadece Salı-Cuma Odaklı) */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-bold text-slate-500 mr-1">Aktif Şube:</span>
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-700 text-white shadow-sm">
                <span>🚚 Salı - Cuma Şube Stoğu</span>
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              </div>

              {/* Diğer Şube Stoklarını Göster / Gizle Butonu */}
              <button
                type="button"
                onClick={() => setShowOtherBranches(!showOtherBranches)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                  showOtherBranches
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-slate-50 text-slate-500 hover:text-slate-800 hover:bg-slate-100 border-slate-200"
                }`}
              >
                {showOtherBranches ? "✕ Diğer Şubeleri Gizle" : "+ Diğer Şube Stoklarını Göster"}
              </button>

              {showOtherBranches && (
                <div className="flex items-center gap-1 animate-in fade-in-50">
                  {[
                    { id: "YEDPA", label: "🏪 Yedpa Ana Şube" },
                    { id: "HKN", label: "🏢 Merkez (HKN)" },
                    { id: "ALL", label: "🌐 Tüm Depolar" },
                  ].map((loc) => (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => setLocationFilter(loc.id as any)}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                        locationFilter === loc.id
                          ? "bg-blue-600 text-white shadow-sm"
                          : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
                      }`}
                    >
                      {loc.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Stok Durum Butonları */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-bold text-slate-400 mr-1">Durum:</span>
              {[
                { id: "ALL", label: "Tümü" },
                { id: "IN_STOCK", label: "Stokta Var (>0)" },
                { id: "CRITICAL", label: "Kritik (1-2)" },
                { id: "OUT_OF_STOCK", label: "Tükenen (0)" },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setListFilter(st.id as any)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                    listFilter === st.id
                      ? "bg-blue-600 text-white"
                      : "bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* TAB 1: STOK LİSTESİ TABLOSU */}
      {activeTab === "STOCK" && (
        <div className="rounded-3xl liquid-glass-card overflow-hidden shadow-sm border border-slate-200">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Parça Bilgisi & Marka</th>
                  <th className="px-5 py-3.5">OEM / Barkod</th>
                  <th className="px-5 py-3.5">Kategori</th>
                  <th className="px-5 py-3.5">Salı-Cuma Şube Stoğu</th>
                  <th className="px-5 py-3.5">Satış Fiyatı</th>
                  <th className="px-5 py-3.5">Son Sevkiyat</th>
                  <th className="px-5 py-3.5 text-right">Salı-Cuma Stok İşlemleri</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCatalog.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-14 text-center text-slate-400 text-xs">
                      Aranan kriterlere ve seçilen depoya uygun ürün bulunamadı.
                    </td>
                  </tr>
                ) : (
                  filteredCatalog.map((part) => {
                    const locStocks = getLocStocks(part);
                    const isSelected = activePart?.id === part.id;
                    const lastShip = getPartLastShipment(part.id);

                    return (
                      <tr
                        key={part.id}
                        ref={isSelected ? activePartRowRef : null}
                        className={`hover:bg-blue-50/50 transition-colors ${
                          isSelected ? "bg-blue-50/90 font-medium" : "bg-white/40"
                        }`}
                      >
                        {/* Parça Adı & Marka */}
                        <td className="px-5 py-3.5">
                          <span className="font-extrabold text-slate-900 block">{part.name}</span>
                          <span className="text-xs text-slate-500">{part.brand || "Muhtelif"}</span>
                        </td>

                        {/* OEM & Barkod */}
                        <td className="px-5 py-3.5 font-mono text-xs">
                          <span className="px-2 py-1 rounded bg-slate-100 font-bold border border-slate-200 text-slate-800">
                            {part.oem_number}
                          </span>
                          {part.sku && (
                            <span className="block text-[10px] text-slate-400 mt-1">{part.sku}</span>
                          )}
                        </td>

                        {/* Kategori */}
                        <td className="px-5 py-3.5 text-xs text-slate-600">
                          {part.category || "Genel / Diğer"}
                        </td>

                        {/* Yalnızca Salı-Cuma Şube Stoğu (Diğer Şubeler Gizli, Sade Görünüm) */}
                        <td className="px-5 py-3.5 font-mono">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span
                                className={`text-base font-black ${
                                  locStocks.sali_cuma > 2
                                    ? "text-emerald-700"
                                    : locStocks.sali_cuma > 0
                                    ? "text-amber-600"
                                    : "text-rose-600"
                                }`}
                              >
                                {locStocks.sali_cuma} {part.unit || "ADET"}
                              </span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-200">
                                Salı-Cuma
                              </span>
                            </div>

                            {/* Sadece kullanıcı özellikle talep ederse diğer şubeler görünür */}
                            {showOtherBranches && (
                              <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-bold pt-1 border-t border-slate-100">
                                <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                                  Merkez: {locStocks.hkn}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
                                  Yedpa Ana: {locStocks.yedpa}
                                </span>
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Satış Fiyatı */}
                        <td className="px-5 py-3.5 font-mono font-bold text-slate-900 text-xs">
                          {(part.sale_price || part.sale_price_try || 0).toLocaleString("tr-TR")} ₺
                        </td>

                        {/* Son Sevkiyat Kaydı */}
                        <td className="px-5 py-3.5 text-xs text-slate-600">
                          {lastShip ? (
                            <div>
                              <span
                                className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                                  lastShip.dayType === "SALI"
                                    ? "bg-blue-100 text-blue-800"
                                    : "bg-emerald-100 text-emerald-800"
                                }`}
                              >
                                {lastShip.dayType} (+{lastShip.quantity})
                              </span>
                              <span className="block text-[10px] text-slate-400 mt-0.5">{lastShip.date}</span>
                            </div>
                          ) : (
                            <span className="text-slate-400 text-[11px]">-</span>
                          )}
                        </td>

                        {/* Hızlı Eylemler */}
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                            {/* 1 Düş */}
                            <button
                              type="button"
                              onClick={() => {
                                setActivePart(part);
                                handleStockDelta(part, -1);
                              }}
                              className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 flex items-center justify-center font-bold text-xs shadow-sm"
                              title="Stoktan 1 Düşür"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>

                            {/* 1 Ekle */}
                            <button
                              type="button"
                              onClick={() => {
                                setActivePart(part);
                                handleStockDelta(part, 1);
                              }}
                              className="w-8 h-8 rounded-lg bg-blue-600 text-white hover:bg-blue-700 flex items-center justify-center font-bold text-xs shadow-sm"
                              title="Stoğa 1 Ekle"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>

                            {/* Gelen Ürün Girişi Yap */}
                            <Button
                              size="sm"
                              type="button"
                              onClick={() => {
                                setActivePart(part);
                                const defaultDay = getAutoDetectedShipmentDay();
                                setArrivalForm({
                                  partId: part.id,
                                  quantity: 5,
                                  dayType: defaultDay,
                                  date: new Date().toISOString().slice(0, 10),
                                  documentNo: "",
                                  notes: "",
                                  receiver: currentUserName,
                                });
                                setIsArrivalModalOpen(true);
                              }}
                              className="h-8 px-2.5 text-xs font-bold rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 gap-1"
                              title="Bu parça için sevkiyat girişi yap"
                            >
                              <Truck className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Gelen Girişi</span>
                            </Button>

                            {/* Stoğu Sıfırla */}
                            <button
                              type="button"
                              onClick={() => handleZeroStock(part)}
                              className="w-8 h-8 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-amber-50 flex items-center justify-center"
                              title="Stoğu 0 Yap"
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />
                            </button>

                            {/* Parçayı Kalıcı Sil */}
                            <button
                              type="button"
                              onClick={() => handleDeletePart(part)}
                              className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center"
                              title="Parçayı Kalıcı Sil"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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
      )}

      {/* TAB 2: GELEN ÜRÜNLER & SEVKİYAT GEÇMİŞİ */}
      {activeTab === "SHIPMENTS" && (
        <div className="rounded-3xl liquid-glass-card overflow-hidden shadow-sm border border-slate-200">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Tarih & Saat</th>
                  <th className="px-5 py-3.5">Sevkiyat Günü</th>
                  <th className="px-5 py-3.5">Gelen Parça Bilgisi</th>
                  <th className="px-5 py-3.5">OEM / Barkod</th>
                  <th className="px-5 py-3.5">Gelen Miktar</th>
                  <th className="px-5 py-3.5">Teslim Alan Personel</th>
                  <th className="px-5 py-3.5">İrsaliye / Fiş No & Not</th>
                  <th className="px-5 py-3.5 text-right">Eylem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredShipments.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-14 text-center text-slate-400 text-xs">
                      Kayıtlı gelen ürün veya sevkiyat hareketi bulunamadı.
                    </td>
                  </tr>
                ) : (
                  filteredShipments.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-700">
                        <span className="font-bold">{s.date}</span>
                        <span className="block text-[10px] text-slate-400">{s.time}</span>
                      </td>

                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black ${
                            s.dayType === "SALI"
                              ? "bg-blue-100 text-blue-800 border border-blue-200"
                              : "bg-emerald-100 text-emerald-800 border border-emerald-200"
                          }`}
                        >
                          <CalendarDays className="w-3 h-3" />
                          <span>{s.dayType === "SALI" ? "Salı Sevkiyatı" : "Cuma Sevkiyatı"}</span>
                        </span>
                      </td>

                      <td className="px-5 py-3.5">
                        <span className="font-extrabold text-slate-900 block">{s.partName}</span>
                        <span className="text-xs text-slate-500">{s.partBrand}</span>
                      </td>

                      <td className="px-5 py-3.5 font-mono text-xs text-slate-800">
                        <span className="px-2 py-0.5 rounded bg-slate-100 font-bold border border-slate-200">
                          {s.partOem}
                        </span>
                      </td>

                      <td className="px-5 py-3.5 font-mono font-black text-blue-700 text-sm">
                        +{s.quantity} Adet
                      </td>

                      <td className="px-5 py-3.5 text-xs text-slate-700">
                        <div className="flex items-center gap-1.5 font-medium">
                          <User className="w-3.5 h-3.5 text-slate-400" />
                          <span>{s.receiver}</span>
                        </div>
                      </td>

                      <td className="px-5 py-3.5 text-xs text-slate-600 max-w-xs">
                        {s.documentNo && (
                          <span className="font-mono font-bold text-slate-800 block text-[11px]">
                            İrs: {s.documentNo}
                          </span>
                        )}
                        <span>{s.notes || "-"}</span>
                      </td>

                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Bu sevkiyat kaydını listeden silmek istediğinize emin misiniz?`)) {
                              const updated = shipments.filter((item) => item.id !== s.id);
                              setShipments(updated);
                              localStorage.setItem(YEDPA_DAYS_SHIPMENTS_KEY, JSON.stringify(updated));
                              showToast("Sevkiyat kaydı silindi.");
                            }
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          title="Sevkiyat Kaydını Sil"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* GELEN ÜRÜN GİRİŞİ MODALI */}
      {isArrivalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl liquid-glass-modal p-6 sm:p-8 space-y-5 bg-white shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[11px] font-bold mb-1">
                  <Truck className="w-3 h-3 text-blue-600" />
                  <span>SEVKİYAT MAL KABULÜ</span>
                </div>
                <h3 className="text-lg font-black text-slate-900">Gelen Ürün Girişi (Salı / Cuma)</h3>
                <p className="text-xs text-slate-500">Yedpa şubesine gelen sevkiyatı kaydedin, stok otomatik artsın</p>
              </div>
              <button
                type="button"
                onClick={() => setIsArrivalModalOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveArrival} className="space-y-4">
              {/* Parça Seçimi */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Gelen Parça *</label>
                <select
                  required
                  value={arrivalForm.partId}
                  onChange={(e) => setArrivalForm({ ...arrivalForm, partId: e.target.value })}
                  className="w-full h-11 px-3 rounded-xl border border-slate-300 text-xs bg-white text-slate-900 font-medium focus:ring-2 focus:ring-blue-600 focus:outline-none"
                >
                  <option value="">Parça Seçiniz...</option>
                  {catalog.map((p) => {
                    const locs = getLocStocks(p);
                    return (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.oem_number}) - Salı-Cuma: {locs.sali_cuma} | Yedpa: {locs.yedpa} | HKN: {locs.hkn}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Gün ve Miktar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700">Sevkiyat Günü *</label>
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200/80 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      Otomatik: {arrivalForm.dayType === "CUMA" ? "Cuma" : "Salı"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setArrivalForm({ ...arrivalForm, dayType: "SALI" })}
                      className={`h-11 rounded-xl text-xs font-bold border transition-all ${
                        arrivalForm.dayType === "SALI"
                          ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      Salı {new Date().getDay() === 2 && "• (Bugün)"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setArrivalForm({ ...arrivalForm, dayType: "CUMA" })}
                      className={`h-11 rounded-xl text-xs font-bold border transition-all ${
                        arrivalForm.dayType === "CUMA"
                          ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      Cuma {new Date().getDay() === 5 && "• (Bugün)"}
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Gelen Adet *</label>
                  <Input
                    type="number"
                    min="1"
                    required
                    value={arrivalForm.quantity}
                    onChange={(e) =>
                      setArrivalForm({
                        ...arrivalForm,
                        quantity: e.target.value === "" ? "" : Math.max(1, Number(e.target.value)),
                      })
                    }
                    className="h-11 liquid-glass-input text-sm font-mono font-bold text-blue-700 rounded-xl"
                  />
                </div>
              </div>

              {/* Tarih ve İrsaliye No */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Sevkiyat Tarihi *</label>
                  <Input
                    type="date"
                    required
                    value={arrivalForm.date}
                    onChange={(e) => setArrivalForm({ ...arrivalForm, date: e.target.value })}
                    className="h-11 liquid-glass-input text-xs font-mono rounded-xl"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">İrsaliye / Fiş No</label>
                  <Input
                    placeholder="Örn: IRS-2026-881"
                    value={arrivalForm.documentNo}
                    onChange={(e) => setArrivalForm({ ...arrivalForm, documentNo: e.target.value })}
                    className="h-11 liquid-glass-input text-xs font-mono rounded-xl"
                  />
                </div>
              </div>

              {/* Teslim Alan ve Not */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Teslim Alan Personel</label>
                <Input
                  placeholder="Personel Adı"
                  value={arrivalForm.receiver}
                  onChange={(e) => setArrivalForm({ ...arrivalForm, receiver: e.target.value })}
                  className="h-11 liquid-glass-input text-xs rounded-xl"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Açıklama / Sevkiyat Notu</label>
                <Input
                  placeholder="Opsiyonel sevkiyat detayı..."
                  value={arrivalForm.notes}
                  onChange={(e) => setArrivalForm({ ...arrivalForm, notes: e.target.value })}
                  className="h-11 liquid-glass-input text-xs rounded-xl"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsArrivalModalOpen(false)}
                  className="h-11 px-4 text-xs font-bold rounded-xl"
                >
                  Vazgeç
                </Button>
                <Button
                  type="submit"
                  className="h-11 px-5 text-xs font-black bg-blue-700 hover:bg-blue-800 text-white rounded-xl shadow-md shadow-blue-700/20"
                >
                  <Check className="w-4 h-4 mr-1.5" />
                  <span>Stoğa Ekle & Kaydet</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* YENİ ÜRÜN TANIMLAMA MODALI */}
      {isAddPartModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl liquid-glass-modal p-6 sm:p-8 space-y-5 bg-white shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-lg font-black text-slate-900">Yedpa İçin Yeni Parça Tanımla</h3>
                <p className="text-xs text-slate-500">Parçayı sisteme kaydedip şube stoğuna dahil edin</p>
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
                  placeholder="Örn: Ön Fren Diski veya Yağ Filtresi"
                  value={newPartForm.name}
                  onChange={(e) => setNewPartForm({ ...newPartForm, name: e.target.value })}
                  className="h-11 liquid-glass-input text-xs rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">OEM / Barkod No *</label>
                  <Input
                    required
                    placeholder="Örn: 04E115561H"
                    value={newPartForm.oem_number}
                    onChange={(e) => setNewPartForm({ ...newPartForm, oem_number: e.target.value })}
                    className="h-11 liquid-glass-input text-xs font-mono uppercase rounded-xl"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Marka</label>
                  <Input
                    placeholder="Örn: Bosch, Mann, Ferodo"
                    value={newPartForm.brand}
                    onChange={(e) => setNewPartForm({ ...newPartForm, brand: e.target.value })}
                    className="h-11 liquid-glass-input text-xs rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Satış Fiyatı (₺)</label>
                  <Input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={newPartForm.salePrice}
                    onChange={(e) =>
                      setNewPartForm({
                        ...newPartForm,
                        salePrice: e.target.value === "" ? "" : Number(e.target.value),
                      })
                    }
                    className="h-11 liquid-glass-input text-xs font-mono rounded-xl"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Başlangıç Şube Stoğu</label>
                  <Input
                    type="number"
                    min="0"
                    value={newPartForm.initialQty}
                    onChange={(e) =>
                      setNewPartForm({
                        ...newPartForm,
                        initialQty: e.target.value === "" ? "" : Number(e.target.value),
                      })
                    }
                    className="h-11 liquid-glass-input text-xs font-mono rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Kategori</label>
                  <Input
                    placeholder="Fren, Filtre, Motor vb."
                    value={newPartForm.category}
                    onChange={(e) => setNewPartForm({ ...newPartForm, category: e.target.value })}
                    className="h-11 liquid-glass-input text-xs rounded-xl"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700">Sevkiyat Günü</label>
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200/80 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      Otomatik Algılandı: {newPartForm.shipmentDay === "CUMA" ? "Cuma" : "Salı"}
                    </span>
                  </div>
                  <select
                    value={newPartForm.shipmentDay}
                    onChange={(e) => setNewPartForm({ ...newPartForm, shipmentDay: e.target.value as any })}
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 text-xs bg-white text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                  >
                    <option value="SALI">
                      Salı Sevkiyatı {new Date().getDay() === 2 ? "• (Bugün Salı)" : ""}
                    </option>
                    <option value="CUMA">
                      Cuma Sevkiyatı {new Date().getDay() === 5 ? "• (Bugün Cuma)" : ""}
                    </option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsAddPartModalOpen(false)}
                  className="h-11 px-4 text-xs font-bold rounded-xl"
                >
                  Vazgeç
                </Button>
                <Button
                  type="submit"
                  className="h-11 px-5 text-xs font-black bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-md shadow-emerald-600/20"
                >
                  <PlusCircle className="w-4 h-4 mr-1.5" />
                  <span>Kaydet ve Stoğa Ekle</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
