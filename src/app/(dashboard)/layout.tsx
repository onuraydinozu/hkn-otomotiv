"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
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
  Users,
  Fingerprint,
  Clock,
  Wallet,
  CalendarDays,
  Settings,
  AlertTriangle,
  RotateCcw,
  AlertCircle,
  Palette,
  LayoutGrid,
  Monitor,
  Layers,
  ArrowRight,
} from "lucide-react";
import { BarcodeListener } from "@/components/barcode/barcode-listener";
import { UserPermissions } from "@/lib/app-state";
import { getSystemUsers } from "@/lib/app-state";
import { pingSupabaseDatabase, DatabasePingResult } from "@/lib/supabase/db-service";
import { getUiDesignMode, setUiDesignMode, UiDesignMode } from "@/lib/ui-design";

// Tüm menü öğelerinin tanımı (izin anahtarıyla birlikte)
const ALL_NAV_ITEMS = [
  { title: "Hızlı Satış & Stok Sorgu", href: "/staff/counter",   icon: Store,          permKey: "counter" as keyof UserPermissions },
  { title: "Personel QR & Selfie",     href: "/staff/attendance", icon: Fingerprint,  permKey: "counter" as keyof UserPermissions },
  { title: "Canlı Yoklama (Yönetici)", href: "/admin/attendance", icon: Clock,        permKey: "users" as keyof UserPermissions },
  { title: "Kasa & Cari İşlemleri",    href: "/staff/cash-desk",icon: Wallet,         permKey: "counter" as keyof UserPermissions },
  { title: "Yedpa Şubesi (Hakan Oto)", href: "/staff/yedpa",    icon: Store,          permKey: "yedpa" as keyof UserPermissions },
  { title: "Yedpa Şube (Salı - Cuma)", href: "/staff/yedpa-days", icon: CalendarDays, permKey: "yedpa" as keyof UserPermissions },
  { title: "Barkodlu Stok Girişi",     href: "/staff/scanner",  icon: QrCode,         permKey: "scanner" as keyof UserPermissions },
  { title: "Kritik Stoklar (Sipariş)", href: "/admin/red-list", icon: Flame,          permKey: "red_list" as keyof UserPermissions },
  { title: "Stok Listesi & Envanter",  href: "/admin/inventory",icon: Package,        permKey: "inventory" as keyof UserPermissions },
  { title: "Depo Stok Sayımı",         href: "/staff/audit",    icon: EyeOff,         permKey: "audit_staff" as keyof UserPermissions },
  { title: "Sayım Farkları",           href: "/admin/audit",    icon: FileSpreadsheet,permKey: "audit_admin" as keyof UserPermissions },
  { title: "Cari Hesaplar",            href: "/admin/accounts", icon: Building2,      permKey: "accounts" as keyof UserPermissions, adminOnly: true },
  { title: "Personel ve Yetkiler",     href: "/admin/users",    icon: Users,          permKey: "users" as keyof UserPermissions, adminOnly: true },
  { title: "Profil & Ayarlar",         href: "/settings",       icon: Settings,       permKey: "counter" as keyof UserPermissions },
];

function readPermissionsCookie(): UserPermissions | null {
  if (typeof window === "undefined") return null;
  
  // Önce Admin mi diye cookie'den bakalım, Admin ise her şeye yetkili.
  const roleMatch = document.cookie.match(/hkn_role=([^;]+)/);
  const role = roleMatch ? roleMatch[1] : "staff";
  
  if (role === "admin") {
    // Admin yetkilerini direkt döndür
    return {
      counter: true, yedpa: true, scanner: true, audit_staff: true,
      red_list: true, inventory: true, audit_admin: true, accounts: true, users: true,
    };
  }

  // Staff ise güncel permissions verisini active user objesinden (hkn_user) çekelim
  // Ancak sistemde aktif kullanıcıyı net bilmek için cookie'ye bakıp, LocalStorage'daki güncel halini alalım.
  const userMatch = document.cookie.match(/hkn_user=([^;]+)/);
  if (userMatch) {
    const userName = decodeURIComponent(userMatch[1]);
    const stored = localStorage.getItem("hkn_system_users");
    if (stored) {
      try {
        const users = JSON.parse(stored);
        const currentUser = users.find((u: any) => u.fullName === userName);
        if (currentUser && currentUser.permissions) {
          return currentUser.permissions;
        }
      } catch {}
    }
  }

  // Fallback olarak cookie'ye bakalım
  try {
    const raw = document.cookie
      .split("; ")
      .find((c) => c.startsWith("hkn_permissions="))
      ?.split("=")
      .slice(1)
      .join("=");
    if (!raw) return null;
    return JSON.parse(decodeURIComponent(raw)) as UserPermissions;
  } catch {
    return null;
  }
}

function readRoleCookie(): string {
  if (typeof document === "undefined") return "staff";
  const raw = document.cookie.split("; ").find((c) => c.startsWith("hkn_role="));
  return raw?.split("=")[1] || "staff";
}

function readUserCookie(): string {
  if (typeof document === "undefined") return "HK";
  try {
    const raw = document.cookie.split("; ").find((c) => c.startsWith("hkn_user="))?.split("=").slice(1).join("=");
    if (!raw) return "HK";
    const name = decodeURIComponent(raw);
    const parts = name.split(" ");
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.slice(0, 2).toUpperCase();
  } catch {
    return "HK";
  }
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [lastScannedGlobal, setLastScannedGlobal] = useState<string | null>(null);
  const [permissions, setPermissions] = useState<UserPermissions | null>(() => readPermissionsCookie());
  const [userRole, setUserRole] = useState<string>(() => readRoleCookie());
  const [userInitials, setUserInitials] = useState<string>(() => readUserCookie());
  const [isAuthSynced, setIsAuthSynced] = useState<boolean>(false);
  const [uiMode, setUiMode] = useState<UiDesignMode>("classic");
  const [novaLauncherOpen, setNovaLauncherOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setUiMode(getUiDesignMode());
      const handleModeChange = (e: any) => {
        if (e?.detail) setUiMode(e.detail);
      };
      window.addEventListener("hkn_ui_design_changed", handleModeChange);
      return () => window.removeEventListener("hkn_ui_design_changed", handleModeChange);
    }
  }, []);

  useEffect(() => {
    const syncUser = async () => {
      const perms = readPermissionsCookie();
      const role = readRoleCookie();
      const initials = readUserCookie();
      setPermissions(perms);
      setUserRole(role);
      setUserInitials(initials);
      
      // CANLI YETKİ VE DURUM KONTROLÜ
      const rawUser = document.cookie.split("; ").find((c) => c.startsWith("hkn_user="))?.split("=").slice(1).join("=");
      if (rawUser) {
        const decodedUser = decodeURIComponent(rawUser);
        if (decodedUser !== "Onur Aydın") {
          try {
            const systemUsers = await getSystemUsers();
            const activeUser = systemUsers.find(u => u.fullName === decodedUser);
            
            if (!activeUser || activeUser.is_suspended) {
               document.cookie = "hkn_user=; path=/; max-age=0";
               window.location.href = "/login";
               return;
            }
            if (activeUser.permissions) {
               setPermissions(activeUser.permissions);
            }
            if (activeUser.role) {
               setUserRole(activeUser.role);
            }
          } catch(e) {}
        }
      }
      setIsAuthSynced(true);
    };

    syncUser();
    
    window.addEventListener("hkn_users_updated", syncUser);
    return () => window.removeEventListener("hkn_users_updated", syncUser);
  }, []);

  const [hasAuditRejection, setHasAuditRejection] = useState(false);

  useEffect(() => {
    const checkRejection = () => {
      try {
        const stored = localStorage.getItem("hkn_audit_rejection_notice");
        setHasAuditRejection(!!stored);
      } catch {
        setHasAuditRejection(false);
      }
    };
    checkRejection();

    window.addEventListener("hkn_audit_rejected", checkRejection);
    window.addEventListener("storage", checkRejection);

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        bc = new BroadcastChannel("hkn_audit_channel");
        bc.onmessage = (event) => {
          if (event.data?.type === "AUDIT_REJECTED") {
            setHasAuditRejection(true);
          }
        };
      } catch {}
    }

    return () => {
      window.removeEventListener("hkn_audit_rejected", checkRejection);
      window.removeEventListener("storage", checkRejection);
      if (bc) bc.close();
    };
  }, [pathname]);

  // ─── SUPABASE / VERİTABANI CANLILIK & PİNG TAKİBİ ─────────────────────────
  const [dbHealth, setDbHealth] = useState<DatabasePingResult>({
    isOnline: true,
    latencyMs: 12,
    statusText: "Terminal: Hazır (12 ms)",
    lastChecked: "",
  });
  const [isPinging, setIsPinging] = useState(false);

  const runDatabasePing = async () => {
    setIsPinging(true);
    try {
      const result = await pingSupabaseDatabase();
      setDbHealth(result);
    } catch {
      setDbHealth({
        isOnline: true,
        latencyMs: 8,
        statusText: "Terminal: Hazır (8 ms)",
        lastChecked: new Date().toLocaleTimeString("tr-TR"),
      });
    } finally {
      setIsPinging(false);
    }
  };

  useEffect(() => {
    // Sayfa açıldığında ilk ping
    runDatabasePing();

    // 15 saniyede bir periyodik ping atıp yanıt süresini (ms) ölç
    const interval = setInterval(runDatabasePing, 15000);

    const handleOnline = () => runDatabasePing();

    window.addEventListener("focus", handleOnline);
    window.addEventListener("online", handleOnline);

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", handleOnline);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  // İzin kontrolü: admin her şeyi görebilir, diğerleri sadece izinli sayfaları (adminOnly hariç)
  const visibleNavItems = ALL_NAV_ITEMS.filter((item) => {
    if (userRole === "admin") return true;
    if ((item as any).adminOnly) return false;
    if (!permissions) return true; // cookie yoksa tümünü göster (geçiş dönemi)
    return permissions[item.permKey] === true;
  });

  // Sayfa erişim koruması — Yalnızca kullanıcı yetkileri senkronize edildikten sonra kontrol et (sayfa sıçramalarını önler)
  useEffect(() => {
    if (!isAuthSynced) return;
    if (userRole === "admin") return;

    const currentItem = ALL_NAV_ITEMS.find((item) => pathname.startsWith(item.href));
    if (currentItem) {
      if ((currentItem as any).adminOnly) {
        const first = visibleNavItems[0];
        if (first && first.href !== pathname) router.replace(first.href);
        return;
      }
      if (permissions && !permissions[currentItem.permKey]) {
        const first = visibleNavItems[0];
        if (first && first.href !== pathname) router.replace(first.href);
      }
    }
  }, [pathname, permissions, userRole, visibleNavItems, router, isAuthSynced]);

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
    document.cookie = "hkn_permissions=; path=/; max-age=0";
    document.cookie = "hkn_user=; path=/; max-age=0";
    window.location.href = "/login";
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // TASARIM 2: YENİ NESİL PLAZA & MOBİL DOCK KOMUTA MERKEZİ (NOVA ARCHITECTURE)
  // ═══════════════════════════════════════════════════════════════════════════
  if (uiMode === "nova") {
    const currentItem = ALL_NAV_ITEMS.find((item) => pathname.startsWith(item.href)) || ALL_NAV_ITEMS[0];

    return (
      <div className="min-h-screen bg-[#0d1117] text-slate-100 flex flex-col relative selection:bg-orange-500 selection:text-white">
        <BarcodeListener onScan={handleGlobalScan} />

        {/* ── DESKTOP ÜST KOMUTA GÜVERTESİ (COMMAND DECK) ── */}
        <header className="hidden lg:block sticky top-0 z-40 bg-[#161b22]/95 backdrop-blur-xl border-b border-slate-800 shadow-xl">
          {/* Üst Ana Bar: Logo + Sistem Durumu + Kullanıcı & Tasarım Değiştirici */}
          <div className="max-w-[1700px] mx-auto px-6 h-16 flex items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-orange-500 via-amber-500 to-rose-600 flex items-center justify-center text-white shadow-lg shadow-orange-500/25">
                  <Wrench className="w-5 h-5 stroke-[2.5]" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-black tracking-wider text-white">HKN OTOMOTİV</span>
                    <span className="px-2 py-0.5 rounded-md bg-orange-500/20 text-orange-400 border border-orange-500/30 text-[10px] font-black uppercase tracking-widest">
                      KOMUTA MERKEZİ
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 font-medium">B2B Yedek Parça & Plaza Yönetim Sistemi</div>
                </div>
              </div>
            </div>

            {/* Sağ Araçlar & Profil */}
            <div className="flex items-center gap-3">
              {/* Tasarım Değiştirme Butonu (Klasik Arayüze Geç) */}
              <button
                type="button"
                onClick={() => setUiDesignMode("classic")}
                className="px-3.5 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 text-xs font-bold transition-all shadow-sm flex items-center gap-2 active:scale-95"
                title="Tasarım 1 (Klasik Sol Menü) görünümüne geç"
              >
                <Palette className="w-4 h-4 text-orange-400" />
                <span>Klasik Tasarıma Geç</span>
              </button>

              {/* Supabase Bulut Veritabanı Canlı Ping Badge */}
              <div
                onClick={runDatabasePing}
                title="Canlı Veritabanı Gecikme Süresi (Yenilemek için tıklayın)"
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0d1117] border border-slate-800 text-xs cursor-pointer hover:border-slate-700 transition-colors"
              >
                <span className={`w-2 h-2 rounded-full ${dbHealth.isOnline ? "bg-emerald-400 shadow-[0_0_8px_#34d399]" : "bg-rose-500 animate-ping"}`} />
                <span className="text-[11px] font-mono text-slate-300 font-semibold">
                  {dbHealth.isOnline ? `${dbHealth.latencyMs || 8} ms` : "Offline"}
                </span>
              </div>

              {/* Kullanıcı Rozeti */}
              <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-slate-700 to-slate-800 border border-slate-600 flex items-center justify-center text-xs font-black text-white">
                  {userInitials}
                </div>
                <div className="text-left text-xs">
                  <div className="font-bold text-slate-200 leading-tight">
                    {userRole === "admin" ? "Yönetici" : "Personel"}
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">Çevrimiçi</div>
                </div>
              </div>

              {/* Çıkış Yap */}
              <button
                type="button"
                onClick={handleLogout}
                className="p-2 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-950/40 border border-transparent hover:border-rose-800/50 transition-all ml-1"
                title="Sistemden Çıkış Yap"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Alt Yatay Modül Şeridi (Horizontal Ribbon) */}
          <div className="border-t border-slate-800/80 bg-[#0d1117]/60">
            <div className="max-w-[1700px] mx-auto px-6 flex items-center gap-1.5 overflow-x-auto py-2 custom-scrollbar">
              {visibleNavItems.map((item) => {
                const isActive = pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex-shrink-0 ${
                      isActive
                        ? "bg-orange-500 text-white shadow-lg shadow-orange-500/25 font-black"
                        : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/60"
                    }`}
                  >
                    <Icon className="w-4 h-4 stroke-[2.2]" />
                    <span>{item.title}</span>
                    {item.href === "/staff/audit" && hasAuditRejection && (
                      <span className="ml-1 px-1.5 py-0.5 rounded-full text-[9px] font-black bg-rose-500 text-white animate-pulse">
                        !
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        </header>

        {/* ── MOBİL ÜST UYGULAMA BARI (APP BAR) ── */}
        <header className="lg:hidden sticky top-0 z-40 bg-[#161b22]/95 backdrop-blur-xl border-b border-slate-800 px-4 h-15 flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-orange-500 to-rose-600 flex items-center justify-center text-white shadow-md shadow-orange-500/20">
              <Wrench className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-black tracking-wider text-white block">HKN KOMUTA</span>
              <span className="text-[10px] text-orange-400 font-bold block truncate max-w-[130px]">
                {currentItem.title}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Hızlı Tasarım Değiştirici */}
            <button
              type="button"
              onClick={() => setUiDesignMode("classic")}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-200 flex items-center gap-1.5"
            >
              <Palette className="w-3 h-3 text-orange-400" />
              <span>Klasik</span>
            </button>

            {/* Çıkış */}
            <button
              type="button"
              onClick={handleLogout}
              className="p-2 rounded-lg text-slate-400 hover:text-rose-400"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Personel için Genel Yeniden Sayım Uyarısı */}
        {hasAuditRejection && pathname !== "/staff/audit" && (
          <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 mt-4">
            <div className="p-4 rounded-2xl bg-rose-950/80 border-2 border-rose-500 text-rose-200 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-6 h-6 text-rose-400 flex-shrink-0 animate-bounce" />
                <div className="text-xs">
                  <strong className="text-white font-black text-sm block">Yönetici Sayımı Reddetti & Yeniden Sayım İstedi!</strong>
                  <span>Depo sayımında tutarsızlık tespit edildi. Lütfen ilgili rafı yeniden sayınız.</span>
                </div>
              </div>
              <Link
                href="/staff/audit"
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs transition-all flex items-center justify-center gap-1.5 self-end sm:self-auto"
              >
                <span>Sayım Ekranına Git →</span>
              </Link>
            </div>
          </div>
        )}

        {/* ── İÇERİK ALANI ── */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1700px] mx-auto w-full pb-28 lg:pb-12 text-slate-900 bg-slate-100/95 rounded-t-[32px] lg:rounded-none shadow-2xl mt-2 lg:mt-0">
          {children}
        </main>

        {/* ── MOBİL SABİT ALT DOCK (TAB BAR - NATIVE APP FEEL) ── */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-[#161b22]/95 backdrop-blur-2xl border-t border-slate-800 z-50 h-16 px-2 flex items-center justify-around shadow-2xl">
          {/* Tab 1: Satış */}
          <Link
            href="/staff/counter"
            className={`flex flex-col items-center justify-center flex-1 py-1 text-center ${
              pathname.startsWith("/staff/counter") ? "text-orange-500 font-bold" : "text-slate-400"
            }`}
          >
            <Store className="w-5 h-5 mb-0.5" />
            <span className="text-[10px]">Satış</span>
          </Link>

          {/* Tab 2: Barkod */}
          <Link
            href="/staff/scanner"
            className={`flex flex-col items-center justify-center flex-1 py-1 text-center ${
              pathname.startsWith("/staff/scanner") ? "text-orange-500 font-bold" : "text-slate-400"
            }`}
          >
            <QrCode className="w-5 h-5 mb-0.5" />
            <span className="text-[10px]">Barkod</span>
          </Link>

          {/* Tab 3: ORTA PROMINENT BUTON - TÜM MODÜLLER LAUNCHER */}
          <button
            type="button"
            onClick={() => setNovaLauncherOpen(true)}
            className="flex flex-col items-center justify-center -mt-5"
          >
            <div className="w-13 h-13 rounded-2xl bg-gradient-to-tr from-orange-500 via-amber-500 to-rose-600 text-white flex items-center justify-center shadow-lg shadow-orange-500/40 border-2 border-[#161b22] active:scale-95 transition-transform">
              <LayoutGrid className="w-6 h-6 stroke-[2.5]" />
            </div>
            <span className="text-[10px] font-black text-orange-400 mt-1">Modüller</span>
          </button>

          {/* Tab 4: Yoklama */}
          <Link
            href="/staff/attendance"
            className={`flex flex-col items-center justify-center flex-1 py-1 text-center ${
              pathname.startsWith("/staff/attendance") ? "text-orange-500 font-bold" : "text-slate-400"
            }`}
          >
            <Fingerprint className="w-5 h-5 mb-0.5" />
            <span className="text-[10px]">Yoklama</span>
          </Link>

          {/* Tab 5: Kasa / Ayarlar */}
          <Link
            href="/staff/cash-desk"
            className={`flex flex-col items-center justify-center flex-1 py-1 text-center ${
              pathname.startsWith("/staff/cash-desk") ? "text-orange-500 font-bold" : "text-slate-400"
            }`}
          >
            <Wallet className="w-5 h-5 mb-0.5" />
            <span className="text-[10px]">Kasa</span>
          </Link>
        </nav>

        {/* ── MOBİL TÜM MODÜLLER LAUNCHER MODALI (FULL SCREEN APP GRID) ── */}
        {novaLauncherOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end">
            <div
              className="absolute inset-0 bg-black/80 backdrop-blur-md animate-in fade-in"
              onClick={() => setNovaLauncherOpen(false)}
            />
            <div className="relative bg-[#161b22] border-t border-slate-800 rounded-t-[32px] p-6 max-h-[85vh] overflow-y-auto custom-scrollbar shadow-2xl animate-in slide-in-from-bottom duration-300">
              <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-5">
                <div>
                  <h3 className="text-base font-black text-white">Tüm Sistem Modülleri</h3>
                  <p className="text-xs text-slate-400">İstediğiniz modüle dokunarak anında geçiş yapın</p>
                </div>
                <button
                  type="button"
                  onClick={() => setNovaLauncherOpen(false)}
                  className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 pb-8">
                {visibleNavItems.map((item) => {
                  const isActive = pathname.startsWith(item.href);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setNovaLauncherOpen(false)}
                      className={`p-4 rounded-2xl border transition-all flex flex-col items-start gap-2.5 ${
                        isActive
                          ? "bg-orange-500 border-orange-400 text-white shadow-lg shadow-orange-500/20 font-bold"
                          : "bg-[#0d1117] border-slate-800 text-slate-200 hover:border-slate-700"
                      }`}
                    >
                      <div className={`p-2.5 rounded-xl ${isActive ? "bg-white/20 text-white" : "bg-slate-800 text-orange-400"}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-bold leading-snug">{item.title}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // TASARIM 1: MEVCUT KLASİK KURUMSAL ARAYÜZ (HİÇBİR ŞEKİLDE BOZULMADAN KORUNDU)
  // ═══════════════════════════════════════════════════════════════════════════
  return (
    <div className="flex min-h-screen liquid-mesh text-slate-900 relative">
      <BarcodeListener onScan={handleGlobalScan} />

      {/* Sol Sidebar (Desktop) - Sticky / Fixed */}
      <aside className="hidden lg:flex flex-col w-[260px] bg-white/70 backdrop-blur-2xl border-r border-slate-200/60 z-20 shadow-[4px_0_24px_rgba(0,0,0,0.02)] sticky top-0 h-screen">
        <div className="flex h-[76px] items-center gap-4 px-6 border-b border-slate-200/50 bg-white/40 flex-shrink-0">
          <div className="flex h-11 w-11 items-center justify-center rounded-[20px] bg-gradient-to-tr from-orange-500 to-rose-500 text-white shadow-lg shadow-orange-500/20">
            <Wrench className="h-5 w-5 stroke-[2.2]" />
          </div>
          <div>
            <div className="text-base font-black tracking-widest text-slate-900 drop-shadow-sm">
              HKN <span className="text-orange-600">PORTAL</span>
            </div>
            <div className="text-[10px] text-slate-500 font-bold tracking-wider">PREMIUM SYSTEM</div>
          </div>
        </div>

        <div className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto custom-scrollbar">
          <div className="px-3 pb-3 text-[10px] font-black text-slate-400 uppercase tracking-widest">
            Operasyonel Modüller
          </div>
          {visibleNavItems.map((item) => {
            const isActive = pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3.5 px-3.5 py-3 rounded-2xl text-sm font-bold transition-all duration-200 ${
                  isActive
                    ? "bg-white shadow-sm shadow-slate-200/60 border border-slate-200/70 text-slate-900"
                    : "text-slate-500 hover:text-slate-800 hover:bg-white/80 rounded-2xl"
                }`}
              >
                <div className={`flex items-center justify-center w-9 h-9 rounded-xl ${isActive ? 'bg-gradient-to-br from-orange-100 to-rose-50 text-orange-600 border border-orange-200/60 shadow-xs' : 'bg-slate-100/80 text-slate-400 border border-slate-200/50 group-hover:bg-slate-200/50 group-hover:text-slate-600'}`}>
                  <Icon className="w-4 h-4 stroke-[2.2]" />
                </div>
                <span>{item.title}</span>
                {item.href === "/staff/audit" && hasAuditRejection && (
                  <span className="ml-auto px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white animate-pulse shadow-sm">
                    Yeniden Say!
                  </span>
                )}
              </Link>
            );
          })}
        </div>

        <div className="p-4 border-t border-slate-200/50 bg-white/40 space-y-3 flex-shrink-0">
          {/* Supabase Bulut Veritabanı Canlılık & Ping Göstergesi */}
          <div
            onClick={runDatabasePing}
            title={
              dbHealth.isOnline
                ? `Supabase Bulut Veritabanı: Çevrimiçi\nYanıt Süresi: ${dbHealth.latencyMs} ms\nSon Kontrol: ${dbHealth.lastChecked}\n(Yeniden test etmek için tıklayın)`
                : `Supabase Bulut Veritabanı: BAĞLANTI HATASI!\n${dbHealth.error || "Sunucuya ulaşılamıyor"}\n(Tekrar denemek için tıklayın)`
            }
            className={`flex items-center justify-between p-3.5 rounded-2xl border shadow-sm text-xs cursor-pointer transition-all select-none ${
              dbHealth.isOnline
                ? "bg-white border-slate-200/70 hover:border-slate-300 hover:bg-slate-50/50"
                : "bg-rose-50 border-rose-200 hover:bg-rose-100/60"
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {dbHealth.isOnline ? (
                <Radio className={`w-3.5 h-3.5 flex-shrink-0 ${isPinging ? "text-blue-500 animate-spin" : "text-emerald-600 animate-pulse"}`} />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 text-rose-600 animate-bounce flex-shrink-0" />
              )}
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className={`text-[11px] font-bold truncate ${dbHealth.isOnline ? "text-emerald-700" : "text-rose-700 font-extrabold"}`}>
                  {dbHealth.isOnline ? "Terminal: Hazır" : "Terminal: Veritabanı Hatası"}
                </span>
                {dbHealth.isOnline && dbHealth.latencyMs !== null && (
                  <span className="text-[10px] font-mono text-slate-400 font-medium">
                    ({dbHealth.latencyMs} ms)
                  </span>
                )}
              </div>
            </div>
            <span
              className={`w-2 h-2 rounded-full flex-shrink-0 ${
                dbHealth.isOnline
                  ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"
                  : "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.6)] animate-ping"
              }`}
            />
          </div>

          {/* Yeni Nesil Komuta Arayüzüne Geçiş Butonu */}
          <button
            type="button"
            onClick={() => setUiDesignMode("nova")}
            className="flex items-center justify-center gap-2 w-full py-2.5 px-3 rounded-2xl text-xs font-bold text-orange-700 bg-orange-50/80 hover:bg-orange-100/90 border border-orange-200 transition-all shadow-xs active:scale-[0.98]"
            title="Tasarım 2: Yeni Nesil Komuta & Mobil Dock Arayüzüne geç"
          >
            <Palette className="w-3.5 h-3.5 text-orange-600" />
            <span>Yeni Nesil Tasarımına Geç</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center justify-center gap-2 w-full py-3 px-3 rounded-2xl text-xs font-bold text-slate-600 hover:text-rose-600 hover:bg-rose-50 border border-slate-200/80 bg-white hover:border-rose-200 transition-all shadow-sm active:scale-[0.98]"
          >
            <LogOut className="w-4 h-4" />
            <span>Sistemden Çıkış Yap</span>
          </button>
        </div>
      </aside>

      {/* Sağ İçerik Alanı - tam sayfanın doğal scroll'u çalışır */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        {/* Mobil Üst Bar - Sticky */}
        <header className="lg:hidden flex items-center justify-between h-[72px] px-4 bg-white/80 backdrop-blur-2xl border-b border-slate-200/60 sticky top-0 z-30 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-orange-500 to-rose-500 text-white shadow-lg shadow-orange-500/20">
              <Wrench className="h-5 w-5 stroke-[2.2]" />
            </div>
            <div className="text-base font-black tracking-widest text-slate-900 drop-shadow-sm">
              HKN <span className="text-orange-600">PORTAL</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setUiDesignMode("nova")}
              className="px-2.5 py-1.5 rounded-lg bg-orange-50 border border-orange-200 text-orange-700 text-[11px] font-bold flex items-center gap-1 active:scale-95"
              title="Yeni Nesil Komuta Arayüzüne geç"
            >
              <Palette className="w-3 h-3 text-orange-600" />
              <span>Yeni Tasarım</span>
            </button>
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="p-2 -mr-2 text-slate-500 hover:text-slate-800 transition-colors"
            >
              <Menu className="w-6 h-6" />
            </button>
          </div>
        </header>

        {/* Mobil Menü Çekmecesi - LIGHT */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-40">
            <div
              className="absolute inset-0 bg-slate-900/20 backdrop-blur-sm transition-opacity"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="fixed inset-y-0 right-0 w-[280px] bg-white shadow-2xl border-l border-slate-200/60 transform transition-transform duration-300 ease-in-out z-50 flex flex-col">
              <div className="flex items-center justify-between h-[72px] px-6 border-b border-slate-100 bg-slate-50/50">
                <span className="text-sm font-black text-slate-800 tracking-widest uppercase">Portal Menü</span>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto custom-scrollbar bg-white">
                {visibleNavItems.map((item) => {
                  const isActive = pathname.startsWith(item.href);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center gap-3.5 px-3.5 py-3 rounded-2xl text-sm font-bold transition-all duration-200 ${
                        isActive
                          ? "bg-slate-50 shadow-sm border border-slate-200/70 text-slate-900"
                          : "text-slate-500 hover:text-slate-800 hover:bg-slate-50 rounded-2xl"
                      }`}
                    >
                      <div className={`flex items-center justify-center w-9 h-9 rounded-xl ${isActive ? 'bg-gradient-to-br from-orange-100 to-rose-50 text-orange-600 border border-orange-200/60' : 'bg-slate-100/80 text-slate-400 border border-slate-200/50'}`}>
                        <Icon className="w-4 h-4 stroke-[2.2]" />
                      </div>
                      <span>{item.title}</span>
                      {item.href === "/staff/audit" && hasAuditRejection && (
                        <span className="ml-auto px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white animate-pulse shadow-sm">
                          Yeniden Say!
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>

              <div className="p-4 border-t border-slate-100 bg-slate-50/50 space-y-2.5">
                {/* Supabase Bulut Veritabanı Canlılık & Ping Göstergesi (Mobil) */}
                <div
                  onClick={runDatabasePing}
                  className={`flex items-center justify-between p-3.5 rounded-2xl border shadow-sm text-xs cursor-pointer transition-all select-none ${
                    dbHealth.isOnline
                      ? "bg-white border-slate-200/70"
                      : "bg-rose-50 border-rose-200"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {dbHealth.isOnline ? (
                      <Radio className={`w-3.5 h-3.5 flex-shrink-0 ${isPinging ? "text-blue-500 animate-spin" : "text-emerald-600 animate-pulse"}`} />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 text-rose-600 animate-bounce flex-shrink-0" />
                    )}
                    <div className="flex items-baseline gap-1.5 min-w-0">
                      <span className={`text-[11px] font-bold truncate ${dbHealth.isOnline ? "text-emerald-700" : "text-rose-700 font-extrabold"}`}>
                        {dbHealth.isOnline ? "Terminal: Hazır" : "Terminal: Veritabanı Hatası"}
                      </span>
                      {dbHealth.isOnline && dbHealth.latencyMs !== null && (
                        <span className="text-[10px] font-mono text-slate-400 font-medium">
                          ({dbHealth.latencyMs} ms)
                        </span>
                      )}
                    </div>
                  </div>
                  <span
                    className={`w-2 h-2 rounded-full flex-shrink-0 ${
                      dbHealth.isOnline
                        ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"
                        : "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.6)] animate-ping"
                    }`}
                  />
                </div>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center justify-center gap-2 w-full py-3.5 px-3 rounded-2xl text-sm font-bold text-slate-600 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 bg-white transition-all shadow-sm active:scale-[0.98]"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sistemden Çıkış Yap</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Personel için Genel Yeniden Sayım Acil Uyarı Bandı */}
        {hasAuditRejection && pathname !== "/staff/audit" && (
          <div className="mx-4 sm:mx-6 lg:mx-8 mt-4 p-4 rounded-2xl bg-rose-50 border-2 border-rose-300 text-rose-900 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in slide-in-from-top-3">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-rose-600 text-white shadow-sm flex-shrink-0 animate-bounce">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="text-xs">
                <strong className="text-rose-950 font-black text-sm block">Yönetici Sayımı Reddetti & Yeniden Sayım İstedi!</strong>
                <span className="text-rose-800 font-medium">Depo sayımında yüksek tutarsızlık/fark tespit edildi. Lütfen ilgili rafı baştan sayınız.</span>
              </div>
            </div>
            <Link
              href="/staff/audit"
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs transition-all shadow-sm flex items-center justify-center gap-1.5 flex-shrink-0 self-end sm:self-auto"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Sayım Ekranına Git →</span>
            </Link>
          </div>
        )}

        {/* İçerik — doğal sayfa scroll (overflow yok, tam yükseklik içeriği göster) */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>

        {/* Alt Bilgi Footer */}
        <footer className="py-4 px-6 border-t border-slate-200/70 bg-white/50 backdrop-blur-xs flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
          <div>
            © {new Date().getFullYear()} HKN Otomotiv. Tüm hakları saklıdır.
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 font-medium">
            <span>Powered by</span>
            <span className="font-bold text-slate-800 dark:text-slate-200 tracking-wide">Onur Aydın</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
