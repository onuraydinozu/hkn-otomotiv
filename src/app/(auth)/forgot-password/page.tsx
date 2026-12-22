"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Wrench,
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  Lock,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  User,
  Clock,
  Sparkles,
  RefreshCw,
  Copy,
  Check,
  Send,
  XCircle,
  Shield,
  HelpCircle,
  MessageSquare,
} from "lucide-react";
import {
  getSystemUsers,
  updateSystemUser,
  SystemUser,
  PasswordResetRequest,
  getPasswordResetRequests,
  savePasswordResetRequest,
  cancelPasswordResetRequest,
  consumePasswordResetRequest,
  syncPasswordResetRequestsFromCloud,
} from "@/lib/app-state";
import { verifyDeleteSecurityPin, DEFAULT_DELETE_PIN } from "@/lib/security-service";

export default function ForgotPasswordPage() {
  const router = useRouter();

  // Akış Durumu:
  // "IDENTIFY": Personel/kullanıcı adını girme
  // "WAITING": Yönetici onayını bekleme ekranı (Canlı takip)
  // "APPROVED": Yönetici onayladı, geçici şifre hazır veya yeni şifre belirleme
  // "REJECTED": Yönetici talebi reddetti, gerekçe ve alternatif seçenekler
  // "PIN_FALLBACK": Alternatif olarak Plaza PIN kodu ile anında sıfırlama
  const [viewMode, setViewMode] = useState<"IDENTIFY" | "WAITING" | "APPROVED" | "REJECTED" | "PIN_FALLBACK">("IDENTIFY");

  // Kullanıcı State'leri
  const [identifier, setIdentifier] = useState("");
  const [matchedUser, setMatchedUser] = useState<SystemUser | null>(null);
  const [requestNote, setRequestNote] = useState("");

  // Aktif Talep
  const [activeRequest, setActiveRequest] = useState<PasswordResetRequest | null>(null);

  // Plaza PIN Alternatifi
  const [enteredPin, setEnteredPin] = useState("");

  // Yeni Şifre State'leri (PIN ile veya yönetici serbest bıraktıysa)
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isPinValidated, setIsPinValidated] = useState(false);

  // Kopyalama geri bildirimi
  const [copiedPass, setCopiedPass] = useState(false);

  // Yüklenme & Hata Durumları
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // HUD Bildirimi
  const [hud, setHud] = useState<{
    visible: boolean;
    title: string;
    body: string;
    type: "info" | "success" | "key" | "error";
  }>({
    visible: false,
    title: "",
    body: "",
    type: "info",
  });
  const hudTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const showHud = (title: string, body: string, type: "info" | "success" | "key" | "error" = "info") => {
    if (hudTimeoutRef.current) clearTimeout(hudTimeoutRef.current);
    setHud({ visible: true, title, body, type });
    hudTimeoutRef.current = setTimeout(() => {
      setHud((prev) => ({ ...prev, visible: false }));
    }, 4500);
  };

  // ── CANLI YÖNETİCİ ONAYI DİNLEYİCİSİ (Bulut Senkronizasyonu + Broadcast + LocalStorage) ──
  useEffect(() => {
    if (viewMode !== "WAITING" || !activeRequest) return;

    let isSubscribed = true;
    let isChecking = false;

    const checkRequestStatus = async (fetchFromCloud: boolean = true) => {
      if (isChecking) return;
      isChecking = true;

      if (fetchFromCloud) {
        try {
          // Cihazlar arası bulut senkronizasyonu
          await syncPasswordResetRequestsFromCloud();
        } catch {}
      }

      isChecking = false;
      if (!isSubscribed) return;

      const allReqs = getPasswordResetRequests();
      const current = allReqs.find((r) => r.id === activeRequest.id);

      if (current) {
        setActiveRequest(current);
        if (current.status === "APPROVED") {
          setViewMode("APPROVED");
          showHud(
            "TALEBİNİZ ONAYLANDI!",
            `Yönetici (${current.reviewedBy || "Plaza Yöneticisi"}) şifre sıfırlama talebinizi onayladı.`,
            "success"
          );
        } else if (current.status === "REJECTED") {
          setViewMode("REJECTED");
          showHud(
            "TALEP ONAYLANMADI",
            `Şifre sıfırlama talebiniz yönetici (${current.reviewedBy || "Plaza Yöneticisi"}) tarafından reddedildi.`,
            "error"
          );
        }
      }
    };

    // İlk kontrol
    checkRequestStatus(true);

    // 4 saniyede bir bulut kontrolü (aşırı istek / DDoS engelleme korumalı)
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      checkRequestStatus(true);
    }, 4000);

    // Sekmeler ve pencereler arası anlık olay dinleyicisi (0ms yerel tepki)
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel("hkn_stock_channel");
      channel.onmessage = (event) => {
        if (
          event.data?.type === "PASSWORD_RESET_APPROVED" ||
          event.data?.type === "PASSWORD_RESET_REJECTED"
        ) {
          checkRequestStatus(false);
        }
      };
    } catch {}

    const handleCustomUpdate = () => checkRequestStatus(false);
    window.addEventListener("hkn_password_reset_requests_updated", handleCustomUpdate);

    return () => {
      isSubscribed = false;
      clearInterval(interval);
      window.removeEventListener("hkn_password_reset_requests_updated", handleCustomUpdate);
      if (channel) channel.close();
    };
  }, [viewMode, activeRequest]);

  // ── 1. HESAP BULMA VE DOĞRULAMA ──
  const handleFindUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      // Buluttaki son talepleri de çekelim
      try {
        await syncPasswordResetRequestsFromCloud();
      } catch {}
      const clean = identifier.trim().toLowerCase();
      if (!clean) {
        setError("Lütfen kullanıcı adınızı veya adınızı soyadınızı giriniz.");
        setLoading(false);
        return;
      }

      const lookupRes = await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "password_reset",
          action: "lookup",
          payload: { identifier: clean },
        }),
      });
      const lookupJson = await lookupRes.json().catch(() => null);
      if (!lookupRes.ok || !lookupJson?.success) {
        throw new Error(lookupJson?.error || "Kullanıcı sorgulanamadı");
      }
      const found = lookupJson.data as SystemUser | null;

      if (!found) {
        setError(
          "Girdiğiniz bilgilere ait aktif bir personel veya yönetici hesabı bulunamadı. Lütfen kullanıcı adınızı kontrol ediniz."
        );
        setLoading(false);
        return;
      }

      if (found.is_suspended) {
        setError("Bu hesap yönetici tarafından dondurulmuştur. Şifre sıfırlama talebi açılamaz.");
        setLoading(false);
        return;
      }

      setMatchedUser(found);

      // Yalnızca AÇIK BEKLEYEN (PENDING) bir talep varsa canlı bekleme ekranına al
      const existingReqs = getPasswordResetRequests();
      const pendingReq = existingReqs.find((r) => r.userId === found.id && r.status === "PENDING");

      if (pendingReq) {
        setActiveRequest(pendingReq);
        setViewMode("WAITING");
        showHud(
          "BEKLEYEN TALEP BULUNDU",
          "Daha önce ilettiğiniz şifre sıfırlama talebi yönetici onayında bekliyor.",
          "info"
        );
      } else {
        // Yeni talep açma formunu göster (Şifre asla sızdırılmaz, reddedilen kişi engellenmez)
        setActiveRequest(null);
        setMatchedUser(found);

        const previouslyRejected = existingReqs.find((r) => r.userId === found.id && r.status === "REJECTED");
        if (previouslyRejected) {
          showHud(
            "YENİ TALEP AÇABİLİRSİNİZ",
            "Önceki talebiniz uygun görülmemişti. Yöneticinize açıklayıcı bir not ekleyerek yeni bir talep iletebilirsiniz.",
            "info"
          );
        }
      }
    } catch (err: any) {
      setError(err?.message || "Kullanıcı sorgulama sırasında hata oluştu. Lütfen tekrar deneyiniz.");
    } finally {
      setLoading(false);
    }
  };

  // ── 2. YÖNETİCİYE ŞİFRE SIFIRLAMA TALEBİ GÖNDER ──
  const handleSendResetRequest = async () => {
    if (!matchedUser) return;
    setLoading(true);
    setError(null);

    try {
      const newReq = await savePasswordResetRequest({
        userId: matchedUser.id,
        userFullName: matchedUser.fullName,
        userEmail: matchedUser.email,
        userRoleName: matchedUser.roleName || "Personel",
        userPhone: matchedUser.phone || "",
        note: requestNote.trim() || "Şifremi unuttum, geçici şifre atanmasını rica ederim.",
      });

      setActiveRequest(newReq);
      setViewMode("WAITING");
      showHud(
        "TALEP İLETİLDİ",
        `Şifre sıfırlama talebiniz HKN yöneticilerine iletildi. Onay bekleniyor...`,
        "info"
      );
    } catch (err: any) {
      setError(err?.message || "Talep iletilirken bir hata oluştu.");
    } finally {
      setLoading(false);
    }
  };

  // ── 3. TALEBİ İPTAL ET ──
  const handleCancelRequest = () => {
    if (activeRequest) {
      cancelPasswordResetRequest(activeRequest.id);
      setActiveRequest(null);
    }
    setViewMode("IDENTIFY");
    setError(null);
  };

  // ── 4. PLAZA GÜVENLİK PIN'İ İLE ANINDA DOĞRULAMA (SUNUCU TARAFLI & HIZ SINIRLI) ──
  const handleVerifyPlazaPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanPin = enteredPin.trim();
    if (!cleanPin) {
      setError("Lütfen Kurumsal Plaza Güvenlik PIN kodunu giriniz.");
      return;
    }
    if (!matchedUser) {
      setError("Lütfen önce şifresi sıfırlanacak personel hesabını doğrulayınız.");
      setViewMode("IDENTIFY");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "password_reset",
          action: "verifyPin",
          payload: {
            userId: matchedUser.id,
            identifier: matchedUser.email,
            pin: cleanPin,
          },
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.valid) {
        setError(json?.error || "Girdiğiniz Plaza Güvenlik PIN kodu hatalı! Lütfen geçerli PIN kodunu giriniz.");
        return;
      }

      setIsPinValidated(true);
      showHud(
        "YETKİ DOĞRULANDI",
        "Kurumsal PIN onaylandı. Yeni şifrenizi belirleyebilirsiniz.",
        "success"
      );
    } catch {
      setError("Sunucu doğrulaması sırasında bağlantı hatası oluştu.");
    } finally {
      setLoading(false);
    }
  };

  // ── 5. YENİ ŞİFREYİ KAYDET (SUNUCUDA PIN İLE ATOMİK GÜNCELLEME) ──
  const handleSaveNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!matchedUser) return;

    const pass = newPassword.trim();
    const conf = confirmPassword.trim();

    if (!pass) {
      setError("Lütfen yeni bir şifre giriniz.");
      return;
    }
    if (pass.length < 2) {
      setError("Şifreniz en az 2 karakter olmalıdır.");
      return;
    }
    if (pass !== conf) {
      setError("Girdiğiniz şifreler eşleşmiyor!");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "password_reset",
          action: "resetWithPin",
          payload: {
            userId: matchedUser.id,
            pin: enteredPin.trim(),
            newPassword: pass,
          },
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setError(json?.error || "Yeni şifre kaydedilemedi. Lütfen tekrar deneyiniz.");
        setLoading(false);
        return;
      }

      if (activeRequest) {
        setActiveRequest(null);
      }

      showHud(
        "ŞİFRE GÜNCELLENDİ",
        "Yeni parolanız başarıyla kaydedildi. Giriş ekranına aktarılıyorsunuz...",
        "success"
      );

      setTimeout(() => {
        router.push("/login");
      }, 2500);
    } catch {
      setError("Şifre kaydedilirken hata oluştu.");
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedPass(true);
      setTimeout(() => setCopiedPass(false), 2000);
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col justify-between relative overflow-x-hidden text-[#12151b] selection:bg-[#FF5400]/15 selection:text-[#FF5400]"
      style={{
        backgroundColor: "#f7f6f2",
        backgroundImage:
          "radial-gradient(circle at 10% 20%, rgba(255, 84, 0, 0.03) 0%, transparent 40%), radial-gradient(circle at 90% 80%, rgba(14, 17, 22, 0.04) 0%, transparent 40%)",
      }}
    >
      {/* ── SAĞ ÜST HUD BİLDİRİMİ ── */}
      {hud.visible && (
        <div className="fixed top-5 right-5 z-50 max-w-sm w-full bg-[#0E1116] border border-slate-700/80 text-white rounded-2xl shadow-2xl p-4 animate-in slide-in-from-top-3 flex items-start gap-3.5">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
              hud.type === "success"
                ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                : hud.type === "error"
                ? "bg-rose-500/20 text-rose-400 border border-rose-500/30"
                : "bg-orange-500/20 text-orange-400 border border-orange-500/30"
            }`}
          >
            {hud.type === "success" ? (
              <CheckCircle2 className="w-5 h-5" />
            ) : hud.type === "error" ? (
              <XCircle className="w-5 h-5" />
            ) : (
              <KeyRound className="w-5 h-5" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="text-xs font-black tracking-wider uppercase text-slate-200">
              {hud.title}
            </h4>
            <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed font-sans">
              {hud.body}
            </p>
          </div>
        </div>
      )}

      {/* ── ÜST KURUMSAL HEADER ── */}
      <header className="relative z-10 w-full pt-5 sm:pt-6 px-4 sm:px-6 lg:px-14 flex items-center justify-between gap-3 border-b border-black/[0.06] pb-4 sm:pb-5">
        <Link href="/login" className="flex items-center gap-3 sm:gap-4 group min-w-0">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-[#0E1116] to-slate-900 border border-slate-700/60 flex items-center justify-center text-white shadow-md group-hover:scale-105 transition-transform shrink-0">
            <Wrench className="w-5 h-5 text-[#FF5400] transform -rotate-45" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-lg font-black tracking-tight text-[#0E1116] uppercase font-sans whitespace-nowrap">
                HKN <span className="text-[#FF5400]">OTOMOTİV</span>
              </h1>
              <span className="hidden sm:inline-block text-[9px] font-mono tracking-widest bg-[#0E1116] text-amber-400 px-2 py-0.5 rounded uppercase font-semibold whitespace-nowrap">
                YÖNETİCİ ONAY SİSTEMİ
              </span>
            </div>
            <p className="text-[11px] text-slate-500 font-medium truncate">
              Güvenli Personel Şifre Sıfırlama Portalı
            </p>
          </div>
        </Link>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/login"
            className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold transition-all shadow-sm active:scale-95 whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4 text-[#FF5400] shrink-0" />
            <span className="hidden sm:inline">Giriş Ekranına Dön</span>
            <span className="sm:hidden">Giriş</span>
          </Link>
        </div>
      </header>

      {/* ── ORTA KART ── */}
      <main className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-6 my-6">
        <div className="w-full max-w-lg bg-white/95 backdrop-blur-xl border border-black/[0.08] rounded-3xl shadow-2xl p-6 sm:p-10 relative overflow-hidden">
          {/* HATA MESAJI */}
          {error && (
            <div className="mb-6 p-4 rounded-2xl bg-rose-50 border border-rose-200/80 text-rose-800 text-xs flex items-start gap-3 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
              <div className="font-medium leading-relaxed">{error}</div>
            </div>
          )}

          {/* ═════════════════════════════════════════════════════════════════ */}
          {/* DURUM 1: KULLANICI / HESAP BULMA VE TALEP GÖNDERME                 */}
          {/* ═════════════════════════════════════════════════════════════════ */}
          {viewMode === "IDENTIFY" && (
            <div>
              <div className="mb-6">
                <div className="w-12 h-12 rounded-2xl bg-orange-500/10 text-[#FF5400] flex items-center justify-center mb-3">
                  <User className="w-6 h-6 stroke-[2.2]" />
                </div>
                <h2 className="text-xl font-black text-[#0E1116] tracking-tight">
                  Şifre Sıfırlama Talebi
                </h2>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Şifrenizi unuttuysanız sistem yöneticinize tek tıkla resmi şifre sıfırlama talebi iletebilirsiniz.
                </p>
              </div>

              {!matchedUser ? (
                <form onSubmit={handleFindUser} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                      KULLANICI ADI VEYA E-POSTA *
                    </label>
                    <input
                      type="text"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Kullanıcı adı veya e-posta adresi"
                      autoFocus
                      className="w-full h-12 px-4 rounded-2xl bg-white border-2 border-slate-300 focus:border-[#FF5400] focus:ring-4 focus:ring-orange-500/15 text-sm font-semibold text-slate-900 outline-none transition-all shadow-sm"
                    />
                  </div>

                  <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-900 text-[11px] leading-relaxed flex items-center gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-amber-600 flex-shrink-0" />
                    <span>
                      Talebiniz iletildiğinde sistem yöneticisinin ekranına anlık onay uyarısı düşer.
                    </span>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-12 rounded-2xl bg-[#0E1116] hover:bg-slate-800 text-white font-black text-xs tracking-wider uppercase transition-all shadow-xl active:scale-[0.99] flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    {loading ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin text-[#FF5400]" />
                        <span>Hesap Doğrulanıyor...</span>
                      </>
                    ) : (
                      <>
                        <span>Hesabı Doğrula</span>
                        <ArrowRight className="w-4 h-4 text-[#FF5400]" />
                      </>
                    )}
                  </button>
                </form>
              ) : (
                <div className="space-y-4 animate-in fade-in">
                  {/* Eşleşen Personel Kartı */}
                  <div className="p-4 rounded-2xl bg-gradient-to-br from-orange-50/70 via-white to-slate-50 border-2 border-orange-200/90 shadow-sm flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-2xl bg-[#FF5400]/10 border border-[#FF5400]/25 flex items-center justify-center text-[#FF5400] font-black text-sm shrink-0">
                        {matchedUser.fullName
                          .split(" ")
                          .map((n) => n[0])
                          .slice(0, 2)
                          .join("")
                          .toUpperCase()}
                      </div>
                      <div>
                        <div className="text-[10px] text-orange-600 font-extrabold uppercase tracking-wider flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>Doğrulanan Personel Hesabı</span>
                        </div>
                        <div className="text-sm font-black text-slate-900 tracking-tight">
                          {matchedUser.fullName}
                        </div>
                        <div className="text-xs text-slate-500 font-medium">
                          {matchedUser.roleName} • <span className="font-mono text-slate-700 font-semibold">@{matchedUser.email}</span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMatchedUser(null)}
                      className="px-3 py-1.5 rounded-xl text-xs text-orange-600 hover:text-white hover:bg-[#FF5400] border border-orange-300 font-bold transition-all cursor-pointer shadow-2xs"
                    >
                      Değiştir
                    </button>
                  </div>

                  {/* Yöneticiye İletilecek Talep Notu */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                        <MessageSquare className="w-4 h-4 text-[#FF5400]" />
                        <span>Yöneticiye İletilecek Not</span>
                      </label>
                      <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                        İsteğe Bağlı
                      </span>
                    </div>
                    <div className="relative">
                      <textarea
                        rows={2}
                        value={requestNote}
                        onChange={(e) => setRequestNote(e.target.value)}
                        placeholder="Yöneticinize iletmek istediğiniz açıklama veya talep notunu buraya yazabilirsiniz..."
                        className="w-full p-3.5 rounded-2xl bg-white border-2 border-slate-300 focus:border-[#FF5400] focus:ring-4 focus:ring-orange-500/15 text-xs font-semibold text-slate-900 placeholder:text-slate-400 outline-none transition-all resize-none shadow-xs"
                      />
                    </div>
                  </div>

                  {/* Güvence Rozeti */}
                  <div className="p-3 rounded-xl bg-orange-500/10 border border-orange-500/20 text-orange-950 text-xs font-medium flex items-center gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-[#FF5400] shrink-0" />
                    <span>
                      Talebiniz iletildiğinde sistem yöneticisinin ekranına <strong>anlık onay bildirimi</strong> düşecektir.
                    </span>
                  </div>

                  {/* Güçlü ve Aktif Gönder Butonu */}
                  <button
                    type="button"
                    onClick={handleSendResetRequest}
                    disabled={loading}
                    className="w-full h-14 rounded-2xl bg-gradient-to-r from-[#FF5400] via-[#ff6a1a] to-[#FF5400] hover:brightness-105 active:scale-[0.99] text-white font-black text-sm uppercase tracking-wider transition-all shadow-xl shadow-orange-500/35 hover:shadow-orange-500/50 flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
                  >
                    {loading ? (
                      <>
                        <RefreshCw className="w-5 h-5 animate-spin text-white" />
                        <span>Talep İletiliyor...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-5 h-5 text-white" />
                        <span>Yöneticiye Sıfırlama Talebi Gönder</span>
                      </>
                    )}
                  </button>

                  <div className="pt-2 text-center">
                    <button
                      type="button"
                      onClick={() => setViewMode("PIN_FALLBACK")}
                      className="text-xs text-slate-500 hover:text-slate-900 font-semibold underline inline-flex items-center gap-1.5"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                      <span>Plaza Yetkili PIN Kodu ile Anında Sıfırla</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ═════════════════════════════════════════════════════════════════ */}
          {/* DURUM 2: YÖNETİCİ ONAYI BEKLEME EKRANI (CANLI TAKİP)               */}
          {/* ═════════════════════════════════════════════════════════════════ */}
          {viewMode === "WAITING" && activeRequest && (
            <div className="text-center py-4">
              <div className="relative w-20 h-20 mx-auto mb-5">
                <div className="absolute inset-0 rounded-full bg-amber-500/20 animate-ping" />
                <div className="relative w-20 h-20 rounded-full bg-amber-500/10 text-amber-600 border-2 border-amber-500/30 flex items-center justify-center">
                  <Clock className="w-9 h-9 animate-spin" style={{ animationDuration: "6s" }} />
                </div>
              </div>

              <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-200 inline-block mb-2">
                YÖNETİCİ ONAYI BEKLENİYOR
              </span>

              <h2 className="text-xl font-black text-[#0E1116] tracking-tight">
                Talebiniz Yöneticilere İletildi
              </h2>
              <p className="text-xs text-slate-500 mt-2 max-w-sm mx-auto leading-relaxed">
                <strong className="text-slate-800">{activeRequest.userFullName}</strong> için şifre sıfırlama isteği şirket yöneticilerinin paneline gönderildi.
              </p>

              <div className="my-6 p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-left space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-semibold">Talep No:</span>
                  <span className="font-mono font-bold text-slate-700">{activeRequest.id}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-semibold">Hedef Yetkili:</span>
                  <span className="font-bold text-slate-800">Sistem Yöneticisi</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-semibold">Durum:</span>
                  <span className="text-amber-600 font-bold flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                    İnceleme Bekliyor (Canlı Dinleniyor)
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-blue-50 border border-blue-100 text-[11px] text-blue-800 text-center mb-6">
                💡 <strong>Sayfayı kapatmanıza gerek yoktur:</strong> Yönetici panelden onay verdiği an bu ekran otomatik olarak açılacaktır.
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleCancelRequest}
                  className="flex-1 h-11 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs uppercase transition-all"
                >
                  Talebi İptal Et
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("PIN_FALLBACK")}
                  className="flex-1 h-11 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs uppercase transition-all"
                >
                  Plaza PIN ile Sıfırla
                </button>
              </div>
            </div>
          )}

          {/* ═════════════════════════════════════════════════════════════════ */}
          {/* DURUM 3: YÖNETİCİ ONAYLADI (GEÇİCİ ŞİFRE VEYA YENİ ŞİFRE)          */}
          {/* ═════════════════════════════════════════════════════════════════ */}
          {viewMode === "APPROVED" && activeRequest && (
            <div className="text-center py-4">
              <div className="w-16 h-16 rounded-3xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center mx-auto mb-4 border border-emerald-500/20">
                <CheckCircle2 className="w-8 h-8 stroke-[2.5]" />
              </div>

              <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-200 inline-block mb-2">
                TALEP ONAYLANDI
              </span>

              <h2 className="text-xl font-black text-[#0E1116] tracking-tight">
                Şifreniz Yönetici Tarafından Sıfırlandı
              </h2>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Yönetici <strong>{activeRequest.reviewedBy || "Yetkili"}</strong> tarafından talebiniz onaylanmıştır.
              </p>

              {/* Geçici Şifre Kartı */}
              <div className="my-6 p-5 rounded-2xl bg-emerald-50/80 border-2 border-emerald-500/30 text-center">
                <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider block mb-1">
                  Yeni Geçici Parolanız:
                </span>
                <div className="flex items-center justify-center gap-3">
                  <span className="text-2xl sm:text-3xl font-mono font-black text-emerald-950 tracking-wider">
                    {activeRequest.temporaryPassword || "1234"}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(activeRequest.temporaryPassword || "1234")}
                    className="p-2 rounded-xl bg-white text-emerald-700 hover:bg-emerald-100 border border-emerald-200 transition-all shadow-xs"
                    title="Şifreyi Kopyala"
                  >
                    {copiedPass ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-emerald-700 mt-2 font-medium">
                  Bu şifre ile giriş yapıp dilediğiniz zaman profil ayarlarından şifrenizi değiştirebilirsiniz.
                </p>
              </div>

              <Link
                href="/login"
                onClick={() => {
                  if (activeRequest) {
                    consumePasswordResetRequest(activeRequest.id);
                  }
                }}
                className="w-full h-12 rounded-2xl bg-[#0E1116] hover:bg-slate-800 text-white font-bold text-xs uppercase tracking-wider transition-all shadow-lg flex items-center justify-center gap-2"
              >
                <span>Giriş Ekranına Git ve Oturum Aç</span>
                <ArrowRight className="w-4 h-4 text-[#FF5400]" />
              </Link>

              <button
                type="button"
                onClick={() => {
                  if (activeRequest) {
                    consumePasswordResetRequest(activeRequest.id);
                  }
                  setActiveRequest(null);
                  setMatchedUser(null);
                  setIdentifier("");
                  setRequestNote("");
                  setViewMode("IDENTIFY");
                }}
                className="w-full mt-3 py-2.5 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>← Yeni Talep Aç veya Farklı Bir Hesap Doğrula</span>
              </button>
            </div>
          )}

          {/* ═════════════════════════════════════════════════════════════════ */}
          {/* DURUM 4: YÖNETİCİ TALEBİ REDDETTİ                                 */}
          {/* ═════════════════════════════════════════════════════════════════ */}
          {viewMode === "REJECTED" && activeRequest && (
            <div className="text-center py-4 animate-in fade-in zoom-in-95 duration-200">
              <div className="w-16 h-16 rounded-3xl bg-rose-500/10 text-rose-600 flex items-center justify-center mx-auto mb-4 border border-rose-500/20">
                <XCircle className="w-8 h-8 stroke-[2.3]" />
              </div>

              <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-200 inline-block mb-2">
                TALEP REDDEDİLDİ
              </span>

              <h2 className="text-xl font-black text-[#0E1116] tracking-tight">
                Şifre Sıfırlama Talebiniz Onaylanmadı
              </h2>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Yönetici <strong>{activeRequest.reviewedBy || "Plaza Yöneticisi"}</strong> tarafından talebiniz uygun görülmeyerek reddedilmiştir.
              </p>

              {/* Red Gerekçesi ve Detay Kartı */}
              <div className="my-6 p-4 rounded-2xl bg-rose-50/80 border border-rose-200 text-left">
                <div className="text-[11px] font-bold text-rose-800 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                  <span>Yönetici Notu / Red Gerekçesi</span>
                </div>
                <div className="text-xs text-slate-800 font-medium italic p-2.5 rounded-xl bg-white/80 border border-rose-100">
                  "{activeRequest.reviewNotes || "Güvenlik veya kimlik teyidi gerekçesiyle talep yönetici tarafından onaylanmadı."}"
                </div>

                <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500 font-mono pt-2 border-t border-rose-100">
                  <span>Hesap: {activeRequest.userFullName}</span>
                  {activeRequest.reviewedAt && (
                    <span>
                      Red Saati: {new Date(activeRequest.reviewedAt).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  )}
                </div>
              </div>

              {/* Aksiyon Butonları */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={async () => {
                    const reqUserId = activeRequest?.userId;
                    setActiveRequest(null);
                    setRequestNote("");
                    setError(null);
                    if (matchedUser) {
                      setViewMode("IDENTIFY");
                    } else if (reqUserId) {
                      try {
                        const users = await getSystemUsers();
                        const u = users.find((x) => x.id === reqUserId);
                        if (u) setMatchedUser(u);
                      } catch {
                        // ignore
                      }
                      setViewMode("IDENTIFY");
                    } else {
                      setIdentifier("");
                      setViewMode("IDENTIFY");
                    }
                  }}
                  className="w-full h-12 rounded-2xl bg-[#FF5400] hover:bg-orange-600 text-white font-black text-xs uppercase tracking-wider transition-all shadow-lg shadow-orange-500/25 active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4 text-white" />
                  <span>Yeni Sıfırlama Talebi Gönder</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setViewMode("PIN_FALLBACK");
                  }}
                  className="w-full h-12 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <KeyRound className="w-4 h-4 text-[#FF5400]" />
                  <span>Plaza Yetkili PIN Kodu ile Sıfırla</span>
                </button>

                <Link
                  href="/login"
                  className="w-full py-2.5 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                >
                  <span>← Giriş Ekranına Dön</span>
                </Link>
              </div>
            </div>
          )}

          {/* ═════════════════════════════════════════════════════════════════ */}
          {/* DURUM 4: PLAZA GÜVENLİK PIN'İ İLE ANINDA SIFIRLAMA                 */}
          {/* ═════════════════════════════════════════════════════════════════ */}
          {viewMode === "PIN_FALLBACK" && (
            <div>
              <div className="mb-6">
                <div className="w-12 h-12 rounded-2xl bg-blue-500/10 text-blue-600 flex items-center justify-center mb-3">
                  <Shield className="w-6 h-6 stroke-[2.2]" />
                </div>
                <h2 className="text-xl font-black text-[#0E1116] tracking-tight">
                  Kurumsal Plaza PIN Onayı
                </h2>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Şirket yöneticiniz yanınızdaysa veya Plaza Güvenlik PIN koduna sahipseniz beklemeden anında yeni şifre belirleyebilirsiniz.
                </p>
              </div>

              {!isPinValidated ? (
                <form onSubmit={handleVerifyPlazaPin} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                      KURUMSAL PLAZA GÜVENLİK PIN'İ *
                    </label>
                    <input
                      type="password"
                      required
                      value={enteredPin}
                      onChange={(e) => setEnteredPin(e.target.value)}
                      placeholder="PIN kodunu giriniz"
                      autoFocus
                      className="w-full h-12 px-4 rounded-2xl bg-slate-50 border border-slate-200 focus:border-[#FF5400] focus:bg-white text-center text-lg font-mono font-black text-slate-900 outline-none transition-all"
                    />
                  </div>

                  <div className="flex items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode("IDENTIFY");
                        setError(null);
                      }}
                      className="flex-1 h-12 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs uppercase transition-all"
                    >
                      Geri
                    </button>
                    <button
                      type="submit"
                      className="flex-[2] h-12 rounded-2xl bg-[#0E1116] hover:bg-slate-800 text-white font-bold text-xs uppercase tracking-wider transition-all shadow-lg active:scale-[0.99] flex items-center justify-center gap-2"
                    >
                      <span>PIN'i Doğrula</span>
                      <ArrowRight className="w-4 h-4 text-[#FF5400]" />
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleSaveNewPassword} className="space-y-4 animate-in fade-in">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                      YENİ PAROLA *
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Yeni şifrenizi girin"
                        autoFocus
                        className="w-full h-12 pl-4 pr-11 rounded-2xl bg-slate-50 border border-slate-200 focus:border-[#FF5400] focus:bg-white text-sm font-mono font-semibold text-slate-900 outline-none transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-600"
                      >
                        {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                      YENİ PAROLA (TEKRAR) *
                    </label>
                    <div className="relative">
                      <input
                        type={showConfirmPassword ? "text" : "password"}
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Yeni şifrenizi tekrar girin"
                        className="w-full h-12 pl-4 pr-11 rounded-2xl bg-slate-50 border border-slate-200 focus:border-[#FF5400] focus:bg-white text-sm font-mono font-semibold text-slate-900 outline-none transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-600"
                      >
                        {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-12 rounded-2xl bg-[#FF5400] hover:bg-orange-600 text-white font-black text-xs uppercase tracking-wider transition-all shadow-lg shadow-orange-500/25 active:scale-[0.99] flex items-center justify-center gap-2"
                  >
                    {loading ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin text-white" />
                        <span>Kaydediliyor...</span>
                      </>
                    ) : (
                      <>
                        <span>Şifremi Kaydet & Giriş Yap</span>
                        <CheckCircle2 className="w-4 h-4 text-white" />
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </main>

      {/* ── ALT KURUMSAL FOOTER ── */}
      <footer className="relative z-10 w-full py-4 px-6 border-t border-black/[0.06] text-center text-[11px] font-mono text-slate-400">
        HKN Otomotiv Kurumsal ERP Güvenlik Portalı • Yönetici Onaylı Şifre Denetimi • © {new Date().getFullYear()}
      </footer>
    </div>
  );
}
