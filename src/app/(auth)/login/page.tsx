"use client";

import React, { useState } from "react";
import {
  Wrench,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  Eye,
  EyeOff,
  Lock,
  User,
  ShieldCheck,
  Smartphone,
  KeyRound,
  Building2,
  CheckCircle2,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authenticateUser } from "@/lib/app-state";
import { get2FASettings, verifyTotpCode } from "@/lib/security-service";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 2FA Adımı Stateleri
  const [loginStep, setLoginStep] = useState<"credentials" | "2fa">("credentials");
  const [pendingUser, setPendingUser] = useState<any | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [verifying2fa, setVerifying2fa] = useState(false);

  const completeSession = (authResult: any) => {
    const targetRole = authResult.role === "admin" ? "admin" : "staff";
    document.cookie = `hkn_role=${targetRole}; path=/; max-age=86400; SameSite=Lax`;

    const permsEncoded = encodeURIComponent(JSON.stringify(authResult.permissions));
    document.cookie = `hkn_permissions=${permsEncoded}; path=/; max-age=86400; SameSite=Lax`;

    document.cookie = `hkn_user=${encodeURIComponent(authResult.fullName)}; path=/; max-age=86400; SameSite=Lax`;

    setTimeout(() => {
      let destination = "/staff/counter";
      if (targetRole === "admin") {
        destination = "/admin/inventory";
      } else if (!authResult.permissions.counter && authResult.permissions.scanner) {
        destination = "/staff/scanner";
      } else if (!authResult.permissions.counter && !authResult.permissions.scanner && authResult.permissions.audit_staff) {
        destination = "/staff/audit";
      }
      window.location.href = destination;
    }, 300);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const authResult = await authenticateUser(email, password);

    if (!authResult) {
      setTimeout(() => {
        setLoading(false);
        setError("Geçersiz e-posta veya parola. Lütfen yöneticinizden yetki alınız.");
      }, 300);
      return;
    }

    if (authResult.is_suspended) {
      setTimeout(() => {
        setLoading(false);
        setError("Hesabınız yöneticiniz tarafından askıya alınmıştır!");
      }, 300);
      return;
    }

    if (authResult.role === "admin") {
      const twoFactor = get2FASettings();
      if (twoFactor.isEnabled) {
        setLoading(false);
        setPendingUser(authResult);
        setLoginStep("2fa");
        setTotpCode("");
        setError(null);
        return;
      }
    }

    completeSession(authResult);
  };

  const handle2FASubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingUser) return;
    setError(null);

    const cleanCode = totpCode.trim().replace(/\D/g, "");
    if (cleanCode.length !== 6) {
      setError("Lütfen Microsoft Authenticator'daki 6 haneli kodu eksiksiz giriniz.");
      return;
    }

    setVerifying2fa(true);
    const twoFactor = get2FASettings();
    const isValid = await verifyTotpCode(twoFactor.secret, cleanCode);

    if (!isValid) {
      setVerifying2fa(false);
      setError("Geçersiz veya süresi dolmuş kod! Lütfen telefonunuzdaki Microsoft Authenticator uygulamasındaki güncel 6 haneli kodu giriniz.");
      return;
    }

    completeSession(pendingUser);
  };

  return (
    <div className="min-h-screen liquid-mesh flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden select-none">
      {/* Kurumsal Mimari Izgara & Plaza Işık Katmanları */}
      <div
        className="absolute inset-0 pointer-events-none opacity-45"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(15, 23, 42, 0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(15, 23, 42, 0.035) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
        }}
      />
      <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[760px] h-[420px] bg-gradient-to-b from-orange-500/12 via-amber-400/6 to-transparent blur-[110px] pointer-events-none rounded-full" />
      <div className="absolute bottom-[-120px] right-1/4 w-[520px] h-[340px] bg-gradient-to-tr from-slate-900/8 via-blue-500/6 to-transparent blur-[100px] pointer-events-none rounded-full" />

      <div className="w-full max-w-[440px] relative z-10 space-y-6">
        {/* Kurumsal Plaza Logo & Başlık Alanı */}
        <div className="flex flex-col items-center text-center space-y-3.5">
          <div className="relative group">
            <div className="absolute -inset-1.5 rounded-[26px] bg-gradient-to-tr from-orange-500/25 via-amber-500/10 to-slate-900/20 blur-md opacity-80 group-hover:opacity-100 transition duration-300" />
            <div className="relative flex h-16 w-16 items-center justify-center rounded-[22px] bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950 text-white shadow-[0_14px_30px_-8px_rgba(15,23,42,0.45)] border border-slate-700/80 ring-1 ring-white/10">
              <Wrench className="h-7 w-7 stroke-[2.2] text-orange-400 drop-shadow-sm" />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-900/5 border border-slate-900/10 text-[10px] font-extrabold uppercase tracking-[0.2em] text-slate-600">
              <Building2 className="w-3 h-3 text-orange-600" />
              <span>Kurumsal Plaza & Lojistik Ağı</span>
            </div>

            <h1 className="text-2xl sm:text-[30px] font-black tracking-tight text-slate-900 leading-none pt-0.5">
              HKN <span className="bg-gradient-to-r from-orange-600 to-amber-600 bg-clip-text text-transparent">OTOMOTİV</span>
            </h1>
            <p className="text-xs sm:text-[13px] text-slate-500 font-semibold tracking-tight">
              Yedek Parça & Depo Yönetim Portalı
            </p>
          </div>

          {/* Şube & Yetki Durum Rozeti */}
          <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-white/95 border border-slate-200/90 text-[11px] font-bold text-slate-700 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] backdrop-blur-md">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            </span>
            <span>Yetkili Personel ve Yönetici Girişi</span>
          </div>
        </div>

        {/* Kurumsal Plaza Giriş Kartı */}
        <div className="relative rounded-[28px] bg-white/92 backdrop-blur-2xl border border-slate-200/80 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.10),0_0_0_1px_rgba(255,255,255,0.95)_inset] overflow-hidden">
          {/* Üst Kurumsal Vurgu Çizgisi */}
          <div className="h-1 w-full bg-gradient-to-r from-slate-900 via-orange-500 to-slate-900" />

          <div className="p-7 sm:p-9 space-y-6">
            {loginStep === "credentials" ? (
              /* Adım 1: Kullanıcı Adı ve Parola Formu */
              <form onSubmit={handleLogin} className="space-y-5">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700 pl-0.5">
                      E-Posta Adresi / Kullanıcı Adı
                    </label>
                    <span className="text-[10px] font-semibold text-slate-400">Kurumsal Kimlik</span>
                  </div>
                  <div className="relative flex items-center group">
                    <div className="absolute left-3.5 flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100/90 text-slate-500 group-focus-within:bg-orange-50 group-focus-within:text-orange-600 transition-colors pointer-events-none">
                      <User className="w-4 h-4" />
                    </div>
                    <Input
                      type="text"
                      placeholder="Kullanıcı adı veya e-posta (Örn: onur)"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-12 pl-13 pr-4 rounded-xl bg-slate-50/70 hover:bg-slate-50 focus:bg-white border border-slate-200/90 focus:border-orange-500 focus-visible:border-orange-500 focus-visible:ring-4 focus-visible:ring-orange-500/12 focus-visible:ring-offset-0 focus-visible:outline-none text-slate-900 text-sm font-semibold transition-all duration-200 placeholder:text-slate-400 placeholder:font-normal"
                      style={{ paddingLeft: "3.1rem" }}
                      required
                      autoComplete="username"
                      autoFocus
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700 pl-0.5">
                      Parola
                    </label>
                    <span className="text-[10px] font-semibold text-slate-400">Şifreli Erişim</span>
                  </div>
                  <div className="relative flex items-center group">
                    <div className="absolute left-3.5 flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100/90 text-slate-500 group-focus-within:bg-orange-50 group-focus-within:text-orange-600 transition-colors pointer-events-none">
                      <Lock className="w-4 h-4" />
                    </div>
                    <Input
                      type={showPassword ? "text" : "password"}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-12 pr-12 rounded-xl bg-slate-50/70 hover:bg-slate-50 focus:bg-white border border-slate-200/90 focus:border-orange-500 focus-visible:border-orange-500 focus-visible:ring-4 focus-visible:ring-orange-500/12 focus-visible:ring-offset-0 focus-visible:outline-none text-slate-900 text-sm font-semibold transition-all duration-200 placeholder:text-slate-400 placeholder:font-normal font-mono"
                      style={{ paddingLeft: "3.1rem" }}
                      required
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                      title={showPassword ? "Parolayı Gizle" : "Parolayı Göster"}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="flex items-center gap-2.5 text-xs text-rose-700 bg-rose-50/95 p-3.5 rounded-xl border border-rose-200/90 shadow-xs animate-in fade-in-50">
                    <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-600" />
                    <span className="font-semibold leading-relaxed">{error}</span>
                  </div>
                )}

                <div className="pt-1">
                  <Button
                    type="submit"
                    disabled={loading}
                    className="w-full h-12 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-950 hover:from-slate-800 hover:to-slate-900 text-white font-bold text-sm rounded-xl shadow-[0_10px_25px_-5px_rgba(15,23,42,0.35)] hover:shadow-[0_14px_30px_-5px_rgba(15,23,42,0.45)] border border-slate-700/60 transition-all duration-200 gap-2.5 active:scale-[0.99]"
                  >
                    {loading ? (
                      <div className="flex items-center gap-2">
                        <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        <span>Doğrulanıyor...</span>
                      </div>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4 text-emerald-400" />
                        <span>Sisteme Giriş Yap</span>
                        <ArrowRight className="w-4 h-4 text-slate-400" />
                      </>
                    )}
                  </Button>
                </div>
              </form>
            ) : (
              /* Adım 2: Microsoft Authenticator 2FA Formu */
              <form onSubmit={handle2FASubmit} className="space-y-5 animate-in fade-in duration-300">
                <div className="text-center space-y-1.5 pb-1">
                  <div className="inline-flex p-3 rounded-2xl bg-sky-50 text-sky-600 border border-sky-200 shadow-sm mx-auto">
                    <Smartphone className="w-6 h-6" />
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Microsoft Authenticator (2FA)
                  </h3>
                  <p className="text-xs text-slate-500 max-w-xs mx-auto">
                    Yönetici güvenliği için lütfen <strong>Microsoft Authenticator</strong> uygulamasındaki 6 haneli kodu giriniz.
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700 block text-center">
                    6 Haneli Güvenlik Kodu
                  </label>
                  <div className="relative flex items-center">
                    <KeyRound className="absolute left-4 w-4 h-4 text-slate-400 pointer-events-none" />
                    <Input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      placeholder="123456"
                      value={totpCode}
                      onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ""))}
                      className="h-14 pl-11 pr-4 text-center font-mono font-black text-xl tracking-[0.3em] rounded-xl bg-slate-50/80 hover:bg-slate-50 focus:bg-white border border-slate-200/90 focus:border-sky-500 focus-visible:border-sky-500 focus-visible:ring-4 focus-visible:ring-sky-500/12 focus-visible:ring-offset-0 focus-visible:outline-none text-slate-900"
                      autoFocus
                      required
                    />
                  </div>
                </div>

                {error && (
                  <div className="flex items-center gap-2.5 text-xs text-rose-700 bg-rose-50/95 p-3.5 rounded-xl border border-rose-200/90 shadow-xs animate-in fade-in-50">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span className="font-semibold">{error}</span>
                  </div>
                )}

                <Button
                  type="submit"
                  disabled={verifying2fa || totpCode.trim().length !== 6}
                  className="w-full h-12 bg-gradient-to-r from-sky-600 via-indigo-600 to-sky-700 hover:from-sky-700 hover:to-indigo-700 text-white font-bold text-sm rounded-xl shadow-lg shadow-sky-600/20 transition-all duration-200 gap-2.5 active:scale-[0.99] disabled:opacity-50"
                >
                  {verifying2fa ? (
                    <div className="flex items-center gap-2">
                      <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Doğrulanıyor...</span>
                    </div>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4 text-emerald-300" />
                      <span>Kodu Doğrula ve Giriş Yap</span>
                      <ArrowRight className="w-4 h-4 text-white/70" />
                    </>
                  )}
                </Button>

                <button
                  type="button"
                  onClick={() => {
                    setLoginStep("credentials");
                    setPendingUser(null);
                    setTotpCode("");
                    setError(null);
                  }}
                  className="w-full py-2.5 rounded-xl text-slate-500 hover:text-slate-800 text-xs font-bold hover:bg-slate-50 transition-colors flex items-center justify-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Giriş Bilgilerine Geri Dön</span>
                </button>
              </form>
            )}

            {/* Kurumsal Alt Bilgi & Lokasyon Bantları */}
            <div className="pt-4 border-t border-slate-200/70 space-y-3">
              <div className="flex items-center justify-between text-[11px] text-slate-500 font-semibold">
                <span className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                  Yönetici & Personel Entegre Girişi
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-2 py-0.5 rounded-md">
                  <ShieldCheck className="w-3 h-3 text-emerald-600" />
                  Güvenli Oturum
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="py-1.5 px-2 rounded-lg bg-slate-50/90 border border-slate-200/60 text-[10px] font-bold text-slate-600">
                  Merkez Plaza
                </div>
                <div className="py-1.5 px-2 rounded-lg bg-slate-50/90 border border-slate-200/60 text-[10px] font-bold text-slate-600">
                  Yedpa Şube
                </div>
                <div className="py-1.5 px-2 rounded-lg bg-slate-50/90 border border-slate-200/60 text-[10px] font-bold text-slate-600">
                  Depo & Lojistik
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Powered by Onur Aydın */}
        <div className="text-center pt-1">
          <p className="text-xs text-slate-400 font-medium tracking-wide">
            Powered by <strong className="font-bold text-slate-700">Onur Aydın</strong>
          </p>
        </div>
      </div>
    </div>
  );
}
