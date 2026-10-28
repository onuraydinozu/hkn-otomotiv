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
    <div
      className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden select-none"
      style={{
        backgroundColor: "#0b1120",
        backgroundImage: `
          radial-gradient(ellipse 80% 50% at 50% -10%, rgba(249, 115, 22, 0.24), rgba(15, 23, 42, 0.5) 60%, transparent 100%),
          radial-gradient(circle at 15% 85%, rgba(245, 158, 11, 0.10), transparent 45%),
          radial-gradient(circle at 85% 85%, rgba(56, 189, 248, 0.10), transparent 50%),
          linear-gradient(180deg, #0b1120 0%, #0f172a 55%, #090d16 100%)
        `,
      }}
    >
      {/* Mimari Showroom Izgara & Perspektif Çizgileri */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255, 255, 255, 0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(255, 255, 255, 0.035) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
          maskImage: "radial-gradient(ellipse 75% 70% at 50% 45%, #000 35%, transparent 100%)",
          WebkitMaskImage: "radial-gradient(ellipse 75% 70% at 50% 45%, #000 35%, transparent 100%)",
        }}
      />

      {/* Üst Showroom Tavan Işık Hattı */}
      <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-orange-500/50 to-transparent pointer-events-none" />

      <div className="w-full max-w-[430px] relative z-10 space-y-6">
        {/* Kurumsal Logo & Başlık Alanı */}
        <div className="flex flex-col items-center text-center space-y-3.5">
          <div className="relative">
            <div className="absolute -inset-2 rounded-[26px] bg-gradient-to-tr from-orange-500/35 via-amber-500/15 to-transparent blur-lg opacity-90" />
            <div className="relative flex h-16 w-16 items-center justify-center rounded-[22px] bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950 text-white shadow-[0_16px_35px_-8px_rgba(0,0,0,0.7)] border border-white/15 ring-1 ring-orange-500/30">
              <Wrench className="h-7 w-7 stroke-[2.2] text-orange-400 drop-shadow" />
            </div>
          </div>

          <div className="space-y-1">
            <h1 className="text-2xl sm:text-[30px] font-black tracking-tight text-white leading-none">
              HKN <span className="bg-gradient-to-r from-orange-400 to-amber-400 bg-clip-text text-transparent">OTOMOTİV</span>
            </h1>
            <p className="text-xs sm:text-[13px] text-slate-400 font-medium tracking-tight">
              Yedek Parça & Depo Yönetim Portalı
            </p>
          </div>

          {/* Yetki Durum Rozeti */}
          <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-white/[0.06] border border-white/10 text-[11px] font-semibold text-slate-200 shadow-sm backdrop-blur-md">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
            </span>
            <span>Yetkili Personel ve Yönetici Girişi</span>
          </div>
        </div>

        {/* Metalik Çerçeveli Kurumsal Giriş Kartı */}
        <div className="p-1.5 rounded-[30px] bg-gradient-to-b from-white/15 via-white/5 to-white/[0.02] shadow-[0_30px_70px_-15px_rgba(0,0,0,0.75)] backdrop-blur-xl">
          <div className="relative rounded-[24px] bg-white border border-slate-200/90 overflow-hidden">
            {/* Üst Vurgu Çizgisi */}
            <div className="h-1 w-full bg-gradient-to-r from-slate-900 via-orange-500 to-slate-900" />

            <div className="p-7 sm:p-8 space-y-5">
              {loginStep === "credentials" ? (
                /* Adım 1: Kullanıcı Adı ve Parola Formu */
                <form onSubmit={handleLogin} className="space-y-5">
                  <div className="space-y-2">
                    <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700 block pl-0.5">
                      E-Posta Adresi / Kullanıcı Adı
                    </label>
                    <div className="relative flex items-center group">
                      <div className="absolute left-3.5 flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-500 group-focus-within:bg-orange-50 group-focus-within:text-orange-600 transition-colors pointer-events-none">
                        <User className="w-4 h-4" />
                      </div>
                      <Input
                        type="text"
                        placeholder="Kullanıcı adı veya e-posta (Örn: onur)"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="h-12 pr-4 rounded-xl bg-slate-50 hover:bg-slate-100/70 focus:bg-white border border-slate-200 focus:border-orange-500 focus-visible:border-orange-500 focus-visible:ring-2 focus-visible:ring-orange-500/20 focus-visible:ring-offset-0 focus-visible:outline-none text-slate-900 text-sm font-semibold transition-all duration-200 placeholder:text-slate-400 placeholder:font-normal"
                        style={{ paddingLeft: "3.1rem", outline: "none" }}
                        required
                        autoComplete="username"
                        autoFocus
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700 block pl-0.5">
                      Parola
                    </label>
                    <div className="relative flex items-center group">
                      <div className="absolute left-3.5 flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-500 group-focus-within:bg-orange-50 group-focus-within:text-orange-600 transition-colors pointer-events-none">
                        <Lock className="w-4 h-4" />
                      </div>
                      <Input
                        type={showPassword ? "text" : "password"}
                        placeholder="••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="h-12 pr-12 rounded-xl bg-slate-50 hover:bg-slate-100/70 focus:bg-white border border-slate-200 focus:border-orange-500 focus-visible:border-orange-500 focus-visible:ring-2 focus-visible:ring-orange-500/20 focus-visible:ring-offset-0 focus-visible:outline-none text-slate-900 text-sm font-semibold transition-all duration-200 placeholder:text-slate-400 placeholder:font-normal font-mono"
                        style={{ paddingLeft: "3.1rem", outline: "none" }}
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
                    <div className="flex items-center gap-2.5 text-xs text-rose-700 bg-rose-50 p-3.5 rounded-xl border border-rose-200 animate-in fade-in-50">
                      <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-600" />
                      <span className="font-semibold leading-relaxed">{error}</span>
                    </div>
                  )}

                  <div className="pt-1">
                    <Button
                      type="submit"
                      disabled={loading}
                      className="w-full h-12 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-950 hover:from-orange-600 hover:via-orange-600 hover:to-amber-600 text-white font-bold text-sm rounded-xl shadow-[0_10px_25px_-5px_rgba(15,23,42,0.35)] transition-all duration-200 gap-2.5 active:scale-[0.99]"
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
                          <ArrowRight className="w-4 h-4 text-white/80" />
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
                        className="h-14 pl-11 pr-4 text-center font-mono font-black text-xl tracking-[0.3em] rounded-xl bg-slate-50 hover:bg-slate-100/70 focus:bg-white border border-slate-200 focus:border-sky-500 focus-visible:border-sky-500 focus-visible:ring-2 focus-visible:ring-sky-500/20 focus-visible:ring-offset-0 focus-visible:outline-none text-slate-900"
                        style={{ outline: "none" }}
                        autoFocus
                        required
                      />
                    </div>
                  </div>

                  {error && (
                    <div className="flex items-center gap-2.5 text-xs text-rose-700 bg-rose-50 p-3.5 rounded-xl border border-rose-200 animate-in fade-in-50">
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

              {/* Sadeleştirilmiş Alt Güvenlik Bilgisi */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-semibold">
                <span className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Yönetici & Personel Entegre Girişi
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-2 py-0.5 rounded-md">
                  <ShieldCheck className="w-3 h-3 text-emerald-600" />
                  SSL Güvenli
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Powered by Onur Aydın */}
        <div className="text-center pt-1">
          <p className="text-xs text-slate-400 font-medium tracking-wide">
            Powered by <strong className="font-bold text-white">Onur Aydın</strong>
          </p>
        </div>
      </div>
    </div>
  );
}
