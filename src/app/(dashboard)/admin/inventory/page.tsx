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
} from "lucide-react";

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
  const [onlyCritical, setOnlyCritical] = useState(false);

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

    // Realtime senkronizasyon: başka PC'den stok değişince envanter otomatik güncellenir
    const unsubscribe = subscribeToPartsUpdates((freshParts) => {
      setData(freshParts);
    });

    return unsubscribe;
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

  // ── Gerçek Excel (.xlsx) İndirme ─────────────────────────────────────────
  const handleExportExcel = async () => {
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
          "Mevcut Stok",
          "Karantina Stok",
          "Toplam Stok",
          "Kritik Eşik",
          "Satış Fiyatı (TL)",
          "Maliyet Fiyatı (TL)",
          "Barkodlar",
          "Eklenme Tarihi",
        ],
        // Veri satırları
        ...filteredData.map((item) => [
          item.sku,
          item.name,
          item.brand,
          item.oem_number,
          item.category,
          item.locations[0]?.location_code ?? "GENEL",
          item.available_stock,
          item.quarantine_stock,
          item.total_stock,
          item.critical_stock_threshold,
          item.sale_price_try,
          item.purchase_price_eur,
          (item.barcodes || []).join(", "),
          item.created_at ? new Date(item.created_at).toLocaleDateString("tr-TR") : "-",
        ]),
      ];

      const ws = XLSX.utils.aoa_to_sheet(wsData);

      // Kolon genişlikleri
      ws["!cols"] = [
        { wch: 14 }, { wch: 36 }, { wch: 18 }, { wch: 18 },
        { wch: 18 }, { wch: 12 }, { wch: 12 }, { wch: 14 },
        { wch: 12 }, { wch: 12 }, { wch: 18 }, { wch: 18 },
        { wch: 28 }, { wch: 14 },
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
      showToast(`Envanter listesi "${fileName}" olarak indirildi.${transactions.length > 0 ? " (Hareket Geçmişi sayfası da eklendi)" : ""}`);
    } catch (err) {
      console.error("Excel export error:", err);
      showToast("Excel indirme hatası. Lütfen tekrar deneyin.");
    }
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
      stock_quantity: Number((newPart as any).initial_stock) || Number(newPart.quantity),
      critical_stock_threshold: Number((newPart as any).critical_stock_threshold) || Number(newPart.critical_threshold),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      total_stock: Number(newPart.quantity),
      available_stock: Number((newPart as any).initial_stock) || 0,
      quarantine_stock: 0,
      barcodes: [],
      location_id: null,
      locations: [
        {
          location_id: `loc-${Date.now()}`,
          location_code: (newPart.shelf.trim() || "GENEL").toUpperCase(),
          quantity: Number(newPart.quantity),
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

    setData((prev) => [created, ...prev]);
    setIsAddModalOpen(false);
    setNewPart({ name: "", brand: "", oem_number: "", hkn_sku: "", category: "Fren Sistemi", shelf: "", quantity: 10, critical_threshold: 3, sale_price: 750 });
    showToast(`"${created.name}" envantere başarıyla eklendi (Raf: ${targetShelf}, Stok: ${created.available_stock}).`);
  };

  // ── Hızlı Stok Güncelleme ────────────────────────────────────────────────
  const handleStockUpdate = async (partId: string, delta: number) => {
    const part = data.find((p) => p.id === partId);
    if (!part) return;

    const res = await createCounterTransaction({
      part_id: part.id,
      type: delta > 0 ? "GIRIS" : "SATIS",
      payment_method: "NAKIT_KART",
      quantity: Math.abs(delta),
      unit_price: part.sale_price_try || part.sale_price || 0,
      total_price: 0,
      shelf_code: part.locations[0]?.location_code ?? "GENEL",
      notes: "Hızlı Stok Düzeltme (Admin)",
    });

    const newStock = res.newStock !== undefined ? res.newStock : Math.max(0, part.available_stock + delta);
    setData((prev) =>
      prev.map((item) => {
        if (item.id === partId) {
          const updated = { 
            ...item, 
            available_stock: newStock, 
            total_stock: newStock, 
            stock_quantity: newStock 
          };
          if (selectedPart?.id === partId) setSelectedPart(updated);
          return updated;
        }
        return item;
      })
    );

    // ✅ Supabase'e ve diğer tüm PC/hesaplara yeni stoğu yansıt
    await updatePartStockInDb(partId, newStock);
    showToast(`Stok güncellendi: ${part.name} (Yeni Stok: ${newStock})`);
  };

  // ── Filtreleme ────────────────────────────────────────────────────────────
  const filteredData = useMemo(() => {
    return data.filter((item) => {
      const matchCategory = categoryFilter === "ALL" || item.category === categoryFilter;
      const matchCritical = onlyCritical ? item.available_stock <= (item.critical_stock_threshold || 3) : true;
      return matchCategory && matchCritical;
    });
  }, [data, categoryFilter, onlyCritical]);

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
        id: "location",
        header: "Raf",
        cell: ({ row }) => {
          const loc = row.original.locations[0]?.location_code ?? "D1-GENEL";
          return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/80 text-slate-900 font-mono font-bold text-xs border border-slate-200/80 shadow-sm">
              <MapPin className="w-3.5 h-3.5 text-orange-600" />
              {loc}
            </span>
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
            <span>Mevcut Stok</span>
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
          </button>
        ),
        cell: ({ row }) => {
          const stock = row.original.available_stock;
          const critical = row.original.critical_stock_threshold || 3;
          const isCritical = stock <= critical;
          const isOut = stock === 0;
          return (
            <div className="flex items-center gap-2">
              <span className="font-mono font-extrabold text-sm text-slate-900">
                {stock} <span className="text-xs text-slate-500 font-normal">{row.original.unit}</span>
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
    []
  );

  const table = useReactTable({
    data: filteredData,
    columns,
    state: { globalFilter },
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div className="flex gap-0 max-w-[1600px] mx-auto pb-12 relative">
      {/* ── ANA İÇERİK ────────────────────────────────────────────────────── */}
      <div className={`flex-1 space-y-6 transition-all duration-300 ${showHistory ? "pr-0" : ""}`}>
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
              onClick={handleExportExcel}
              className="gap-2 text-xs font-semibold h-11 px-4 rounded-xl bg-white/80 hover:bg-white border-slate-200/80 text-slate-700 shadow-sm transition-all active:scale-[0.98]"
            >
              <Download className="w-4 h-4 text-emerald-600" />
              <span>Excel İndir (.xlsx)</span>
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
        <aside className="w-80 xl:w-96 flex-shrink-0 ml-6 animate-in slide-in-from-right-5 duration-200">
          <div className="sticky top-24 rounded-2xl liquid-glass-card overflow-hidden flex flex-col" style={{ maxHeight: "calc(100vh - 7rem)" }}>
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
                  onClick={handleExportExcel}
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
          <div className="relative w-full max-w-lg rounded-3xl liquid-glass-modal p-6 sm:p-8 space-y-5">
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
          <div className="relative w-full max-w-lg rounded-3xl liquid-glass-modal p-6 sm:p-8 space-y-6">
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

            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-2xl bg-white/90 border border-slate-200 text-center">
                <span className="text-[10px] text-slate-500 block font-bold uppercase">Mevcut Stok</span>
                <span className="text-2xl font-black font-mono text-emerald-700">{selectedPart.available_stock}</span>
                <span className="text-[10px] text-slate-400"> {selectedPart.unit}</span>
              </div>
              <div className="p-3 rounded-2xl bg-white/90 border border-slate-200 text-center">
                <span className="text-[10px] text-slate-500 block font-bold uppercase">Raf</span>
                <span className="text-base font-extrabold font-mono text-slate-900">{selectedPart.locations[0]?.location_code ?? "GENEL"}</span>
              </div>
              <div className="p-3 rounded-2xl bg-white/90 border border-slate-200 text-center">
                <span className="text-[10px] text-slate-500 block font-bold uppercase">Satış Fiyatı</span>
                <span className="text-base font-extrabold font-mono text-slate-900">{(selectedPart.sale_price || 0).toLocaleString("tr-TR")} ₺</span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 block">Canlı Stok Adedi Ayarla</label>
              <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-100/80 border border-slate-200">
                <button type="button" onClick={() => handleStockUpdate(selectedPart.id, -1)} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-rose-600 hover:bg-rose-50 border border-slate-200 font-bold text-xs shadow-sm active:scale-95 transition-all">
                  <MinusCircle className="w-4 h-4" />
                  <span>1 Eksilt</span>
                </button>
                <div className="text-center font-mono">
                  <span className="text-2xl font-black text-slate-900">{selectedPart.available_stock}</span>
                  <span className="text-xs text-slate-500 ml-1">{selectedPart.unit}</span>
                </div>
                <button type="button" onClick={() => handleStockUpdate(selectedPart.id, 1)} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 font-bold text-xs shadow-sm active:scale-95 transition-all">
                  <PlusCircle className="w-4 h-4" />
                  <span>1 Ekle</span>
                </button>
              </div>
            </div>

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
    </div>
  );
}
