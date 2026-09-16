"use client";

import React, { useState, useEffect } from "react";
import { MOCK_PARTS } from "@/lib/mock-data";
import { getPartsWithInventory } from "@/lib/supabase/db-service";
import { PartWithInventory } from "@/types/inventory";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isBlindAuditActive } from "@/lib/app-state";
import { BarcodeListener } from "@/components/barcode/barcode-listener";
import {
  EyeOff,
  QrCode,
  CheckCircle2,
  AlertCircle,
  MapPin,
  Save,
  Send,
  Sparkles,
  Plus,
  Trash2,
  Search,
  ShieldAlert,
  Info,
  Lock
} from "lucide-react";

interface AuditItem {
  partId: string;
  sku: string;
  name: string;
  oem: string;
  countedQty: number;
  shelf: string;
}

export default function StaffBlindAuditPage() {
  const [isAuditOpen, setIsAuditOpen] = useState(true);

  useEffect(() => {
    setIsAuditOpen(isBlindAuditActive());
    const handleSync = () => setIsAuditOpen(isBlindAuditActive());
    window.addEventListener("hkn_blind_audit_changed", handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
      window.removeEventListener("hkn_blind_audit_changed", handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, []);

  const [selectedShelf, setSelectedShelf] = useState("D1-A-04-02");
  const [barcodeInput, setBarcodeInput] = useState("");
  const [countedQty, setCountedQty] = useState<number | "">("");
  const [scannedPart, setScannedPart] = useState<PartWithInventory | null>(null);
  const [partsCatalog, setPartsCatalog] = useState<PartWithInventory[]>(MOCK_PARTS);
  const [auditList, setAuditList] = useState<AuditItem[]>([
    {
      partId: "p-01",
      sku: "HKN-FRN-001",
      name: "Ön Fren Balata Takımı",
      oem: "5Q0698151B",
      countedQty: 11,
      shelf: "D1-A-04-02",
    },
  ]);
  const [submitted, setSubmitted] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);

  useEffect(() => {
    async function loadCatalog() {
      const live = await getPartsWithInventory();
      if (live && live.length > 0) setPartsCatalog(live);
    }
    loadCatalog();
  }, []);

  const shelves = ["D1-A-04-02", "D1-B-01-05", "D1-C-10-01", "D1-E-02-04"];

  const handleLookup = (code: string) => {
    const clean = code.trim().toLowerCase();
    const match = partsCatalog.find(
      (p) =>
        p.oem_number.toLowerCase() === clean ||
        ((p.sku || "") || p.hkn_sku || "").toLowerCase() === clean ||
        p.barcodes.some((b) => b.toLowerCase() === clean)
    );

    if (match) {
      setScannedPart(match);
      setBarcodeInput("");
      setNotification(null);
    } else {
      setScannedPart(null);
      setNotification(`"${code}" kodlu parça bulunamadı.`);
    }
  };

  const handleAddAuditItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scannedPart || countedQty === "" || countedQty < 0) return;

    const newItem: AuditItem = {
      partId: scannedPart.id,
      sku: (scannedPart.sku || scannedPart.hkn_sku || ""),
      name: scannedPart.name,
      oem: scannedPart.oem_number,
      countedQty: Number(countedQty),
      shelf: selectedShelf,
    };

    setAuditList((prev) => [newItem, ...prev.filter((item) => item.partId !== scannedPart.id)]);
    setScannedPart(null);
    setCountedQty(1);
    setNotification(`"${newItem.name}" sayım adedi (${newItem.countedQty} adet) kaydedildi.`);
  };

  const handleRemoveAuditItem = (partId: string) => {
    setAuditList((prev) => prev.filter((i) => i.partId !== partId));
  };

  const handleSendToAdmin = () => {
    if (auditList.length === 0) return;

    // LocalStorage ve Supabase kaydı oluştur
    const existing = JSON.parse(localStorage.getItem("hkn_submitted_audits") || "[]");
    const newRecord = {
      id: `audit-${Date.now()}`,
      date: new Date().toISOString(),
      shelf: selectedShelf,
      items: auditList,
    };
    localStorage.setItem("hkn_submitted_audits", JSON.stringify([newRecord, ...existing]));

    setSubmitted(true);
    setNotification("Kör sayım sonuçları başarıyla yönetici onay paneline iletildi.");
  };

  if (!isAuditOpen) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-6">
        <div className="w-20 h-20 mx-auto rounded-3xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shadow-inner">
          <Lock className="w-10 h-10 text-slate-500" />
        </div>
        <div className="space-y-2">
          <span className="px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold uppercase tracking-wider">
            Oturum Kapalı
          </span>
          <h2 className="text-2xl font-extrabold text-slate-900">Kör Sayım Modu Pasif</h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
            Yönetici henüz kör stok sayım oturumunu başlatmadı veya sayım kapatıldı. Sayım yetkisi ve başlatma işlemi yalnızca Yönetici Paneli üzerinden yapılmaktadır.
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm text-xs text-slate-500 max-w-md mx-auto flex items-center gap-3 text-left">
          <Info className="w-5 h-5 text-blue-500 flex-shrink-0" />
          <span>
            Yönetici bu oturumu açtığı anda bu ekran otomatik olarak sayım formuna dönüşecektir.
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      <BarcodeListener onScan={handleLookup} />
      {/* Üst Başlık & Güvenlik Bildirimi */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold mb-2">
            <EyeOff className="w-3.5 h-3.5" />
            <span>KÖR SAYIM MODU AKTİF</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 flex items-center gap-3">
            Depo Kör Stok Sayımı
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Sayım hilesini ve manipülasyonu önlemek için sistem mevcut stok adedini göstermez.
          </p>
        </div>

        {/* Raf Seçimi */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-600">Sayılan Raf:</span>
          <select
            value={selectedShelf}
            onChange={(e) => setSelectedShelf(e.target.value)}
            className="h-10 rounded-xl liquid-glass-input px-3 text-xs font-mono font-bold text-slate-900 outline-none"
          >
            {shelves.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Kör Sayım Uyarısı */}
      <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-900 flex items-start gap-3">
        <Info className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
        <div>
          <strong className="font-bold block">Kör Sayım Kuralı:</strong>
          Personel sadece raftaki fiziksel parçaları sayar ve adedini girer. Gerçek stok ile sayım arasındaki farklar (varyans) ve kayıplar yalnızca yönetici ekranında raporlanır.
        </div>
      </div>

      {/* Bildirim */}
      {notification && (
        <div className="p-3.5 rounded-2xl bg-slate-900 text-white text-xs font-semibold flex items-center gap-2 shadow-lg animate-in fade-in-50">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
          <span>{notification}</span>
        </div>
      )}

      {/* Sayım Giriş Formu */}
      <div className="p-6 rounded-3xl liquid-glass-card space-y-6">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
            <Input
              placeholder="Raftaki parçanın barkodunu veya OEM numarasını okutun..."
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleLookup(barcodeInput);
                }
              }}
              className="pl-10 h-11 liquid-glass-input text-xs font-mono uppercase text-slate-900 rounded-xl"
            />
          </div>
          <Button
            type="button"
            onClick={() => handleLookup(barcodeInput)}
            className="h-11 px-6 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs gap-2"
          >
            <QrCode className="w-4 h-4" />
            <span>Parçayı Getir</span>
          </Button>
        </div>

        {/* Okutulan Parça ve Sayım Girişi */}
        {scannedPart && (
          <form onSubmit={handleAddAuditItem} className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-4 animate-in fade-in-50">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <span className="px-2 py-0.5 rounded bg-slate-100 font-mono text-xs font-bold text-slate-800">
                  {scannedPart.hkn_sku}
                </span>
                <h3 className="text-base font-extrabold text-slate-900 mt-1">{scannedPart.name}</h3>
                <p className="text-xs text-slate-500 font-mono">OEM: {scannedPart.oem_number}</p>
              </div>

              {/* MEVCUT STOK GİZLİ ETİKETİ */}
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-bold text-slate-500">
                <EyeOff className="w-4 h-4" />
                <span>Mevcut Sistem Stoğu: GİZLİ</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="flex-1 space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  Rafta Sayılan Fiziksel Adet *
                </label>
                <Input
                  type="number"
                  min="0"
                  value={countedQty}
                  placeholder="0"
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setCountedQty(e.target.value === "" ? "" : Number(e.target.value))}
                  className="h-11 liquid-glass-input font-mono font-black text-lg text-slate-900 rounded-xl"
                  required
                />
              </div>

              <div className="sm:self-end">
                <Button
                  type="submit"
                  className="w-full sm:w-auto h-11 px-6 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-xs gap-2"
                >
                  <Save className="w-4 h-4" />
                  <span>Rafa Sayım Kaydet</span>
                </Button>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* Sayılan Parçalar Listesi */}
      <div className="p-6 rounded-3xl liquid-glass-card space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-slate-900">Bu Rafta Sayılan Parçalar</span>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-mono font-bold">
              {auditList.length} Kalem
            </span>
          </div>

          <Button
            type="button"
            onClick={handleSendToAdmin}
            disabled={auditList.length === 0 || submitted}
            className="h-10 px-4 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs gap-2 shadow-sm disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submitted ? "Yöneticiye İletildi ✓" : "Sayımı Yöneticiye Gönder"}</span>
          </Button>
        </div>

        {auditList.length === 0 ? (
          <div className="text-center py-10 text-slate-400 text-xs">
            Bu raf için henüz sayım girişi yapılmadı. Yukarıdan parça okutarak başlayın.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {auditList.map((item) => (
              <div key={item.partId} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <span className="font-bold text-sm text-slate-900">{item.name}</span>
                  <div className="flex items-center gap-3 text-xs text-slate-500 font-mono mt-0.5">
                    <span>SKU: {item.sku}</span>
                    <span>•</span>
                    <span>OEM: {item.oem}</span>
                    <span>•</span>
                    <span className="font-bold text-slate-700">Raf: {item.shelf}</span>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <span className="text-xs text-slate-400 block font-medium">Sayılan Adet</span>
                    <span className="text-lg font-black font-mono text-slate-900">{item.countedQty} Adet</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveAuditItem(item.partId)}
                    className="p-2 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
