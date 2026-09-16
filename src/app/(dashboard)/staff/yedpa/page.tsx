"use client";

import React, { useState, useEffect } from "react";
import { BarcodeScanner } from "@/components/barcode/barcode-scanner";
import { getPartsWithInventory, createCounterTransaction } from "@/lib/supabase/db-service";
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
} from "lucide-react";
import { MOCK_PARTS } from "@/lib/mock-data";

export default function YedpaBranchPage() {
  const [catalog, setCatalog] = useState<PartWithInventory[]>(MOCK_PARTS);
  const [manualCode, setManualCode] = useState<string>("");
  const [activePart, setActivePart] = useState<PartWithInventory | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showScanner, setShowScanner] = useState(false); // Kamera tarayıcı

  // Canlı Supabase Verilerini Çek
  const loadData = async () => {
    setIsLoading(true);
    const parts = await getPartsWithInventory();
    if (parts && parts.length > 0) {
      setCatalog(parts);
      // Eğer seçili parça varsa onu da güncelle
      if (activePart) {
        const updated = parts.find((p) => p.id === activePart.id);
        if (updated) setActivePart(updated);
      }
    }
    setIsLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const lookupBarcode = (code: string) => {
    if (!code) return;
    const rawClean = code.trim().toLowerCase();
    setActionMessage(null);

    const match = catalog.find((p) => {
      const oemClean = p.oem_number.toLowerCase().replace(/[^a-z0-9]/g, "");
      const skuClean = p.hkn_sku.toLowerCase().replace(/[^a-z0-9]/g, "");
      const searchClean = rawClean.replace(/[^a-z0-9]/g, "");

      return (
        p.oem_number.toLowerCase() === rawClean ||
        p.hkn_sku.toLowerCase() === rawClean ||
        (searchClean && (oemClean.includes(searchClean) || searchClean.includes(oemClean))) ||
        (searchClean && (skuClean.includes(searchClean) || searchClean.includes(skuClean))) ||
        p.barcodes.some((b) => {
          const bClean = b.toLowerCase().replace(/[^a-z0-9]/g, "");
          return b.toLowerCase() === rawClean || (searchClean && (bClean.includes(searchClean) || searchClean.includes(bClean)));
        })
      );
    });

    if (match) {
      setActivePart({ ...match });
    } else {
      setActivePart(null);
      setActionMessage(`Parça bulunamadı: ${code}`);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (manualCode.trim()) {
      lookupBarcode(manualCode);
      setManualCode("");
      setShowScanner(false);
    }
  };

  const handleYedpaStock = async (delta: number) => {
    if (!activePart) return;
    const currentYedpaLoc = activePart.locations.find((l) => l.location_code === "YEDPA");
    const currentQty = currentYedpaLoc?.quantity || 0;
    
    if (delta < 0 && currentQty < Math.abs(delta)) {
       setActionMessage("Yedpa şubesinde yeterli stok yok!");
       return;
    }

    // Supabase trigger'ını tetikle
    createCounterTransaction({
      part_id: activePart.id,
      type: delta > 0 ? "GIRIS" : "SATIS",
      payment_method: "NAKIT_KART",
      quantity: Math.abs(delta),
      unit_price: activePart.sale_price || 0,
      total_price: 0,
      shelf_code: "YEDPA",
      notes: delta > 0 ? "Yedpa Şubeye Stok Eklendi" : "Yedpa Şubeden Stok Çıkışı",
    });

    const newQty = Math.max(0, currentQty + delta);
    const newLocations = currentYedpaLoc 
       ? activePart.locations.map(l => l.location_code === "YEDPA" ? { ...l, quantity: newQty } : l)
       : [...activePart.locations, { location_id: `loc-yedpa-${Date.now()}`, location_code: "YEDPA", quantity: newQty, status: "AVAILABLE" as const }];

    setActivePart({ ...activePart, locations: newLocations });
    setCatalog((prev) => prev.map(p => p.id === activePart.id ? { ...p, locations: newLocations } : p));
    
    setActionMessage(`Yedpa stok güncellendi. Yeni Stok: ${newQty}`);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      {/* Sayfa Başlığı */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-100 border border-blue-200 text-blue-800 text-xs font-semibold mb-2">
            <Store className="w-3.5 h-3.5 text-blue-600" />
            <span>ŞUBE YÖNETİMİ</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 flex items-center gap-3">
            Hakan Otomotiv <span className="text-blue-700">Yedpa Şubesi</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Yedpa şubesi stok sorgulama, giriş ve çıkış işlemleri.
          </p>
        </div>

        {/* Veri Yenileme */}
        <Button
          type="button"
          onClick={loadData}
          disabled={isLoading}
          className="gap-2 bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-xl"
        >
          <RefreshCcw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          Yenile
        </Button>
      </div>

      {/* Arama Çubuğu */}
      <div className="rounded-2xl liquid-glass-card p-4">
        <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-3.5 w-5 h-5 text-slate-400" />
            <Input
              autoFocus
              placeholder="Barkod okutun veya parça adı/OEM yazın..."
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              className="pl-10 h-12 rounded-xl border-slate-300 text-sm font-semibold shadow-inner"
            />
          </div>
          <Button
            type="button"
            onClick={() => setShowScanner(!showScanner)}
            className={`h-12 w-12 rounded-xl flex items-center justify-center transition-colors ${
              showScanner ? "bg-orange-500 hover:bg-orange-600 text-white shadow-md" : "bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200"
            }`}
          >
            <QrCode className="w-6 h-6" />
          </Button>
          <Button type="submit" className="h-12 px-6 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold hidden sm:flex">
            Sorgula
          </Button>
        </form>
      </div>

      {/* Tarayıcı Alanı */}
      {showScanner && (
        <div className="rounded-2xl liquid-glass-card p-4 animate-in fade-in zoom-in-95 duration-200">
          <BarcodeScanner onScan={(code) => {
            lookupBarcode(code);
            setShowScanner(false);
          }} />
        </div>
      )}

      {/* Bildirim Mesajı */}
      {actionMessage && (
        <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200 text-xs text-blue-900 flex items-center gap-2.5 shadow-sm">
          <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-blue-600" />
          <span className="font-semibold text-sm">{actionMessage}</span>
        </div>
      )}

      {/* Ana Parça ve Şube Stok Kartı */}
      {activePart ? (
        <div className="space-y-6 animate-in fade-in-50 duration-300">
          {/* Parça Detayları */}
          <div className="rounded-3xl bg-white p-5 sm:p-6 border border-slate-200 shadow-sm relative overflow-hidden">
             <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                   <div className="flex items-center gap-2 mb-2">
                     <span className="px-2.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-800 text-[10px] font-bold">
                       {activePart.brand}
                     </span>
                     <span className="px-2.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600 text-[10px]">
                       {activePart.category}
                     </span>
                   </div>
                   <h2 className="text-xl sm:text-2xl font-black text-slate-900">{activePart.name}</h2>
                   <p className="text-xs text-slate-500 font-mono mt-1">
                     SKU: <strong className="text-slate-900">{activePart.hkn_sku}</strong> | OEM: <strong className="text-slate-900">{activePart.oem_number}</strong>
                   </p>
                </div>
                <div className="text-left sm:text-right">
                  <span className="text-[10px] text-slate-400 block uppercase font-bold">Liste Fiyatı</span>
                  <span className="text-xl font-extrabold font-mono text-emerald-600">
                    {activePart.sale_price.toLocaleString("tr-TR")} ₺
                  </span>
                </div>
             </div>
          </div>

          {/* YEDPA ŞUBESİ STOK KARTI */}
          <div className="rounded-3xl p-5 sm:p-8 border border-blue-200/90 shadow-lg relative overflow-hidden bg-gradient-to-br from-blue-50/50 to-white">
            <div className="flex items-center justify-between border-b border-blue-100 pb-4 mb-4">
               <div className="flex items-center gap-2.5">
                  <Store className="w-6 h-6 text-blue-600" />
                  <h3 className="text-lg font-black text-slate-900">Hakan Otomotiv <span className="text-blue-700">YEDPA Şubesi</span></h3>
               </div>
               <span className="px-2.5 py-1 rounded-md bg-blue-100 text-blue-800 text-[11px] font-bold">ŞUBE DEPOSU</span>
            </div>
            
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
               <div>
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1">Yedpa Mevcut Stok</span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-5xl font-black font-mono text-slate-900 leading-none">
                      {activePart.locations.find(l => l.location_code === "YEDPA")?.quantity || 0}
                    </span>
                    <span className="text-sm font-bold text-slate-500 uppercase">{activePart.unit}</span>
                  </div>
               </div>
               
               <div className="flex items-center gap-3 bg-white p-2 rounded-2xl border border-slate-200 shadow-sm">
                  <button 
                    type="button"
                    onClick={() => handleYedpaStock(-1)} 
                    className="w-16 h-14 rounded-xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center shadow-sm hover:bg-rose-100 hover:text-rose-700 active:scale-95 transition-all"
                    title="Stoktan Çıkış Yap"
                  >
                     <Minus className="w-7 h-7 stroke-[2.5]" />
                  </button>
                  <div className="w-16 text-center font-bold text-slate-400 text-xs">
                    MİKTAR<br/>AYARLA
                  </div>
                  <button 
                    type="button"
                    onClick={() => handleYedpaStock(1)} 
                    className="w-16 h-14 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-600/20 hover:bg-blue-700 active:scale-95 transition-all"
                    title="Stoğa Ekle"
                  >
                     <Plus className="w-7 h-7 stroke-[2.5]" />
                  </button>
               </div>
            </div>
            <p className="text-xs text-slate-400 mt-6 border-t border-blue-50 pt-3">
              Bu alandan yapılan stok ekleme ve çıkarma işlemleri doğrudan Yedpa şube deposuna işlenir ve merkez depo stoklarını etkilemez.
            </p>
          </div>
        </div>
      ) : (
        <div className="h-64 rounded-3xl liquid-glass-card flex flex-col items-center justify-center p-8 text-center border-dashed border-2 border-slate-200">
          <div className="p-4 rounded-2xl bg-white shadow-sm text-slate-300 mb-3 border border-slate-100">
            <Package className="w-12 h-12" />
          </div>
          <h3 className="text-lg font-bold text-slate-900">Yedpa Şubesi İçin Ürün Okutun</h3>
          <p className="text-sm text-slate-500 max-w-md mt-1">
            İşlem yapmak istediğiniz ürünün barkodunu okutarak veya OEM numarasını aratarak Yedpa şube stoklarını yönetebilirsiniz.
          </p>
        </div>
      )}
    </div>
  );
}
