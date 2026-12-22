"use client";

import React, { useState, useEffect } from "react";
import { MOCK_PARTS } from "@/lib/mock-data";
import { getPartsWithInventory, getCachedParts, matchPart } from "@/lib/supabase/db-service";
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
  Lock,
  AlertTriangle,
  RotateCcw,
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

  // Yönetici Sayım Reddi ve Yeniden Sayım Talebi Bildirimi
  const [rejectionNotice, setRejectionNotice] = useState<{
    id?: string;
    rejectedAt?: string;
    adminName?: string;
    shelf?: string;
    reason?: string;
    itemCount?: number;
    totalVariance?: number;
  } | null>(null);

  const checkRejectionNotice = async () => {
    try {
      const stored = localStorage.getItem("hkn_audit_rejection_notice");
      if (stored) {
        const parsed = JSON.parse(stored);
        setRejectionNotice(parsed);
        setSubmitted(false);
      } else {
        setRejectionNotice(null);
      }
    } catch {
      setRejectionNotice(null);
    }

    // Bulut kontrolü (Cloud KV senkronizasyonu)
    try {
      const res = await fetch("/api/cloud-sync?type=audit_state");
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          if (json.data.isActive !== undefined) {
            setIsAuditOpen(Boolean(json.data.isActive));
          }
          if (json.data.rejectionNotice) {
            setRejectionNotice(json.data.rejectionNotice);
            setSubmitted(false);
            try {
              localStorage.setItem("hkn_audit_rejection_notice", JSON.stringify(json.data.rejectionNotice));
            } catch {}
          }
        }
      }
    } catch {}
  };

  useEffect(() => {
    setIsAuditOpen(isBlindAuditActive());
    void checkRejectionNotice();

    // 4 saniyede bir buluttan güncel sayım durumu ve ret bildirimini kontrol et
    const pollTimer = setInterval(() => {
      void checkRejectionNotice();
    }, 4000);

    const handleSync = () => {
      setIsAuditOpen(isBlindAuditActive());
      void checkRejectionNotice();
    };

    const handleAuditRejected = (e: any) => {
      if (e?.detail) {
        setRejectionNotice(e.detail);
        setSubmitted(false);
      } else {
        void checkRejectionNotice();
      }
    };

    window.addEventListener("hkn_blind_audit_changed", handleSync);
    window.addEventListener("hkn_audit_rejected", handleAuditRejected);
    window.addEventListener("storage", handleSync);

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        bc = new BroadcastChannel("hkn_audit_channel");
        bc.onmessage = (event) => {
          if (event.data?.type === "AUDIT_REJECTED") {
            setRejectionNotice(event.data.payload);
            setSubmitted(false);
          }
        };
      } catch {}
    }

    return () => {
      clearInterval(pollTimer);
      window.removeEventListener("hkn_blind_audit_changed", handleSync);
      window.removeEventListener("hkn_audit_rejected", handleAuditRejected);
      window.removeEventListener("storage", handleSync);
      if (bc) bc.close();
    };
  }, []);

  const [selectedShelf, setSelectedShelf] = useState("D1-A-04-02");
  const [barcodeInput, setBarcodeInput] = useState("");
  const [countedQty, setCountedQty] = useState<number | "">("");
  const [scannedPart, setScannedPart] = useState<PartWithInventory | null>(null);
  const [partsCatalog, setPartsCatalog] = useState<PartWithInventory[]>(() => getCachedParts() || []);
  const [auditList, setAuditList] = useState<AuditItem[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);

  const handleDismissRejectionAndRecount = () => {
    try {
      localStorage.removeItem("hkn_audit_rejection_notice");
    } catch {}
    // Buluttan da ret bildirimini temizle
    try {
      fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "audit_state",
          action: "save",
          payload: { rejectionNotice: null },
        }),
      }).catch(() => {});
    } catch {}

    setRejectionNotice(null);
    setSubmitted(false);
    setAuditList([]);
    setNotification("Yeniden sayım oturumu başlatıldı. Lütfen raftaki parçaları dikkatle tekrar okutunuz.");
  };

  useEffect(() => {
    async function loadCatalog() {
      const live = await getPartsWithInventory();
      if (live && live.length > 0) setPartsCatalog(live);
    }
    loadCatalog();
  }, []);

  const shelves = ["D1-A-04-02", "D1-B-01-05", "D1-C-10-01", "D1-E-02-04"];

  const handleLookup = (code: string) => {
    const clean = code.trim();
    const match = partsCatalog.find((p) => matchPart(p, clean));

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

  const handleSendToAdmin = async () => {
    if (auditList.length === 0) return;

    const newRecord = {
      id: `audit-${Date.now()}`,
      date: new Date().toISOString(),
      shelf: selectedShelf,
      items: auditList,
    };

    // LocalStorage ve Bulut (Cloud KV) kaydı oluştur
    try {
      const existing = JSON.parse(localStorage.getItem("hkn_submitted_audits") || "[]");
      const safeExisting = Array.isArray(existing) ? existing : [];
      localStorage.setItem("hkn_submitted_audits", JSON.stringify([newRecord, ...safeExisting].slice(0, 50)));
    } catch {}

    // Buluta (Cloud KV) anında gönder — Yönetici Mac / diğer cihazlarda anında görünsün
    try {
      await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "audit",
          action: "append",
          payload: newRecord,
        }),
      });

      // Eski ret uyarısını temizle
      await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "audit_state",
          action: "save",
          payload: { rejectionNotice: null },
        }),
      });
    } catch {}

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

      {/* YÖNETİCİ SAYIM REDDİ & YENİDEN SAYIM UYARISI */}
      {rejectionNotice && (
        <div className="p-5 rounded-3xl bg-rose-50 border-2 border-rose-300 text-rose-900 shadow-xl space-y-3 animate-in slide-in-from-top-4 duration-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-rose-200 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-rose-600 text-white shadow-md animate-pulse">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-rose-600 block">
                  ACİL TALİMAT
                </span>
                <h3 className="text-base font-black text-rose-950">
                  Yönetici Sayımı Reddetti & Yeniden Sayım İstedi!
                </h3>
              </div>
            </div>
            {rejectionNotice.rejectedAt && (
              <span className="text-xs font-mono text-rose-700 font-bold bg-white/90 px-3 py-1 rounded-xl border border-rose-200 self-start sm:self-auto shadow-xs">
                Saat: {new Date(rejectionNotice.rejectedAt).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}
              </span>
            )}
          </div>

          <div className="p-3.5 rounded-2xl bg-white/90 border border-rose-200 text-xs space-y-1 shadow-sm">
            <span className="font-bold text-rose-900 block">
              Yönetici Notu ve Red Gerekçesi:
            </span>
            <p className="text-slate-800 text-sm font-semibold italic">
              "{rejectionNotice.reason || "Sayım adetlerinde tutarsızlık var, lütfen tekrar sayınız."}"
            </p>
            {rejectionNotice.shelf && (
              <p className="text-[11px] text-slate-500 font-mono mt-1">
                İlgili Raf: <strong>{rejectionNotice.shelf}</strong>
              </p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-xs text-rose-700 font-medium">
              Önceki sayım iptal edilmiştir. Lütfen raftaki ürünleri baştan sayarak doğru adetleri tekrar giriniz.
            </p>
            <Button
              type="button"
              onClick={handleDismissRejectionAndRecount}
              className="h-11 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs gap-2 shadow-md transition-all active:scale-[0.98]"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Anladım, Yeniden Sayıma Başla</span>
            </Button>
          </div>
        </div>
      )}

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
