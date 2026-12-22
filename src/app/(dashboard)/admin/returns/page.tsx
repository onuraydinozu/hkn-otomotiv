"use client";

import React, { useEffect, useState } from "react";
import {
  RotateCcw,
  Plus,
  ShieldAlert,
  CheckCircle2,
  PackageCheck,
  Trash2,
  X,
  Search,
  Printer,
  Download,
  Camera,
  ExternalLink,
  Copy,
  Check,
  Sliders,
  MessageSquare,
  Eye,
  Inbox,
  Bell,
  Smartphone,
} from "lucide-react";
import { subscribeToPushNotifications } from "@/lib/push-client";
import {
  getPartsWithInventory,
  getAccounts,
  createCounterTransaction,
  adjustAccountBalance,
  AccountRecord,
} from "@/lib/supabase/db-service";
import { PartWithInventory } from "@/types/inventory";
import { appendCustomLedgerTransaction } from "@/lib/account-ledger-service";
import { getActiveUserName } from "@/lib/audit-service";
import { exportToExcel, printDocument } from "@/lib/export-utils";
import type { ReturnRecord, ReturnPortalSettings } from "@/app/actions/cloudStore";

export default function AdminReturnsPage() {
  const [returns, setReturns] = useState<ReturnRecord[]>([]);
  const [parts, setParts] = useState<PartWithInventory[]>([]);
  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterCond, setFilterCond] = useState<"ALL" | "SAGLAM_STOGA" | "ARIZALI_KARANTINA">("ALL");
  const [sourceTab, setSourceTab] = useState<"ALL" | "PORTAL">("ALL");
  const [searchQ, setSearchQ] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  // Müşteri Portalı Ayarları (Yönetici Aç/Kapa)
  const [portalSettings, setPortalSettings] = useState<ReturnPortalSettings>({
    portalEnabled: true,
    allowReturnRequest: true,
    allowPhotoUpload: true,
    allowTracking: true,
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [copiedPortalUrl, setCopiedPortalUrl] = useState(false);
  const [adminPushLoading, setAdminPushLoading] = useState(false);
  const [adminPushEnabled, setAdminPushEnabled] = useState(false);

  // Müşteri Talebi İnceleme & Yanıt Modalı
  const [reviewTarget, setReviewTarget] = useState<ReturnRecord | null>(null);
  const [reviewStatus, setReviewStatus] = useState<ReturnRecord["status"]>("INCELENIYOR");
  const [reviewNote, setReviewNote] = useState("");
  const [savingReview, setSavingReview] = useState(false);
  const [zoomPhoto, setZoomPhoto] = useState<string | null>(null);

  // Yeni İade Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [partSearch, setPartSearch] = useState("");
  const [selectedPart, setSelectedPart] = useState<PartWithInventory | null>(null);
  const [customPartName, setCustomPartName] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [unitPrice, setUnitPrice] = useState<number>(0);
  const [accountId, setAccountId] = useState("");
  const [condition, setCondition] = useState<"SAGLAM_STOGA" | "ARIZALI_KARANTINA">("SAGLAM_STOGA");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [retRes, setRes, pList, aList] = await Promise.all([
        fetch("/api/cloud-sync?type=returns", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        fetch("/api/cloud-sync?type=return_portal_settings", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        getPartsWithInventory(false).catch(() => []),
        getAccounts(false).catch(() => []),
      ]);
      if (retRes?.success && Array.isArray(retRes.data)) {
        setReturns(retRes.data);
      }
      if (setRes?.success && setRes.data) {
        setPortalSettings(setRes.data);
      }
      setParts(Array.isArray(pList) ? pList : []);
      setAccounts(Array.isArray(aList) ? aList : []);
    } finally {
      setLoading(false);
    }
  };

  const togglePortalSetting = async (
    key: "portalEnabled" | "allowReturnRequest" | "allowPhotoUpload" | "allowTracking"
  ) => {
    const next: ReturnPortalSettings = {
      ...portalSettings,
      [key]: !portalSettings[key],
    };
    setPortalSettings(next);
    setSavingSettings(true);
    try {
      const res = await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "return_portal_settings",
          action: "save",
          payload: next,
        }),
      });
      const json = await res.json().catch(() => null);
      if (json?.success && json.data) {
        setPortalSettings(json.data);
        showToast("Müşteri İade Portalı ayarları güncellendi.");
      } else {
        showToast("Ayar kaydedilemedi (yetki hatası olabilir).");
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const openReviewModal = (rec: ReturnRecord) => {
    setReviewTarget(rec);
    setReviewStatus(rec.status);
    setReviewNote(rec.adminNote || "");
  };

  const handleSaveReview = async () => {
    if (!reviewTarget) return;
    setSavingReview(true);
    try {
      const res = await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "returns",
          action: "updateStatus",
          payload: {
            id: reviewTarget.id,
            status: reviewStatus,
            adminNote: reviewNote.trim(),
          },
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        showToast(json?.error || "Talep güncellenemedi (yetki veya bağlantı hatası).");
        return;
      }

      if (Array.isArray(json.data)) {
        setReturns(json.data);
      } else {
        setReturns((prev) =>
          prev.map((r) =>
            r.id === reviewTarget.id
              ? { ...r, status: reviewStatus, adminNote: reviewNote.trim(), updatedAt: new Date().toISOString() }
              : r
          )
        );
      }

      // Müşteri portalı iadesi ilk kez STOGA_ALINDI yapıldıysa eşleşen envanter parçasının stoğunu otomatik artır
      let stockNote = "";
      if (reviewStatus === "STOGA_ALINDI" && reviewTarget.status !== "STOGA_ALINDI") {
        const targetSku = (reviewTarget.sku || "").trim().toLowerCase();
        const targetOem = (reviewTarget.oem_number || "").trim().toLowerCase();
        const matchedPart = parts.find((p) => {
          if (reviewTarget.partId && p.id === reviewTarget.partId) return true;
          if (targetSku && ((p.sku || "").toLowerCase() === targetSku || (p.hkn_sku || "").toLowerCase() === targetSku)) {
            return true;
          }
          if (targetOem && (p.oem_number || "").toLowerCase() === targetOem) return true;
          return false;
        });

        if (matchedPart && reviewTarget.quantity > 0) {
          await createCounterTransaction({
            part_id: matchedPart.id,
            part_name: matchedPart.name,
            sku: matchedPart.sku || matchedPart.hkn_sku,
            oem_number: matchedPart.oem_number,
            type: "RETURN_IN",
            payment_method: "CARI",
            quantity: reviewTarget.quantity,
            unit_price: Number(reviewTarget.unitPrice || matchedPart.sale_price || 0),
            total_price: Number(reviewTarget.totalAmount || 0),
            notes: `Portal İadesi Stoğa Alındı (${reviewTarget.trackingCode || reviewTarget.id.slice(-8)}): ${reviewTarget.reason}`,
          });
          stockNote = " ve eşleşen parça stoğa eklendi.";
        } else {
          stockNote = " (Envanterde SKU/OEM eşleşmediği için stoğu manuel güncelleyebilirsiniz).";
        }
      }

      setReviewTarget(null);
      showToast(`Talep durumu ve müşteri yanıtı kaydedildi${stockNote}`);
    } catch {
      showToast("Sunucuya bağlanılamadı, değişiklik kaydedilmedi.");
    } finally {
      setSavingReview(false);
    }
  };

  const handleEnableAdminPush = async () => {
    setAdminPushLoading(true);
    try {
      const res = await subscribeToPushNotifications({ role: "admin" });
      if (res.ok) setAdminPushEnabled(true);
      showToast(res.message);
    } finally {
      setAdminPushLoading(false);
    }
  };

  const openCustomerSms = (rec: ReturnRecord) => {
    const digits = (rec.customerPhone || "").replace(/\D/g, "");
    const phone = digits.length >= 10 ? `0${digits.slice(-10)}` : "";
    const statusLabels: Record<ReturnRecord["status"], string> = {
      TALEP_ALINDI: "Talep Alindi",
      INCELENIYOR: "Inceleniyor",
      ONAYLANDI: "Onaylandi",
      STOGA_ALINDI: "Onaylandi & Stoga Alindi",
      ACIK: "Garanti / Karantina Incelemesinde",
      TEDARIKCIYE_IADE: "Tedarikciye / Garantiye Gonderildi",
      REDDEDILDI: "Reddedildi",
    };
    const code = rec.trackingCode || rec.id.slice(-8).toUpperCase();
    const msg = `HKN OTOMOTIV: ${code} nolu iade talebinizin durumu "${statusLabels[rec.status] || rec.status}" olarak guncellendi.${
      rec.adminNote ? ` Not: ${rec.adminNote}` : ""
    } Takip: https://hknotomotiv.shop/iade?code=${code}`;
    window.location.href = `sms:${phone}?&body=${encodeURIComponent(msg)}`;
  };

  const notifyCustomerWhatsApp = (rec: ReturnRecord) => {
    const digits = (rec.customerPhone || "").replace(/\D/g, "");
    const phone =
      digits.length >= 10
        ? digits.startsWith("90")
          ? digits
          : `90${digits.slice(-10)}`
        : "905382015058";
    const statusLabels: Record<ReturnRecord["status"], string> = {
      TALEP_ALINDI: "Talep Alındı",
      INCELENIYOR: "İnceleniyor",
      ONAYLANDI: "Onaylandı",
      STOGA_ALINDI: "Onaylandı & Stoğa Alındı",
      ACIK: "Garanti / Karantina İncelemesinde",
      TEDARIKCIYE_IADE: "Tedarikçiye / Garantiye Gönderildi",
      REDDEDILDI: "Reddedildi",
    };
    const msg = [
      `*HKN OTOMOTİV — İADE DURUM BİLDİRİMİ*`,
      `Takip Kodu: *${rec.trackingCode || rec.id.slice(-8).toUpperCase()}*`,
      `Parça: ${rec.partName} (${rec.quantity} Adet)`,
      `Güncel Durum: *${statusLabels[rec.status] || rec.status}*`,
      ...(rec.adminNote ? [`Not: ${rec.adminNote}`] : []),
      `Canlı takip: https://hknotomotiv.shop/iade`,
    ].join("\n");
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  };

  useEffect(() => {
    loadData();
  }, []);

  const matchedParts = partSearch.trim()
    ? parts
        .filter((p) => {
          const q = partSearch.trim().toLowerCase();
          return (
            (p.name || "").toLowerCase().includes(q) ||
            (p.sku || p.hkn_sku || "").toLowerCase().includes(q) ||
            (p.oem_number || "").toLowerCase().includes(q)
          );
        })
        .slice(0, 6)
    : [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const partName = selectedPart?.name || customPartName.trim();
    if (!partName || quantity <= 0) return;
    setSubmitting(true);
    try {
      const totalAmount = Math.round(quantity * (Number(unitPrice) || 0) * 100) / 100;
      const matchedAcc = accounts.find((a) => a.id === accountId);
      const now = new Date();
      const randCode = Math.floor(1000 + Math.random() * 9000);
      const rec: ReturnRecord = {
        id: `ret-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
        trackingCode: `HKN-IADE-${randCode}`,
        source: "INTERNAL",
        partId: selectedPart?.id,
        partName,
        sku: selectedPart?.sku || selectedPart?.hkn_sku,
        oem_number: selectedPart?.oem_number,
        quantity,
        unitPrice: Number(unitPrice) || 0,
        totalAmount,
        accountId: matchedAcc?.id,
        accountName: matchedAcc?.name,
        customerName: matchedAcc?.name,
        customerPhone: matchedAcc?.phone || undefined,
        condition,
        status: condition === "SAGLAM_STOGA" ? "STOGA_ALINDI" : "ACIK",
        reason: reason.trim() || (condition === "SAGLAM_STOGA" ? "Müşteri iadesi (Sağlam)" : "Arızalı / Garanti iadesi"),
        createdBy: getActiveUserName() || "Yönetici",
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };

      // 1. Buluta iade kaydını yaz
      const apiRes = await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "returns", action: "append", payload: rec }),
      });
      const apiJson = await apiRes.json().catch(() => null);
      if (apiJson?.success && Array.isArray(apiJson.data)) {
        setReturns(apiJson.data);
      } else {
        setReturns((prev) => [rec, ...prev]);
      }

      // 2. Sağlam ise stoğa otomatik geri ekle
      if (condition === "SAGLAM_STOGA" && selectedPart) {
        await createCounterTransaction({
          part_id: selectedPart.id,
          part_name: selectedPart.name,
          sku: selectedPart.sku || selectedPart.hkn_sku,
          oem_number: selectedPart.oem_number,
          type: "RETURN_IN",
          payment_method: "CARI",
          quantity,
          unit_price: Number(unitPrice) || 0,
          total_price: totalAmount,
          notes: `Sağlam İade Stoğa Alındı: ${rec.reason}`,
        });
      }

      // 3. Cari seçildiyse ve tutar > 0 ise bakiyesinden otomatik düş
      if (matchedAcc && totalAmount > 0) {
        const resBal = await adjustAccountBalance(matchedAcc.id, -totalAmount);
        appendCustomLedgerTransaction({
          id: `led-ret-${now.getTime()}`,
          accountId: matchedAcc.id,
          date: now.toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" }),
          time: now.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" }),
          type: "BAKIYE_DUSUMU",
          title: `Parça İadesi: ${partName} (${quantity} Adet)`,
          description: rec.reason,
          documentNo: rec.id.slice(-8).toUpperCase(),
          debit: 0,
          credit: totalAmount,
          balanceAfter: resBal.newBalance,
          paymentMethod: "CARI",
          authorizedBy: rec.createdBy,
        });
      }

      setModalOpen(false);
      setSelectedPart(null);
      setCustomPartName("");
      setPartSearch("");
      setQuantity(1);
      setUnitPrice(0);
      setAccountId("");
      setReason("");
      showToast(
        condition === "SAGLAM_STOGA"
          ? "İade kaydedildi ve sağlam parça stoğa geri eklendi."
          : "Arızalı parça Karantina / Garanti listesine eklendi."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (id: string, status: ReturnRecord["status"]) => {
    const prevList = returns;
    setReturns((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    try {
      const res = await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "returns", action: "updateStatus", payload: { id, status } }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setReturns(prevList);
        showToast(json?.error || "İade durumu güncellenemedi.");
        return;
      }
      if (Array.isArray(json.data)) setReturns(json.data);
      showToast("İade durumu güncellendi.");
    } catch {
      setReturns(prevList);
      showToast("Sunucuya bağlanılamadı, durum güncellenemedi.");
    }
  };

  const handleDelete = async (id: string) => {
    const prevList = returns;
    setReturns((prev) => prev.filter((r) => r.id !== id));
    try {
      const res = await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "returns", action: "delete", payload: { id } }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setReturns(prevList);
        showToast(json?.error || "İade kaydı silinemedi.");
        return;
      }
      showToast("İade kaydı silindi.");
    } catch {
      setReturns(prevList);
      showToast("Sunucuya bağlanılamadı, kayıt silinemedi.");
    }
  };

  const portalReturns = returns.filter((r) => r.source === "CUSTOMER_PORTAL");
  const pendingPortalCount = portalReturns.filter(
    (r) => r.status === "TALEP_ALINDI" || r.status === "INCELENIYOR"
  ).length;

  const filtered = returns.filter((r) => {
    if (sourceTab === "PORTAL" && r.source !== "CUSTOMER_PORTAL") return false;
    if (filterCond !== "ALL" && r.condition !== filterCond) return false;
    if (!searchQ.trim()) return true;
    const q = searchQ.toLowerCase();
    return (
      r.partName.toLowerCase().includes(q) ||
      (r.sku || "").toLowerCase().includes(q) ||
      (r.oem_number || "").toLowerCase().includes(q) ||
      (r.trackingCode || "").toLowerCase().includes(q) ||
      (r.customerName || "").toLowerCase().includes(q) ||
      (r.customerPhone || "").toLowerCase().includes(q) ||
      (r.accountName || "").toLowerCase().includes(q) ||
      r.reason.toLowerCase().includes(q)
    );
  });

  const healthyCount = returns.filter((r) => r.condition === "SAGLAM_STOGA").length;
  const quarantineCount = returns.filter((r) => r.condition === "ARIZALI_KARANTINA" && r.status === "ACIK").length;
  const totalReturnValue = returns.reduce((s, r) => s + (Number(r.totalAmount) || 0), 0);

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-slate-900 text-white shadow-2xl">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span className="text-xs font-semibold">{toast}</span>
        </div>
      )}

      {/* Başlık */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold mb-2">
            <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
            <span>İADE, GARANTİ & KARANTİNA TAKİBİ</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
            Parça İade & Karantina Yönetimi
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Sağlam iadeleri stoğa ve cari bakiyeye otomatik işleyin; arızalı/garantili parçaları karantinada takip edin.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() =>
              printDocument({
                title: "Parça İade ve Karantina Raporu",
                subtitle: "HKN Otomotiv Garanti & İade Birimi",
                badge: "İADE RAPORU",
                summaryCards: [
                  { label: "Toplam İade", value: `${returns.length} Kayıt`, color: "#3b82f6" },
                  { label: "Stoğa Alınan", value: `${healthyCount} Adet`, color: "#10b981" },
                  { label: "Aktif Karantina", value: `${quarantineCount} Adet`, color: "#ef4444" },
                  { label: "Toplam Tutar", value: `${totalReturnValue.toLocaleString("tr-TR")} ₺`, color: "#f59e0b" },
                ],
                headers: ["Tarih", "Parça", "Adet", "Tutar", "Cari", "Durum", "Sebep"],
                rows: filtered.map((r) => [
                  new Date(r.createdAt).toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" }),
                  `${r.partName}${r.sku ? ` (${r.sku})` : ""}`,
                  r.quantity,
                  `${r.totalAmount.toLocaleString("tr-TR")} ₺`,
                  r.accountName || "-",
                  r.condition === "SAGLAM_STOGA" ? "Stoğa Alındı" : r.status === "TEDARIKCIYE_IADE" ? "Tedarikçiye İade" : "Karantinada",
                  r.reason,
                ]),
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold shadow-xs"
          >
            <Printer className="w-4 h-4 text-indigo-600" />
            <span>PDF</span>
          </button>

          <button
            type="button"
            onClick={() =>
              exportToExcel({
                filename: `HKN_Iade_Karantina_${new Date().toISOString().slice(0, 10)}.xlsx`,
                sheetName: "İade & Karantina",
                headers: ["Tarih", "Parça", "SKU", "OEM", "Adet", "Birim Fiyat", "Toplam", "Cari", "Tür", "Durum", "Sebep"],
                rows: filtered.map((r) => [
                  new Date(r.createdAt).toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" }),
                  r.partName,
                  r.sku || "-",
                  r.oem_number || "-",
                  r.quantity,
                  r.unitPrice,
                  r.totalAmount,
                  r.accountName || "-",
                  r.condition === "SAGLAM_STOGA" ? "Sağlam (Stoğa)" : "Arızalı (Karantina)",
                  r.status,
                  r.reason,
                ]),
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold shadow-xs"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>Excel</span>
          </button>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-md"
          >
            <Plus className="w-4 h-4 text-orange-400" />
            <span>Yeni İade Kaydı</span>
          </button>
        </div>
      </div>

      {/* MÜŞTERİ İADE PORTALI YÖNETİCİ KONTROL PANELİ (AÇ / KAPA) */}
      <div className="p-5 rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 text-white shadow-lg border border-slate-700/80 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-orange-500/20 border border-orange-400/30 text-orange-400">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-black tracking-tight">
                  Müşteri İade & Takip Portalı Kontrolü
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                    portalSettings.portalEnabled
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/30"
                      : "bg-rose-500/20 text-rose-300 border border-rose-400/30"
                  }`}
                >
                  {portalSettings.portalEnabled ? "AKTİF" : "KAPALI"}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Müşteri panelindeki iade talebi, görsel yükleme ve durum takip özelliklerini anlık açıp kapatabilirsiniz.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={adminPushLoading}
              onClick={handleEnableAdminPush}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition ${
                adminPushEnabled
                  ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-300"
                  : "bg-indigo-500/20 hover:bg-indigo-500/30 border-indigo-400/40 text-indigo-200"
              }`}
              title="Yeni müşteri iadesi geldiğinde bu cihaza anlık mobil bildirim gönderilsin"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>
                {adminPushLoading
                  ? "Açılıyor..."
                  : adminPushEnabled
                  ? "Mobil Bildirim Aktif ✓"
                  : "Yönetici Bildirimini Aç"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                const url = `${window.location.origin}/iade`;
                navigator.clipboard?.writeText(url);
                setCopiedPortalUrl(true);
                showToast("Müşteri portalı linki panoya kopyalandı!");
                setTimeout(() => setCopiedPortalUrl(false), 2000);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-bold transition"
            >
              {copiedPortalUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedPortalUrl ? "Kopyalandı" : "Portal Linkini Kopyala"}</span>
            </button>
            <a
              href="/iade"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FF5400] hover:bg-orange-600 text-white text-xs font-bold transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Portalı Önizle</span>
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[
            {
              key: "portalEnabled" as const,
              label: "Müşteri Portalı (Genel)",
              desc: "Müşterilerin hknotomotiv.shop/iade erişimi",
            },
            {
              key: "allowReturnRequest" as const,
              label: "İade Talebi Oluşturma",
              desc: "Müşteri yeni iade formu gönderebilsin",
            },
            {
              key: "allowPhotoUpload" as const,
              label: "Görsel / Fotoğraf Ekleme",
              desc: "Parça ve hasar fotoğrafı yükleme (max 3)",
            },
            {
              key: "allowTracking" as const,
              label: "İade Takip & Sorgulama",
              desc: "Takip kodu / telefon ile canlı durum",
            },
          ].map((item) => {
            const on = portalSettings[item.key];
            return (
              <button
                key={item.key}
                type="button"
                disabled={savingSettings}
                onClick={() => togglePortalSetting(item.key)}
                className={`p-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 transition ${
                  on
                    ? "bg-white/10 border-emerald-400/40 hover:bg-white/15"
                    : "bg-slate-950/40 border-slate-700/70 hover:bg-slate-800/70 opacity-75"
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-black text-white truncate">{item.label}</div>
                  <div className="text-[10.5px] text-slate-400 truncate mt-0.5">{item.desc}</div>
                </div>
                <div
                  className={`w-10 h-6 rounded-full p-0.5 flex-shrink-0 transition-colors ${
                    on ? "bg-emerald-500" : "bg-slate-600"
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      on ? "translate-x-4" : "translate-x-0"
                    }`}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Özet Kartlar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-3xl bg-white border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-500 uppercase">Sağlam (Stoğa Alınan)</span>
            <div className="text-2xl font-black text-emerald-700 font-mono mt-1">{healthyCount} Kayıt</div>
          </div>
          <div className="p-3 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200">
            <PackageCheck className="w-6 h-6" />
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-500 uppercase">Aktif Karantina / Garanti</span>
            <div className="text-2xl font-black text-rose-600 font-mono mt-1">{quarantineCount} Bekleyen</div>
          </div>
          <div className="p-3 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200">
            <ShieldAlert className="w-6 h-6" />
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-500 uppercase">Toplam İade Tutarı</span>
            <div className="text-2xl font-black text-slate-900 font-mono mt-1">
              {totalReturnValue.toLocaleString("tr-TR")} ₺
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200">
            <RotateCcw className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Sekme + Filtre ve Arama */}
      <div className="flex flex-col gap-3 bg-white p-4 rounded-2xl border border-slate-200/80">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSourceTab("ALL")}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition ${
                sourceTab === "ALL"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              Tüm İadeler ({returns.length})
            </button>
            <button
              type="button"
              onClick={() => setSourceTab("PORTAL")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black transition ${
                sourceTab === "PORTAL"
                  ? "bg-[#FF5400] text-white"
                  : "bg-orange-50 text-orange-800 hover:bg-orange-100 border border-orange-200"
              }`}
            >
              <Inbox className="w-3.5 h-3.5" />
              <span>Müşteri Portalı Talepleri ({portalReturns.length})</span>
              {pendingPortalCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-mono">
                  {pendingPortalCount} Yeni
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {[
              { id: "ALL", label: "Tümü" },
              { id: "SAGLAM_STOGA", label: "Sağlam (Stok)" },
              { id: "ARIZALI_KARANTINA", label: "Arızalı (Karantina)" },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterCond(f.id as any)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  filterCond === f.id ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="Takip kodu, müşteri, telefon, parça, SKU veya sebep ara..."
            className="w-full h-10 pl-9 pr-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium outline-none focus:border-orange-500"
          />
        </div>
      </div>

      {/* Liste */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-400">Yükleniyor...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">Kayıtlı iade bulunmuyor.</div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
              <tr>
                <th className="py-3 px-4">Tarih</th>
                <th className="py-3 px-4">Parça</th>
                <th className="py-3 px-4">Adet / Tutar</th>
                <th className="py-3 px-4">Cari</th>
                <th className="py-3 px-4">Durum</th>
                <th className="py-3 px-4 text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/60">
                  <td className="py-3 px-4 font-mono text-slate-500">
                    {new Date(r.createdAt).toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" })}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-slate-900">{r.partName}</span>
                      {r.source === "CUSTOMER_PORTAL" && (
                        <span className="px-1.5 py-0.5 rounded bg-orange-100 text-orange-800 text-[9.5px] font-black">
                          PORTAL
                        </span>
                      )}
                      {r.trackingCode && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[9.5px] font-bold">
                          {r.trackingCode}
                        </span>
                      )}
                    </div>
                    <div className="text-[10.5px] text-slate-400 mt-0.5">
                      {r.sku || "-"} • {r.reason}
                    </div>
                    {r.photos && r.photos.length > 0 && (
                      <div className="flex items-center gap-1.5 mt-1.5">
                        {r.photos.map((src, idx) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            key={idx}
                            src={src}
                            alt="Görsel"
                            onClick={() => setZoomPhoto(src)}
                            className="w-8 h-8 rounded-lg object-cover border border-slate-200 cursor-pointer hover:scale-105 transition"
                          />
                        ))}
                        <span className="text-[10px] text-slate-400 inline-flex items-center gap-0.5">
                          <Camera className="w-3 h-3" /> {r.photos.length}
                        </span>
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono">
                    <div className="font-bold text-slate-900">{r.quantity} Adet</div>
                    <div className="text-[11px] text-rose-600 font-bold">
                      {r.totalAmount > 0 ? `${r.totalAmount.toLocaleString("tr-TR")} ₺` : "—"}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-700">
                      {r.customerName || r.accountName || "—"}
                    </div>
                    {r.customerPhone && (
                      <div className="text-[10.5px] font-mono text-slate-400">{r.customerPhone}</div>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    {r.status === "TALEP_ALINDI" ? (
                      <span className="px-2.5 py-1 rounded-full bg-sky-50 text-sky-700 border border-sky-200 text-[10.5px] font-bold">
                        Talep Alındı
                      </span>
                    ) : r.status === "INCELENIYOR" ? (
                      <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10.5px] font-bold">
                        İnceleniyor
                      </span>
                    ) : r.status === "ONAYLANDI" || r.status === "STOGA_ALINDI" ? (
                      <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10.5px] font-bold">
                        {r.status === "STOGA_ALINDI" ? "Stoğa Geri Alındı" : "Onaylandı"}
                      </span>
                    ) : r.status === "REDDEDILDI" ? (
                      <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 border border-rose-300 text-[10.5px] font-bold">
                        Reddedildi
                      </span>
                    ) : r.status === "TEDARIKCIYE_IADE" ? (
                      <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10.5px] font-bold">
                        Tedarikçiye Gönderildi
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10.5px] font-bold">
                        Karantinada (Arızalı)
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openReviewModal(r)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[11px] font-bold"
                        title="Durumu güncelle & müşteriye yanıt yaz"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Yönet</span>
                      </button>
                      {r.source === "CUSTOMER_PORTAL" && (
                        <button
                          type="button"
                          onClick={() => notifyCustomerWhatsApp(r)}
                          className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200"
                          title="Müşteriye WhatsApp ile durum bildir"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {r.condition === "ARIZALI_KARANTINA" && r.status === "ACIK" && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(r.id, "TEDARIKCIYE_IADE")}
                          className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-bold"
                        >
                          Tedarikçiye İade Et
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(r.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                        title="Kaydı Sil"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Yeni İade Modalı */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-slate-900">Yeni Parça İade / Garanti Kaydı</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-600 uppercase">Parça Seç (Stoktan Ara)</label>
              <input
                type="text"
                value={partSearch}
                onChange={(e) => {
                  setPartSearch(e.target.value);
                  setSelectedPart(null);
                  setCustomPartName(e.target.value);
                }}
                placeholder="Parça adı, SKU veya OEM yazın..."
                className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold outline-none focus:border-orange-500"
                required
              />
              {matchedParts.length > 0 && !selectedPart && (
                <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-40 overflow-y-auto bg-white">
                  {matchedParts.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedPart(p);
                        setPartSearch(p.name);
                        setCustomPartName(p.name);
                        setUnitPrice(Number(p.sale_price ?? p.sale_price_try ?? 0));
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-orange-50 text-xs flex items-center justify-between"
                    >
                      <span className="font-bold text-slate-800 truncate">{p.name}</span>
                      <span className="font-mono text-[10px] text-slate-500">{p.sku || p.hkn_sku}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600 uppercase">Adet</label>
                <input
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600 uppercase">Birim Fiyat (₺)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(Number(e.target.value) || 0)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold font-mono"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-600 uppercase">İade Eden Cari (İsteğe Bağlı — Bakiyeden Düşer)</label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold"
              >
                <option value="">Cari Seçilmedi (Sadece Stok/Karantina)</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({Number(a.balance).toLocaleString("tr-TR")} ₺)
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-600 uppercase">Parça Durumu</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCondition("SAGLAM_STOGA")}
                  className={`p-3 rounded-xl border text-xs font-bold text-left transition ${
                    condition === "SAGLAM_STOGA"
                      ? "bg-emerald-50 border-emerald-500 text-emerald-800"
                      : "bg-slate-50 border-slate-200 text-slate-600"
                  }`}
                >
                  ✅ Sağlam (Stoğa Geri Al)
                </button>
                <button
                  type="button"
                  onClick={() => setCondition("ARIZALI_KARANTINA")}
                  className={`p-3 rounded-xl border text-xs font-bold text-left transition ${
                    condition === "ARIZALI_KARANTINA"
                      ? "bg-rose-50 border-rose-500 text-rose-800"
                      : "bg-slate-50 border-slate-200 text-slate-600"
                  }`}
                >
                  ⚠️ Arızalı (Karantina)
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-600 uppercase">İade / Arıza Sebebi</label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Örn: Yanlış şasi, kutu açılmamış veya montajda arızalı çıktı..."
                className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50"
            >
              {submitting ? "Kaydediliyor..." : "İadeyi Kaydet"}
            </button>
          </form>
        </div>
      )}

      {/* MÜŞTERİ TALEBİ İNCELEME & YÖNETİCİ YANITI MODALI */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px] font-black">
                    {reviewTarget.trackingCode || reviewTarget.id.slice(-8).toUpperCase()}
                  </span>
                  {reviewTarget.source === "CUSTOMER_PORTAL" && (
                    <span className="px-2 py-0.5 rounded bg-orange-100 text-orange-800 text-[10px] font-black">
                      Müşteri Portalı Talebi
                    </span>
                  )}
                </div>
                <h3 className="text-base font-black text-slate-900 mt-1">
                  {reviewTarget.partName} ({reviewTarget.quantity} Adet)
                </h3>
                <p className="text-xs text-slate-500">
                  {reviewTarget.customerName || reviewTarget.accountName || "Müşteri"}
                  {reviewTarget.customerPhone ? ` • ${reviewTarget.customerPhone}` : ""}
                  {reviewTarget.invoiceNo ? ` • Fatura: ${reviewTarget.invoiceNo}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
              <div className="text-[10px] font-black text-slate-400 uppercase mb-1">Müşteri İade Nedeni</div>
              {reviewTarget.reason}
            </div>

            {reviewTarget.photos && reviewTarget.photos.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-slate-600 uppercase">Yüklenen Fotoğraflar</div>
                <div className="flex flex-wrap gap-2">
                  {reviewTarget.photos.map((src, idx) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={idx}
                      src={src}
                      alt={`Görsel ${idx + 1}`}
                      onClick={() => setZoomPhoto(src)}
                      className="w-20 h-20 rounded-xl object-cover border border-slate-200 cursor-pointer hover:scale-105 transition"
                    />
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-600 uppercase">İade Durumu</label>
              <select
                value={reviewStatus}
                onChange={(e) => setReviewStatus(e.target.value as ReturnRecord["status"])}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold"
              >
                <option value="TALEP_ALINDI">1. Talep Alındı</option>
                <option value="INCELENIYOR">2. İnceleniyor</option>
                <option value="ONAYLANDI">3. Onaylandı</option>
                <option value="STOGA_ALINDI">4. Onaylandı & Stoğa Alındı</option>
                <option value="ACIK">5. Arızalı / Karantina İncelemesinde</option>
                <option value="TEDARIKCIYE_IADE">6. Tedarikçiye / Garantiye Gönderildi</option>
                <option value="REDDEDILDI">7. Talep Reddedildi</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-600 uppercase">
                Müşteriye Görünecek Yönetici Yanıtı / Notu
              </label>
              <textarea
                rows={3}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder="Örn: Parça incelendi, garanti kapsamına alındı. Yeni ürün yarın kargolanacaktır..."
                className="w-full p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleSaveReview}
                disabled={savingReview}
                className="flex-1 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black disabled:opacity-50"
              >
                {savingReview ? "Kaydediliyor..." : "Durumu & Yanıtı Kaydet"}
              </button>
              <button
                type="button"
                onClick={() =>
                  openCustomerSms({
                    ...reviewTarget,
                    status: reviewStatus,
                    adminNote: reviewNote.trim(),
                  })
                }
                className="px-3.5 py-3 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5"
                title="Telefondan hazır SMS ile gönder"
              >
                <Smartphone className="w-4 h-4" />
                <span>SMS</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  notifyCustomerWhatsApp({
                    ...reviewTarget,
                    status: reviewStatus,
                    adminNote: reviewNote.trim(),
                  })
                }
                className="px-3.5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <MessageSquare className="w-4 h-4" />
                <span>WhatsApp</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fotoğraf Büyütme (Lightbox) */}
      {zoomPhoto && (
        <div
          onClick={() => setZoomPhoto(null)}
          className="fixed inset-0 z-[60] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="relative max-w-2xl w-full">
            <button
              type="button"
              onClick={() => setZoomPhoto(null)}
              className="absolute -top-10 right-0 p-2 rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <X className="w-5 h-5" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomPhoto}
              alt="Büyük Görsel"
              className="w-full max-h-[80vh] object-contain rounded-2xl shadow-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}
