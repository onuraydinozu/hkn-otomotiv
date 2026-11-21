"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  User,
  Phone,
  Mail,
  Lock,
  KeyRound,
  ShieldCheck,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  XCircle,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  RefreshCw,
  Clock,
  ShieldAlert,
  Send,
  Layers,
  ChevronDown,
} from "lucide-react";
import {
  saveAccountRegistrationRequest,
  getAccountRegistrationRequests,
  syncAccountRegistrationRequestsFromCloud,
  AccountRegistrationRequest,
  cancelAccountRegistrationRequest,
} from "@/lib/app-state";

export default function RequestAccountPage() {
  const router = useRouter();

  // Akış Durumu:
  // "FORM": Başvuru formunu doldurma
  // "WAITING": Yönetici onayını canlı bekleme
  // "APPROVED": Yönetici onayladı, hesap aktif
  // "REJECTED": Yönetici reddetti, gerekçe ekranı
  const [viewMode, setViewMode] = useState<"FORM" | "WAITING" | "APPROVED" | "REJECTED">("FORM");

  // Form State'leri
  const [companyName, setCompanyName] = useState("");
  const [department, setDepartment] = useState("Yedek Parça & Depo");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [note, setNote] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Aktif Talep Nesnesi
  const [activeRequest, setActiveRequest] = useState<AccountRegistrationRequest | null>(null);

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
          await syncAccountRegistrationRequestsFromCloud();
        } catch {}
      }

      isChecking = false;
      if (!isSubscribed) return;

      const allReqs = getAccountRegistrationRequests();
      const current = allReqs.find((r) => r.id === activeRequest.id);

      if (current) {
        setActiveRequest(current);
        if (current.status === "APPROVED") {
          setViewMode("APPROVED");
          showHud(
            "HESABINIZ ONAYLANDI!",
            `Yönetici (${current.reviewedBy || "Yetkili"}) hesabınızı onayladı ve sisteme tanımladı.`,
            "success"
          );
        } else if (current.status === "REJECTED") {
          setViewMode("REJECTED");
          showHud(
            "BAŞVURU ONAYLANMADI",
            `Hesap açma başvurunuz yönetici (${current.reviewedBy || "Yetkili"}) tarafından reddedildi.`,
            "error"
          );
        }
      }
    };

    checkRequestStatus(true);
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      checkRequestStatus(true);
    }, 4000);

    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel("hkn_stock_channel");
      channel.onmessage = (event) => {
        if (
          event.data?.type === "ACCOUNT_REGISTRATION_APPROVED" ||
          event.data?.type === "ACCOUNT_REGISTRATION_REJECTED"
        ) {
          checkRequestStatus(false);
        }
      };
    } catch {}

    const handleCustomUpdate = () => checkRequestStatus(false);
    window.addEventListener("hkn_account_registration_requests_updated", handleCustomUpdate);

    return () => {
      isSubscribed = false;
      clearInterval(interval);
      window.removeEventListener("hkn_account_registration_requests_updated", handleCustomUpdate);
      if (channel) channel.close();
    };
  }, [viewMode, activeRequest]);

  // ── 1. FORM GÖNDERME ──
  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Doğrulamalar
    if (!companyName.trim()) {
      setError("Lütfen firma veya bayi adını giriniz.");
      return;
    }
    if (!fullName.trim()) {
      setError("Lütfen yetkili adını ve soyadını giriniz.");
      return;
    }
    if (!phone.trim()) {
      setError("Lütfen iletişim telefon numaranızı giriniz.");
      return;
    }
    const cleanUsername = username.trim().toLowerCase().replace(/\s+/g, "");
    if (!cleanUsername || cleanUsername.length < 3) {
      setError("Kullanıcı adı en az 3 karakter olmalı ve boşluk içermemelidir.");
      return;
    }
    if (password.length < 4) {
      setError("Şifreniz en az 4 karakterden oluşmalıdır.");
      return;
    }
    if (password !== passwordConfirm) {
      setError("Girdiğiniz şifreler birbiriyle uyuşmuyor. Lütfen kontrol ediniz.");
      return;
    }

    setLoading(true);

    try {
      // Buluttaki son talepleri çek
      try {
        await syncAccountRegistrationRequestsFromCloud();
      } catch {}

      // Aynı kullanıcı adıyla açık bekleyen talep var mı?
      const allReqs = getAccountRegistrationRequests();
      const duplicatePending = allReqs.find(
        (r) => r.username.toLowerCase() === cleanUsername && r.status === "PENDING"
      );

      if (duplicatePending) {
        setActiveRequest(duplicatePending);
        setViewMode("WAITING");
        showHud(
          "BEKLEYEN BAŞVURU BULUNDU",
          "Bu kullanıcı adı için daha önce iletilmiş bir başvuru yönetici onayında bekliyor.",
          "info"
        );
        setLoading(false);
        return;
      }

      // Yeni talebi kaydet
      const newReq = await saveAccountRegistrationRequest({
        companyName: companyName.trim(),
        department: department.trim(),
        fullName: fullName.trim(),
        phone: phone.trim(),
        username: cleanUsername,
        email: email.trim() || `${cleanUsername}@hkn-otomotiv.com`,
        password: password.trim(),
        note: note.trim() || undefined,
      });

      setActiveRequest(newReq);
      setViewMode("WAITING");
      showHud(
        "BAŞVURU YÖNETİCİYE İLETİLDİ",
        "Hesap açılış talebiniz şirket yöneticisinin paneline anlık bildirim olarak gönderildi.",
        "success"
      );
    } catch {
      setError("Başvuru iletilirken bir hata oluştu. Lütfen tekrar deneyiniz.");
    } finally {
      setLoading(false);
    }
  };

  // ── 2. BAŞVURUYU İPTAL ET ──
  const handleCancelRequest = async () => {
    if (activeRequest) {
      await cancelAccountRegistrationRequest(activeRequest.id);
      setActiveRequest(null);
    }
    setViewMode("FORM");
    setError(null);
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
      <header className="relative z-10 w-full px-6 lg:px-14 pt-6 pb-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <Link href="/login" className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-2xl bg-[#0E1116] border border-white/10 flex items-center justify-center text-white shadow-md shadow-black/10 group-hover:scale-105 transition-all">
              <span className="font-mono font-black text-sm tracking-wider text-[#FF5400]">
                HKN
              </span>
            </div>
            <div>
              <div className="text-base font-black tracking-tight text-[#0E1116] flex items-center gap-1.5">
                <span>HKN</span>
                <span className="text-[#FF5400]">OTOMOTİV</span>
              </div>
              <div className="text-[10px] font-mono tracking-widest text-slate-500 uppercase">
                YÖNETİM & DEPO PORTALI
              </div>
            </div>
          </Link>

          <Link
            href="/login"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/80 hover:bg-white text-slate-700 hover:text-slate-900 border border-slate-200 text-xs font-bold transition-all shadow-xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Giriş Ekranına Dön</span>
          </Link>
        </div>
      </header>

      {/* ── ANA BAŞVURU KARTI ── */}
      <main className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-6 my-4">
        <div className="w-full max-w-xl bg-white rounded-3xl border border-slate-200/90 shadow-2xl p-6 sm:p-9 relative">
          {/* Hata Kutusu */}
          {error && (
            <div className="mb-6 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-3 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1 font-semibold leading-relaxed">{error}</div>
            </div>
          )}

          {/* ═════════════════════════════════════════════════════════════════ */}
          {/* DURUM 1: YENİ HESAP AÇMA FORMU                                    */}
          {/* ═════════════════════════════════════════════════════════════════ */}
          {viewMode === "FORM" && (
            <div>
              <div className="mb-6">
                <div className="w-12 h-12 rounded-2xl bg-orange-500/10 text-[#FF5400] flex items-center justify-center mb-3">
                  <Building2 className="w-6 h-6 stroke-[2.2]" />
                </div>
                <h1 className="text-2xl font-black text-[#0E1116] tracking-tight">
                  Yeni Hesap Açma Talebi
                </h1>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Şirketiniz, şubeniz veya atölyeniz için HKN Otomotiv Yönetim Portalı'nda yeni bir kullanıcı hesabı açmak üzere bilgilerinizi iletiniz.
                </p>
              </div>

              <form onSubmit={handleSubmitRequest} className="space-y-4.5">
                {/* 1. Bölüm: Firma & Departman */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3.5">
                  <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#FF5400]" />
                    <span>FİRMA & GÖREV BİLGİLERİ</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                        FİRMA / BAYİ ADI *
                      </label>
                      <input
                        type="text"
                        required
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="Firma veya şube unvanı"
                        className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 focus:border-[#FF5400] text-xs font-semibold text-slate-900 outline-none transition-all"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                        DEPARTMAN / BİRİM *
                      </label>
                      <div className="relative">
                        <select
                          value={department}
                          onChange={(e) => setDepartment(e.target.value)}
                          style={{ WebkitAppearance: "none", MozAppearance: "none", appearance: "none" }}
                          className="w-full h-11 pl-3.5 pr-9 py-0 leading-[42px] rounded-xl bg-white border border-slate-200 focus:border-[#FF5400] text-xs font-semibold text-slate-900 outline-none transition-all cursor-pointer appearance-none"
                        >
                          <option value="Yedek Parça & Depo">Yedek Parça & Depo</option>
                          <option value="Tezgâh Satış">Tezgâh Satış</option>
                          <option value="Kasa & Ön Muhasebe">Kasa & Ön Muhasebe</option>
                          <option value="Atölye & Servis">Atölye & Servis</option>
                          <option value="Yönetim / Genel">Yönetim / Genel</option>
                        </select>
                        <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                        YETKİLİ AD SOYAD *
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Yetkili ad soyad"
                        className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 focus:border-[#FF5400] text-xs font-semibold text-slate-900 outline-none transition-all"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                        TELEFON NUMARASI *
                      </label>
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="05XX XXX XX XX"
                        className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 focus:border-[#FF5400] text-xs font-semibold text-slate-900 outline-none transition-all"
                      />
                    </div>
                  </div>
                </div>

                {/* 2. Bölüm: İstenilen Giriş Kimliği & Şifre */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3.5">
                  <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-[#FF5400]" />
                    <span>GİRİŞ BİLGİLERİ & ŞİFRE</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                        İSTENİLEN KULLANICI ADI *
                      </label>
                      <input
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Kullanıcı adı belirleyiniz"
                        className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 focus:border-[#FF5400] text-xs font-semibold text-slate-900 outline-none transition-all font-mono"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                        E-POSTA (OPSİYONEL)
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="E-posta adresi"
                        className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 focus:border-[#FF5400] text-xs font-semibold text-slate-900 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                        ŞİFRENİZ *
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? "text" : "password"}
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="En az 4 karakter"
                          className="w-full h-11 px-3.5 pr-9 rounded-xl bg-white border border-slate-200 focus:border-[#FF5400] text-xs font-semibold text-slate-900 outline-none transition-all font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label={showPassword ? "Şifreyi gizle" : "Şifreyi göster"}
                          title={showPassword ? "Şifreyi gizle" : "Şifreyi göster"}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                        ŞİFRE TEKRARI *
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? "text" : "password"}
                          required
                          value={passwordConfirm}
                          onChange={(e) => setPasswordConfirm(e.target.value)}
                          placeholder="Şifreyi yeniden yazın"
                          className="w-full h-11 px-3.5 pr-9 rounded-xl bg-white border border-slate-200 focus:border-[#FF5400] text-xs font-semibold text-slate-900 outline-none transition-all font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label={showPassword ? "Şifre tekrarını gizle" : "Şifre tekrarını göster"}
                          title={showPassword ? "Şifre tekrarını gizle" : "Şifre tekrarını göster"}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. Bölüm: Yöneticiye Not */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                    YÖNETİCİYE İLETİLECEK TALEP NOTU (İSTEĞE BAĞLI)
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Talep gerekçesi veya departman bilgisi..."
                    className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 focus:border-[#FF5400] text-xs font-medium text-slate-900 outline-none transition-all"
                  />
                </div>

                {/* Gönder Butonu */}
                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-12 rounded-xl bg-gradient-to-r from-[#FF5400] via-[#ff6a1a] to-[#FF5400] hover:brightness-105 active:scale-[0.99] text-white font-extrabold text-sm tracking-wide shadow-lg shadow-orange-500/30 flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed transition-all"
                  >
                    {loading ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin text-white" />
                        <span>Başvuru İletiliyor...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4 text-white" />
                        <span>Hesap Açma Talebini Yöneticiye İlet</span>
                      </>
                    )}
                  </button>
                </div>
              </form>

              <div className="mt-5 text-center">
                <p className="text-xs text-slate-500">
                  Zaten bir hesabınız var mı?{" "}
                  <Link href="/login" className="text-[#FF5400] hover:underline font-bold">
                    Giriş Yapın
                  </Link>
                </p>
              </div>
            </div>
          )}

          {/* ═════════════════════════════════════════════════════════════════ */}
          {/* DURUM 2: YÖNETİCİ ONAYI BEKLEME EKRANI (CANLI TAKİP)               */}
          {/* ═════════════════════════════════════════════════════════════════ */}
          {viewMode === "WAITING" && activeRequest && (
            <div className="text-center py-4 animate-in fade-in">
              <div className="relative w-20 h-20 mx-auto mb-5">
                <div className="absolute inset-0 rounded-full bg-orange-500/20 animate-ping" />
                <div className="relative w-20 h-20 rounded-full bg-orange-500/10 text-orange-600 border-2 border-orange-500/30 flex items-center justify-center">
                  <Clock className="w-9 h-9 animate-spin" style={{ animationDuration: "6s" }} />
                </div>
              </div>

              <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-orange-100 text-orange-800 border border-orange-200 inline-block mb-2">
                ONAY BEKLENİYOR
              </span>

              <h2 className="text-xl font-black text-[#0E1116] tracking-tight">
                Hesap Başvurunuz Yöneticiye İletildi
              </h2>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto leading-relaxed">
                Şirket yöneticisi panel üzerinden talebinizi inceleyip onayladığında ekranınız <strong>otomatik olarak güncellenecektir.</strong>
              </p>

              {/* Başvuru Özeti */}
              <div className="my-6 p-4 rounded-2xl bg-slate-50 border border-slate-200 text-left space-y-2.5">
                <div className="flex justify-between items-center text-xs pb-2 border-b border-slate-200">
                  <span className="text-slate-400 font-bold uppercase tracking-wider text-[10px]">FİRMA & ŞUBE</span>
                  <span className="font-bold text-slate-900">{activeRequest.companyName}</span>
                </div>
                <div className="flex justify-between items-center text-xs pb-2 border-b border-slate-200">
                  <span className="text-slate-400 font-bold uppercase tracking-wider text-[10px]">YETKİLİ</span>
                  <span className="font-bold text-slate-900">{activeRequest.fullName}</span>
                </div>
                <div className="flex justify-between items-center text-xs pb-2 border-b border-slate-200">
                  <span className="text-slate-400 font-bold uppercase tracking-wider text-[10px]">KULLANICI ADI</span>
                  <span className="font-mono font-bold text-orange-600">@{activeRequest.username}</span>
                </div>
                <div className="flex justify-between items-center text-xs pb-2 border-b border-slate-200">
                  <span className="text-slate-400 font-bold uppercase tracking-wider text-[10px]">ŞİFRE DURUMU</span>
                  <span className="font-bold text-emerald-700 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Gizli (Hash korumalı, yönetici göremez)</span>
                  </span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-400 font-bold uppercase tracking-wider text-[10px]">İLETİŞİM</span>
                  <span className="font-mono text-slate-700">{activeRequest.phone}</span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handleCancelRequest}
                  className="w-full py-2.5 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 text-xs font-bold transition-all cursor-pointer"
                >
                  Başvuruyu İptal Et ve Geri Dön
                </button>
              </div>
            </div>
          )}

          {/* ═════════════════════════════════════════════════════════════════ */}
          {/* DURUM 3: HESAP ONAYLANDI VE AKTİF EDİLDİ                          */}
          {/* ═════════════════════════════════════════════════════════════════ */}
          {viewMode === "APPROVED" && activeRequest && (
            <div className="text-center py-4 animate-in fade-in zoom-in-95 duration-200">
              <div className="w-16 h-16 rounded-3xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center mx-auto mb-4 border border-emerald-500/20">
                <CheckCircle2 className="w-8 h-8 stroke-[2.5]" />
              </div>

              <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-200 inline-block mb-2">
                HESAP ONAYLANDI & AKTİF
              </span>

              <h2 className="text-xl font-black text-[#0E1116] tracking-tight">
                Hesabınız Başarıyla Açıldı!
              </h2>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Yönetici <strong>{activeRequest.reviewedBy || "Yetkili"}</strong> tarafından hesabınız onaylanmış ve sistem yetkileriniz tanımlanmıştır.
              </p>

              {/* Bilgi Kartı */}
              <div className="my-6 p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200 text-left space-y-2">
                <div className="flex justify-between items-center text-xs pb-1.5 border-b border-emerald-100">
                  <span className="text-emerald-800 font-bold uppercase text-[10px]">GİRİŞ KULLANICI ADINIZ</span>
                  <span className="font-mono font-black text-slate-900 text-sm">@{activeRequest.username}</span>
                </div>
                <div className="flex justify-between items-center text-xs pb-1.5 border-b border-emerald-100">
                  <span className="text-emerald-800 font-bold uppercase text-[10px]">PAROLANIZ</span>
                  <span className="text-emerald-900 font-medium">Başvuruda belirlediğiniz şifreniz aktiftir.</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-emerald-800 font-bold uppercase text-[10px]">ONAY SAATİ</span>
                  <span className="font-mono text-slate-600">
                    {new Date(activeRequest.reviewedAt || Date.now()).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}
                  </span>
                </div>
              </div>

              <Link
                href="/login"
                className="w-full h-12 rounded-xl bg-gradient-to-r from-[#FF5400] to-[#E04800] hover:brightness-105 active:scale-[0.99] text-white font-extrabold text-sm tracking-wide shadow-lg shadow-orange-500/25 flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <span>Giriş Ekranına Git ve Oturum Aç</span>
                <ArrowRight className="w-4 h-4 text-white" />
              </Link>
            </div>
          )}

          {/* ═════════════════════════════════════════════════════════════════ */}
          {/* DURUM 4: BAŞVURU REDDEDİLDİ                                      */}
          {/* ═════════════════════════════════════════════════════════════════ */}
          {viewMode === "REJECTED" && activeRequest && (
            <div className="text-center py-4 animate-in fade-in zoom-in-95 duration-200">
              <div className="w-16 h-16 rounded-3xl bg-rose-500/10 text-rose-600 flex items-center justify-center mx-auto mb-4 border border-rose-500/20">
                <XCircle className="w-8 h-8 stroke-[2.3]" />
              </div>

              <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-200 inline-block mb-2">
                BAŞVURU ONAYLANMADI
              </span>

              <h2 className="text-xl font-black text-[#0E1116] tracking-tight">
                Hesap Açma Talebiniz Reddedildi
              </h2>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Yönetici <strong>{activeRequest.reviewedBy || "Plaza Yöneticisi"}</strong> tarafından başvurunuz uygun görülmemiştir.
              </p>

              {/* Red Gerekçesi Kartı */}
              <div className="my-6 p-4 rounded-2xl bg-rose-50/80 border border-rose-200 text-left">
                <div className="text-[11px] font-bold text-rose-800 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                  <span>Yönetici Notu / Red Gerekçesi</span>
                </div>
                <div className="text-xs text-slate-800 font-medium italic p-2.5 rounded-xl bg-white/80 border border-rose-100">
                  "{activeRequest.reviewNotes || "Güvenlik veya yetkilendirme doğrulaması sağlanamadığı için başvuru onaylanmadı."}"
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveRequest(null);
                    setViewMode("FORM");
                  }}
                  className="w-full h-12 rounded-2xl bg-[#FF5400] hover:bg-orange-600 text-white font-black text-xs uppercase tracking-wider transition-all shadow-lg shadow-orange-500/25 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4 text-white" />
                  <span>Bilgileri Düzenle ve Yeniden Başvur</span>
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
        </div>
      </main>

      {/* ── ALT FOOTER ── */}
      <footer className="relative z-10 w-full py-5 px-6 lg:px-14 border-t border-black/[0.06] bg-white/40 backdrop-blur-sm text-xs text-slate-500 font-mono text-center">
        <span>© 2026 HKN OTOMOTİV YEDEK PARÇA BİLİŞİM VE DEPO OTOMASYONU</span>
      </footer>
    </div>
  );
}
