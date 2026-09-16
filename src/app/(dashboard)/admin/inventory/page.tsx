"use client";

import React, { useState, useMemo, useEffect } from "react";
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
import { getPartsWithInventory, createPartInDb, createCounterTransaction } from "@/lib/supabase/db-service";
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
  Filter,
  Eye,
  PlusCircle,
  MinusCircle,
  Layers,
  Sparkles
} from "lucide-react";

export default function AdminInventoryPage() {
  const [data, setData] = useState<PartWithInventory[]>(MOCK_PARTS);
  const [globalFilter, setGlobalFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [onlyCritical, setOnlyCritical] = useState(false);

  // Canlı Supabase Verilerini Yükle
  useEffect(() => {
    async function fetchLiveInventory() {
      const liveParts = await getPartsWithInventory();
      if (liveParts && liveParts.length > 0) {
        setData(liveParts);
      }
    }
    fetchLiveInventory();
  }, []);

  // Modallar
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedPart, setSelectedPart] = useState<PartWithInventory | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Yeni Parça Ekleme Form State'i
  const [newPart, setNewPart] = useState({
    name: "",
    brand: "",
    oem_number: "",
    hkn_sku: "",
    category: "Fren Sistemi",
    shelf: "",
    quantity: 10,
    critical_threshold: 3,
    sale_price: 750,
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // 1. Excel / CSV Gerçek İndirme Fonksiyonu (UTF-8 BOM ile Türkçe karakter destekli)
  const handleExportExcel = () => {
    const headers = ["HKN SKU", "Parca Adi", "Marka", "OEM Numarasi", "Kategori", "Raf Konumu", "Mevcut Stok", "Kritik Esik", "Satis Fiyati (TL)"];
    
    const rows = filteredData.map((item) => [
      item.hkn_sku,
      `"${item.name.replace(/"/g, '""')}"`,
      item.brand,
      item.oem_number,
      item.category,
      item.locations[0]?.location_code ?? "GENEL",
      item.available_stock,
      item.critical_stock_threshold,
      item.sale_price,
    ]);

    const csvContent = "\uFEFF" + [headers.join(";"), ...rows.map((r) => r.join(";"))].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `HKN_Otomotiv_Envanter_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast("Envanter listesi Excel (CSV) olarak başarıyla indirildi.");
  };

  // 2. Yeni Parça Ekleme İşlemi
  const handleAddPartSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPart.name || !newPart.oem_number) return;

    const sku = newPart.hkn_sku.trim() || `HKN-${Math.floor(1000 + Math.random() * 9000)}`;

    const created: PartWithInventory = {
      id: `p-${Date.now()}`,
      hkn_sku: sku,
      name: newPart.name,
      description: "Yeni eklenen stok kartı.",
      brand: newPart.brand || "Orijinal / Muadil",
      oem_number: newPart.oem_number.toUpperCase().trim(),
      superseded_by_id: null,
      category: newPart.category,
      condition: "NEW_AFTERMARKET",
      unit: "ADET",
      cost_price: Math.round(newPart.sale_price * 0.65),
      sale_price: Number(newPart.sale_price),
      critical_stock_threshold: Number(newPart.critical_threshold),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      total_stock: Number(newPart.quantity),
      available_stock: Number(newPart.quantity),
      quarantine_stock: 0,
      barcodes: [newPart.oem_number.toUpperCase().trim()],
      locations: [
        {
          location_id: `loc-${Date.now()}`,
          location_code: (newPart.shelf.trim() || "GENEL").toUpperCase(),
          quantity: Number(newPart.quantity),
          status: "AVAILABLE",
        },
      ],
      compatibility: [
        { make: "Genel", model: "Uyumlu Araçlar", years: "2015+", engine_code: "Tüm Motorlar" },
      ],
    };

    const targetShelf = (newPart.shelf.trim() || "GENEL").toUpperCase();

    // Supabase'e kaydet
    createPartInDb({
      hkn_sku: sku,
      oem_number: newPart.oem_number.toUpperCase().trim(),
      name: newPart.name,
      brand: newPart.brand || "Orijinal / Muadil",
      category: newPart.category,
      shelf_code: targetShelf,
      initial_quantity: Number(newPart.quantity),
      critical_threshold: Number(newPart.critical_threshold),
      sale_price: Number(newPart.sale_price),
    });

    setData((prev) => [created, ...prev]);
    setIsAddModalOpen(false);
    setNewPart({
      name: "",
      brand: "",
      oem_number: "",
      hkn_sku: "",
      category: "Fren Sistemi",
      shelf: "",
      quantity: 10,
      critical_threshold: 3,
      sale_price: 750,
    });
    showToast(`"${created.name}" envantere başarıyla eklendi (Raf: ${targetShelf}).`);
  };

  // 3. Hızlı Stok Güncelleme (+ / -)
  const handleStockUpdate = (partId: string, delta: number) => {
    const part = data.find((p) => p.id === partId);
    if (!part) return;

    createCounterTransaction({
      part_id: part.id,
      type: delta > 0 ? "GIRIS" : "SATIS",
      payment_method: "NAKIT_KART",
      quantity: Math.abs(delta),
      unit_price: part.sale_price,
      total_price: 0, // Düzeltme olduğu için finansal etkisini 0 gösterelim veya maliyet yazalım
      shelf_code: part.locations[0]?.location_code ?? "GENEL",
      notes: "Hızlı Stok Düzeltme (Admin)",
    });

    setData((prev) =>
      prev.map((item) => {
        if (item.id === partId) {
          const newStock = Math.max(0, item.available_stock + delta);
          const updated = {
            ...item,
            available_stock: newStock,
            total_stock: Math.max(0, item.total_stock + delta),
          };
          if (selectedPart?.id === partId) {
            setSelectedPart(updated);
          }
          return updated;
        }
        return item;
      })
    );
  };

  // Filtreleme Mantığı
  const filteredData = useMemo(() => {
    return data.filter((item) => {
      const matchCategory = categoryFilter === "ALL" || item.category === categoryFilter;
      const matchCritical = onlyCritical ? item.available_stock <= item.critical_stock_threshold : true;
      return matchCategory && matchCritical;
    });
  }, [data, categoryFilter, onlyCritical]);

  const categories = ["ALL", "Fren Sistemi", "Filtre Grubu", "Motor Parçaları", "Süspansiyon"];

  const columns = useMemo<ColumnDef<PartWithInventory>[]>(
    () => [
      {
        accessorKey: "hkn_sku",
        header: "HKN SKU",
        cell: (info) => (
          <span className="font-mono font-bold text-xs text-slate-900 px-2 py-1 rounded-md bg-white/80 border border-slate-200 shadow-sm">
            {info.getValue() as string}
          </span>
        ),
      },
      {
        accessorKey: "name",
        header: "Parça Adı & Kategori",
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
        header: "Raf Konumu",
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
          const critical = row.original.critical_stock_threshold;
          const isCritical = stock <= critical;
          const isOut = stock === 0;

          return (
            <div className="flex items-center gap-2">
              <span className="font-mono font-extrabold text-sm text-slate-900">
                {stock} <span className="text-xs text-slate-500 font-normal">{row.original.unit}</span>
              </span>
              {isOut ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                  Tükendi
                </span>
              ) : isCritical ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                  <AlertTriangle className="w-3 h-3 text-amber-600" /> Kritik ({critical})
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  Yeterli
                </span>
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
    state: {
      globalFilter,
    },
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Toast Bildirim */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-slate-900 text-white shadow-2xl animate-in slide-in-from-bottom-5">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Üst Başlık ve Aktif Butonlar */}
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
            Milisaniyelik raf takibi, dinamik stok ayarlamaları ve dışa aktarma.
          </p>
        </div>

        {/* AKTİF DÜĞMELER */}
        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={handleExportExcel}
            className="gap-2 text-xs font-semibold h-11 px-4 rounded-xl bg-white/80 hover:bg-white border-slate-200/80 text-slate-700 shadow-sm transition-all active:scale-[0.98]"
          >
            <Download className="w-4 h-4 text-slate-500" />
            <span>Excel İndir</span>
          </Button>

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

      {/* Arama ve Kategori Filtre Çubuğu (Liquid Glass) */}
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

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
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
              <span>Kritik Seviyeler ({data.filter((d) => d.available_stock <= d.critical_stock_threshold).length})</span>
            </button>

            <span className="text-xs text-slate-500 font-medium">
              Toplam <strong className="text-slate-900 font-bold">{filteredData.length}</strong> parça
            </span>
          </div>
        </div>

        {/* Kategori Hapları */}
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

      {/* Tablo Kartı (Liquid Glass) */}
      <div className="rounded-2xl liquid-glass-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/70 border-b border-slate-200/60 text-xs font-bold text-slate-600">
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => (
                    <th key={header.id} className="px-5 py-3.5">
                      {header.isPlaceholder
                        ? null
                        : flexRender(header.column.columnDef.header, header.getContext())}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-slate-100">
              {table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  className="hover:bg-white/90 transition-colors"
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-5 py-3.5">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sayfalama Kontrolleri (Aktif) */}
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

      {/* YENİ PARÇA EKLEME MODALI (Liquid Glass Modal) */}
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
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddPartSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Parça Adı *</label>
                  <Input
                    required
                    placeholder="Örn: Arka Fren Diski"
                    value={newPart.name}
                    onChange={(e) => setNewPart({ ...newPart, name: e.target.value })}
                    className="h-10 liquid-glass-input text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">OEM Numarası *</label>
                  <Input
                    required
                    placeholder="Örn: 1K0615601AA"
                    value={newPart.oem_number}
                    onChange={(e) => setNewPart({ ...newPart, oem_number: e.target.value })}
                    className="h-10 liquid-glass-input text-xs font-mono uppercase"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Marka</label>
                  <Input
                    placeholder="Örn: Brembo, Bosch"
                    value={newPart.brand}
                    onChange={(e) => setNewPart({ ...newPart, brand: e.target.value })}
                    className="h-10 liquid-glass-input text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Kategori</label>
                  <select
                    value={newPart.category}
                    onChange={(e) => setNewPart({ ...newPart, category: e.target.value })}
                    className="w-full h-10 rounded-xl liquid-glass-input px-3 text-xs text-slate-800 outline-none"
                  >
                    <option value="Fren Sistemi">Fren Sistemi</option>
                    <option value="Filtre Grubu">Filtre Grubu</option>
                    <option value="Motor Parçaları">Motor Parçaları</option>
                    <option value="Süspansiyon">Süspansiyon</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Hedef Raf Konumu (Opsiyonel)</label>
                  <Input
                    placeholder="Örn: D1-A-04-02 (Opsiyonel)"
                    value={newPart.shelf}
                    onChange={(e) => setNewPart({ ...newPart, shelf: e.target.value })}
                    className="h-10 liquid-glass-input text-xs font-mono uppercase"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Özel SKU (Opsiyonel)</label>
                  <Input
                    placeholder="Boş bırakılırsa oto üretilir"
                    value={newPart.hkn_sku}
                    onChange={(e) => setNewPart({ ...newPart, hkn_sku: e.target.value })}
                    className="h-10 liquid-glass-input text-xs font-mono uppercase"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Başlangıç Stoğu</label>
                  <Input
                    type="number"
                    min="0"
                    value={newPart.quantity}
                    onChange={(e) => setNewPart({ ...newPart, quantity: Number(e.target.value) })}
                    className="h-10 liquid-glass-input text-xs font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Kritik Eşik</label>
                  <Input
                    type="number"
                    min="1"
                    value={newPart.critical_threshold}
                    onChange={(e) => setNewPart({ ...newPart, critical_threshold: Number(e.target.value) })}
                    className="h-10 liquid-glass-input text-xs font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Satış Fiyatı (TL) *</label>
                <Input
                  type="number"
                  min="0"
                  value={newPart.sale_price}
                  onChange={(e) => setNewPart({ ...newPart, sale_price: Number(e.target.value) })}
                  className="h-10 liquid-glass-input text-xs font-mono"
                  required
                />
              </div>

              <div className="flex gap-2 pt-3 border-t border-slate-200">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsAddModalOpen(false)}
                  className="w-1/2 h-11 rounded-xl bg-white border-slate-200"
                >
                  Vazgeç
                </Button>
                <Button
                  type="submit"
                  className="w-1/2 h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold"
                >
                  Parçayı Kaydet
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PARÇA DETAY VE HIZLI STOK AYARLAMA MODALI */}
      {selectedPart && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-lg rounded-3xl liquid-glass-modal p-6 sm:p-8 space-y-6">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <span className="px-2.5 py-0.5 rounded bg-slate-100 text-slate-800 font-mono text-xs font-bold">
                  {selectedPart.hkn_sku}
                </span>
                <h3 className="text-lg font-bold text-slate-900 mt-1.5">{selectedPart.name}</h3>
                <p className="text-xs text-slate-500 font-mono mt-0.5">OEM: {selectedPart.oem_number}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPart(null)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Raf ve Stok Kartı */}
            <div className="grid grid-cols-2 gap-3 p-4 rounded-2xl bg-white/80 border border-slate-200 shadow-sm">
              <div>
                <span className="text-[11px] text-slate-400 block uppercase font-bold">Hedef Raf</span>
                <span className="text-base font-extrabold font-mono text-slate-900">
                  {selectedPart.locations[0]?.location_code ?? "D1-GENEL"}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[11px] text-slate-400 block uppercase font-bold">Satış Fiyatı</span>
                <span className="text-base font-extrabold font-mono text-slate-900">
                  {selectedPart.sale_price.toLocaleString("tr-TR")} ₺
                </span>
              </div>
            </div>

            {/* Hızlı Stok Artır / Azalt Butonları (Aktif) */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 block">
                Canlı Stok Adedi Ayarla
              </label>
              <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-100/80 border border-slate-200">
                <button
                  type="button"
                  onClick={() => handleStockUpdate(selectedPart.id, -1)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-rose-600 hover:bg-rose-50 border border-slate-200 font-bold text-xs shadow-sm active:scale-95 transition-all"
                >
                  <MinusCircle className="w-4 h-4" />
                  <span>1 Eksilt</span>
                </button>

                <div className="text-center font-mono">
                  <span className="text-2xl font-black text-slate-900">
                    {selectedPart.available_stock}
                  </span>
                  <span className="text-xs text-slate-500 ml-1">{selectedPart.unit}</span>
                </div>

                <button
                  type="button"
                  onClick={() => handleStockUpdate(selectedPart.id, 1)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 font-bold text-xs shadow-sm active:scale-95 transition-all"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>1 Ekle</span>
                </button>
              </div>
            </div>

            {/* Araç Uyumluluk Listesi */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-700 block">Uyumlu Araçlar</span>
              <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                {selectedPart.compatibility.map((comp, i) => (
                  <div key={i} className="flex flex-col sm:flex-row sm:items-center justify-between p-2 rounded-xl bg-white border border-slate-200 text-xs gap-1 sm:gap-0">
                    <span className="font-semibold text-slate-900">{comp.make} {comp.model}</span>
                    <span className="font-mono text-slate-500 text-[11px]">{comp.years} ({comp.engine_code ?? "Genel"})</span>
                  </div>
                ))}
              </div>
            </div>

            <Button
              type="button"
              onClick={() => setSelectedPart(null)}
              className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold"
            >
              Tamam
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
