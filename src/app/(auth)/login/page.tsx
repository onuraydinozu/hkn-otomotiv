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
  CheckCircle2,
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
    // Role göre çerez ata
    const targetRole = authResult.role === "admin" ? "admin" : "staff";
    document.cookie = `hkn_role=${targetRole}; path=/; max-age=86400; SameSite=Lax`;

    // İzinleri cookie'ye yaz (layout + middleware okuyacak)
    const permsEncoded = encodeURIComponent(JSON.stringify(authResult.permissions));
    document.cookie = `hkn_permissions=${permsEncoded}; path=/; max-age=86400; SameSite=Lax`;

    // Kullanıcı ID'sini kaydet (hareket loglarında kullanmak için)
    document.cookie = `hkn_user=${encodeURIComponent(authResult.fullName)}; path=/; max-age=86400; SameSite=Lax`;

    setTimeout(() => {
      // Yönetici -> Envanter, Tezgâh/Personel -> ilk erişilebilir sayfa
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

    // Dinamik kullanıcı doğrulaması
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

    // Eğer Yönetici ise ve 2FA (Microsoft Authenticator) açıksa 2. adıma geç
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

    // 2FA kapalı veya personel ise doğrudan oturum aç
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

    // Kod doğru, oturumu tamamla
    completeSession(pendingUser);
  };

  return (
    <div className="min-h-screen liquid-mesh flex items-center justify-center p-4 relative overflow-hidden">
      {/* Yumuşak Liquid Işık Efektleri */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[400px] bg-gradient-to-tr from-orange-500/15 via-amber-400/10 to-transparent blur-[100px] pointer-events-none rounded-full" />
      <div className="absolute bottom-1/4 right-1/4 w-[400px] h-[300px] bg-gradient-to-bl from-blue-500/10 via-indigo-500/5 to-transparent blur-[80px] pointer-events-none rounded-full" />

      <div className="w-full max-w-md relative z-10 space-y-7">
        {/* Logo ve Başlık */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-[22px] bg-gradient-to-br from-slate-900 to-slate-800 text-white shadow-xl shadow-slate-900/20 ring-4 ring-orange-500/10 transition-transform hover:scale-105 duration-200">
            <Wrench className="h-7 w-7 stroke-[2.2] text-orange-400" />
          </div>

          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
              HKN <span className="text-orange-600">OTOMOTİV</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Yedek Parça & Depo Yönetim Portalı
            </p>
          </div>

          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/90 border border-slate-200/80 text-[11px] font-semibold text-slate-600 shadow-xs backdrop-blur-md">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Yetkili Personel ve Yönetici Girişi</span>
          </div>
        </div>

        {/* Modern Rounded Giriş Kartı */}
        <div className="rounded-[32px] bg-white/85 backdrop-blur-2xl border border-white/80 p-7 sm:p-9 space-y-6 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.07),0_0_1px_1px_rgba(255,255,255,0.9)]">
          {loginStep === "credentials" ? (
            /* Adım 1: Kullanıcı Adı ve Parola Formu */
            <form onSubmit={handleLogin} className="space-y-4.5">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 pl-1">E-Posta Adresi / Kullanıcı Adı</label>
                <div className="relative flex items-center">
                  <User className="absolute left-4 w-4 h-4 text-slate-400 pointer-events-none" />
                  <Input
                    type="text"
                    placeholder="Kullanıcı adı veya e-posta (Örn: onur)"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-12 pl-11 pr-4 rounded-2xl bg-slate-50/80 hover:bg-slate-50 focus:bg-white border border-slate-200/90 focus:border-orange-500 focus:ring-4 focus:ring-orange-500/10 text-slate-900 text-sm font-semibold transition-all duration-200 shadow-xs placeholder:text-slate-400 placeholder:font-normal"
                    required
                    autoComplete="username"
                    autoFocus
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 pl-1">Parola</label>
                <div className="relative flex items-center">
                  <Lock className="absolute left-4 w-4 h-4 text-slate-400 pointer-events-none" />
                  <Input
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-12 pl-11 pr-12 rounded-2xl bg-slate-50/80 hover:bg-slate-50 focus:bg-white border border-slate-200/90 focus:border-orange-500 focus:ring-4 focus:ring-orange-500/10 text-slate-900 text-sm font-semibold transition-all duration-200 shadow-xs placeholder:text-slate-400 placeholder:font-normal font-mono"
                    required
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                    title={showPassword ? "Parolayı Gizle" : "Parolayı Göster"}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="flex items-center gap-2.5 text-xs text-rose-700 bg-rose-50/90 p-3.5 rounded-2xl border border-rose-200/80 shadow-xs animate-in fade-in-50">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span className="font-medium">{error}</span>
                </div>
              )}

              <Button
                type="submit"
                disabled={loading}
                className="w-full h-13 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 hover:from-slate-800 hover:to-slate-700 text-white font-bold text-sm rounded-2xl shadow-xl shadow-slate-900/20 hover:shadow-slate-900/30 transition-all duration-200 gap-2.5 mt-3 active:scale-[0.98]"
              >
                {loading ? (
                  <div className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Giriş Yapılıyor...</span>
                  </div>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <span>Sisteme Giriş Yap</span>
                    <ArrowRight className="w-4 h-4 text-slate-400" />
                  </>
                )}
              </Button>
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

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 pl-1 block text-center">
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
                    className="h-14 pl-11 pr-4 text-center font-mono font-black text-xl tracking-[0.3em] rounded-2xl bg-slate-50/80 hover:bg-slate-50 focus:bg-white border border-slate-200/90 focus:border-sky-500 focus:ring-4 focus:ring-sky-500/10 text-slate-900 shadow-xs"
                    autoFocus
                    required
                  />
                </div>
              </div>

              {error && (
                <div className="flex items-center gap-2.5 text-xs text-rose-700 bg-rose-50/90 p-3.5 rounded-2xl border border-rose-200/80 shadow-xs animate-in fade-in-50">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span className="font-medium">{error}</span>
                </div>
              )}

              <Button
                type="submit"
                disabled={verifying2fa || totpCode.trim().length !== 6}
                className="w-full h-13 bg-gradient-to-r from-sky-600 via-indigo-600 to-sky-700 hover:from-sky-700 hover:to-indigo-700 text-white font-bold text-sm rounded-2xl shadow-xl shadow-sky-600/20 hover:shadow-sky-600/30 transition-all duration-200 gap-2.5 mt-2 active:scale-[0.98] disabled:opacity-50"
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

          {/* Alt Bilgi */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 font-medium">
            <span>Yönetici & Personel Entegre Girişi</span>
            <span className="font-mono text-slate-500">Güvenli Oturum</span>
          </div>
        </div>

        {/* Powered by Onur Aydın */}
        <div className="text-center">
          <p className="text-xs text-slate-400 font-medium tracking-wide">
            Powered by <strong className="font-bold text-slate-700">Onur Aydın</strong>
          </p>
        </div>
      </div>
    </div>
  );
}
