"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { searchParts } from "@/app/actions/parts";
import { processTransaction, getCustomers } from "@/app/actions/transactions";
import { BarcodeListener } from "@/components/barcode/barcode-listener";
import { Html5QrcodeScanner } from "html5-qrcode";
import { Search, ShoppingCart, User, Check, X, Camera, Keyboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function PosPage() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<any[]>([]);
  const [selectedPart, setSelectedPart] = useState<any | null>(null);
  
  const [quantity, setQuantity] = useState<number | "">(1);
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "CREDIT_CARD" | "CARI">("CASH");
  
  const [customers, setCustomers] = useState<any[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<string>("");
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Fetch Customers
  useEffect(() => {
    async function load() {
      const res = await getCustomers();
      if (res.success && res.data) {
        setCustomers(res.data);
      }
    }
    load();
  }, []);

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (e.ctrlKey && e.key === "Enter") {
        e.preventDefault();
        setIsCustomerModalOpen(true);
      }
      if (e.key === "Enter" && !e.ctrlKey && selectedPart && !isCustomerModalOpen) {
        e.preventDefault();
        handleSale();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedPart, isCustomerModalOpen, quantity, paymentMethod, selectedCustomer]);

  // Search Logic
  useEffect(() => {
    const delayDebounceFn = setTimeout(async () => {
      if (query.trim().length > 2) {
        const res = await searchParts(query);
        if (res.success) setResults(res.data || []);
      } else {
        setResults([]);
      }
    }, 300);
    return () => clearTimeout(delayDebounceFn);
  }, [query]);

  // Barcode Handler
  const handleBarcodeScan = async (code: string) => {
    setQuery(code);
    const res = await searchParts(code);
    if (res.success && res.data && res.data.length === 1) {
      setSelectedPart(res.data[0]);
      setResults([]);
      setQuery("");
    }
  };

  // Camera Scanner logic
  useEffect(() => {
    let scanner: Html5QrcodeScanner | null = null;
    if (isCameraOpen) {
      scanner = new Html5QrcodeScanner("reader", { fps: 10, qrbox: { width: 250, height: 250 } }, false);
      scanner.render(
        (decodedText) => {
          handleBarcodeScan(decodedText);
          setIsCameraOpen(false);
          scanner?.clear();
        },
        (error) => { /* ignore */ }
      );
    }
    return () => {
      if (scanner) scanner.clear().catch(console.error);
    };
  }, [isCameraOpen]);

  const handleSale = async () => {
    if (!selectedPart || !quantity || quantity <= 0) return;
    if (paymentMethod === "CARI" && !selectedCustomer) {
      alert("Cari işlem için müşteri/usta seçmelisiniz! (Ctrl+Enter)");
      return;
    }

    const res = await processTransaction({
      part_id: selectedPart.id,
      customer_id: paymentMethod === "CARI" ? selectedCustomer : undefined,
      type: "OUT",
      payment_method: paymentMethod,
      quantity: Number(quantity),
      unit_price: selectedPart.sale_price_try
    });

    if (res.success) {
      alert("Satış Başarılı!");
      setSelectedPart(null);
      setQuantity(1);
      setPaymentMethod("CASH");
      setSelectedCustomer("");
      setQuery("");
      searchInputRef.current?.focus();
    } else {
      alert("Hata: " + res.error);
    }
  };

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-6">
      <BarcodeListener onScan={handleBarcodeScan} maxIntervalMs={250} />

      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-black text-slate-900">Tezgâh & Hızlı Satış</h1>
        <div className="flex gap-2 text-xs font-mono text-slate-500 bg-slate-100 p-2 rounded-lg">
          <span><kbd className="bg-white px-1.5 py-0.5 rounded shadow-sm border border-slate-200">F2</kbd> Arama</span>
          <span><kbd className="bg-white px-1.5 py-0.5 rounded shadow-sm border border-slate-200">Enter</kbd> Sat</span>
          <span><kbd className="bg-white px-1.5 py-0.5 rounded shadow-sm border border-slate-200">Ctrl+Enter</kbd> Cari Seç</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* SOL: ARAMA VE KAMERA */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-3.5 w-5 h-5 text-slate-400" />
              <Input 
                ref={searchInputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="OEM, Barkod veya Parça Adı (F2)"
                className="pl-10 h-12 text-lg font-bold shadow-sm"
              />
            </div>
            <Button 
              onClick={() => setIsCameraOpen(!isCameraOpen)}
              className="h-12 w-12 bg-slate-900 hover:bg-slate-800 text-white"
            >
              {isCameraOpen ? <X /> : <Camera />}
            </Button>
          </div>

          {isCameraOpen && <div id="reader" className="w-full max-w-md mx-auto rounded-2xl overflow-hidden border-2 border-slate-200" />}

          {/* Arama Sonuçları */}
          {results.length > 0 && !selectedPart && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Parça</th>
                    <th className="px-4 py-3">OEM / Barkod</th>
                    <th className="px-4 py-3">Stok</th>
                    <th className="px-4 py-3">Fiyat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {results.map((p) => (
                    <tr 
                      key={p.id} 
                      onClick={() => { setSelectedPart(p); setResults([]); setQuery(""); }}
                      className="hover:bg-emerald-50 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3 font-bold text-slate-900">{p.name} <span className="text-xs font-normal text-slate-500 block">{p.brand}</span></td>
                      <td className="px-4 py-3 font-mono text-xs">{p.oem_number}<br/>{p.barcode}</td>
                      <td className="px-4 py-3 font-black text-emerald-600">{p.stock_quantity} Adet</td>
                      <td className="px-4 py-3 font-black">{p.sale_price_try} ₺</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* SAĞ: SEPET VE SATIŞ EKRANI */}
        <div className="bg-slate-900 rounded-3xl p-6 text-white shadow-xl flex flex-col relative overflow-hidden">
          <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
            <ShoppingCart className="w-48 h-48" />
          </div>

          <h2 className="text-xl font-black mb-6 flex items-center gap-2 relative z-10">
            Satış Özeti
          </h2>

          {selectedPart ? (
            <div className="space-y-6 relative z-10 flex-1">
              <div className="bg-slate-800/50 p-4 rounded-2xl border border-slate-700">
                <div className="text-xs font-mono text-emerald-400 mb-1">{selectedPart.oem_number}</div>
                <div className="font-bold text-lg leading-tight">{selectedPart.name}</div>
                <div className="text-sm text-slate-400 mt-1">{selectedPart.brand} • Raf: {selectedPart.locations?.code || "Yok"}</div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-400">Adet</label>
                  <Input 
                    type="number" min="1" 
                    value={quantity} 
                    onChange={e => setQuantity(e.target.value === "" ? "" : Number(e.target.value))}
                    className="h-12 bg-slate-800 border-slate-700 text-xl font-black text-center text-white"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-400">Ödeme Tipi</label>
                  <select 
                    value={paymentMethod} 
                    onChange={(e: any) => setPaymentMethod(e.target.value)}
                    className="w-full h-12 bg-slate-800 border border-slate-700 rounded-xl px-3 font-bold text-sm outline-none"
                  >
                    <option value="CASH">Nakit / Kart</option>
                    <option value="CARI">Cari Hesap (Usta)</option>
                  </select>
                </div>
              </div>

              {paymentMethod === "CARI" && (
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-400 flex items-center gap-2">
                    Cari Seç <kbd className="text-[10px] bg-slate-800 px-1 rounded">Ctrl+Enter</kbd>
                  </label>
                  <select 
                    value={selectedCustomer} 
                    onChange={e => setSelectedCustomer(e.target.value)}
                    className="w-full h-12 bg-slate-800 border border-slate-700 rounded-xl px-3 font-bold text-sm outline-none"
                  >
                    <option value="">-- Müşteri Seçin --</option>
                    {customers.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="pt-6 border-t border-slate-800 mt-auto">
                <div className="flex justify-between items-end mb-4">
                  <span className="text-slate-400 font-bold">Toplam Tutar</span>
                  <span className="text-4xl font-black text-emerald-400">
                    {((Number(quantity)||0) * selectedPart.sale_price_try).toLocaleString("tr-TR")} ₺
                  </span>
                </div>
                <Button 
                  onClick={handleSale}
                  className="w-full h-14 bg-emerald-500 hover:bg-emerald-600 text-slate-900 font-black text-lg rounded-2xl shadow-lg shadow-emerald-900/20"
                >
                  SATIŞI TAMAMLA (Enter)
                </Button>
                <Button 
                  onClick={() => setSelectedPart(null)}
                  variant="ghost"
                  className="w-full mt-2 text-slate-400 hover:text-white"
                >
                  İptal Et
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-500 space-y-4">
              <ShoppingCart className="w-12 h-12 opacity-50" />
              <p className="font-bold text-sm">Satışa başlamak için parça arayın veya okutun.</p>
            </div>
          )}
        </div>

      </div>

      {/* Cari Seçim Modalı (Ctrl+Enter) */}
      {isCustomerModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 w-full max-w-md shadow-2xl">
            <h3 className="text-lg font-black text-slate-900 mb-4 flex items-center gap-2">
              <User /> Cari Hesap (Usta) Seç
            </h3>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {customers.map(c => (
                <button
                  key={c.id}
                  onClick={() => {
                    setSelectedCustomer(c.id);
                    setPaymentMethod("CARI");
                    setIsCustomerModalOpen(false);
                  }}
                  className="w-full text-left p-3 rounded-xl hover:bg-slate-100 font-bold text-slate-700 text-sm flex justify-between"
                >
                  {c.name}
                  <span className="text-emerald-600">{c.balance} ₺</span>
                </button>
              ))}
            </div>
            <Button onClick={() => setIsCustomerModalOpen(false)} variant="outline" className="w-full mt-4 h-12 rounded-xl">Kapat</Button>
          </div>
        </div>
      )}

    </div>
  );
}
