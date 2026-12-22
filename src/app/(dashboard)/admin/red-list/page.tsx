"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import { getPartsWithInventory, getCachedParts, createCounterTransaction } from "@/lib/supabase/db-service";
import { PartWithInventory } from "@/types/inventory";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { exportToExcel, printDocument, shareRedListOrderWhatsApp } from "@/lib/export-utils";
import {
  AlertTriangle,
  Flame,
  Download,
  Printer,
  Share2,
  Copy,
  CheckCircle2,
  MapPin,
  Truck,
  Plus,
  ArrowUpRight,
  Sparkles,
  MessageSquare,
  RefreshCw,
  Search,
  Filter,
  SlidersHorizontal,
} from "lucide-react";

interface RedListItem extends PartWithInventory {
  orderQty: number | "";
}

export default function RedListPage() {
  const [loading, setLoading] = useState(true);
  const [rawParts, setRawParts] = useState<PartWithInventory[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [maxStockFilter, setMaxStockFilter] = useState<number>(3); // Varsayılan: Stok <= 3 olanlar
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Canlı verileri Supabase'den çek
  const fetchLiveRedList = useCallback(async (isManual = false) => {
    setLoading(true);
    try {
      const liveParts = await getPartsWithInventory(true);
      if (liveParts && liveParts.length > 0) {
        setRawParts(liveParts);
      }
      if (isManual) {
        showToast("Kritik stok listesi veritabanından güncellendi.");
      }
    } catch (err) {
      console.error("Red list fetch error:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const cached = getCachedParts();
    if (cached && cached.length > 0) {
      setRawParts(cached);
      setLoading(false);
    }
    fetchLiveRedList();

    // Diğer sekmeler veya satış işlemlerinden gelen güncellemeleri anlık dinle
    const handleSync = () => fetchLiveRedList();
    window.addEventListener("hkn_stock_updated", handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
      window.removeEventListener("hkn_stock_updated", handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, [fetchLiveRedList]);

  // Filtreleme: Stok <= maxStockFilter VEYA Stok <= kritik eşik
  const [orderQtyMap, setOrderQtyMap] = useState<Record<string, number | "">>({});

  const redList = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    
    return rawParts
      .filter((p) => {
        const threshold = Number(p.critical_stock_threshold) || 3;
        const stock = Number(p.available_stock ?? p.stock_quantity ?? 0);
        // Az olan ürünler: Stok belirtilen eşiğin altında veya kritik eşiğe eşit/altında olanlar
        const isCritical = stock <= maxStockFilter || stock <= threshold;
        if (!isCritical) return false;

        if (!query) return true;
        return (
          (p.name && p.name.toLowerCase().includes(query)) ||
          (p.oem_number && p.oem_number.toLowerCase().includes(query)) ||
          (p.sku && p.sku.toLowerCase().includes(query)) ||
          (p.brand && p.brand.toLowerCase().includes(query))
        );
      })
      .map((p) => {
        const threshold = Number(p.critical_stock_threshold) || 3;
        const stock = Number(p.available_stock ?? p.stock_quantity ?? 0);
        const defaultNeeded = Math.max(5, (threshold * 2) - stock);
        const customQty = orderQtyMap[p.id];
        return {
          ...p,
          orderQty: customQty !== undefined ? customQty : defaultNeeded,
        } as RedListItem;
      });
  }, [rawParts, searchQuery, maxStockFilter, orderQtyMap]);

  // Toplam Tahmini Sipariş Tutarı
  const totalEstimatedCost = useMemo(() => {
    return redList.reduce((sum, item) => sum + ((item.cost_price || 0) * (Number(item.orderQty || 0) || 0)), 0);
  }, [redList]);

  // Sipariş Miktarını Değiştir
  const handleQtyChange = (partId: string, qty: number | "") => {
    setOrderQtyMap((prev) => ({
      ...prev,
      [partId]: qty === "" ? "" : Math.max(1, qty),
    }));
  };

  // 1. WhatsApp / Toptancı Sipariş Metni Kopyala
  const handleCopyWhatsAppOrder = () => {
    const lines = [
      `*HKN OTOMOTİV - ACİL YEDEK PARÇA TEDARİK SİPARİŞİ*`,
      `Tarih: ${new Date().toLocaleDateString("tr-TR")}`,
      `------------------------------------------`,
      ...redList.map((item, idx) => `${idx + 1}. [OEM: ${item.oem_number}] - ${item.name} (${item.brand}) -> *${Number(item.orderQty || 0)} ${item.unit}*`),
      `------------------------------------------`,
      `Lütfen teyit edip sevkiyat saatini bildiriniz. Teşekkürler.`,
    ];

    const text = lines.join("\n");
    navigator.clipboard.writeText(text).then(() => {
      showToast("Toptancı sipariş listesi WhatsApp / Mail formatında panoya kopyalandı!");
    });
  };

  // 2. Excel (.xlsx) Sipariş Formu İndir
  const handleExportOrderExcel = async () => {
    const headers = ["OEM Numarası", "Parça Adı", "Marka", "Kategori", "Mevcut Stok", "Sipariş Miktarı", "Birim Maliyet (TL)", "Toplam Tutar (TL)"];
    const rows = redList.map((item) => [
      item.oem_number || item.hkn_sku || "-",
      item.name,
      item.brand,
      item.category,
      item.available_stock,
      Number(item.orderQty || 0),
      item.cost_price || 0,
      (item.cost_price || 0) * Number(item.orderQty || 0),
    ]);

    await exportToExcel({
      filename: `HKN_Toptanci_Kirmizi_Liste_Siparis_${new Date().toISOString().slice(0, 10)}.xlsx`,
      sheetName: "Toptancı Siparişi",
      headers,
      rows,
    });

    showToast("Tedarik sipariş listesi Excel (.xlsx) olarak indirildi.");
  };

  // 3. Resmi Sipariş Formu Yazdır / PDF
  const handlePrintOrder = () => {
    const headers = ["OEM Kodu", "Parça Adı", "Marka", "Mevcut Stok", "Sipariş Adedi", "Birim Maliyet", "Toplam"];
    const rows = redList.map((item) => [
      item.oem_number || item.hkn_sku || "-",
      item.name,
      item.brand,
      `${item.available_stock} adet`,
      `${Number(item.orderQty || 0)} adet`,
      `${(item.cost_price || 0).toLocaleString("tr-TR")} ₺`,
      `${((item.cost_price || 0) * Number(item.orderQty || 0)).toLocaleString("tr-TR")} ₺`,
    ]);

    printDocument({
      title: "Acil Toptancı Tedarik & Sipariş Formu",
      subtitle: "Kritik Stok Seviyesi Altındaki Parçalar",
      badge: "ACİL SİPARİŞ",
      summaryCards: [
        { label: "Kalem Sayısı", value: `${redList.length} Parça`, color: "#ef4444" },
        { label: "Tahmini Bütçe", value: `${totalEstimatedCost.toLocaleString("tr-TR")} ₺`, color: "#10b981" },
      ],
      headers,
      rows,
      footnote: "HKN Otomotiv Toptancı Satın Alma Departmanı Onaylı Belgesi.",
    });
  };

  // 3. Toptancıdan Mal Kabulü Yap (+ Stoğu Eşitle & Supabase'e Yaz)
  const handleQuickReceive = async (partId: string) => {
    const item = redList.find((p) => p.id === partId);
    if (!item) return;

    const added = Number(item.orderQty || 0);
    if (added <= 0) return;

    // Supabase hareket tablosuna giriş işle (otomatik trigger stok artırır)
    const res = await createCounterTransaction({
      part_id: item.id,
      type: "GIRIS",
      payment_method: "TEDARIKCI_FATURA",
      quantity: added,
      unit_price: (item.cost_price || 0),
      total_price: (item.cost_price || 0) * added,
      shelf_code: item.locations?.[0]?.location_code ?? "GENEL",
      notes: `Kırmızı Liste Acil Mal Kabul (+${added} ${item.unit})`,
    });

    const newStock = res.newStock !== undefined ? res.newStock : (item.available_stock + added);

    setRawParts((prev) =>
      prev.map((p) => {
        if (p.id === partId) {
          return {
            ...p,
            available_stock: newStock,
            total_stock: newStock,
            stock_quantity: newStock,
          };
        }
        return p;
      })
    );

    // Diğer sekmelere ve sayfalara anlık yayınla
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("hkn_stock_updated", { detail: { partId, newStock } }));
    }

    showToast(`+${added} ${item.unit} ${item.name} stoğa işlendi! Yeni Stok: ${newStock}`);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      {/* Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-slate-900 text-white shadow-2xl animate-in slide-in-from-bottom-5">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Başlık ve Butonlar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold mb-2">
            <Flame className="w-4 h-4 text-rose-600 animate-pulse" />
            <span>KRİTİK & TÜKENEN STOK LİSTESİ (CANLI SİSTEM)</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 flex items-center gap-3">
            Kırmızı Liste (Tedarik Sipariş Ekranı)
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Stoğu tükenen veya kritik eşiğin altına düşen tüm gerçek parçalar. Toptancıya sipariş geçerken sadece bu ekrana bakılır.
          </p>
        </div>

        {/* Aksiyon Butonları */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <Button
            type="button"
            variant="outline"
            onClick={() => fetchLiveRedList(true)}
            className="gap-2 text-xs font-bold h-11 px-3.5 rounded-xl bg-white hover:bg-slate-50 border-slate-200 text-slate-700 shadow-sm transition-all active:scale-95"
            title="Veritabanından canlı yenile"
          >
            <RefreshCw className={`w-4 h-4 text-slate-600 ${loading ? "animate-spin" : ""}`} />
            <span>Yenile</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={handleCopyWhatsAppOrder}
            className="gap-2 text-xs font-bold h-11 px-4 rounded-xl bg-white hover:bg-emerald-50 border-slate-200 text-emerald-800 shadow-sm transition-all active:scale-95"
          >
            <MessageSquare className="w-4 h-4 text-emerald-600" />
            <span>Siparişi Kopyala</span>
          </Button>

          <Button
            type="button"
            onClick={() => shareRedListOrderWhatsApp(redList)}
            disabled={redList.length === 0}
            className="gap-2 text-xs font-bold h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20 transition-all active:scale-95 disabled:opacity-50"
            title="Sipariş listesini doğrudan WhatsApp'tan tedarikçiye gönder"
          >
            <MessageSquare className="w-4 h-4" />
            <span>WhatsApp'tan Gönder</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={handlePrintOrder}
            className="gap-2 text-xs font-bold h-11 px-4 rounded-xl bg-white hover:bg-slate-50 border-slate-200 text-slate-700 shadow-sm transition-all active:scale-95"
            title="Sipariş formunu A4 / PDF olarak yazdır"
          >
            <Printer className="w-4 h-4 text-slate-600" />
            <span>Yazdır / PDF</span>
          </Button>

          <Button
            type="button"
            onClick={handleExportOrderExcel}
            className="gap-2 text-xs font-bold h-11 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white shadow-md shadow-slate-900/10 transition-all active:scale-95"
          >
            <Download className="w-4 h-4" />
            <span>Excel Sipariş Formu (.xlsx)</span>
          </Button>
        </div>
      </div>

      {/* Özet Kartları */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-3xl liquid-glass-card space-y-1 border-l-4 border-rose-500">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Kırmızı Liste Kalem Sayısı</span>
          <div className="flex items-center justify-between">
            <span className="text-3xl font-black text-rose-600 font-mono">{redList.length} Parça</span>
            <span className="p-2 rounded-xl bg-rose-100 text-rose-700">
              <AlertTriangle className="w-5 h-5" />
            </span>
          </div>
          <p className="text-[11px] text-slate-400">Acil tedarik bekleyen parçalar (Canlı Entegre)</p>
        </div>

        <div className="p-5 rounded-3xl liquid-glass-card space-y-1">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Tahmini Sipariş Bütçesi</span>
          <div className="flex items-center justify-between">
            <span className="text-3xl font-black text-slate-900 font-mono">
              {totalEstimatedCost.toLocaleString("tr-TR")} ₺
            </span>
            <span className="p-2 rounded-xl bg-slate-100 text-slate-700">
              <Truck className="w-5 h-5" />
            </span>
          </div>
          <p className="text-[11px] text-slate-400">Toptancı alış fiyatları üzerinden hesaplanan</p>
        </div>

        <div className="p-5 rounded-3xl liquid-glass-card space-y-1">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Tedarik Tavsiyesi</span>
          <div className="flex items-center justify-between">
            <span className="text-lg font-black text-emerald-700 font-mono">
              AYNI GÜN SEVKİYAT
            </span>
            <span className="p-2 rounded-xl bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="w-5 h-5" />
            </span>
          </div>
          <p className="text-[11px] text-slate-400">16:30 öncesi toptancı siparişi geçilmelidir</p>
        </div>
      </div>

      {/* FİLTRE VE ARAMA ÇUBUĞU */}
      <div className="p-4 rounded-2xl liquid-glass-card space-y-3">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-96">
            <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
            <Input
              placeholder="Kritik parça adı, OEM no, SKU veya marka ara..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 h-10 text-xs liquid-glass-input rounded-xl text-slate-900 placeholder:text-slate-400"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:justify-end">
            <span className="text-xs font-bold text-slate-500">Kritik Eşik Seviyesi:</span>
            {[
              { val: 1, label: "Stok ≤ 1 (Acil)" },
              { val: 3, label: "Stok ≤ 3 (Standart)" },
              { val: 5, label: "Stok ≤ 5 (Geniş)" },
            ].map((lvl) => (
              <button
                key={lvl.val}
                type="button"
                onClick={() => setMaxStockFilter(lvl.val)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  maxStockFilter === lvl.val
                    ? "bg-rose-600 text-white shadow-sm"
                    : "bg-white/80 text-slate-600 hover:bg-white border border-slate-200"
                }`}
              >
                {lvl.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KIRMIZI LİSTE TABLOSU */}
      <div className="rounded-3xl liquid-glass-card overflow-hidden">
        <div className="p-5 border-b border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between bg-rose-50/50 gap-3">
          <div className="flex items-center gap-2.5">
            <Flame className="w-5 h-5 text-rose-600 shrink-0" />
            <h3 className="text-base font-extrabold text-slate-900">Acil Sipariş Edilecek Parçalar</h3>
          </div>
          <span className="text-xs font-mono font-bold text-rose-700 bg-rose-100 px-3 py-1 rounded-full text-center sm:text-left self-start sm:self-auto w-max">
            Kritik Eşik / Stok &le; 2
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/80 border-b border-slate-200 text-xs font-bold text-slate-600">
              <tr>
                <th className="px-5 py-3.5">Parça Adı & Kategori</th>
                <th className="px-5 py-3.5">OEM Numarası</th>
                <th className="px-5 py-3.5">Raf</th>
                <th className="px-5 py-3.5">Mevcut Stok</th>
                <th className="px-5 py-3.5">Kritik Eşik</th>
                <th className="px-5 py-3.5">Sipariş Miktarı</th>
                <th className="px-5 py-3.5">Tahmini Tutar</th>
                <th className="px-5 py-3.5 text-right">Tedarik İşlemi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && rawParts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-12 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="w-6 h-6 animate-spin text-rose-600" />
                      <span className="text-xs font-bold">Kritik stoklar veritabanından taranıyor...</span>
                    </div>
                  </td>
                </tr>
              ) : redList.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-12 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <CheckCircle2 className="w-8 h-8 text-emerald-500" />
                      <span className="text-sm font-black text-slate-800">Harika! Kritik veya tükenen stok bulunmuyor.</span>
                      <p className="text-xs text-slate-400">Tüm ürünlerin stoğu belirlenen eşiğin üzerindedir.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                redList.map((item) => (
                  <tr key={item.id} className="hover:bg-white/90 transition-colors bg-white/40">
                    <td className="px-5 py-4">
                      <span className="font-extrabold text-slate-900 block">{item.name}</span>
                      <span className="text-xs font-mono text-slate-500">
                        {item.brand} • SKU: {item.hkn_sku}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <span className="px-2.5 py-1 rounded-md bg-slate-100 font-mono font-bold text-xs text-slate-900 border border-slate-200">
                        {item.oem_number}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <span className="inline-flex items-center gap-1 font-mono font-bold text-xs bg-slate-900 text-white px-2.5 py-1 rounded-md shadow-sm">
                        <MapPin className="w-3 h-3 text-orange-400" />
                        {item.locations?.[0]?.location_code ?? "GENEL"}
                      </span>
                    </td>

                    <td className="px-5 py-4 font-mono font-black text-base text-rose-600">
                      {item.available_stock} {item.unit}
                    </td>

                    <td className="px-5 py-4 font-mono font-semibold text-slate-500">
                      {(item.critical_stock_threshold || 3)} {item.unit}
                    </td>

                    {/* Düzenlenebilir Sipariş Miktarı */}
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-1.5 font-mono">
                        <input
                          type="number"
                          min="1"
                          placeholder="1"
                          value={Number(item.orderQty || 0)}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => handleQtyChange(item.id, e.target.value === "" ? "" : Number(e.target.value))}
                          className="w-16 h-9 rounded-lg border border-slate-200 px-2 font-bold text-center text-sm liquid-glass-input"
                        />
                        <span className="text-xs text-slate-500 font-sans">{item.unit}</span>
                      </div>
                    </td>

                    <td className="px-5 py-4 font-mono font-black text-slate-900">
                      {((item.cost_price || 0) * (Number(item.orderQty || 0) || 0)).toLocaleString("tr-TR")} ₺
                    </td>

                    <td className="px-5 py-4 text-right">
                      <Button
                        size="sm"
                        onClick={() => handleQuickReceive(item.id)}
                        className="h-9 px-3 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-xs gap-1.5 shadow-sm"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Stoğa Al</span>
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
