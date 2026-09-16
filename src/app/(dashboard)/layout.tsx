"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Wrench,
  QrCode,
  Package,
  LogOut,
  Radio,
  ShieldCheck,
  Menu,
  X,
  ChevronRight,
  EyeOff,
  Building2,
  FileSpreadsheet,
  Flame,
  Store,
  Users
} from "lucide-react";
import { BarcodeListener } from "@/components/barcode/barcode-listener";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [lastScannedGlobal, setLastScannedGlobal] = useState<string | null>(null);

  const handleGlobalScan = (barcode: string) => {
    setLastScannedGlobal(barcode);
    try {
      const audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      osc.frequency.setValueAtTime(1400, audioCtx.currentTime);
      osc.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.1);
    } catch {}
  };

  const handleLogout = () => {
    document.cookie = "hkn_role=; path=/; max-age=0";
    window.location.href = "/login";
  };

  const navItems = [
    {
      title: "Hızlı Satış & Stok Sorgu",
      href: "/staff/counter",
      icon: Store,
    },
    {
      title: "Yedpa Şubesi (Hakan Oto)",
      href: "/staff/yedpa",
      icon: Store,
    },
    {
      title: "Barkodlu Stok Girişi",
      href: "/staff/scanner",
      icon: QrCode,
    },
    {
      title: "Kritik Stoklar (Sipariş)",
      href: "/admin/red-list",
      icon: Flame,
    },
    {
      title: "Stok Listesi & Envanter",
      href: "/admin/inventory",
      icon: Package,
    },
    {
      title: "Depo Stok Sayımı",
      href: "/staff/audit",
      icon: EyeOff,
    },
    {
      title: "Sayım Farkları",
      href: "/admin/audit",
      icon: FileSpreadsheet,
    },
    {
      title: "Cari Hesaplar",
      href: "/admin/accounts",
      icon: Building2,
    },
    {
      title: "Personel ve Yetkiler",
      href: "/admin/users",
      icon: Users,
    },
  ];

  return (
    <div className="flex min-h-screen liquid-mesh text-slate-900 relative">
      {/* El Terminali Dinleyicisi */}
      <BarcodeListener onScan={handleGlobalScan} />

      {/* Sol Sidebar (Desktop Liquid Glass) */}
      <aside className="hidden lg:flex flex-col w-64 liquid-glass border-r border-slate-200/70 z-20">
        {/* Sidebar Header */}
        <div className="flex h-16 items-center gap-3 px-6 border-b border-slate-200/50">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-md shadow-slate-900/10">
            <Wrench className="h-4 w-4 stroke-[2.2]" />
          </div>
          <div>
            <div className="text-sm font-extrabold tracking-tight text-slate-900">
              HKN <span className="text-orange-600">PORTAL</span>
            </div>
            <div className="text-[10px] text-slate-500 font-medium">
              Yedek Parça & Depo
            </div>
          </div>
        </div>

        {/* Navigasyon Linkleri */}
        <div className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <div className="px-3 pb-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Operasyonel Modüller
          </div>
          {navItems.map((item) => {
            const isActive = pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 ${
                  isActive
                    ? "bg-slate-900 text-white shadow-md shadow-slate-900/15"
                    : "text-slate-600 hover:text-slate-900 hover:bg-white/80"
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? "text-orange-400" : "text-slate-500"}`} />
                <span>{item.title}</span>
              </Link>
            );
          })}
        </div>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-slate-200/50 space-y-3">
          {/* El Terminali Durumu */}
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-white/70 border border-slate-200/70 text-xs shadow-sm">
            <div className="flex items-center gap-2 text-emerald-700 font-medium">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              <span className="text-[11px]">HID Terminal: Hazır</span>
            </div>
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center justify-center gap-2 w-full py-2.5 px-3 rounded-xl text-xs font-medium text-slate-600 hover:text-rose-600 hover:bg-rose-50/80 border border-slate-200/80 bg-white/60 transition-colors shadow-sm"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Oturumu Kapat</span>
          </button>
        </div>
      </aside>

      {/* Sağ Ana Gövde */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Üst Bar */}
        <header className="h-16 liquid-glass border-b border-slate-200/60 sticky top-0 z-30 flex items-center justify-between px-3 sm:px-8 gap-2">
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-1.5 sm:p-2 rounded-xl hover:bg-white/80 text-slate-700 shrink-0"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-xs font-semibold text-slate-700 truncate">
              <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600 shrink-0" />
              <span className="truncate hidden sm:inline">Merkez Depo (D1) • Oturum Doğrulandı</span>
              <span className="truncate sm:hidden">Depo D1</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {lastScannedGlobal && (
              <div className="flex items-center gap-1 sm:gap-2 px-2 sm:px-3 py-1 rounded-xl bg-orange-50/90 border border-orange-200/80 text-orange-800 text-[10px] sm:text-xs font-mono shadow-sm max-w-[120px] sm:max-w-none truncate">
                <span className="hidden sm:inline">Son Okuma:</span>
                <strong className="text-slate-900 truncate">{lastScannedGlobal}</strong>
              </div>
            )}
            <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold text-xs font-mono shadow-sm shrink-0">
              HK
            </div>
          </div>
        </header>

        {/* Mobil Menü */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-b border-slate-200 liquid-glass p-4 space-y-2">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-between p-3 rounded-xl text-sm font-semibold text-slate-700 hover:bg-white"
              >
                <div className="flex items-center gap-3">
                  <item.icon className="w-4 h-4 text-orange-600" />
                  <span>{item.title}</span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </Link>
            ))}
            <button
              onClick={handleLogout}
              className="flex items-center gap-3 w-full p-3 rounded-xl text-sm font-medium text-rose-600 hover:bg-rose-50"
            >
              <LogOut className="w-4 h-4" />
              <span>Oturumu Kapat</span>
            </button>
          </div>
        )}

        {/* İçerik */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
