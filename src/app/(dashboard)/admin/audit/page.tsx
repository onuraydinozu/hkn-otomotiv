"use client";

import React, { useState, useEffect } from "react";
import { MOCK_PARTS } from "@/lib/mock-data";
import { getPartsWithInventory, createCounterTransaction } from "@/lib/supabase/db-service";
import { Button } from "@/components/ui/button";
import { exportToExcel, printDocument } from "@/lib/export-utils";
import {
  ShieldAlert,
  Download,
  Printer,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  Layers,
  Sparkles,
  MapPin,
  TrendingDown,
  TrendingUp,
  RefreshCw,
  RotateCcw,
  X,
  XCircle,
  MessageSquare,
} from "lucide-react";

import { isBlindAuditActive, setBlindAuditActive } from "@/lib/app-state";

interface AuditComparison {
  id: string;
  sku: string;
  name: string;
  oem: string;
  shelf: string;
  systemStock: number;
  countedStock: number;
  variance: number;
  unitPrice: number;
  financialImpact: number;
}

export default function AdminAuditVariancePage() {
  const [auditActive, setAuditActive] = useState(true);
  const [comparisons, setComparisons] = useState<AuditComparison[]>([]);
  const [isApproved, setIsApproved] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Sayımı Reddet ve Yeniden Sayım Talep Etme Modalı
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const loadAuditComparisons = async () => {
    try {
      const liveParts = await getPartsWithInventory(true);
      let submittedAudits: any[] = [];

      // 1. Buluttan (Cloud KV) en güncel sayım sonuçlarını çek (Diğer telefonlardan gelen sayımlar)
      try {
        const res = await fetch("/api/cloud-sync?type=audit");
        if (res.ok) {
          const json = await res.json();
          if (json.success && Array.isArray(json.data) && json.data.length > 0) {
            submittedAudits = json.data;
            try {
              localStorage.setItem("hkn_submitted_audits", JSON.stringify(json.data));
            } catch {}
          }
        }
      } catch {}

      // Bulutta yoksa veya ağ hatasında yerel depolamadan oku
      if (!submittedAudits || submittedAudits.length === 0) {
        try {
          submittedAudits = JSON.parse(localStorage.getItem("hkn_submitted_audits") || "[]");
        } catch {}
      }

      if (!submittedAudits || submittedAudits.length === 0) {
        setComparisons([]);
        return;
      }

      const latestAudit = submittedAudits[0];
      const items = latestAudit?.items || [];

      const compList: AuditComparison[] = [];
      for (const it of items) {
        const matchedPart = liveParts.find(
          (p) => p.id === it.partId || p.sku === it.sku || p.oem_number === it.oem
        );
        const systemStock = matchedPart ? matchedPart.available_stock : 0;
        const countedStock = Number(it.countedQty) || 0;
        const variance = countedStock - systemStock;
        const unitPrice = matchedPart ? (matchedPart.sale_price_try || matchedPart.sale_price || 0) : 0;
        const financialImpact = variance * unitPrice;

        compList.push({
          id: matchedPart?.id || it.partId,
          sku: it.sku || matchedPart?.sku || "-",
          name: it.name || matchedPart?.name || "Bilinmeyen Parça",
          oem: it.oem || matchedPart?.oem_number || "-",
          shelf: it.shelf || latestAudit.shelf || "GENEL",
          systemStock,
          countedStock,
          variance,
          unitPrice,
          financialImpact,
        });
      }

      setComparisons(compList);
    } catch (err) {
      console.error("loadAuditComparisons error:", err);
    }
  };

  const syncAuditStateFromCloud = async () => {
    try {
      const res = await fetch("/api/cloud-sync?type=audit_state", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json().catch(() => null);
      if (json?.success && typeof json.data?.isActive === "boolean") {
        setAuditActive(json.data.isActive);
        if (typeof window !== "undefined") {
          localStorage.setItem("hkn_blind_audit_active", json.data.isActive ? "true" : "false");
        }
      }
    } catch {}
  };

  useEffect(() => {
    setAuditActive(isBlindAuditActive());
    void syncAuditStateFromCloud();
    void loadAuditComparisons();

    // 4 saniyede bir buluttan yeni sayım var mı diye otomatik kontrol et
    const pollTimer = setInterval(() => {
      if (typeof document !== "undefined" && !document.hidden) {
        void loadAuditComparisons();
      }
    }, 4000);

    const handleSync = () => {
      setAuditActive(isBlindAuditActive());
      void loadAuditComparisons();
    };

    window.addEventListener("hkn_blind_audit_changed", handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
      clearInterval(pollTimer);
      window.removeEventListener("hkn_blind_audit_changed", handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, []);

  // Toplam Mali Fark Hesabı
  const totalVarianceCost = comparisons.reduce((acc, c) => acc + c.financialImpact, 0);
  const totalMissingParts = comparisons.filter((c) => c.variance < 0).length;

  // 1. Excel (.xlsx) Fark Raporu İndir
  const handleExportVarianceExcel = async () => {
    const headers = ["SKU", "Parça Adı", "OEM No", "Raf", "Sistem Stoğu", "Sayılan Stok", "Varyans (Fark)", "Birim Fiyat (TL)", "Mali Etki (TL)"];
    const rows = comparisons.map((c) => [
      c.sku,
      c.name,
      c.oem,
      c.shelf,
      c.systemStock,
      c.countedStock,
      c.variance,
      c.unitPrice,
      c.financialImpact,
    ]);

    await exportToExcel({
      filename: `HKN_Kor_Sayim_Varyans_Raporu_${new Date().toISOString().slice(0, 10)}.xlsx`,
      sheetName: "Kör Sayım Varyans",
      headers,
      rows,
    });

    showToast("Kör sayım varyans raporu Excel (.xlsx) olarak indirildi.");
  };

  // 2. Resmi Varyans Raporu Yazdır / PDF
  const handlePrintAudit = () => {
    const headers = ["SKU / OEM", "Parça Tanımı", "Raf", "Sistem", "Sayılan", "Fark", "Mali Etki"];
    const rows = comparisons.map((c) => [
      `${c.sku} / ${c.oem}`,
      c.name,
      c.shelf,
      `${c.systemStock} ad`,
      `${c.countedStock} ad`,
      c.variance > 0 ? `+${c.variance}` : `${c.variance}`,
      `${c.financialImpact.toLocaleString("tr-TR")} ₺`,
    ]);

    printDocument({
      title: "Depo Kör Sayım ve Varyans Denetim Raporu",
      subtitle: "Fiziksel Sayım ile Sistem Stoğu Karşılaştırma Dökümü",
      badge: "DENETİM RAPORU",
      summaryCards: [
        { label: "Toplam Varyans", value: `${totalVarianceCost.toLocaleString("tr-TR")} ₺`, color: totalVarianceCost < 0 ? "#ef4444" : "#10b981" },
        { label: "Eksik Kalem", value: `${totalMissingParts} Kalem`, color: "#f59e0b" },
        { label: "Sayımı Yapılan", value: `${comparisons.length} Parça`, color: "#3b82f6" },
      ],
      headers,
      rows,
      footnote: "HKN Otomotiv İç Denetim ve Depo Kontrol Birimi.",
    });
  };

  // 2. Sayımı Onayla ve Sistem Stoklarını Düzelt
  const handleApproveAudit = async () => {
    setIsApproved(true);

    for (const c of comparisons) {
      if (c.variance !== 0) {
        await createCounterTransaction({
          part_id: c.id,
          sku: c.sku,
          oem_number: c.oem,
          type: c.variance > 0 ? "GIRIS" : "SATIS",
          payment_method: "NAKIT_KART",
          quantity: Math.abs(c.variance),
          unit_price: c.unitPrice || 0,
          total_price: Math.abs(c.financialImpact) || 0,
          shelf_code: c.shelf || "GENEL",
          notes: `Kör Sayım Düzeltmesi (Fark: ${c.variance > 0 ? "+" : ""}${c.variance} Adet)`,
          target_stock: c.countedStock,
        });
      }
    }

    try {
      localStorage.removeItem("hkn_submitted_audits");
    } catch {}

    // Buluttaki (Cloud KV) sayım sonuçlarını da temizle
    try {
      fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "audit", action: "clear" }),
      }).catch(() => {});
    } catch {}

    showToast("Kör sayım onaylandı! Sistem stokları sayım sonuçlarına göre otomatik eşitlendi.");
    loadAuditComparisons();
  };

  // 3. Sayımı Reddet ve Yeniden Sayım Talep Et
  const handleRejectAudit = async () => {
    const reasonText =
      rejectionReason.trim() ||
      "Yönetici sayım sonuçlarında yüksek tutarsızlık/varyans tespit etti. Lütfen bu rafı baştan sayınız.";
    const rejectedShelf = comparisons[0]?.shelf || "D1-A-04-02";

    const payload = {
      id: `rej-${Date.now()}`,
      rejectedAt: new Date().toISOString(),
      adminName: "Yönetici",
      shelf: rejectedShelf,
      reason: reasonText,
      itemCount: comparisons.length,
      totalVariance: comparisons.reduce((acc, c) => acc + c.variance, 0),
    };

    try {
      localStorage.setItem("hkn_audit_rejection_notice", JSON.stringify(payload));
      localStorage.removeItem("hkn_submitted_audits");
    } catch {}

    // Buluta (Cloud KV) ret bildirimini gönder ve sayımları temizle
    try {
      await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "audit_state",
          action: "save",
          payload: { rejectionNotice: payload },
        }),
      });

      await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "audit", action: "clear" }),
      });
    } catch {}

    // Event ve broadcast yayını (Personel ekranına anlık uyarı gitsin)
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("hkn_audit_rejected", { detail: payload }));
      window.dispatchEvent(new CustomEvent("hkn_notification_received", { detail: payload }));
      if (typeof BroadcastChannel !== "undefined") {
        try {
          const bc = new BroadcastChannel("hkn_audit_channel");
          bc.postMessage({ type: "AUDIT_REJECTED", payload });
          bc.close();
        } catch {}
      }
    }

    setIsRejectModalOpen(false);
    setRejectionReason("");
    showToast("Sayım reddedildi! Personele acil yeniden sayım talimatı iletildi.");
    loadAuditComparisons();
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      {/* Toast Bildirim */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-slate-900 text-white shadow-2xl animate-in slide-in-from-bottom-5">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Üst Başlık */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-200/80 border border-slate-300 text-slate-800 text-xs font-semibold mb-2">
            <ShieldAlert className="w-3.5 h-3.5 text-orange-600" />
            <span>KÖR SAYIM DENETİMİ & VARYANS ANALİZİ</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 flex items-center gap-3">
            Kör Sayım Fark & Kaçak Raporu
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Depo personelinin girdiği fiziksel sayım ile sistem stoklarının çapraz analizi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={handlePrintAudit}
            className="gap-2 text-xs font-semibold h-11 px-4 rounded-xl bg-white/80 hover:bg-white border-slate-200 text-slate-700 shadow-sm"
            title="Varyans raporunu A4 / PDF olarak yazdır"
          >
            <Printer className="w-4 h-4 text-slate-500" />
            <span>Yazdır / PDF</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={handleExportVarianceExcel}
            className="gap-2 text-xs font-semibold h-11 px-4 rounded-xl bg-white/80 hover:bg-white border-slate-200 text-slate-700 shadow-sm"
          >
            <Download className="w-4 h-4 text-slate-500" />
            <span>Fark Raporu (.xlsx)</span>
          </Button>

          {/* Sayımı Reddet ve Yeniden Sayım Talep Et Butonu */}
          <Button
            type="button"
            variant="outline"
            onClick={() => setIsRejectModalOpen(true)}
            disabled={isApproved || comparisons.length === 0}
            className="gap-2 text-xs font-bold h-11 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 shadow-sm transition-all active:scale-[0.98] disabled:opacity-50"
          >
            <RotateCcw className="w-4 h-4 text-rose-600" />
            <span>Sayımı Reddet ve Yeniden Sayım Talep Et</span>
          </Button>

          <Button
            type="button"
            onClick={handleApproveAudit}
            disabled={isApproved || comparisons.length === 0}
            className="gap-2 text-xs font-bold h-11 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white shadow-md disabled:opacity-60"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>{isApproved ? "Sayım Onaylandı ve İşlendi" : "Sayımı Onayla ve Eşitle"}</span>
          </Button>
        </div>
      </div>

      {/* Özet KPI Kartları ve KÖR SAYIM AÇ/KAPA ŞALTERİ */}
      <div className="p-6 rounded-3xl liquid-glass-card border-2 border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">DEPO KÖR SAYIM ŞALTERİ</span>
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
              auditActive ? "bg-emerald-100 text-emerald-800 border border-emerald-300 animate-pulse" : "bg-slate-200 text-slate-700"
            }`}>
              {auditActive ? "● AKTİF - SAYIM BAŞLATILDI" : "○ KAPALI - KİLİTLİ"}
            </span>
          </div>
          <h2 className="text-xl font-black text-slate-900">
            {auditActive ? "Depo Kör Sayım Oturumu Devam Ediyor" : "Kör Sayım Oturumu Kapalı"}
          </h2>
          <p className="text-xs text-slate-500 max-w-xl">
            {auditActive
              ? "Şalter AÇIK olduğu sürece saha personelinin stok adetlerini görmesi kilitlenir; personel sadece fiziksel adet girer."
              : "Şalter KAPALI iken saha personeli kör sayım yapamaz, normal depo operasyonuna devam eder."}
          </p>
        </div>

        {/* BÜYÜK AÇ / KAPA TOGGLE BUTONU */}
        <button
          type="button"
          onClick={() => {
            const next = !auditActive;
            setAuditActive(next);
            setBlindAuditActive(next);
            showToast(next ? "Kör Sayım Oturumu AÇILDI! Depo personeline bildirim iletildi." : "Kör Sayım Oturumu KAPATILDI.");
          }}
          className={`px-6 py-4 rounded-2xl font-black text-sm transition-all shadow-md flex items-center gap-3 ${
            auditActive
              ? "bg-rose-600 hover:bg-rose-700 text-white shadow-rose-600/20"
              : "bg-emerald-700 hover:bg-emerald-800 text-white shadow-emerald-700/20"
          }`}
        >
          <RefreshCw className={`w-5 h-5 ${auditActive ? "animate-spin" : ""}`} />
          <span>{auditActive ? "Kör Sayımı Durdur (Kapat)" : "Kör Sayımı Başlat (Aç)"}</span>
        </button>
      </div>

      {/* Özet KPI Kartları */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-3xl liquid-glass-card space-y-1">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Eksik / Kaçak Parça</span>
          <div className="flex items-center justify-between">
            <span className="text-3xl font-black text-rose-600 font-mono">{totalMissingParts} Kalem</span>
            <span className="p-2 rounded-xl bg-rose-50 text-rose-600 border border-rose-200">
              <TrendingDown className="w-5 h-5" />
            </span>
          </div>
          <p className="text-[11px] text-slate-400">Sistemde var görünen ancak rafta bulunamayan</p>
        </div>

        <div className="p-5 rounded-3xl liquid-glass-card space-y-1">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Net Mali Varyans</span>
          <div className="flex items-center justify-between">
            <span className={`text-3xl font-black font-mono ${totalVarianceCost < 0 ? "text-rose-600" : "text-emerald-700"}`}>
              {totalVarianceCost > 0 ? `+${totalVarianceCost.toLocaleString("tr-TR")} ₺` : `${totalVarianceCost.toLocaleString("tr-TR")} ₺`}
            </span>
            <span className="p-2 rounded-xl bg-slate-100 text-slate-700 border border-slate-200">
              <RefreshCw className="w-5 h-5" />
            </span>
          </div>
          <p className="text-[11px] text-slate-400">Eksik ve fazla parçaların toplam parasal dengesi</p>
        </div>

        <div className="p-5 rounded-3xl liquid-glass-card space-y-1">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Denetim Durumu</span>
          <div className="flex items-center justify-between">
            <span className="text-2xl font-black text-slate-900 font-mono">
              {isApproved ? "ONAYLANDI" : "ONAY BEKLİYOR"}
            </span>
            <span className={`p-2 rounded-xl border ${isApproved ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>
              <CheckCircle2 className="w-5 h-5" />
            </span>
          </div>
          <p className="text-[11px] text-slate-400">Merkez Depo (D1) kör sayım oturumu</p>
        </div>
      </div>

      {/* Varyans Tablosu */}
      <div className="rounded-3xl liquid-glass-card overflow-hidden">
        <div className="p-5 border-b border-slate-200/70 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">Kör Sayım Detaylı Fark Tablosu</h3>
            <p className="text-xs text-slate-500">Kırmızı satırlar eksik stok (kaçak) uyarısıdır.</p>
          </div>
          <span className="text-xs font-mono font-bold text-slate-500">{comparisons.length} Kalem Denetlendi</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/80 border-b border-slate-200 text-xs font-bold text-slate-600">
              <tr>
                <th className="px-5 py-3.5">Parça Bilgisi</th>
                <th className="px-5 py-3.5">Raf</th>
                <th className="px-5 py-3.5">Kayıtlı Sistem Stoğu</th>
                <th className="px-5 py-3.5">Personelin Saydığı</th>
                <th className="px-5 py-3.5">Fark (Varyans)</th>
                <th className="px-5 py-3.5">Mali Etki</th>
                <th className="px-5 py-3.5">Durum</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {comparisons.map((c) => {
                const isDeficit = c.variance < 0;
                const isSurplus = c.variance > 0;
                const isMatch = c.variance === 0;

                return (
                  <tr key={c.id} className={`transition-colors ${isDeficit ? "bg-rose-50/40 hover:bg-rose-50/60" : "hover:bg-white/80"}`}>
                    <td className="px-5 py-4">
                      <span className="font-bold text-slate-900 block">{c.name}</span>
                      <span className="text-xs font-mono text-slate-500">{c.sku} • OEM: {c.oem}</span>
                    </td>
                    <td className="px-5 py-4">
                      <span className="inline-flex items-center gap-1 font-mono font-bold text-xs bg-white px-2 py-1 rounded-md border border-slate-200 shadow-sm">
                        <MapPin className="w-3 h-3 text-orange-600" />
                        {c.shelf}
                      </span>
                    </td>
                    <td className="px-5 py-4 font-mono font-bold text-slate-800">
                      {c.systemStock} Adet
                    </td>
                    <td className="px-5 py-4 font-mono font-black text-slate-900 text-base">
                      {c.countedStock} Adet
                    </td>
                    <td className="px-5 py-4 font-mono font-black">
                      {isDeficit ? (
                        <span className="text-rose-600">{c.variance} Adet</span>
                      ) : isSurplus ? (
                        <span className="text-blue-600">+{c.variance} Adet</span>
                      ) : (
                        <span className="text-emerald-600">0</span>
                      )}
                    </td>
                    <td className="px-5 py-4 font-mono font-bold text-slate-900">
                      {c.financialImpact < 0 ? (
                        <span className="text-rose-600">{c.financialImpact.toLocaleString("tr-TR")} ₺</span>
                      ) : c.financialImpact > 0 ? (
                        <span className="text-emerald-700">+{c.financialImpact.toLocaleString("tr-TR")} ₺</span>
                      ) : (
                        <span className="text-slate-500">0,00 ₺</span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      {isDeficit ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                          <AlertTriangle className="w-3 h-3" /> Eksik / Kaçak
                        </span>
                      ) : isSurplus ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                          Fazla Stok
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          Birebir Uyuştu
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {comparisons.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <FileSpreadsheet className="w-8 h-8 text-slate-300" />
                      <span className="text-sm font-semibold text-slate-600">Henüz kaydedilmiş sayım farkı bulunmuyor</span>
                      <span className="text-xs text-slate-400">Depo personeli sayım yaptıkça sayım farkları burada listelenir.</span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sayımı Reddet ve Yeniden Sayım İste Modalı */}
      {isRejectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in-50">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-lg max-h-[90vh] overflow-y-auto w-full shadow-2xl border border-slate-100 space-y-5 animate-in zoom-in-95 duration-150">
            <div className="flex items-start justify-between">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-100 text-rose-900 text-xs font-bold border border-rose-200">
                  <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                  <span>SAYIM İPTALİ & YENİDEN SAYIM EMRİ</span>
                </div>
                <h3 className="text-xl font-black text-slate-900 mt-1">Sayımı Reddet ve Yeniden Sayım İste</h3>
                <p className="text-xs text-slate-500">
                  Mevcut sayım sonuçları personele iade edilecek ve personelin ekranında kırmızı acil uyarı çıkacaktır.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsRejectModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200 text-xs text-amber-900 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                <span>Tespit Edilen Sayım Özeti:</span>
              </div>
              <div className="pl-5 text-slate-700">
                • İncelenen Parça Sayısı: <strong>{comparisons.length} Kalem</strong><br />
                • Sayılan Raf: <strong>{comparisons[0]?.shelf || "Genel"}</strong><br />
                • Toplam Mali Tutarsızlık: <strong>{totalVarianceCost.toLocaleString("tr-TR")} ₺</strong>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">
                Personele İletilecek Reddetme Notu & Talimat:
              </label>
              <textarea
                rows={3}
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="Örn: Raf D1-A-04-02 sayımında yüksek tutarsızlık tespit edildi. Lütfen kutu içlerini ve üst rafları kontrol ederek baştan sayınız."
                className="w-full p-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition-all resize-none font-medium"
              />
            </div>

            <div className="flex items-center gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsRejectModalOpen(false)}
                className="flex-1 h-12 rounded-xl text-slate-600 font-semibold"
              >
                Vazgeç
              </Button>
              <Button
                type="button"
                onClick={handleRejectAudit}
                className="flex-1 h-12 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs shadow-md gap-2 transition-all"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Sayımı Reddet ve Personele İlet</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
