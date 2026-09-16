"use client";

import React, { useState, useMemo, useEffect } from "react";
import { MOCK_PARTS } from "@/lib/mock-data";
import { getPartsWithInventory, createCounterTransaction } from "@/lib/supabase/db-service";
import { PartWithInventory } from "@/types/inventory";
import { Button } from "@/components/ui/button";
import {
  AlertTriangle,
  Flame,
  Download,
  Share2,
  Copy,
  CheckCircle2,
  MapPin,
  Truck,
  Plus,
  ArrowUpRight,
  Sparkles,
  MessageSquare
} from "lucide-react";

interface RedListItem extends PartWithInventory {
  orderQty: number | "";
}

export default function RedListPage() {
  // Stoğu 2'nin veya kritik eşiğin altında olan parçalar
  const [redList, setRedList] = useState<RedListItem[]>(() => {
    return MOCK_PARTS
      .filter((p) => p.available_stock <= 2 || p.available_stock <= (p.critical_stock_threshold || 3))
      .map((p) => ({
        ...p,
        orderQty: Math.max(5, ((p.critical_stock_threshold || 3) * 2) - p.available_stock),
      }));
  });

  // Supabase'den Canlı Verileri Çek
  useEffect(() => {
    async function fetchLiveRedList() {
      const liveParts = await getPartsWithInventory();
      if (liveParts && liveParts.length > 0) {
        const filtered = liveParts
          .filter((p) => p.available_stock <= 2 || p.available_stock <= (p.critical_stock_threshold || 3))
          .map((p) => ({
            ...p,
            orderQty: Math.max(5, ((p.critical_stock_threshold || 3) * 2) - p.available_stock),
          }));
        setRedList(filtered);
      }
    }
    fetchLiveRedList();
  }, []);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Toplam Tahmini Sipariş Tutarı
  const totalEstimatedCost = useMemo(() => {
    return redList.reduce((sum, item) => sum + ((item.cost_price || 0) * (Number(item.orderQty || 0) || 0)), 0);
  }, [redList]);

  // Sipariş Miktarını Değiştir
  const handleQtyChange = (partId: string, qty: number | "") => {
    setRedList((prev) =>
      prev.map((item) => (item.id === partId ? { ...item, orderQty: qty === "" ? "" : Math.max(1, qty) } : item))
    );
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

  // 2. Excel Sipariş Formu İndir
  const handleExportOrderCsv = () => {
    const headers = ["OEM Numarasi", "Parca Adi", "Marka", "Kategori", "Mevcut Stok", "Siparis Miktari", "Birim Maliyet (TL)", "Toplam Maliyet (TL)"];
    const rows = redList.map((item) => [
      item.oem_number,
      `"${item.name.replace(/"/g, '""')}"`,
      item.brand,
      item.category,
      item.available_stock,
      Number(item.orderQty || 0),
      (item.cost_price || 0),
      (item.cost_price || 0) * Number(Number(item.orderQty || 0) || 0),
    ]);

    const csvContent = "\uFEFF" + [headers.join(";"), ...rows.map((r) => r.join(";"))].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `HKN_Toptanci_Kirmizi_Liste_Siparis_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast("Tedarik sipariş listesi Excel olarak indirildi.");
  };

  // 3. Toptancıdan Mal Kabulü Yap (+ Stoğu Eşitle & Supabase'e Yaz)
  const handleQuickReceive = (partId: string) => {
    const item = redList.find((p) => p.id === partId);
    if (!item) return;

    const added = Number(item.orderQty || 0);

    // Supabase hareket tablosuna giriş işle (otomatik trigger stok artırır)
    createCounterTransaction({
      part_id: item.id,
      type: "GIRIS",
      payment_method: "TEDARIKCI_FATURA",
      quantity: added,
      unit_price: (item.cost_price || 0),
      total_price: (item.cost_price || 0) * added,
      shelf_code: item.locations[0]?.location_code ?? "GENEL",
      notes: `Kırmızı Liste Acil Mal Kabul (+${added} ${item.unit})`,
    });

    setRedList((prev) =>
      prev.map((p) => {
        if (p.id === partId) {
          return {
            ...p,
            available_stock: p.available_stock + added,
            total_stock: p.total_stock + added,
          };
        }
        return p;
      })
    );

    showToast(`+${added} ${item.unit} ${item.name} stoğa işlendi (Supabase Güncellendi)!`);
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
            <span>KRİTİK & TÜKENEN STOK LİSTESİ (EKRAN 3)</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 flex items-center gap-3">
            Kırmızı Liste (Tedarik Sipariş Ekranı)
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Stoğu 2&apos;nin veya kritik eşiğin altına düşen tüm parçalar. Toptancıya sipariş geçerken sadece bu ekrana bakılır.
          </p>
        </div>

        {/* Aksiyon Butonları */}
        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={handleCopyWhatsAppOrder}
            className="gap-2 text-xs font-bold h-11 px-4 rounded-xl bg-white hover:bg-emerald-50 border-slate-200 text-emerald-800 shadow-sm transition-all active:scale-95"
          >
            <MessageSquare className="w-4 h-4 text-emerald-600" />
            <span>WhatsApp Sipariş Kopyala</span>
          </Button>

          <Button
            type="button"
            onClick={handleExportOrderCsv}
            className="gap-2 text-xs font-bold h-11 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white shadow-md shadow-slate-900/10 transition-all active:scale-95"
          >
            <Download className="w-4 h-4" />
            <span>Excel Sipariş Formu</span>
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
          <p className="text-[11px] text-slate-400">Acil tedarik bekleyen parçalar</p>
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
          <p className="text-[11px] text-slate-400">16:30 öncesi sipariş geçilmelidir</p>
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
              {redList.map((item) => (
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
                      {item.locations[0]?.location_code ?? "B-02"}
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
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
