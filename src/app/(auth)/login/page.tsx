"use client";

import React, { useState } from "react";
import {
  Wrench,
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authenticateUser } from "@/lib/app-state";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <div className="min-h-screen liquid-mesh flex items-center justify-center p-4 relative overflow-hidden">
      {/* Yumuşak Liquid Işık Çemberi */}
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[550px] h-[350px] bg-gradient-to-tr from-orange-400/15 via-blue-400/10 to-transparent blur-[90px] pointer-events-none rounded-full" />

      <div className="w-full max-w-md relative z-10 space-y-6">
        {/* Logo ve Başlık */}
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-lg shadow-slate-900/15">
            <Wrench className="h-6 w-6 stroke-[2.2]" />
          </div>

          <div>
            <h1 className="text-2xl font-black tracking-tight text-slate-900">
              HKN <span className="text-orange-600">OTOMOTİV</span>
            </h1>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              Yedek Parça & Depo Yönetim Portalı
            </p>
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/80 border border-slate-200/80 text-[11px] font-semibold text-slate-600 shadow-sm backdrop-blur-md">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Yetkili Personel ve Yönetici Girişi</span>
          </div>
        </div>

        {/* Liquid Glass Giriş Kartı */}
        <div className="rounded-3xl liquid-glass-card p-6 sm:p-8 space-y-6">
          {/* Form */}
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">E-Posta Adresi / Kullanıcı Adı</label>
              <Input
                type="text"
                placeholder="Kullanıcı adı veya e-posta (Örn: onur)"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11 liquid-glass-input text-slate-900 text-sm rounded-xl font-mono"
                required
                autoComplete="username"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">Parola</label>
              </div>
              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 liquid-glass-input text-slate-900 text-sm pr-10 rounded-xl font-mono"
                  required
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-3 text-slate-400 hover:text-slate-700 transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 p-3 rounded-xl border border-rose-200">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <Button
              type="submit"
              disabled={loading}
              className="w-full h-12 bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm rounded-xl shadow-md shadow-slate-900/15 transition-all duration-200 gap-2 mt-2 active:scale-[0.98]"
            >
              {loading ? (
                <span>Giriş Yapılıyor...</span>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Sisteme Giriş Yap</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </Button>
          </form>

          {/* Alt Bilgi */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-medium">
            <span>Yönetici & Personel Entegre Girişi</span>
            <span className="font-mono">Güvenli Oturum</span>
          </div>
        </div>
      </div>
    </div>
  );
}
