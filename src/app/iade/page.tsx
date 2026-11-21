"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  RotateCcw,
  Camera,
  Search,
  CheckCircle2,
  Clock,
  ShieldAlert,
  X,
  Copy,
  Check,
  MessageSquare,
  ArrowLeft,
  Package,
  AlertTriangle,
  Upload,
  Lock,
  Sparkles,
  Bell,
  BellRing,
  Smartphone,
} from "lucide-react";
import { subscribeToPushNotifications } from "@/lib/push-client";

interface PortalSettings {
  portalEnabled: boolean;
  allowReturnRequest: boolean;
  allowPhotoUpload: boolean;
  allowTracking: boolean;
}

interface PublicReturnItem {
  id: string;
  trackingCode: string;
  customerName: string;
  partName: string;
  sku?: string;
  oem_number?: string;
  invoiceNo?: string;
  quantity: number;
  condition: "SAGLAM_STOGA" | "ARIZALI_KARANTINA";
  status:
    | "TALEP_ALINDI"
    | "INCELENIYOR"
    | "ONAYLANDI"
    | "REDDEDILDI"
    | "ACIK"
    | "STOGA_ALINDI"
    | "TEDARIKCIYE_IADE";
  reason: string;
  adminNote?: string;
  photos?: string[];
  createdAt: string;
  updatedAt?: string;
}

const DEFAULT_WHATSAPP = "905382015058";

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const MAX_DIM = 720;
        let w = img.width;
        let h = img.height;
        if (w > MAX_DIM || h > MAX_DIM) {
          if (w > h) {
            h = Math.round((h * MAX_DIM) / w);
            w = MAX_DIM;
          } else {
            w = Math.round((w * MAX_DIM) / h);
            h = MAX_DIM;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Görsel işlenemedi"));
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error("Geçersiz görsel dosyası"));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error("Dosya okunamadı"));
    reader.readAsDataURL(file);
  });
}

function getStatusMeta(status: PublicReturnItem["status"]) {
  switch (status) {
    case "TALEP_ALINDI":
      return {
        label: "Talep Alındı",
        step: 1,
        badge: "bg-sky-50 text-sky-700 border-sky-200",
        desc: "İade talebiniz sistemimize ulaştı, yetkili ekip tarafından sıraya alındı.",
      };
    case "INCELENIYOR":
      return {
        label: "İnceleniyor",
        step: 2,
        badge: "bg-amber-50 text-amber-800 border-amber-200",
        desc: "Parça ve iade bilgileriniz teknik ekibimiz tarafından inceleniyor.",
      };
    case "ONAYLANDI":
      return {
        label: "İade Onaylandı",
        step: 3,
        badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
        desc: "İade talebiniz onaylandı. İşlemleriniz tamamlanıyor.",
      };
    case "STOGA_ALINDI":
      return {
        label: "Onaylandı & Stoğa Alındı",
        step: 3,
        badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
        desc: "Parça teslim alındı, stok ve cari hesabınız güncellendi.",
      };
    case "ACIK":
      return {
        label: "Garanti / Karantina İncelemesinde",
        step: 2,
        badge: "bg-orange-50 text-orange-700 border-orange-200",
        desc: "Arızalı parça garanti ve tedarikçi incelemesi için karantina bölümüne alındı.",
      };
    case "TEDARIKCIYE_IADE":
      return {
        label: "Tedarikçiye / Garantiye Gönderildi",
        step: 3,
        badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
        desc: "Arızalı parça garanti kapsamında tedarikçi firmaya iletildi.",
      };
    case "REDDEDILDI":
      return {
        label: "Talep Reddedildi",
        step: 3,
        badge: "bg-rose-50 text-rose-700 border-rose-200",
        desc: "İade talebiniz kriterlere uygun bulunmadığı için reddedildi. Detaylar aşağıdadır.",
      };
  }
}

export default function CustomerReturnPortalPage() {
  const [settings, setSettings] = useState<PortalSettings | null>(null);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [activeTab, setActiveTab] = useState<"create" | "track">("create");

  // Form state
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [partName, setPartName] = useState("");
  const [sku, setSku] = useState("");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [condition, setCondition] = useState<"SAGLAM_STOGA" | "ARIZALI_KARANTINA">("SAGLAM_STOGA");
  const [reason, setReason] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [createdResult, setCreatedResult] = useState<{
    trackingCode: string;
    partName: string;
    phone?: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Mobil Push Bildirim State
  const [pushLoading, setPushLoading] = useState(false);
  const [pushStatus, setPushStatus] = useState<{ ok: boolean; message: string } | null>(null);

  // Tracking state
  const [trackQuery, setTrackQuery] = useState("");
  const [tracking, setTracking] = useState(false);
  const [trackError, setTrackError] = useState("");
  const [trackResults, setTrackResults] = useState<PublicReturnItem[] | null>(null);

  // Lightbox
  const [zoomPhoto, setZoomPhoto] = useState<string | null>(null);

  useEffect(() => {
    const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const urlCode = (params?.get("code") || params?.get("phone") || params?.get("tel") || "").trim();

    fetch("/api/public/returns?mode=settings", { cache: "no-store" })
      .then((r) => r.json())
      .then((res) => {
        if (res?.success && res.settings) {
          setSettings(res.settings);
          if (urlCode && res.settings.allowTracking) {
            setTrackQuery(urlCode);
            setActiveTab("track");
            void handleTrackSearch(undefined, urlCode);
          } else if (!res.settings.allowReturnRequest && res.settings.allowTracking) {
            setActiveTab("track");
          }
        } else {
          setSettings({
            portalEnabled: true,
            allowReturnRequest: true,
            allowPhotoUpload: true,
            allowTracking: true,
          });
          if (urlCode) {
            setTrackQuery(urlCode);
            setActiveTab("track");
            void handleTrackSearch(undefined, urlCode);
          }
        }
      })
      .catch(() => {
        setSettings({
          portalEnabled: true,
          allowReturnRequest: true,
          allowPhotoUpload: true,
          allowTracking: true,
        });
      })
      .finally(() => setLoadingSettings(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleEnablePush = async (code?: string, phone?: string) => {
    setPushLoading(true);
    setPushStatus(null);
    try {
      const res = await subscribeToPushNotifications({
        role: "customer",
        trackingCode: code,
        phone,
      });
      setPushStatus(res);
    } finally {
      setPushLoading(false);
    }
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setFormError("");
    setUploadingPhoto(true);
    try {
      const remaining = 3 - photos.length;
      const toProcess = files.slice(0, remaining);
      const compressed: string[] = [];
      for (const f of toProcess) {
        if (!f.type.startsWith("image/")) continue;
        const url = await compressImageToDataUrl(f);
        compressed.push(url);
      }
      setPhotos((prev) => [...prev, ...compressed].slice(0, 3));
    } catch (err: any) {
      setFormError(err?.message || "Fotoğraf eklenirken hata oluştu.");
    } finally {
      setUploadingPhoto(false);
      e.target.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/public/returns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          customerPhone,
          partName,
          sku,
          oem_number: sku,
          invoiceNo,
          quantity,
          condition,
          reason,
          photos: settings?.allowPhotoUpload ? photos : [],
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setFormError(data?.error || "Talep gönderilemedi.");
        return;
      }
      setCreatedResult({ trackingCode: data.trackingCode, partName, phone: customerPhone });
      setPushStatus(null);
      setPartName("");
      setSku("");
      setInvoiceNo("");
      setQuantity(1);
      setReason("");
      setPhotos([]);
    } catch {
      setFormError("Sunucuya bağlanılamadı. Lütfen tekrar deneyin.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrackSearch = async (e?: React.FormEvent, overrideQuery?: string) => {
    if (e) e.preventDefault();
    const q = (overrideQuery ?? trackQuery).trim();
    if (q.length < 4) {
      setTrackError("Lütfen takip kodunuzu (HKN-IADE-...) veya 10 haneli telefon numaranızı girin.");
      return;
    }
    setTrackError("");
    setTracking(true);
    try {
      const res = await fetch(`/api/public/returns?query=${encodeURIComponent(q)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setTrackError(data?.error || "Sorgulama başarısız oldu.");
        setTrackResults(null);
        return;
      }
      setTrackResults(Array.isArray(data.data) ? data.data : []);
    } catch {
      setTrackError("Bağlantı hatası oluştu.");
    } finally {
      setTracking(false);
    }
  };

  const openWhatsAppSupport = (code?: string, pName?: string) => {
    const msg = code
      ? `Merhaba HKN Otomotiv,\n\n*${code}* takip kodlu iade talebim hakkında bilgi almak istiyorum.\nParça: ${pName || "-"}\nİyi çalışmalar.`
      : `Merhaba HKN Otomotiv, parça iade/garanti süreci hakkında destek almak istiyorum.`;
    window.open(
      `https://wa.me/${DEFAULT_WHATSAPP}?text=${encodeURIComponent(msg)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-slate-900 py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Üst Marka Barı */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#FF5400] to-orange-600 text-white flex items-center justify-center shadow-lg shadow-orange-500/30">
              <RotateCcw className="w-6 h-6" />
            </div>
            <div>
              <div className="text-white font-black text-lg tracking-tight leading-none">
                HKN <span className="text-[#FF5400]">OTOMOTİV</span>
              </div>
              <div className="text-slate-400 text-xs font-medium mt-0.5">
                Müşteri İade, Garanti & Takip Portalı
              </div>
            </div>
          </div>

          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold border border-white/10 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>ERP Girişi</span>
          </Link>
        </div>

        {/* Yükleniyor */}
        {loadingSettings ? (
          <div className="bg-white rounded-3xl p-12 text-center shadow-2xl">
            <div className="text-sm font-bold text-slate-500">Portal ayarları yükleniyor...</div>
          </div>
        ) : !settings?.portalEnabled ? (
          /* Portal Kapalı Ekranı */
          <div className="bg-white rounded-3xl p-8 sm:p-10 text-center shadow-2xl space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
              <Lock className="w-8 h-8" />
            </div>
            <h1 className="text-xl font-black text-slate-900">
              Müşteri İade Portalı Şu An Kapalı
            </h1>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Online iade ve garanti portalı yönetici tarafından geçici olarak kapatılmıştır.
              İade işlemleriniz için WhatsApp destek hattımızdan doğrudan ulaşabilirsiniz.
            </p>
            <button
              type="button"
              onClick={() => openWhatsAppSupport()}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-md transition"
            >
              <MessageSquare className="w-4 h-4" />
              <span>WhatsApp Destek (0538 201 5058)</span>
            </button>
          </div>
        ) : (
          /* Ana Portal Kartı */
          <div className="bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200/80">
            {/* Sekme Seçici */}
            <div className="p-2 bg-slate-100 border-b border-slate-200 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!settings.allowReturnRequest}
                onClick={() => {
                  setActiveTab("create");
                  setCreatedResult(null);
                }}
                className={`py-3 px-4 rounded-2xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition ${
                  activeTab === "create"
                    ? "bg-white text-[#FF5400] shadow-sm"
                    : "text-slate-500 hover:text-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
                }`}
              >
                <Package className="w-4 h-4" />
                <span>Yeni İade Talebi</span>
                {!settings.allowReturnRequest && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">
                    Kapalı
                  </span>
                )}
              </button>

              <button
                type="button"
                disabled={!settings.allowTracking}
                onClick={() => setActiveTab("track")}
                className={`py-3 px-4 rounded-2xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition ${
                  activeTab === "track"
                    ? "bg-white text-indigo-600 shadow-sm"
                    : "text-slate-500 hover:text-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
                }`}
              >
                <Search className="w-4 h-4" />
                <span>İade Durumu Sorgula</span>
                {!settings.allowTracking && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">
                    Kapalı
                  </span>
                )}
              </button>
            </div>

            {/* SEKME 1: YENİ İADE TALEBİ */}
            {activeTab === "create" && (
              <div className="p-6 sm:p-8">
                {!settings.allowReturnRequest ? (
                  <div className="py-10 text-center space-y-2">
                    <Lock className="w-10 h-10 text-slate-400 mx-auto" />
                    <div className="text-sm font-bold text-slate-700">
                      Yeni iade talebi oluşturma şu anda kapalıdır.
                    </div>
                    <p className="text-xs text-slate-500">
                      Mevcut taleplerinizi "İade Durumu Sorgula" sekmesinden takip edebilirsiniz.
                    </p>
                  </div>
                ) : createdResult ? (
                  /* Talep Başarılı Kartı */
                  <div className="py-6 text-center space-y-5">
                    <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                      <CheckCircle2 className="w-9 h-9" />
                    </div>
                    <div>
                      <h2 className="text-xl font-black text-slate-900">
                        İade Talebiniz Alındı!
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-500 mt-1">
                        Yönetici ekibimiz talebinizi inceleyip en kısa sürede durumunu güncelleyecektir.
                      </p>
                    </div>

                    <div className="max-w-sm mx-auto p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        İade Takip Kodunuz
                      </div>
                      <div className="flex items-center justify-center gap-2">
                        <span className="text-2xl font-black font-mono text-[#FF5400] tracking-wider">
                          {createdResult.trackingCode}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(createdResult.trackingCode);
                            setCopiedCode(true);
                            setTimeout(() => setCopiedCode(false), 2000);
                          }}
                          className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 transition"
                          title="Kopyala"
                        >
                          {copiedCode ? (
                            <Check className="w-4 h-4 text-emerald-600" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Mobil Bildirim Abonelik Kutusu */}
                    <div className="max-w-md mx-auto p-4 rounded-2xl bg-indigo-50/80 border border-indigo-200 space-y-2.5">
                      <div className="flex items-center justify-center gap-2 text-xs font-black text-indigo-900">
                        <BellRing className="w-4 h-4 text-indigo-600" />
                        <span>İade Durumu Değişince Telefonunuza Bildirim Gelsin</span>
                      </div>
                      <button
                        type="button"
                        disabled={pushLoading}
                        onClick={() =>
                          handleEnablePush(createdResult.trackingCode, createdResult.phone)
                        }
                        className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-sm transition disabled:opacity-60 inline-flex items-center justify-center gap-2"
                      >
                        <Bell className="w-4 h-4" />
                        <span>
                          {pushLoading
                            ? "Bildirim İzni İsteniyor..."
                            : pushStatus?.ok
                            ? "Mobil Bildirim Aktif ✓"
                            : "Mobil Bildirimleri Aç (Ücretsiz)"}
                        </span>
                      </button>
                      {pushStatus && (
                        <div
                          className={`text-[11px] font-bold ${
                            pushStatus.ok ? "text-emerald-700" : "text-rose-700"
                          }`}
                        >
                          {pushStatus.message}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                      {settings.allowTracking && (
                        <button
                          type="button"
                          onClick={() => {
                            setTrackQuery(createdResult.trackingCode);
                            setActiveTab("track");
                            handleTrackSearch(undefined, createdResult.trackingCode);
                          }}
                          className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition"
                        >
                          Durumunu Takip Et
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          openWhatsAppSupport(createdResult.trackingCode, createdResult.partName)
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
                      >
                        <MessageSquare className="w-4 h-4" />
                        <span>WhatsApp ile Bildir</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCreatedResult(null)}
                        className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition"
                      >
                        Yeni Talep Oluştur
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Talep Formu */
                  <form onSubmit={handleSubmit} className="space-y-5">
                    <div>
                      <h1 className="text-lg sm:text-xl font-black text-slate-900">
                        Parça İade & Garanti Talebi Oluştur
                      </h1>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Bilgileri eksiksiz doldurun; talebiniz anında HKN Otomotiv yönetici paneline düşer.
                      </p>
                    </div>

                    {formError && (
                      <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                        <span>{formError}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Ad Soyad / Servis veya Firma Adı *
                        </label>
                        <input
                          type="text"
                          required
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder="Örn: Yılmaz Oto Servis"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Telefon Numarası *
                        </label>
                        <input
                          type="tel"
                          required
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          placeholder="05XX XXX XX XX"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          İade Edilecek Parça Adı *
                        </label>
                        <input
                          type="text"
                          required
                          value={partName}
                          onChange={(e) => setPartName(e.target.value)}
                          placeholder="Örn: Ön Fren Balatası / Triger Seti"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Adet *
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={999}
                          required
                          value={quantity}
                          onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          OEM / Parça Kodu (Opsiyonel)
                        </label>
                        <input
                          type="text"
                          value={sku}
                          onChange={(e) => setSku(e.target.value)}
                          placeholder="Örn: 5Q0698151"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Fatura / Sipariş No (Opsiyonel)
                        </label>
                        <input
                          type="text"
                          value={invoiceNo}
                          onChange={(e) => setInvoiceNo(e.target.value)}
                          placeholder="Örn: FTR-2026-0142"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                        />
                      </div>
                    </div>

                    {/* İade Tipi */}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Parça Durumu *
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => setCondition("SAGLAM_STOGA")}
                          className={`p-3.5 rounded-2xl border text-left transition ${
                            condition === "SAGLAM_STOGA"
                              ? "border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/20"
                              : "border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          <div className="text-xs font-black text-slate-900">
                            Sağlam / Yanlış Parça İadesi
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Ambalajı sağlam, araca uymayan veya kullanılmamış parça
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setCondition("ARIZALI_KARANTINA")}
                          className={`p-3.5 rounded-2xl border text-left transition ${
                            condition === "ARIZALI_KARANTINA"
                              ? "border-rose-500 bg-rose-50/70 ring-2 ring-rose-500/20"
                              : "border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          <div className="text-xs font-black text-slate-900">
                            Arızalı / Hasarlı / Garanti Talebi
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Montajda arıza veren, kusurlu veya kargoda hasar görmüş parça
                          </div>
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        İade Nedeni & Açıklama *
                      </label>
                      <textarea
                        rows={3}
                        required
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="Parçanın neden iade edildiğini veya arızasını kısaca yazın..."
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                      />
                    </div>

                    {/* Görsel Yükleme (Yönetici tarafından açılıp kapatılabilir) */}
                    {settings.allowPhotoUpload && (
                      <div className="space-y-2.5 p-4 rounded-2xl bg-slate-50 border border-slate-200">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Camera className="w-4 h-4 text-[#FF5400]" />
                            <span className="text-xs font-black text-slate-800">
                              Parça / Kutu / Hasar Fotoğrafları (En fazla 3 adet)
                            </span>
                          </div>
                          <span className="text-[11px] font-mono font-bold text-slate-500">
                            {photos.length}/3
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          {photos.map((src, idx) => (
                            <div
                              key={idx}
                              className="relative w-20 h-20 rounded-xl overflow-hidden border border-slate-200 bg-white shadow-sm group"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={src}
                                alt={`Görsel ${idx + 1}`}
                                onClick={() => setZoomPhoto(src)}
                                className="w-full h-full object-cover cursor-pointer"
                              />
                              <button
                                type="button"
                                onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-slate-900/80 text-white flex items-center justify-center hover:bg-rose-600 transition"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ))}

                          {photos.length < 3 && (
                            <label className="w-20 h-20 rounded-xl border-2 border-dashed border-slate-300 hover:border-[#FF5400] hover:bg-orange-50/40 flex flex-col items-center justify-center gap-1 cursor-pointer transition text-slate-500 hover:text-[#FF5400]">
                              <Upload className="w-5 h-5" />
                              <span className="text-[10px] font-bold">
                                {uploadingPhoto ? "..." : "Ekle"}
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                multiple
                                onChange={handlePhotoChange}
                                disabled={uploadingPhoto}
                                className="hidden"
                              />
                            </label>
                          )}
                        </div>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting || uploadingPhoto}
                      className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#FF5400] to-orange-600 hover:brightness-105 text-white text-sm font-black shadow-lg shadow-orange-500/25 transition active:scale-[0.99] disabled:opacity-60"
                    >
                      {submitting ? "Talep Gönderiliyor..." : "İade Talebini Gönder"}
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* SEKME 2: İADE DURUMU SORGULA */}
            {activeTab === "track" && (
              <div className="p-6 sm:p-8 space-y-6">
                {!settings.allowTracking ? (
                  <div className="py-10 text-center space-y-2">
                    <Lock className="w-10 h-10 text-slate-400 mx-auto" />
                    <div className="text-sm font-bold text-slate-700">
                      İade takip özelliği şu anda kapalıdır.
                    </div>
                  </div>
                ) : (
                  <>
                    <div>
                      <h1 className="text-lg sm:text-xl font-black text-slate-900">
                        İade & Garanti Durumu Sorgula
                      </h1>
                      <p className="text-xs text-slate-500 mt-0.5">
                        <strong>Telefon Numaranız</strong> (05XX...), <strong>Takip Kodunuz</strong> (HKN-IADE-...) veya{" "}
                        <strong>Fatura No</strong> ile canlı durumu sorgulayın ya da SMS ile bilgi isteyin.
                      </p>
                    </div>

                    <form onSubmit={handleTrackSearch} className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="text"
                        value={trackQuery}
                        onChange={(e) => setTrackQuery(e.target.value)}
                        placeholder="Tel No (05XX...), Takip Kodu (HKN-IADE-...) veya Fatura No"
                        className="flex-1 px-4 py-3 rounded-2xl border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                      />
                      <button
                        type="submit"
                        disabled={tracking}
                        className="px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-black shadow-md transition disabled:opacity-60 inline-flex items-center justify-center gap-2"
                      >
                        <Search className="w-4 h-4" />
                        <span>{tracking ? "Sorgulanıyor..." : "Sorgula"}</span>
                      </button>
                    </form>

                    {/* SMS ile İade Takibi Kısayolu */}
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                      <div className="flex items-center gap-2 text-xs text-slate-600">
                        <Smartphone className="w-4 h-4 text-slate-700 shrink-0" />
                        <span>
                          Telefonunuzdan doğrudan <strong>SMS ile iade durumu</strong> sormak ister misiniz?
                        </span>
                      </div>
                      <a
                        href={`sms:05382015058?&body=${encodeURIComponent(
                          `HKN OTOMOTIV IADE TAKIP: ${
                            trackQuery.trim() || "Tel No / Takip Kodu"
                          } icin guncel durum bilgisi rica ediyorum.`
                        )}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition whitespace-nowrap"
                      >
                        <Smartphone className="w-3.5 h-3.5 text-orange-400" />
                        <span>SMS ile Sor (0538 201 5058)</span>
                      </a>
                    </div>

                    {trackError && (
                      <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                        {trackError}
                      </div>
                    )}

                    {trackResults !== null && trackResults.length === 0 && (
                      <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-1">
                        <div className="text-sm font-bold text-slate-700">
                          Eşleşen iade kaydı bulunamadı.
                        </div>
                        <p className="text-xs text-slate-500">
                          Takip kodunuzu veya telefon numaranızı kontrol edip tekrar deneyin.
                        </p>
                      </div>
                    )}

                    {trackResults && trackResults.length > 0 && (
                      <div className="space-y-4">
                        {trackResults.map((item) => {
                          const meta = getStatusMeta(item.status);
                          return (
                            <div
                              key={item.id}
                              className="p-5 rounded-3xl border border-slate-200 bg-slate-50/60 space-y-4"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 text-white text-xs font-black font-mono">
                                      {item.trackingCode}
                                    </span>
                                    <span className="text-[11px] text-slate-500 font-medium">
                                      {new Date(item.createdAt).toLocaleString("tr-TR", {
                                        timeZone: "Europe/Istanbul",
                                      })}
                                    </span>
                                  </div>
                                  <h3 className="text-base font-black text-slate-900 mt-1.5">
                                    {item.partName}{" "}
                                    <span className="text-xs font-mono text-slate-500">
                                      ({item.quantity} Adet)
                                    </span>
                                  </h3>
                                  {(item.sku || item.invoiceNo) && (
                                    <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                                      {item.sku ? `Kod: ${item.sku}` : ""}
                                      {item.sku && item.invoiceNo ? " • " : ""}
                                      {item.invoiceNo ? `Fatura: ${item.invoiceNo}` : ""}
                                    </div>
                                  )}
                                </div>

                                <span
                                  className={`px-3 py-1.5 rounded-xl border text-xs font-black ${meta.badge}`}
                                >
                                  {meta.label}
                                </span>
                              </div>

                              {/* 3 Adımlı Görsel İlerleme Çubuğu */}
                              <div className="grid grid-cols-3 gap-2 pt-1">
                                {[
                                  { step: 1, title: "1. Talep Alındı" },
                                  { step: 2, title: "2. İnceleniyor" },
                                  {
                                    step: 3,
                                    title:
                                      item.status === "REDDEDILDI"
                                        ? "3. Reddedildi"
                                        : "3. Sonuçlandı",
                                  },
                                ].map((s) => {
                                  const done = meta.step >= s.step;
                                  const isRejected = item.status === "REDDEDILDI" && s.step === 3;
                                  return (
                                    <div key={s.step} className="space-y-1.5">
                                      <div
                                        className={`h-2 rounded-full ${
                                          isRejected
                                            ? "bg-rose-500"
                                            : done
                                            ? "bg-emerald-500"
                                            : "bg-slate-200"
                                        }`}
                                      />
                                      <div
                                        className={`text-[11px] font-bold ${
                                          isRejected
                                            ? "text-rose-700"
                                            : done
                                            ? "text-slate-900"
                                            : "text-slate-400"
                                        }`}
                                      >
                                        {s.title}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>

                              <p className="text-xs text-slate-600">{meta.desc}</p>

                              {/* Yönetici Yanıtı */}
                              {item.adminNote && (
                                <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200 space-y-1">
                                  <div className="flex items-center gap-1.5 text-[11px] font-black text-indigo-800 uppercase">
                                    <Sparkles className="w-3.5 h-3.5" />
                                    <span>HKN Otomotiv Yönetici Yanıtı</span>
                                  </div>
                                  <p className="text-xs text-indigo-950 font-medium">
                                    {item.adminNote}
                                  </p>
                                </div>
                              )}

                              {/* Yüklenen Fotoğraflar */}
                              {item.photos && item.photos.length > 0 && (
                                <div className="flex flex-wrap gap-2">
                                  {item.photos.map((src, idx) => (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      key={idx}
                                      src={src}
                                      alt={`İade görseli ${idx + 1}`}
                                      onClick={() => setZoomPhoto(src)}
                                      className="w-16 h-16 rounded-xl object-cover border border-slate-200 cursor-pointer hover:opacity-90 transition"
                                    />
                                  ))}
                                </div>
                              )}

                              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                                <span className="text-[11px] text-slate-500">
                                  Neden: <strong className="text-slate-700">{item.reason}</strong>
                                </span>
                                <div className="flex items-center gap-3 flex-wrap">
                                  <button
                                    type="button"
                                    disabled={pushLoading}
                                    onClick={() =>
                                      handleEnablePush(
                                        item.trackingCode,
                                        trackQuery.replace(/\D/g, "").length >= 10 ? trackQuery : undefined
                                      )
                                    }
                                    className="inline-flex items-center gap-1 text-xs font-bold text-indigo-700 hover:underline"
                                  >
                                    <Bell className="w-3.5 h-3.5" />
                                    <span>Bildirim Aç</span>
                                  </button>
                                  <a
                                    href={`sms:?&body=${encodeURIComponent(
                                      `HKN OTOMOTIV Iade Takip: ${item.trackingCode} (${item.partName}) - Durum: ${meta.label} | https://hknotomotiv.shop/iade?code=${item.trackingCode}`
                                    )}`}
                                    className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 hover:underline"
                                  >
                                    <Smartphone className="w-3.5 h-3.5" />
                                    <span>SMS Paylaş</span>
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => openWhatsAppSupport(item.trackingCode, item.partName)}
                                    className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
                                  >
                                    <MessageSquare className="w-3.5 h-3.5" />
                                    <span>WhatsApp Destek</span>
                                  </button>
                                </div>
                              </div>
                              {pushStatus && (
                                <div
                                  className={`text-[11px] font-bold ${
                                    pushStatus.ok ? "text-emerald-700" : "text-rose-700"
                                  }`}
                                >
                                  {pushStatus.message}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Fotoğraf Büyütme (Lightbox) */}
      {zoomPhoto && (
        <div
          onClick={() => setZoomPhoto(null)}
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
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
