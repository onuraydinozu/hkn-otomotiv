"use client";

import React, { useState, useEffect, useRef } from "react";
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
  Search,
  Command,
  Check,
  Sparkles,
  ChevronDown,
  Compass,
  Home,
  Bell,
  KeyRound,
  Copy,
  CheckCircle2,
  RefreshCw,
  UserPlus,
  Lock,
  ScanFace,
} from "lucide-react";
import { PasskeyManager } from "@/components/auth/passkey-manager";
import { BarcodeListener } from "@/components/barcode/barcode-listener";
import {
  UserPermissions,
  getSystemUsers,
  PasswordResetRequest,
  getPasswordResetRequests,
  savePasswordResetRequest,
  syncPasswordResetRequestsFromCloud,
  approvePasswordResetRequest,
  rejectPasswordResetRequest,
  AccountRegistrationRequest,
  getAccountRegistrationRequests,
  saveAccountRegistrationRequest,
  syncAccountRegistrationRequestsFromCloud,
  approveAccountRegistrationRequest,
  rejectAccountRegistrationRequest,
} from "@/lib/app-state";
import { getActiveUserName } from "@/lib/audit-service";
import { pingSupabaseDatabase, DatabasePingResult } from "@/lib/supabase/db-service";
import { getUiDesignMode, setUiDesignMode, UiDesignMode } from "@/lib/ui-design";

// Tüm menü öğelerinin tanımı (izin anahtarıyla birlikte)
const ALL_NAV_ITEMS: Array<{
  title: string;
  href: string;
  icon: any;
  permKey: keyof UserPermissions;
  adminOnly?: boolean;
  keywords: string[];
  description: string;
}> = [
  {
    title: "Yönetici Özet Kokpiti",
    href: "/admin/dashboard",
    icon: LayoutGrid,
    permKey: "inventory" as keyof UserPermissions,
    adminOnly: true,
    keywords: ["özet", "ozet", "kokpit", "dashboard", "ana sayfa", "rapor", "ciro", "kasa", "durum"],
    description: "Canlı kasa, cari, kritik stok ve personel özet paneli",
  },
  {
    title: "Hızlı Satış & Stok Sorgu",
    href: "/staff/counter",
    icon: Store,
    permKey: "counter" as keyof UserPermissions,
    keywords: ["satış", "satis", "stok", "sorgu", "parça", "parca", "fiyat", "tutar", "tezgah", "barkod", "perakende", "pos", "kredi kartı", "nakit", "para", "oem", "hkn", "tahsilat"],
    description: "Tezgah satış, parça ve fiyat sorgulama",
  },
  {
    title: "Personel QR & Selfie",
    href: "/staff/attendance",
    icon: Fingerprint,
    permKey: "counter" as keyof UserPermissions,
    keywords: ["personel", "qr", "selfie", "yoklama", "mesai", "giriş", "çıkış", "giris", "cikis", "puantaj", "karekod", "fotoğraf", "fotograf", "yüz tanıma", "vardiya", "işe başlama"],
    description: "Karekod ve selfie ile mesai yoklama terminali",
  },
  {
    title: "Canlı Yoklama (Yönetici)",
    href: "/admin/attendance",
    icon: Clock,
    permKey: "users" as keyof UserPermissions,
    keywords: ["yoklama", "canlı", "canli", "yönetici", "yonetici", "mesai", "çalışan", "calisan", "personel", "harita", "konum", "cihaz", "kilit", "devam", "gelmeyenler", "geç kalanlar", "saat"],
    description: "Personel çalışma saatleri ve harita takibi",
  },
  {
    title: "Kasa & Cari İşlemleri",
    href: "/staff/cash-desk",
    icon: Wallet,
    permKey: "counter" as keyof UserPermissions,
    keywords: ["kasa", "para", "cari", "işlem", "islem", "nakit", "kart", "tahsilat", "ödeme", "odeme", "masraf", "dükkan masrafı", "yemek", "gün sonu", "gun sonu", "devir", "bakiye", "bakiye düşümü", "dekont", "makbuz", "finans"],
    description: "Nakit/kart ödeme, tahsilat, masraf ve gün sonu kasası",
  },
  {
    title: "Yedpa Şubesi (Hakan Oto)",
    href: "/staff/yedpa",
    icon: Store,
    permKey: "yedpa" as keyof UserPermissions,
    keywords: ["yedpa", "şube", "sube", "hakan oto", "transfer", "stok", "sevkiyat", "ticaret merkezi", "ataşehir", "dükkan", "dukkan", "ikinci şube"],
    description: "Yedpa ticaret merkezi şube stok ve transferi",
  },
  {
    title: "Barkodlu Stok Girişi",
    href: "/staff/scanner",
    icon: QrCode,
    permKey: "scanner" as keyof UserPermissions,
    keywords: ["barkod", "stok girişi", "stok girisi", "mal kabul", "terminal", "okuyucu", "kamera", "raf", "raf tanımlama", "yeni parça", "yeni kart", "etiket", "koli"],
    description: "Kamera/barkod okuyucu ile depoya stok girişi",
  },
  {
    title: "Kritik Stoklar (Sipariş)",
    href: "/admin/red-list",
    icon: Flame,
    permKey: "red_list" as keyof UserPermissions,
    keywords: ["kritik", "stok", "sipariş", "siparis", "kırmızı liste", "kirmizi liste", "red list", "tedarik", "azalanlar", "bitenler", "tükenenler", "acil", "eşik", "seviye"],
    description: "Kritik seviyenin altına düşen acil sipariş listesi",
  },
  {
    title: "Stok Listesi & Envanter",
    href: "/admin/inventory",
    icon: Package,
    permKey: "inventory" as keyof UserPermissions,
    keywords: ["stok", "envanter", "liste", "katalog", "parça listesi", "maliyet", "alış", "alis", "satış", "satis", "fiyat", "raf", "depo", "adet", "oem", "sku", "marka", "kategori"],
    description: "Tüm parçalar, toplam stok, maliyet ve satış fiyatları",
  },
  {
    title: "İade & Karantina",
    href: "/admin/returns",
    icon: RotateCcw,
    permKey: "inventory" as keyof UserPermissions,
    adminOnly: true,
    keywords: ["iade", "karantina", "garanti", "arızalı", "arizali", "hasarlı", "tedarikçi iade", "müşteri iade", "return"],
    description: "Parça iade, garanti, stok geri alım ve karantina takibi",
  },
  {
    title: "Depo Stok Sayımı",
    href: "/staff/audit",
    icon: EyeOff,
    permKey: "audit_staff" as keyof UserPermissions,
    keywords: ["sayım", "sayim", "stok sayımı", "depo", "kör sayım", "kor sayim", "denetim", "raf sayımı", "fiziksel sayım", "envanter sayımı", "personel sayımı"],
    description: "Depo kör stok sayımı ve miktar girişi",
  },
  {
    title: "Sayım Farkları",
    href: "/admin/audit",
    icon: FileSpreadsheet,
    permKey: "audit_admin" as keyof UserPermissions,
    keywords: ["sayım farkı", "sayim farki", "fark", "varyans", "sayım denetim", "onay", "red", "yeniden sayım", "kayıp", "kaçak", "fazla", "eksik", "stok eşitleme"],
    description: "Kör sayım sonuçları, fark inceleme ve stok onaylama",
  },
  {
    title: "Cari Hesaplar",
    href: "/admin/accounts",
    icon: Building2,
    permKey: "accounts" as keyof UserPermissions,
    adminOnly: true,
    keywords: ["cari", "hesap", "para", "bakiye", "borç", "borc", "alacak", "ekstre", "5 yıllık", "takvim", "tahsilat", "ödeme", "odeme", "servis", "usta", "tedarikçi", "tedarikci", "müşteri", "musteri", "mutabakat", "sıfırlama", "iskonto", "finans", "muhasebe"],
    description: "Müşteri ve tedarikçi borç/alacak takibi ve 5 yıllık ekstre",
  },
  {
    title: "Personel ve Yetkiler",
    href: "/admin/users",
    icon: Users,
    permKey: "users" as keyof UserPermissions,
    adminOnly: true,
    keywords: ["personel", "kullanıcı", "kullanici", "yetki", "şifre", "sifre", "şifre sıfırlama", "ekip", "roller", "admin", "staff", "izinler", "hesap açma", "yeni personel", "çalışanlar"],
    description: "Kullanıcı hesapları, şifre sıfırlama ve modül izinleri",
  },
  {
    title: "Profil & Ayarlar",
    href: "/settings",
    icon: Settings,
    permKey: "counter" as keyof UserPermissions,
    keywords: ["profil", "ayar", "ayarlar", "güvenlik", "guvenlik", "şifre", "sifre", "pin", "silme pini", "2fa", "iki adımlı", "tema", "tasarım", "tasarim", "liquid glass", "yeni nesil", "görünüm"],
    description: "Hesap güvenliği, PIN kodu ve arayüz tasarım seçimi",
  },
];

const MODULE_APPLE_STYLES: Record<string, { gradient: string; shadow: string; border: string }> = {
  "/staff/counter": {
    gradient: "from-sky-500 via-blue-600 to-indigo-600",
    shadow: "shadow-[0_4px_12px_rgba(37,99,235,0.28)]",
    border: "border-sky-300/40",
  },
  "/staff/attendance": {
    gradient: "from-purple-500 via-violet-600 to-fuchsia-600",
    shadow: "shadow-[0_4px_12px_rgba(147,51,234,0.28)]",
    border: "border-purple-300/40",
  },
  "/admin/attendance": {
    gradient: "from-teal-400 via-teal-500 to-emerald-600",
    shadow: "shadow-[0_4px_12px_rgba(20,184,166,0.28)]",
    border: "border-teal-300/40",
  },
  "/staff/cash-desk": {
    gradient: "from-emerald-400 via-emerald-500 to-teal-600",
    shadow: "shadow-[0_4px_12px_rgba(16,185,129,0.28)]",
    border: "border-emerald-300/40",
  },
  "/staff/yedpa": {
    gradient: "from-amber-400 via-orange-500 to-amber-600",
    shadow: "shadow-[0_4px_12px_rgba(245,158,11,0.28)]",
    border: "border-amber-300/40",
  },
  "/staff/scanner": {
    gradient: "from-fuchsia-500 via-pink-600 to-rose-600",
    shadow: "shadow-[0_4px_12px_rgba(217,70,239,0.28)]",
    border: "border-pink-300/40",
  },
  "/admin/red-list": {
    gradient: "from-rose-500 via-red-500 to-orange-600",
    shadow: "shadow-[0_4px_12px_rgba(244,63,94,0.32)]",
    border: "border-rose-300/40",
  },
  "/admin/inventory": {
    gradient: "from-sky-500 via-blue-600 to-cyan-600",
    shadow: "shadow-[0_4px_12px_rgba(14,165,233,0.28)]",
    border: "border-cyan-300/40",
  },
  "/admin/returns": {
    gradient: "from-amber-500 via-orange-600 to-rose-600",
    shadow: "shadow-[0_4px_12px_rgba(245,158,11,0.32)]",
    border: "border-amber-300/40",
  },
  "/staff/audit": {
    gradient: "from-indigo-600 via-indigo-700 to-slate-800",
    shadow: "shadow-[0_4px_12px_rgba(79,70,229,0.28)]",
    border: "border-indigo-300/40",
  },
  "/admin/audit": {
    gradient: "from-orange-500 via-amber-500 to-yellow-600",
    shadow: "shadow-[0_4px_12px_rgba(249,115,22,0.28)]",
    border: "border-orange-300/40",
  },
  "/admin/accounts": {
    gradient: "from-teal-500 via-emerald-600 to-green-700",
    shadow: "shadow-[0_4px_12px_rgba(13,148,136,0.28)]",
    border: "border-teal-300/40",
  },
  "/admin/users": {
    gradient: "from-blue-600 via-indigo-600 to-purple-600",
    shadow: "shadow-[0_4px_12px_rgba(99,102,241,0.28)]",
    border: "border-blue-300/40",
  },
  "/admin/dashboard": {
    gradient: "from-orange-500 via-rose-500 to-amber-600",
    shadow: "shadow-[0_4px_12px_rgba(249,115,22,0.35)]",
    border: "border-orange-300/40",
  },
  "/settings": {
    gradient: "from-slate-500 via-slate-600 to-zinc-700",
    shadow: "shadow-[0_4px_12px_rgba(100,116,139,0.28)]",
    border: "border-slate-300/40",
  },
};

const DEFAULT_APPLE_STYLE = {
  gradient: "from-slate-600 to-slate-800",
  shadow: "shadow-[0_4px_12px_rgba(71,85,105,0.25)]",
  border: "border-slate-300/40",
};

export interface NovaWorkspace {
  id: string;
  name: string;
  shortName: string;
  icon: any;
  items: Array<{
    title: string;
    href: string;
    icon: any;
    permKey: keyof UserPermissions;
    adminOnly?: boolean;
    description?: string;
  }>;
}

const NOVA_WORKSPACES: NovaWorkspace[] = [
  {
    id: "sales",
    name: "Satış & Kasa",
    shortName: "Satış",
    icon: Store,
    items: [
      { title: "Yönetici Özet Kokpiti", href: "/admin/dashboard", icon: LayoutGrid, permKey: "inventory" as keyof UserPermissions, adminOnly: true, description: "Canlı kasa, cari, kritik stok ve personel özet paneli" },
      { title: "Hızlı Satış & Stok Sorgu", href: "/staff/counter", icon: Store, permKey: "counter" as keyof UserPermissions, description: "Tezgah satış ve hızlı parça sorgu konsolu" },
      { title: "Kasa & Cari İşlemleri", href: "/staff/cash-desk", icon: Wallet, permKey: "counter" as keyof UserPermissions, description: "Nakit/kart tahsilat, bakiye düşümü ve gün sonu" },
    ],
  },
  {
    id: "warehouse",
    name: "Depo & Mal Kabul",
    shortName: "Depo",
    icon: QrCode,
    items: [
      { title: "Barkodlu Stok Girişi", href: "/staff/scanner", icon: QrCode, permKey: "scanner" as keyof UserPermissions, description: "El terminali ile stok girişi ve yeni kart tanımlama" },
      { title: "Depo Stok Sayımı", href: "/staff/audit", icon: EyeOff, permKey: "audit_staff" as keyof UserPermissions, description: "Saha personeli kör sayım veri giriş ekranı" },
      { title: "Sayım Farkları & Varyans", href: "/admin/audit", icon: FileSpreadsheet, permKey: "audit_admin" as keyof UserPermissions, description: "Kör sayım fark denetimi ve stok eşitleme" },
    ],
  },
  {
    id: "branches",
    name: "Yedpa Şubesi",
    shortName: "Yedpa",
    icon: Building2,
    items: [
      { title: "Yedpa Şubesi (Hakan Oto)", href: "/staff/yedpa", icon: Store, permKey: "yedpa" as keyof UserPermissions, description: "Yedpa ticaret merkezi şube envanter ve stok transfer ekranı" },
    ],
  },
  {
    id: "inventory",
    name: "Stok & Tedarik",
    shortName: "Envanter",
    icon: Package,
    items: [
      { title: "Stok Listesi & Envanter", href: "/admin/inventory", icon: Package, permKey: "inventory" as keyof UserPermissions, description: "Tüm şubeler birleşik stok, maliyet ve satış fiyatı" },
      { title: "Kritik Stoklar (Sipariş)", href: "/admin/red-list", icon: Flame, permKey: "red_list" as keyof UserPermissions, description: "Kritik seviye altındaki parçalar ve tedarikçi siparişi" },
      { title: "İade & Karantina", href: "/admin/returns", icon: RotateCcw, permKey: "inventory" as keyof UserPermissions, adminOnly: true, description: "Müşteri iade, garanti ve arızalı parça karantina takibi" },
    ],
  },
  {
    id: "staff",
    name: "Personel & Yoklama",
    shortName: "Personel",
    icon: Users,
    items: [
      { title: "Personel QR & Selfie", href: "/staff/attendance", icon: Fingerprint, permKey: "counter" as keyof UserPermissions, description: "Hızlı karekod ve yüz selfie doğrulama terminali" },
      { title: "Canlı Yoklama (Yönetici)", href: "/admin/attendance", icon: Clock, permKey: "users" as keyof UserPermissions, description: "Ekip çalışma süreleri, mesai saatleri ve harita konumu" },
      { title: "Personel ve Yetkiler", href: "/admin/users", icon: Users, permKey: "users" as keyof UserPermissions, adminOnly: true, description: "Sistem personeli, şifreler ve modül yetkileri" },
    ],
  },
  {
    id: "admin",
    name: "Cari & Ayarlar",
    shortName: "Yönetim",
    icon: Settings,
    items: [
      { title: "Cari Hesaplar", href: "/admin/accounts", icon: Building2, permKey: "accounts" as keyof UserPermissions, adminOnly: true, description: "Servis ve tedarikçilerin borç/alacak 5 yıllık ekstresi" },
      { title: "Profil & Ayarlar", href: "/settings", icon: Settings, permKey: "counter" as keyof UserPermissions, description: "Güvenlik şifresi, 2FA ve arayüz tasarım seçimi" },
    ],
  },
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
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [showPasskeyModal, setShowPasskeyModal] = useState(false);
  const [bellDrawerOpen, setBellDrawerOpen] = useState(false);
  const [commandSearchQuery, setCommandSearchQuery] = useState("");
  const [sidebarSearchQuery, setSidebarSearchQuery] = useState("");
  const sidebarSearchInputRef = useRef<HTMLInputElement>(null);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState("");

  const isManager =
    userRole === "admin" ||
    readRoleCookie() === "admin" ||
    permissions?.users === true ||
    userInitials === "OA" ||
    userInitials === "HA" ||
    readUserCookie() === "OA" ||
    readUserCookie() === "HA" ||
    pathname.startsWith("/admin");

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleTimeString("tr-TR", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          timeZone: "Europe/Istanbul",
        })
      );
    };
    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  // Global ⌘K / Ctrl+K ve Escape dinleyicisi
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        if (uiMode === "classic") {
          sidebarSearchInputRef.current?.focus();
          sidebarSearchInputRef.current?.select();
        } else {
          setCommandPaletteOpen((prev) => !prev);
        }
      }
      if (e.key === "Escape") {
        setCommandPaletteOpen(false);
        setNovaLauncherOpen(false);
        setBellDrawerOpen(false);
        if (sidebarSearchQuery) {
          setSidebarSearchQuery("");
          sidebarSearchInputRef.current?.blur();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [uiMode, sidebarSearchQuery]);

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
        if (decodedUser === "Onur Aydın") {
          setUserRole("admin");
          setPermissions({
            counter: true, yedpa: true, scanner: true, audit_staff: true,
            red_list: true, inventory: true, audit_admin: true, accounts: true, users: true,
          });
        } else {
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

  // ─── BEKLEYEN ŞİFRE SIFIRLAMA TALEPLERİ & YÖNETİCİ BİLDİRİMLERİ ──────────
  const [pendingRequests, setPendingRequests] = useState<PasswordResetRequest[]>([]);
  const [allRequests, setAllRequests] = useState<PasswordResetRequest[]>([]);
  const [pendingPasswordResetCount, setPendingPasswordResetCount] = useState(0);
  const [floatingAlertReq, setFloatingAlertReq] = useState<PasswordResetRequest | null>(null);

  // ─── YENİ HESAP AÇMA BAŞVURULARI & YÖNETİCİ ONAY SİSTEMİ ──────────────────
  const [pendingAccountRequests, setPendingAccountRequests] = useState<AccountRegistrationRequest[]>([]);
  const [allAccountRequests, setAllAccountRequests] = useState<AccountRegistrationRequest[]>([]);
  const [pendingAccountCount, setPendingAccountCount] = useState(0);
  const [floatingAccountReq, setFloatingAccountReq] = useState<AccountRegistrationRequest | null>(null);
  const [quickApproveAccountReq, setQuickApproveAccountReq] = useState<AccountRegistrationRequest | null>(null);
  const [assignedRoleForReq, setAssignedRoleForReq] = useState<"staff" | "counter" | "admin">("staff");
  const [isQuickApprovingAccount, setIsQuickApprovingAccount] = useState(false);
  const [pendingFilter, setPendingFilter] = useState<"all" | "accounts" | "passwords">("all");

  const totalPendingCount = pendingPasswordResetCount + pendingAccountCount;

  const [dismissedReqIds, setDismissedReqIds] = useState<Set<string>>(new Set());
  const [bellDropdownOpen, setBellDropdownOpen] = useState(false);
  const [quickApproveReq, setQuickApproveReq] = useState<PasswordResetRequest | null>(null);
  const [quickTempPass, setQuickTempPass] = useState("1234");
  const [isQuickApproving, setIsQuickApproving] = useState(false);
  const [quickSuccessNotice, setQuickSuccessNotice] = useState<string | null>(null);
  const [drawerTab, setDrawerTab] = useState<"pending" | "history">("pending");
  const [isSyncingCloud, setIsSyncingCloud] = useState<boolean>(false);
  const [copiedReqId, setCopiedReqId] = useState<string | null>(null);

  const handleCopyPassword = (reqId: string, pass: string) => {
    try {
      navigator.clipboard.writeText(pass);
      setCopiedReqId(reqId);
      setTimeout(() => setCopiedReqId(null), 2000);
    } catch {}
  };

  const knownPendingIdsRef = React.useRef<Set<string>>(new Set());
  const hasLoadedInitialCloudRef = React.useRef<boolean>(false);

  // Web Audio API ile anlık bildirim zili çalma
  const playNotificationChime = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;

      // 1. Ton (E5: 659.25Hz)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = "sine";
      osc1.frequency.setValueAtTime(659.25, now);
      gain1.gain.setValueAtTime(0.2, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.3);

      // 2. Ton (A5: 880Hz)
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = "sine";
      osc2.frequency.setValueAtTime(880, now + 0.12);
      gain2.gain.setValueAtTime(0.25, now + 0.12);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.12);
      osc2.stop(now + 0.5);
    } catch {}
  };

  const handleManualSync = async () => {
    setIsSyncingCloud(true);
    try {
      const [freshPwd, freshAcc] = await Promise.all([
        syncPasswordResetRequestsFromCloud(),
        syncAccountRegistrationRequestsFromCloud(),
      ]);
      setAllRequests(freshPwd);
      const pendingsPwd = freshPwd.filter((r) => r.status === "PENDING");
      setPendingRequests(pendingsPwd);
      setPendingPasswordResetCount(pendingsPwd.length);

      setAllAccountRequests(freshAcc);
      const pendingsAcc = freshAcc.filter((r) => r.status === "PENDING");
      setPendingAccountRequests(pendingsAcc);
      setPendingAccountCount(pendingsAcc.length);
    } finally {
      setTimeout(() => setIsSyncingCloud(false), 500);
    }
  };

  useEffect(() => {
    let isMounted = true;
    let isSyncing = false;

    const syncPending = async (shouldAlertNew: boolean = true) => {
      if (!isManager || isSyncing) return;
      isSyncing = true;

      let pwdList: PasswordResetRequest[] = [];
      try {
        pwdList = await syncPasswordResetRequestsFromCloud();
      } catch {
        pwdList = getPasswordResetRequests();
      }

      let accList: AccountRegistrationRequest[] = [];
      try {
        accList = await syncAccountRegistrationRequestsFromCloud();
      } catch {
        accList = getAccountRegistrationRequests();
      }
      isSyncing = false;
      if (!isMounted) return;

      setAllRequests(pwdList);
      const pendingsPwd = pwdList.filter((r) => r.status === "PENDING");
      setPendingRequests(pendingsPwd);
      setPendingPasswordResetCount(pendingsPwd.length);

      setAllAccountRequests(accList);
      const pendingsAcc = accList.filter((r) => r.status === "PENDING");
      setPendingAccountRequests(pendingsAcc);
      setPendingAccountCount(pendingsAcc.length);

      if (isManager) {
        // Yeni gelen talepleri yakala
        const newPwdReqs = pendingsPwd.filter((r) => !knownPendingIdsRef.current.has(r.id));
        const newAccReqs = pendingsAcc.filter((r) => !knownPendingIdsRef.current.has(r.id));

        if (newPwdReqs.length > 0 || newAccReqs.length > 0) {
          newPwdReqs.forEach((r) => knownPendingIdsRef.current.add(r.id));
          newAccReqs.forEach((r) => knownPendingIdsRef.current.add(r.id));
          if (shouldAlertNew) {
            playNotificationChime();
          }
          if (newAccReqs.length > 0) {
            setFloatingAccountReq(newAccReqs[0]);
          } else if (newPwdReqs.length > 0) {
            setFloatingAlertReq(newPwdReqs[0]);
          }
        }
      }
    };

    if (isManager) {
      syncPending(false);
    }

    // Buluttan periyodik yoklama (Yalnızca yönetici oturumlarında, 8 saniyede bir)
    const interval = isManager
      ? setInterval(() => {
          if (typeof document !== "undefined" && document.hidden) return;
          syncPending(true);
        }, 8000)
      : null;

    const handleLocalUpdate = () => {
      // LocalStorage değiştiğinde hemen yerel veriden güncelle (0ms ağ gecikmesiz)
      const localPwd = getPasswordResetRequests();
      const localAcc = getAccountRegistrationRequests();
      setAllRequests(localPwd);
      setPendingRequests(localPwd.filter((r) => r.status === "PENDING"));
      setPendingPasswordResetCount(localPwd.filter((r) => r.status === "PENDING").length);
      setAllAccountRequests(localAcc);
      setPendingAccountRequests(localAcc.filter((r) => r.status === "PENDING"));
      setPendingAccountCount(localAcc.filter((r) => r.status === "PENDING").length);
    };

    window.addEventListener("hkn_password_reset_requests_updated", handleLocalUpdate);
    window.addEventListener("hkn_account_registration_requests_updated", handleLocalUpdate);
    window.addEventListener("storage", handleLocalUpdate);

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        bc = new BroadcastChannel("hkn_stock_channel");
        bc.onmessage = (e) => {
          if (
            e.data?.type === "PASSWORD_RESET_REQUESTED" ||
            e.data?.type === "PASSWORD_RESET_APPROVED" ||
            e.data?.type === "PASSWORD_RESET_REJECTED" ||
            e.data?.type === "ACCOUNT_REGISTRATION_REQUESTED" ||
            e.data?.type === "ACCOUNT_REGISTRATION_APPROVED" ||
            e.data?.type === "ACCOUNT_REGISTRATION_REJECTED"
          ) {
            handleLocalUpdate();
            syncPending(true);
          }
        };
      } catch {}
    }

    return () => {
      isMounted = false;
      if (interval) clearInterval(interval);
      window.removeEventListener("hkn_password_reset_requests_updated", handleLocalUpdate);
      window.removeEventListener("hkn_account_registration_requests_updated", handleLocalUpdate);
      window.removeEventListener("storage", handleLocalUpdate);
      if (bc) bc.close();
    };
  }, [userRole, permissions, pathname]);

  const handleQuickApprove = async () => {
    if (!quickApproveReq) return;
    setIsQuickApproving(true);
    try {
      const activeAdmin = getActiveUserName() || "Yönetici";
      const passToSet = quickTempPass.trim() || "1234";
      await approvePasswordResetRequest(quickApproveReq.id, activeAdmin, passToSet);

      setQuickSuccessNotice(`"${quickApproveReq.userFullName}" için geçici şifre (${passToSet}) başarıyla tanımlandı ve onaylandı.`);
      setFloatingAlertReq(null);
      setQuickApproveReq(null);

      // Listeyi buluttan hemen tazele
      await handleManualSync();
      setDrawerTab("history");

      setTimeout(() => setQuickSuccessNotice(null), 5000);
    } catch {
      alert("Şifre sıfırlama onaylanırken bir hata oluştu.");
    } finally {
      setIsQuickApproving(false);
    }
  };

  const handleQuickReject = async (req: PasswordResetRequest, reason?: string) => {
    try {
      const activeAdmin = getActiveUserName() || "Yönetici";
      const rejectNote = reason || "Yönetici tarafından talep uygun görülmeyerek reddedildi.";
      await rejectPasswordResetRequest(req.id, activeAdmin, rejectNote);

      setQuickSuccessNotice(`"${req.userFullName}" şifre talebi reddedildi.`);
      setFloatingAlertReq(null);
      setQuickApproveReq(null);

      // Listeyi buluttan hemen tazele
      await handleManualSync();
      setDrawerTab("history");

      setTimeout(() => setQuickSuccessNotice(null), 5000);
    } catch {
      alert("Şifre sıfırlama reddedilirken bir hata oluştu.");
    }
  };

  const handleApproveAccount = async (req: AccountRegistrationRequest, role: "staff" | "counter" | "admin" = "staff") => {
    setIsQuickApprovingAccount(true);
    try {
      const activeAdmin = getActiveUserName() || "Yönetici";
      await approveAccountRegistrationRequest(req.id, activeAdmin, role);
      setQuickSuccessNotice(`"${req.fullName}" (@${req.username}) hesabı başarıyla onaylandı ve sisteme eklendi.`);
      setFloatingAccountReq(null);
      setQuickApproveAccountReq(null);
      await handleManualSync();
      setDrawerTab("history");
      setTimeout(() => setQuickSuccessNotice(null), 5000);
    } catch {
      alert("Hesap onaylanırken bir hata oluştu.");
    } finally {
      setIsQuickApprovingAccount(false);
    }
  };

  const handleRejectAccount = async (req: AccountRegistrationRequest, reason?: string) => {
    try {
      const activeAdmin = getActiveUserName() || "Yönetici";
      const rejectNote = reason || "Şirket politikası veya yetki teyidi nedeniyle başvuru onaylanmadı.";
      await rejectAccountRegistrationRequest(req.id, activeAdmin, rejectNote);
      setQuickSuccessNotice(`"${req.fullName}" başvurusu reddedildi.`);
      setFloatingAccountReq(null);
      setQuickApproveAccountReq(null);
      await handleManualSync();
      setDrawerTab("history");
      setTimeout(() => setQuickSuccessNotice(null), 5000);
    } catch {
      alert("Başvuru reddedilirken bir hata oluştu.");
    }
  };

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
        isOnline: false,
        latencyMs: null,
        statusText: "Bağlantı Hatası",
        lastChecked: new Date().toLocaleTimeString("tr-TR", { timeZone: "Europe/Istanbul" }),
      });
    } finally {
      setIsPinging(false);
    }
  };

  useEffect(() => {
    // Sayfa açıldığında ilk ping
    runDatabasePing();

    // 60 saniyede bir periyodik ping atıp yanıt süresini (ms) ölç (yalnızca sekme aktifken)
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && !document.hidden) {
        runDatabasePing();
      }
    }, 60000);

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

  // Türkçe toleranslı ve büyük/küçük harf duyarsız arama normalleştirici
  const normalizeModuleSearch = (text: string): string => {
    if (!text) return "";
    return text
      .toString()
      .trim()
      .replace(/İ/g, "i")
      .replace(/I/g, "ı")
      .toLowerCase()
      .replace(/ğ/g, "g")
      .replace(/ü/g, "u")
      .replace(/ş/g, "s")
      .replace(/ı/g, "i")
      .replace(/ö/g, "o")
      .replace(/ç/g, "c");
  };

  // Sol panel için anlık akıllı modül arama filtresi (Para, nakit, tahsilat, cari, şifre, stok vb.)
  const filteredSidebarNavItems = visibleNavItems.filter((item) => {
    if (!sidebarSearchQuery.trim()) return true;
    const qNorm = normalizeModuleSearch(sidebarSearchQuery);
    if (!qNorm) return true;

    const tokens = qNorm.split(/\s+/).filter(Boolean);

    const titleNorm = normalizeModuleSearch(item.title);
    const hrefNorm = normalizeModuleSearch(item.href);
    const descNorm = normalizeModuleSearch(item.description || "");
    const keywordsNorm = (item.keywords || []).map((k: string) => normalizeModuleSearch(k)).join(" ");

    const corpus = `${titleNorm} ${hrefNorm} ${descNorm} ${keywordsNorm}`;

    return tokens.every((tok) => corpus.includes(tok));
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

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {}
    document.cookie = "hkn_role=; path=/; max-age=0";
    document.cookie = "hkn_permissions=; path=/; max-age=0";
    document.cookie = "hkn_user=; path=/; max-age=0";
    window.location.href = "/login";
  };

  // ── YÖNETİCİ BİLDİRİM ZİLİ BUTONU (ASLA KAYMAZ, YALNIZCA ÇEKMECEYİ AÇAR) ──
  const renderNotificationBell = (theme: "dark" | "light" | "apple" = "dark") => {
    if (!isManager) return null;
    const isLightOrApple = theme === "light" || theme === "apple";

    return (
      <button
        type="button"
        onClick={() => setBellDrawerOpen(true)}
        className={`relative w-9 h-9 rounded-[13px] border transition-all flex items-center justify-center cursor-pointer active:scale-95 ${
          totalPendingCount > 0
            ? "bg-amber-500/20 text-amber-500 border-amber-400/50 hover:bg-amber-500/30 shadow-md shadow-amber-500/20 backdrop-blur-xl"
            : isLightOrApple
            ? "bg-white/60 text-slate-600 hover:text-slate-900 border-white/80 hover:bg-white/95 shadow-xs backdrop-blur-xl hover:shadow-sm"
            : "bg-slate-900/90 text-slate-400 hover:text-slate-200 border-slate-800 hover:border-slate-700"
        }`}
        title="Yönetici Bildirimleri (Yeni Hesap ve Şifre Talepleri)"
      >
        <Bell className={`w-4 h-4 ${totalPendingCount > 0 ? "animate-bounce text-amber-500" : ""}`} />
        {totalPendingCount > 0 && (
          <span className="absolute -top-1 -right-1 px-1.5 py-0.2 rounded-full text-[9px] font-black bg-rose-500 text-white animate-pulse shadow-md shadow-rose-500/30 border border-white/70">
            {totalPendingCount}
          </span>
        )}
      </button>
    );
  };

  // ── YÜZEN YÖNETİCİ BİLDİRİM KARTI, ÇEKMECE & HIZLI ONAY MODALLARI ──
  const renderFloatingAlertAndModals = () => {
    // Geçmiş listesi (Hem hesap açma hem şifre sıfırlama)
    const historyItems = [
      ...allAccountRequests
        .filter((r) => r.status !== "PENDING")
        .map((r) => ({ type: "account" as const, data: r, time: new Date(r.reviewedAt || r.requestedAt).getTime() })),
      ...allRequests
        .filter((r) => r.status !== "PENDING")
        .map((r) => ({ type: "password" as const, data: r, time: new Date(r.reviewedAt || r.requestedAt).getTime() })),
    ].sort((a, b) => b.time - a.time);

    const isPendingEmpty =
      (pendingFilter === "all" && totalPendingCount === 0) ||
      (pendingFilter === "accounts" && pendingAccountCount === 0) ||
      (pendingFilter === "passwords" && pendingPasswordResetCount === 0);

    return (
      <>
        {/* ── BİLDİRİM VE TALEP MERKEZİ (FIXED SLIDE-OVER DRAWER - EKRANDAN ASLA TAŞMAZ/KAYMAZ) ── */}
        {bellDrawerOpen && (
          <div className="fixed inset-0 z-50 flex justify-end">
            {/* Karartma Arka Plan */}
            <div
              className="fixed inset-0 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
              onClick={() => setBellDrawerOpen(false)}
            />

            {/* Sağdan Kayan Bildirim Paneli */}
            <div className="relative w-full sm:w-[500px] max-w-full h-full bg-[#0E1116] border-l border-slate-800 shadow-2xl z-50 flex flex-col p-5 sm:p-6 text-slate-100 animate-in slide-in-from-right duration-300 overflow-hidden">
              {/* Başlık ve Butonlar */}
              <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-orange-500/10 text-orange-400 border border-orange-500/20 flex items-center justify-center shadow-inner">
                    <Bell className="w-5 h-5 stroke-[2.2]" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-white">Yönetici Bildirimleri</h3>
                    <p className="text-xs text-slate-400">Yeni hesap başvuruları ve şifre talepleri</p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleManualSync}
                    disabled={isSyncingCloud}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-all text-xs font-semibold flex items-center gap-1.5 cursor-pointer active:scale-95"
                    title="Buluttan Şimdi Yenile"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncingCloud ? "animate-spin text-orange-400" : ""}`} />
                    <span className="hidden sm:inline">Yenile</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBellDrawerOpen(false)}
                    className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors ml-0.5 cursor-pointer"
                    title="Kapat"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Tab Seçici: Bekleyen Talepler & Geçmiş */}
              <div className="grid grid-cols-2 p-1 rounded-2xl bg-slate-900 border border-slate-800 my-4">
                <button
                  type="button"
                  onClick={() => setDrawerTab("pending")}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    drawerTab === "pending"
                      ? "bg-[#FF5400] text-white shadow-md shadow-orange-500/20 font-black"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Bekleyenler ({totalPendingCount})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerTab("history")}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    drawerTab === "history"
                      ? "bg-[#FF5400] text-white shadow-md shadow-orange-500/20 font-black"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Geçmiş & Tamamlananlar ({historyItems.length})</span>
                </button>
              </div>

              {/* Bekleyenler Filtre Butonları (Tümü / Yeni Hesap / Şifre) */}
              {drawerTab === "pending" && (
                <div className="flex items-center gap-1.5 mb-3 px-0.5">
                  <button
                    type="button"
                    onClick={() => setPendingFilter("all")}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      pendingFilter === "all"
                        ? "bg-slate-100 text-slate-950 font-black shadow-xs"
                        : "bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800"
                    }`}
                  >
                    Tümü ({totalPendingCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingFilter("accounts")}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      pendingFilter === "accounts"
                        ? "bg-slate-100 text-slate-950 font-black shadow-xs"
                        : "bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800"
                    }`}
                  >
                    <UserPlus className="w-3 h-3 text-slate-400" />
                    <span>Yeni Hesap ({pendingAccountCount})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingFilter("passwords")}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      pendingFilter === "passwords"
                        ? "bg-slate-100 text-slate-950 font-black shadow-xs"
                        : "bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800"
                    }`}
                  >
                    <KeyRound className="w-3 h-3 text-slate-400" />
                    <span>Şifre ({pendingPasswordResetCount})</span>
                  </button>
                </div>
              )}

              {/* Talep Listesi / Sekme İçeriği */}
              <div className="flex-1 overflow-y-auto space-y-3 pr-1 custom-scrollbar">
                {drawerTab === "pending" ? (
                  isPendingEmpty ? (
                    <div className="h-64 flex flex-col items-center justify-center text-center text-slate-400 p-6">
                      <div className="w-12 h-12 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-emerald-400 mb-3 shadow-inner">
                        <Check className="w-6 h-6 stroke-[2.4]" />
                      </div>
                      <h4 className="text-sm font-bold text-white mb-1">Açık Bekleyen Talep Yok</h4>
                      <p className="text-xs text-slate-400 leading-relaxed max-w-xs">
                        {pendingFilter === "accounts"
                          ? "Şu an bekleyen yeni hesap açma başvurusu bulunmuyor."
                          : pendingFilter === "passwords"
                          ? "Şu an bekleyen şifre sıfırlama talebi bulunmuyor."
                          : "Tüm personel hesap açma ve şifre sıfırlama talepleri onaylandı veya şu an açık talep yok."}
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* 1. YENİ HESAP AÇMA TALEPLERİ */}
                      {(pendingFilter === "all" || pendingFilter === "accounts") &&
                        pendingAccountRequests.map((req) => (
                          <div
                            key={req.id}
                            className="p-4 rounded-2xl bg-slate-900 border border-slate-800 hover:border-slate-700 transition-all flex flex-col gap-3 shadow-md"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-black text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-lg flex items-center gap-1">
                                    <UserPlus className="w-3 h-3" />
                                    Yeni Hesap Talebi
                                  </span>
                                  <span className="text-sm font-black text-white">{req.fullName}</span>
                                  <span className="text-xs text-slate-400 font-mono">(@{req.username})</span>
                                </div>

                                <div className="text-xs text-slate-300 font-bold flex items-center gap-1.5 mt-1">
                                  <Building2 className="w-3.5 h-3.5 text-slate-400" />
                                  <span>{req.companyName}</span>
                                  <span className="text-slate-500">•</span>
                                  <span className="text-slate-400 font-normal">{req.department}</span>
                                </div>

                                <div className="text-xs text-slate-400 font-mono flex items-center gap-3 pt-0.5">
                                  <span>Tel: <strong className="text-slate-200">{req.phone}</strong></span>
                                  {req.email && <span>E-posta: <strong className="text-slate-200">{req.email}</strong></span>}
                                </div>

                                {/* Şifre Gizlilik Bildirimi (Yönetici Göremez) */}
                                <div className="text-[11px] text-emerald-400 bg-emerald-950/30 border border-emerald-800/40 rounded-xl p-2 flex items-center gap-1.5 mt-1">
                                  <Lock className="w-3 h-3 text-emerald-400 shrink-0" />
                                  <span>Şifre: Başvuran tarafından belirlendi (Gizli, yönetici göremez)</span>
                                </div>

                                {req.note && (
                                  <div className="text-xs text-slate-300 mt-1.5 p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 italic leading-relaxed">
                                    "{req.note}"
                                  </div>
                                )}

                                <div className="text-[10px] text-slate-500 mt-1 font-mono">
                                  Başvuru Saati: {new Date(req.requestedAt).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
                              <button
                                type="button"
                                onClick={() => {
                                  setQuickApproveAccountReq(req);
                                  setAssignedRoleForReq("staff");
                                  setBellDrawerOpen(false);
                                }}
                                className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black transition-all shadow-sm flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                Hemen Onayla ve Hesabı Aç
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRejectAccount(req)}
                                className="py-2 px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                                title="Başvuruyu Reddet"
                              >
                                <X className="w-3.5 h-3.5" />
                                Reddet
                              </button>
                            </div>
                          </div>
                        ))}

                      {/* 2. ŞİFRE SIFIRLAMA TALEPLERİ */}
                      {(pendingFilter === "all" || pendingFilter === "passwords") &&
                        pendingRequests.map((req) => (
                          <div
                            key={req.id}
                            className="p-4 rounded-2xl bg-slate-900 border border-slate-800 hover:border-slate-700 transition-all flex flex-col gap-3 shadow-md"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-black text-orange-400 bg-orange-500/10 border border-orange-500/20 px-2 py-0.5 rounded-lg flex items-center gap-1">
                                    <KeyRound className="w-3 h-3" />
                                    Şifre Sıfırlama
                                  </span>
                                  <span className="text-sm font-black text-white">{req.userFullName}</span>
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-slate-800 text-slate-300 border border-slate-700">
                                    {req.userRoleName || "Personel"}
                                  </span>
                                </div>
                                {req.userPhone && (
                                  <div className="text-xs text-slate-400 font-mono mt-1.5 flex items-center gap-1.5">
                                    <span>Tel:</span>
                                    <span className="text-slate-300 font-bold">{req.userPhone}</span>
                                  </div>
                                )}
                                {req.note && (
                                  <div className="text-xs text-slate-300 mt-2 p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 italic leading-relaxed">
                                    "{req.note}"
                                  </div>
                                )}
                                <div className="text-[10px] text-slate-500 mt-2 font-mono">
                                  Talep Saati: {new Date(req.requestedAt).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
                              <button
                                type="button"
                                onClick={() => {
                                  setQuickApproveReq(req);
                                  setQuickTempPass(Math.floor(100000 + Math.random() * 900000).toString());
                                  setBellDrawerOpen(false);
                                }}
                                className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black transition-all shadow-sm flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                Hemen Onayla
                              </button>
                              <button
                                type="button"
                                onClick={() => handleQuickReject(req)}
                                className="py-2 px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                                title="Talebi Reddet"
                              >
                                <X className="w-3.5 h-3.5" />
                                Reddet
                              </button>
                              <Link
                                href="/admin/users"
                                onClick={() => setBellDrawerOpen(false)}
                                className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all border border-slate-700 flex items-center justify-center"
                              >
                                İncele
                              </Link>
                            </div>
                          </div>
                        ))}
                    </>
                  )
                ) : (
                  // Geçmiş & Tamamlananlar Sekmesi (Hem Hesap Açma Hem Şifre Sıfırlama)
                  historyItems.length === 0 ? (
                    <div className="h-64 flex flex-col items-center justify-center text-center text-slate-400 p-6">
                      <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-500 mb-3">
                        <Clock className="w-7 h-7" />
                      </div>
                      <h4 className="text-sm font-bold text-white mb-1">Geçmiş Kayıt Yok</h4>
                      <p className="text-xs text-slate-400 leading-relaxed max-w-xs">
                        Daha önce işlem görmüş, onaylanmış veya reddedilmiş herhangi bir talep bulunmuyor.
                      </p>
                    </div>
                  ) : (
                    historyItems.map((item) => {
                      if (item.type === "account") {
                        const req = item.data as AccountRegistrationRequest;
                        const isApproved = req.status === "APPROVED";
                        return (
                          <div
                            key={`acc-${req.id}`}
                            className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col gap-2.5 shadow-md"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center gap-1">
                                    <UserPlus className="w-3 h-3" />
                                    Hesap Başvurusu
                                  </span>
                                  <span className="text-sm font-black text-white">{req.fullName}</span>
                                  <span className="text-xs text-slate-400 font-mono">(@{req.username})</span>
                                </div>
                                <div className="text-xs text-slate-400 mt-1">
                                  {req.companyName} ({req.department})
                                </div>
                                <div className="text-[11px] mt-1">
                                  {isApproved ? (
                                    <span className="text-emerald-400 font-semibold">
                                      ✓ {req.reviewedBy || "Yönetici"} tarafından onaylandı ({req.assignedRole === "admin" ? "Yönetici" : req.assignedRole === "counter" ? "Tezgah Yetkilisi" : "Standart Personel"})
                                    </span>
                                  ) : (
                                    <span className="text-rose-400 font-semibold">
                                      ✕ {req.reviewedBy || "Yönetici"} tarafından reddedildi {req.reviewNotes ? `("${req.reviewNotes}")` : ""}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <span
                                className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${
                                  isApproved
                                    ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                                    : "bg-rose-500/15 text-rose-400 border-rose-500/30"
                                }`}
                              >
                                {isApproved ? "ONAYLANDI" : "REDDEDİLDİ"}
                              </span>
                            </div>

                            <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono pt-1 border-t border-slate-800/80">
                              <span>
                                Talep: {new Date(req.requestedAt).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}
                              </span>
                              {req.reviewedAt && (
                                <span>
                                  İşlem: {new Date(req.reviewedAt).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      }

                      // Şifre sıfırlama geçmiş kartı
                      const req = item.data as PasswordResetRequest;
                      const isApproved = req.status === "APPROVED";
                      return (
                        <div
                          key={`pwd-${req.id}`}
                          className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col gap-2.5 shadow-md"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-lg bg-orange-500/15 text-orange-400 border border-orange-500/30 flex items-center gap-1">
                                  <KeyRound className="w-3 h-3" />
                                  Şifre Sıfırlama
                                </span>
                                <span className="text-sm font-black text-white">{req.userFullName}</span>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-slate-800 text-slate-300 border border-slate-700">
                                  {req.userRoleName || "Personel"}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400 mt-1">
                                {isApproved ? (
                                  <span className="text-emerald-400 font-semibold">
                                    ✓ {req.reviewedBy || "Yönetici"} tarafından onaylandı
                                  </span>
                                ) : (
                                  <span className="text-rose-400 font-semibold">
                                    ✕ {req.reviewedBy || "Yönetici"} tarafından reddedildi
                                  </span>
                                )}
                              </div>
                            </div>
                            <span
                              className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${
                                isApproved
                                  ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                                  : "bg-rose-500/15 text-rose-400 border-rose-500/30"
                              }`}
                            >
                              {isApproved ? "ONAYLANDI" : "REDDEDİLDİ"}
                            </span>
                          </div>

                          {/* Geçici Şifre Bilgisi ve Kopyalama */}
                          {isApproved && req.temporaryPassword && (
                            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between">
                              <div>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block">
                                  Atanan Geçici Şifre
                                </span>
                                <span className="text-base font-mono font-black text-emerald-200">
                                  {req.temporaryPassword}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleCopyPassword(req.id, req.temporaryPassword!)}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-300 border border-emerald-500/30 text-xs font-bold transition-all flex items-center gap-1 cursor-pointer active:scale-95"
                                title="Şifreyi Kopyala"
                              >
                                {copiedReqId === req.id ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                    <span>Kopyalandı</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>Kopyala</span>
                                  </>
                                )}
                              </button>
                            </div>
                          )}

                          <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono pt-1 border-t border-slate-800/80">
                            <span>
                              Talep: {new Date(req.requestedAt).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}
                            </span>
                            {req.reviewedAt && (
                              <span>
                                İşlem: {new Date(req.reviewedAt).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )
                )}
              </div>

              {/* Alt Footer */}
              <div className="pt-4 border-t border-slate-800 flex items-center justify-between">
                <Link
                  href="/admin/users"
                  onClick={() => setBellDrawerOpen(false)}
                  className="text-xs text-orange-400 hover:text-orange-300 font-bold flex items-center gap-1.5 transition-colors"
                >
                  <span>Tüm Personeller ve Kullanıcı Yönetimi</span>
                  <ChevronRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* ── YÜZEN YÖNETİCİ BİLDİRİM KARTI: YENİ HESAP AÇMA TALEBİ TOAST ── */}
        {isManager && floatingAccountReq && !dismissedReqIds.has(floatingAccountReq.id) && (
          <div className="fixed bottom-6 right-6 z-50 w-[420px] max-w-[calc(100vw-2rem)] bg-[#0E1116]/95 backdrop-blur-2xl border border-slate-700 text-white rounded-3xl shadow-2xl p-5 animate-in slide-in-from-bottom-5 duration-300">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-orange-500/15 text-orange-400 border border-orange-500/30 flex items-center justify-center shadow-md shrink-0">
                  <UserPlus className="w-5 h-5 stroke-[2.2]" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-black text-white uppercase tracking-wider truncate">
                    Yeni Hesap Açma Talebi
                  </div>
                  <div className="text-[11px] text-slate-400 font-medium">
                    {new Date(floatingAccountReq.requestedAt).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })} • Canlı Bildirim
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDismissedReqIds((prev) => new Set(prev).add(floatingAccountReq.id));
                  setFloatingAccountReq(null);
                }}
                className="text-slate-400 hover:text-white p-1.5 rounded-xl hover:bg-slate-800 transition-colors shrink-0"
                title="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mb-3.5 p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 text-xs space-y-1.5">
              <div className="font-bold text-white flex items-center justify-between gap-2">
                <span className="text-sm font-black truncate">{floatingAccountReq.fullName}</span>
                <span className="text-[10px] font-mono text-orange-400 shrink-0 font-bold">@{floatingAccountReq.username}</span>
              </div>
              <div className="text-[11px] text-slate-300 font-semibold flex items-center gap-1.5 truncate">
                <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{floatingAccountReq.companyName}</span>
                <span className="text-slate-500 shrink-0">•</span>
                <span className="text-slate-400 font-normal shrink-0">{floatingAccountReq.department}</span>
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                İletişim: {floatingAccountReq.phone}
              </div>
              <div className="text-[10px] text-emerald-400/90 flex items-center gap-1 pt-0.5">
                <Lock className="w-2.5 h-2.5 shrink-0" />
                <span>Şifre gizlidir ve yöneticiye gösterilmez</span>
              </div>
              {floatingAccountReq.note && (
                <div className="text-xs text-slate-300 italic pt-1.5 border-t border-slate-800/80 leading-relaxed break-words">
                  "{floatingAccountReq.note}"
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setQuickApproveAccountReq(floatingAccountReq);
                  setAssignedRoleForReq("staff");
                }}
                className="flex-1 h-10 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black transition-all shadow-md flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer whitespace-nowrap"
              >
                <Check className="w-4 h-4 stroke-[2.5]" />
                <span>İncele & Onayla</span>
              </button>
              <button
                type="button"
                onClick={() => handleRejectAccount(floatingAccountReq)}
                className="h-10 px-3.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer active:scale-95 whitespace-nowrap"
                title="Başvuruyu Reddet"
              >
                <X className="w-3.5 h-3.5" />
                <span>Reddet</span>
              </button>
            </div>
          </div>
        )}

        {/* ── YÜZEN YÖNETİCİ BİLDİRİM KARTI: ŞİFRE SIFIRLAMA TALEBİ TOAST ── */}
        {isManager && !floatingAccountReq && floatingAlertReq && !dismissedReqIds.has(floatingAlertReq.id) && (
          <div className="fixed bottom-6 right-6 z-50 w-[420px] max-w-[calc(100vw-2rem)] bg-[#0E1116]/95 backdrop-blur-2xl border border-slate-700 text-white rounded-3xl shadow-2xl p-5 animate-in slide-in-from-bottom-5 duration-300">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-orange-500 to-amber-500 text-white flex items-center justify-center shadow-lg shadow-orange-500/30 shrink-0">
                  <Bell className="w-5 h-5 stroke-[2.2]" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-black text-orange-400 uppercase tracking-wider truncate">
                    Şifre Sıfırlama Talebi
                  </div>
                  <div className="text-[11px] text-slate-400 font-medium">
                    {new Date(floatingAlertReq.requestedAt).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })} • Canlı Bildirim
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDismissedReqIds((prev) => new Set(prev).add(floatingAlertReq.id));
                  setFloatingAlertReq(null);
                }}
                className="text-slate-400 hover:text-white p-1.5 rounded-xl hover:bg-slate-800 transition-colors shrink-0"
                title="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mb-3.5 p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 text-xs space-y-1.5">
              <div className="font-bold text-white flex items-center justify-between gap-2.5">
                <span className="text-sm font-black truncate">{floatingAlertReq.userFullName}</span>
                <span className="text-[10px] font-bold text-orange-400 px-2.5 py-1 rounded-lg bg-orange-500/15 border border-orange-500/30 shrink-0 whitespace-nowrap">
                  {floatingAlertReq.userRoleName || "Personel"}
                </span>
              </div>
              {floatingAlertReq.userPhone && (
                <div className="text-[11px] text-slate-400 font-mono">
                  İletişim: {floatingAlertReq.userPhone}
                </div>
              )}
              {floatingAlertReq.note && (
                <div className="text-xs text-slate-300 italic pt-1.5 border-t border-slate-800/80 leading-relaxed break-words">
                  "{floatingAlertReq.note}"
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setQuickApproveReq(floatingAlertReq);
                  setQuickTempPass(Math.floor(100000 + Math.random() * 900000).toString());
                }}
                className="flex-1 h-10 px-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-black transition-all shadow-md shadow-emerald-600/25 flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer whitespace-nowrap"
              >
                <Check className="w-4 h-4 stroke-[2.5]" />
                <span>Hemen Onayla</span>
              </button>
              <button
                type="button"
                onClick={() => handleQuickReject(floatingAlertReq)}
                className="h-10 px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer active:scale-95 whitespace-nowrap"
                title="Talebi Reddet"
              >
                <X className="w-3.5 h-3.5" />
                <span>Reddet</span>
              </button>
              <Link
                href="/admin/users"
                onClick={() => {
                  setDismissedReqIds((prev) => new Set(prev).add(floatingAlertReq.id));
                  setFloatingAlertReq(null);
                }}
                className="h-10 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all border border-slate-700 flex items-center justify-center whitespace-nowrap"
              >
                Detaylar
              </Link>
            </div>
          </div>
        )}

        {/* ── HIZLI HESAP AÇMA ONAY MODALI (QUICK ACCOUNT APPROVAL MODAL) ── */}
        {quickApproveAccountReq && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="absolute inset-0 bg-black/75 backdrop-blur-md animate-in fade-in duration-200"
              onClick={() => !isQuickApprovingAccount && setQuickApproveAccountReq(null)}
            />
            <div className="relative w-full max-w-lg bg-[#0E1116] border border-slate-700 rounded-3xl shadow-2xl p-6 text-white animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-orange-400 shadow-sm">
                    <UserPlus className="w-5 h-5 stroke-[2.2]" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-white">Hesap Başvurusunu Onayla</h3>
                    <p className="text-xs text-slate-400">Yeni kullanıcıyı ve firmayı sisteme dahil edin</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => !isQuickApprovingAccount && setQuickApproveAccountReq(null)}
                  className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="py-4 space-y-4">
                {/* Başvuru Özeti */}
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Yetkili Ad Soyad:</span>
                    <strong className="text-white text-sm">{quickApproveAccountReq.fullName}</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">İstenilen Kullanıcı Adı:</span>
                    <strong className="text-orange-400 font-mono">@{quickApproveAccountReq.username}</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Firma / Bayi:</span>
                    <strong className="text-slate-200">{quickApproveAccountReq.companyName}</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Departman / Birim:</span>
                    <span className="text-slate-300">{quickApproveAccountReq.department}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Telefon:</span>
                    <span className="font-mono text-slate-200">{quickApproveAccountReq.phone}</span>
                  </div>
                  {quickApproveAccountReq.email && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">E-posta:</span>
                      <span className="text-slate-200">{quickApproveAccountReq.email}</span>
                    </div>
                  )}
                  {quickApproveAccountReq.note && (
                    <div className="pt-2 border-t border-slate-800 text-slate-300 italic">
                      "{quickApproveAccountReq.note}"
                    </div>
                  )}
                </div>

                {/* Gizlilik Güvencesi */}
                <div className="p-3.5 rounded-2xl bg-emerald-950/30 border border-emerald-800/40 text-xs text-emerald-200 flex items-start gap-2.5">
                  <Lock className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div className="leading-relaxed">
                    <strong className="text-emerald-300 font-bold block mb-0.5">Şifre Gizliliği Güvencesi</strong>
                    Personelin başvuru sırasında belirlediği şifre sistemde uçtan uca kriptolu olarak korunur. Yönetici dahil hiç kimse bu şifreyi göremez. Onayladığınızda hesap bu şifreyle anında aktif hale gelecektir.
                  </div>
                </div>

                {/* Rol Seçimi */}
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-2">
                    Kullanıcıya Atanacak Sistem Rolü & Yetkileri:
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setAssignedRoleForReq("staff")}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        assignedRoleForReq === "staff"
                          ? "bg-orange-500/10 border-orange-500 text-white shadow-sm"
                          : "bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700"
                      }`}
                    >
                      <div className="text-xs font-black text-orange-400">Personel</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">Stok, parça ve standart plaza yetkisi</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAssignedRoleForReq("counter")}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        assignedRoleForReq === "counter"
                          ? "bg-orange-500/10 border-orange-500 text-white shadow-sm"
                          : "bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700"
                      }`}
                    >
                      <div className="text-xs font-black text-amber-400">Tezgah / Satış</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">Hızlı satış, fatura & sevkiyat yetkisi</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAssignedRoleForReq("admin")}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        assignedRoleForReq === "admin"
                          ? "bg-orange-500/10 border-orange-500 text-white shadow-sm"
                          : "bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700"
                      }`}
                    >
                      <div className="text-xs font-black text-rose-400">Yönetici</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">Tam yetkili şirket & personel yönetimi</div>
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  disabled={isQuickApprovingAccount}
                  onClick={() => handleRejectAccount(quickApproveAccountReq)}
                  className="py-2.5 px-3.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                  title="Başvuruyu Reddet"
                >
                  <X className="w-3.5 h-3.5" />
                  Reddet
                </button>
                <button
                  type="button"
                  disabled={isQuickApprovingAccount}
                  onClick={() => setQuickApproveAccountReq(null)}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-all"
                >
                  Vazgeç
                </button>
                <button
                  type="button"
                  disabled={isQuickApprovingAccount}
                  onClick={() => handleApproveAccount(quickApproveAccountReq, assignedRoleForReq)}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isQuickApprovingAccount ? (
                    <span>Onaylanıyor...</span>
                  ) : (
                    <>
                      <Check className="w-4 h-4 stroke-[2.5]" />
                      <span>Hesabı Onayla ve Aç</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── HIZLI ŞİFRE SIFIRLAMA ONAY MODALI (QUICK PASSWORD APPROVAL MODAL) ── */}
        {quickApproveReq && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="absolute inset-0 bg-black/75 backdrop-blur-md animate-in fade-in duration-200"
              onClick={() => !isQuickApproving && setQuickApproveReq(null)}
            />
            <div className="relative w-full max-w-md bg-[#0E1116] border border-slate-700 rounded-3xl shadow-2xl p-6 text-white animate-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-lg shadow-emerald-500/20">
                    <KeyRound className="w-5 h-5 stroke-[2.2]" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-white">Geçici Şifre Ata & Onayla</h3>
                    <p className="text-xs text-slate-400">Şifre sıfırlama talebini anında aktive edin</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => !isQuickApproving && setQuickApproveReq(null)}
                  className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="py-4 space-y-4">
                <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-1">
                  <div className="text-xs text-slate-400">Talep Eden Personel</div>
                  <div className="text-sm font-bold text-white flex items-center justify-between">
                    <span>{quickApproveReq.userFullName}</span>
                    <span className="text-xs px-2 py-0.5 rounded-lg bg-orange-500/15 text-orange-400 font-bold border border-orange-500/30">
                      {quickApproveReq.userRoleName}
                    </span>
                  </div>
                  {quickApproveReq.userPhone && (
                    <div className="text-xs text-slate-400 font-mono">
                      İletişim: {quickApproveReq.userPhone}
                    </div>
                  )}
                  {quickApproveReq.note && (
                    <div className="text-xs text-slate-300 italic pt-1 border-t border-slate-800">
                      "{quickApproveReq.note}"
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    Personele Atanacak Geçici Şifre
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={quickTempPass}
                      onChange={(e) => setQuickTempPass(e.target.value)}
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono text-sm tracking-wider focus:outline-none focus:border-emerald-500"
                      placeholder="Örn: 123456"
                    />
                    <button
                      type="button"
                      onClick={() => setQuickTempPass(Math.floor(100000 + Math.random() * 900000).toString())}
                      className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold border border-slate-700 transition-colors"
                      title="Yeni 6 Haneli Şifre Üret"
                    >
                      Rastgele
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1.5">
                    Personel bekleme ekranında onaylandığını anında görecek ve bu şifreyle giriş yapabilecektir.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  disabled={isQuickApproving}
                  onClick={() => {
                    if (quickApproveReq) {
                      handleQuickReject(quickApproveReq);
                    }
                  }}
                  className="py-2.5 px-3.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                  title="Talebi Reddet"
                >
                  <X className="w-3.5 h-3.5" />
                  Reddet
                </button>
                <button
                  type="button"
                  disabled={isQuickApproving}
                  onClick={() => setQuickApproveReq(null)}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-all"
                >
                  Vazgeç
                </button>
                <button
                  type="button"
                  disabled={isQuickApproving || !quickTempPass.trim()}
                  onClick={handleQuickApprove}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isQuickApproving ? (
                    <span>Onaylanıyor...</span>
                  ) : (
                    <>
                      <Check className="w-4 h-4 stroke-[2.5]" />
                      <span>Onayla ve Kaydet</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── BAŞARILI İŞLEM BİLDİRİMİ TOAST ── */}
        {quickSuccessNotice && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-emerald-600 text-white px-5 py-3 rounded-2xl shadow-2xl font-bold text-xs flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-3 duration-300">
            <Check className="w-4 h-4 stroke-[3]" />
            <span>{quickSuccessNotice}</span>
          </div>
        )}
      </>
    );
  };

  const renderPasskeyModal = () => {
    if (!showPasskeyModal) return null;
    return (
      <div
        className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
        onClick={() => setShowPasskeyModal(false)}
      >
        <div
          className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 relative animate-in fade-in zoom-in-95 duration-150"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => setShowPasskeyModal(false)}
            className="absolute top-4 right-4 p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
            aria-label="Kapat"
          >
            <X className="w-4 h-4" />
          </button>
          <PasskeyManager compact />
        </div>
      </div>
    );
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // TASARIM 3: APEX PRO — KARBON KOKPİT & CANLI TELEMETRİ TERMİNALİ
  // ═══════════════════════════════════════════════════════════════════════════
  if (uiMode === "apex") {
    const activeNavItem = ALL_NAV_ITEMS.find((item) => pathname.startsWith(item.href)) || visibleNavItems[0];
    const apexNavItems = visibleNavItems.filter((item) => {
      if (!sidebarSearchQuery.trim()) return true;
      return item.title.toLowerCase().includes(sidebarSearchQuery.toLowerCase());
    });

    return (
      <div className="min-h-screen flex flex-col bg-[#F1F5F9] text-slate-900">
        <BarcodeListener onScan={handleGlobalScan} />

        {/* ÜST KARBON TELEMETRİ ÇUBUĞU */}
        <header className="sticky top-0 z-40 h-14 bg-[#0B0F17] text-white border-b border-slate-800/90 px-3 sm:px-5 flex items-center justify-between gap-3 shadow-lg">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-2 rounded-xl bg-slate-800/80 text-slate-200 hover:text-white border border-slate-700"
              aria-label="Menü"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>

            <div className="flex items-center gap-2.5 flex-shrink-0">
              <div className="w-8 h-8 rounded-xl bg-[#FF5400] flex items-center justify-center shadow-[0_0_16px_rgba(255,84,0,0.45)]">
                <Wrench className="w-4 h-4 text-white stroke-[2.4]" />
              </div>
              <div className="leading-none">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-black tracking-wider text-white">HKN</span>
                  <span className="px-1.5 py-0.5 rounded bg-[#FF5400]/20 border border-[#FF5400]/50 text-[#FF7A33] text-[9px] font-black tracking-widest">
                    APEX PRO
                  </span>
                </div>
                <div className="text-[9px] font-mono text-slate-400 tracking-wider hidden sm:block mt-0.5">
                  KARBON KOKPİT v3
                </div>
              </div>
            </div>

            {activeNavItem && (
              <div className="hidden sm:flex items-center gap-2 ml-2 pl-3 border-l border-slate-800 min-w-0">
                <span className="w-1.5 h-1.5 rounded-full bg-[#FF5400]" />
                <span className="text-xs font-bold text-slate-200 truncate">{activeNavItem.title}</span>
              </div>
            )}
          </div>

          {/* Orta Canlı Telemetri Bandı */}
          <div className="hidden md:flex items-center gap-3 bg-[#131A26] border border-slate-800 rounded-xl px-3.5 py-1.5 text-[11px] font-mono">
            <div className="flex items-center gap-1.5 text-slate-300">
              <Clock className="w-3.5 h-3.5 text-[#FF5400]" />
              <span>{currentTime || "--:--:--"}</span>
            </div>
            <span className="text-slate-700">|</span>
            <button
              type="button"
              onClick={runDatabasePing}
              className="flex items-center gap-1.5 hover:text-white transition-colors"
              title="Bağlantıyı test et"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  dbHealth.isOnline ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" : "bg-rose-500"
                }`}
              />
              <span className={dbHealth.isOnline ? "text-emerald-400 font-bold" : "text-rose-400 font-bold"}>
                {dbHealth.isOnline ? `${dbHealth.latencyMs ?? 8} ms` : "HATA"}
              </span>
            </button>
          </div>

          {/* Sağ Aksiyonlar */}
          <div className="flex items-center gap-2 flex-shrink-0">
            {renderNotificationBell("dark")}

            <button
              type="button"
              onClick={() => setShowPasskeyModal(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-slate-200 hover:text-white text-[11px] font-bold transition"
              title="Bu cihaza Face ID / Parmak İzi bağla"
            >
              <ScanFace className="w-3.5 h-3.5 text-[#FF5400]" />
              <span className="hidden xl:inline">Face ID</span>
            </button>

            <div className="hidden sm:flex items-center bg-[#131A26] border border-slate-800 rounded-xl p-0.5 text-[10.5px] font-bold">
              <button
                type="button"
                onClick={() => setUiDesignMode("classic")}
                className="px-2.5 py-1 rounded-lg text-slate-400 hover:text-white transition"
              >
                Liquid
              </button>
              <button
                type="button"
                onClick={() => setUiDesignMode("nova")}
                className="px-2.5 py-1 rounded-lg text-slate-400 hover:text-white transition"
              >
                Nova
              </button>
              <span className="px-2.5 py-1 rounded-lg bg-[#FF5400] text-white shadow-sm">
                Apex
              </span>
            </div>

            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#FF5400] to-amber-500 flex items-center justify-center text-xs font-black text-white shadow-sm">
              {userInitials}
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="p-2 rounded-xl bg-slate-800/80 hover:bg-rose-600/20 text-slate-300 hover:text-rose-400 border border-slate-700 hover:border-rose-500/40 transition"
              title="Sistemden Çıkış Yap"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <div className="flex flex-1 min-h-0">
          {/* SOL KARBON DAR RAY (DESKTOP) */}
          <aside className="hidden lg:flex flex-col w-[248px] bg-[#0F141F] text-slate-300 border-r border-slate-800/90 sticky top-14 h-[calc(100vh-3.5rem)] select-none">
            <div className="p-3 border-b border-slate-800/80">
              <div className="relative flex items-center">
                <Search className="absolute left-3 w-3.5 h-3.5 text-slate-500 pointer-events-none" />
                <input
                  type="text"
                  value={sidebarSearchQuery}
                  onChange={(e) => setSidebarSearchQuery(e.target.value)}
                  placeholder="Modül ara..."
                  className="w-full h-9 pl-8 pr-3 rounded-xl bg-[#171F2E] border border-slate-700/70 focus:border-[#FF5400] text-xs font-medium text-white placeholder:text-slate-500 outline-none transition"
                />
              </div>
            </div>

            <nav className="flex-1 overflow-y-auto p-2.5 space-y-1 custom-scrollbar">
              {apexNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`group relative flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold transition-all ${
                      isActive
                        ? "bg-[#FF5400]/15 text-white border border-[#FF5400]/40 shadow-sm"
                        : "text-slate-400 hover:text-white hover:bg-slate-800/60 border border-transparent"
                    }`}
                  >
                    {isActive && (
                      <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#FF5400]" />
                    )}
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon className={`w-4 h-4 flex-shrink-0 ${isActive ? "text-[#FF5400]" : "text-slate-400 group-hover:text-slate-200"}`} />
                      <span className="truncate">{item.title}</span>
                    </div>
                    {isActive && <ChevronRight className="w-3.5 h-3.5 text-[#FF5400] flex-shrink-0" />}
                  </Link>
                );
              })}
            </nav>

            <div className="p-3 border-t border-slate-800/80 bg-[#0B0F17]/60 text-[11px] space-y-2">
              <div className="flex items-center justify-between text-slate-400">
                <span>Aktif Rol</span>
                <span className="px-2 py-0.5 rounded bg-slate-800 text-orange-400 font-mono font-bold uppercase text-[10px]">
                  {userRole === "admin" ? "YÖNETİCİ" : userRole === "counter" ? "TEZGAH" : "PERSONEL"}
                </span>
              </div>
            </div>
          </aside>

          {/* MOBİL KARBON ÇEKMECE */}
          {mobileMenuOpen && (
            <div className="fixed inset-0 z-50 lg:hidden flex">
              <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMobileMenuOpen(false)} />
              <div className="relative w-72 max-w-[82vw] bg-[#0F141F] text-white h-full flex flex-col border-r border-slate-800 z-10">
                <div className="h-14 px-4 flex items-center justify-between border-b border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="font-black tracking-wider text-sm">HKN</span>
                    <span className="px-1.5 py-0.5 rounded bg-[#FF5400]/20 text-[#FF7A33] text-[9px] font-black">
                      APEX PRO
                    </span>
                  </div>
                  <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1.5 text-slate-400">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <nav className="flex-1 overflow-y-auto p-3 space-y-1">
                  {visibleNavItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = pathname.startsWith(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold ${
                          isActive ? "bg-[#FF5400]/20 text-white border border-[#FF5400]/40" : "text-slate-300 hover:bg-slate-800/70"
                        }`}
                      >
                        <Icon className={`w-4 h-4 ${isActive ? "text-[#FF5400]" : "text-slate-400"}`} />
                        <span>{item.title}</span>
                      </Link>
                    );
                  })}
                </nav>
                <div className="p-3 border-t border-slate-800 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setUiDesignMode("classic")}
                      className="py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-bold"
                    >
                      Liquid Glass
                    </button>
                    <button
                      type="button"
                      onClick={() => setUiDesignMode("nova")}
                      className="py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-bold"
                    >
                      Nova Dock
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setShowPasskeyModal(true);
                    }}
                    className="w-full py-2.5 rounded-xl bg-slate-800 text-orange-400 text-xs font-bold flex items-center justify-center gap-2"
                  >
                    <ScanFace className="w-4 h-4" />
                    <span>Face ID / Biyometrik Bağla</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full py-2.5 rounded-xl bg-rose-500/15 text-rose-400 border border-rose-500/30 text-xs font-bold flex items-center justify-center gap-2"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Çıkış Yap</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ANA İÇERİK ALANI */}
          <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-7 pb-20 lg:pb-8 flex flex-col">
            {hasAuditRejection && pathname !== "/staff/audit" && (
              <div className="mb-4 p-4 rounded-2xl bg-rose-50 border-2 border-rose-300 text-rose-900 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <AlertTriangle className="w-5 h-5 text-rose-600 flex-shrink-0" />
                  <span className="text-xs font-bold">Yönetici tarafından yeniden sayım talep edilen kalemler var.</span>
                </div>
                <Link
                  href="/staff/audit"
                  className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold text-center"
                >
                  Sayıma Git
                </Link>
              </div>
            )}

            <div className="flex-1">{children}</div>

            <footer className="mt-8 pt-4 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
              <span>© {new Date().getFullYear()} HKN Otomotiv • APEX PRO Kokpit</span>
              <span>
                Powered by <strong className="text-slate-800">Onur Aydın</strong>
              </span>
            </footer>
          </main>
        </div>

        {/* MOBİL ALT HIZLI BARI */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 min-h-14 pb-[env(safe-area-inset-bottom)] bg-[#0B0F17]/95 backdrop-blur-lg border-t border-slate-800 flex items-center justify-around px-1">
          {visibleNavItems.slice(0, 4).map((item) => {
            const Icon = item.icon;
            const isActive = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center px-2 py-1 rounded-lg text-[10px] font-bold ${
                  isActive ? "text-[#FF5400]" : "text-slate-400"
                }`}
              >
                <Icon className="w-4 h-4 mb-0.5" />
                <span className="truncate max-w-[64px]">{item.title.split(" ")[0]}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex flex-col items-center justify-center px-2 py-1 rounded-lg text-[10px] font-bold text-slate-400"
          >
            <Menu className="w-4 h-4 mb-0.5" />
            <span>Menü</span>
          </button>
        </nav>

        {renderPasskeyModal()}
        {renderFloatingAlertAndModals()}
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // TASARIM 2: YENİ NESİL PLAZA & MOBİL DOCK KOMUTA MERKEZİ (NOVA ARCHITECTURE)
  // ═══════════════════════════════════════════════════════════════════════════
  if (uiMode === "nova") {
    // Kullanıcının izinli olduğu modüllere göre çalışma alanlarını filtrele
    const permittedWorkspaces = NOVA_WORKSPACES.map((ws) => {
      const permittedItems = ws.items.filter((item) =>
        visibleNavItems.some((v) => v.href === item.href)
      );
      return { ...ws, items: permittedItems };
    }).filter((ws) => ws.items.length > 0);

    // Aktif çalışma alanını belirle (mevcut pathname'e göre)
    const detectedWorkspace = permittedWorkspaces.find((ws) =>
      ws.items.some((item) => pathname.startsWith(item.href))
    );
    const activeWorkspace = (activeWorkspaceId && permittedWorkspaces.find((w) => w.id === activeWorkspaceId))
      || detectedWorkspace
      || permittedWorkspaces[0];

    const currentItem = ALL_NAV_ITEMS.find((item) => pathname.startsWith(item.href)) || ALL_NAV_ITEMS[0];

    // ⌘K Komut paleti arama filtrelemesi
    const filteredCommandItems = visibleNavItems.filter((item) => {
      if (!commandSearchQuery.trim()) return true;
      const q = commandSearchQuery.toLowerCase();
      return (
        item.title.toLowerCase().includes(q) ||
        item.href.toLowerCase().includes(q)
      );
    });

    return (
      <div className="min-h-screen hkn-nova-canvas text-slate-900 flex flex-col relative selection:bg-orange-500 selection:text-white">
        <BarcodeListener onScan={handleGlobalScan} />

        {/* ── DESKTOP ÜST KOMUTA GÜVERTESİ (COMMAND DECK - ÇOK KATMANLI PLAZA MİMARİSİ) ── */}
        <header className="hidden lg:block sticky top-0 z-40 bg-[#0E131F] text-slate-100 border-b border-slate-800/80 shadow-2xl">
          {/* KATMAN 1: ANA KOMUTA VE ARAMA BARI (Height: 68px) */}
          <div className="max-w-[1720px] mx-auto px-6 h-[68px] flex items-center justify-between gap-6 border-b border-slate-800/60">
            {/* Sol: Logo & Plaza Rozeti & Ekmek Kırıntısı */}
            <div className="flex items-center gap-5 min-w-0">
              <Link href="/staff/counter" className="flex items-center gap-3.5 group flex-shrink-0">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#FF5400] via-amber-500 to-rose-600 flex items-center justify-center text-white shadow-lg shadow-orange-500/25 group-hover:scale-105 transition-transform">
                  <Wrench className="w-5 h-5 stroke-[2.5]" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-black tracking-wider text-white font-sans">
                      HKN <span className="text-[#FF5400]">OTOMOTİV</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-orange-500/15 border border-orange-500/30 text-orange-400 text-[10px] font-black uppercase tracking-widest">
                      PLAZA v2
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 font-medium tracking-wide">
                    Yedek Parça Komuta Konsolu
                  </div>
                </div>
              </Link>

              {/* Breadcrumb / Mevcut Modül Yolu */}
              <div className="hidden xl:flex items-center gap-2 pl-4 border-l border-slate-800 text-xs text-slate-400">
                <span className="text-slate-500">Çalışma Alanı:</span>
                <span className="px-2 py-0.5 rounded-lg bg-slate-800/80 text-orange-400 font-bold border border-slate-700/60">
                  {activeWorkspace?.name || "Ana Panel"}
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
                <span className="text-slate-200 font-semibold truncate max-w-[200px]">
                  {currentItem.title}
                </span>
              </div>
            </div>

            {/* Orta: ⌘K Hızlı Komut & Arama Çubuğu */}
            <div className="flex-1 max-w-md mx-4">
              <button
                type="button"
                onClick={() => setCommandPaletteOpen(true)}
                className="w-full h-10 px-4 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-700/80 flex items-center justify-between text-xs transition-all shadow-inner group active:scale-[0.99]"
                title="Hızlı komut paletini aç (Kısayol: Ctrl + K veya ⌘K)"
              >
                <span className="flex items-center gap-2.5">
                  <Search className="w-4 h-4 text-orange-400 group-hover:scale-110 transition-transform" />
                  <span className="font-medium text-slate-300">Modül veya işlem ara...</span>
                </span>
                <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[10px] font-mono text-slate-300 font-bold shadow-xs">
                  <span>Ctrl</span>
                  <span>K</span>
                </span>
              </button>
            </div>

            {/* Sağ: Saat & Ping & Tasarım Değiştirici & Kullanıcı */}
            <div className="flex items-center gap-3.5 flex-shrink-0">
              {/* Canlı Plaza Saati */}
              {currentTime && (
                <div className="hidden 2xl:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/80 border border-slate-800 text-xs font-mono text-slate-300">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  <span>{currentTime}</span>
                </div>
              )}

              {/* Supabase Bulut Veritabanı Canlı Ping Badge */}
              <div
                onClick={runDatabasePing}
                title="Canlı Veritabanı Gecikme Süresi (Yenilemek için tıklayın)"
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/90 border border-slate-800 text-xs cursor-pointer hover:border-slate-700 transition-colors select-none"
              >
                <span className={`w-2 h-2 rounded-full ${dbHealth.isOnline ? "bg-emerald-400 shadow-[0_0_8px_#34d399]" : "bg-rose-500 animate-ping"}`} />
                <span className="text-[11px] font-mono text-slate-300 font-bold">
                  {dbHealth.isOnline ? `${dbHealth.latencyMs || 8} ms` : "Bağlantı Yok"}
                </span>
              </div>

              {/* Yönetici Bildirim Zili & Şifre Talepleri */}
              {renderNotificationBell("dark")}

              {/* 1-Click Tasarım Değiştirme Butonları */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setUiDesignMode("classic")}
                  className="px-3 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 active:scale-95"
                  title="Tasarım 1 (Liquid Glass) görünümüne geç"
                >
                  <Palette className="w-3.5 h-3.5 text-orange-400" />
                  <span>Klasik</span>
                </button>
                <button
                  type="button"
                  onClick={() => setUiDesignMode("apex")}
                  className="px-3 py-2 rounded-xl bg-[#FF5400]/20 hover:bg-[#FF5400] text-orange-300 hover:text-white border border-[#FF5400]/50 text-xs font-black transition-all shadow-sm flex items-center gap-1.5 active:scale-95"
                  title="Tasarım 3 (APEX PRO Karbon Kokpit) görünümüne geç"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>APEX PRO</span>
                </button>
              </div>

              {/* Kullanıcı Rozeti & Çıkış */}
              <div className="flex items-center gap-2 pl-3 border-l border-slate-800">
                {userRole === "admin" ? (
                  <Link
                    href="/settings"
                    className="flex items-center gap-2 p-1.5 pr-3 rounded-xl hover:bg-slate-800/80 transition-colors"
                    title="Profil ve Ayarları Aç"
                  >
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-orange-500 to-rose-600 border border-orange-400/40 flex items-center justify-center text-xs font-black text-white shadow-sm">
                      {userInitials}
                    </div>
                    <div className="text-left text-xs hidden sm:block">
                      <div className="font-bold text-slate-200 leading-tight">Yönetici</div>
                      <div className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> Çevrimiçi
                      </div>
                    </div>
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowPasskeyModal(true)}
                    className="flex items-center gap-2 p-1.5 pr-3 rounded-xl hover:bg-slate-800/80 transition-colors"
                    title="Hesap ve Face ID Ayarları"
                  >
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-orange-500 to-rose-600 border border-orange-400/40 flex items-center justify-center text-xs font-black text-white shadow-sm">
                      {userInitials}
                    </div>
                    <div className="text-left text-xs hidden sm:block">
                      <div className="font-bold text-slate-200 leading-tight">Personel</div>
                      <div className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> Çevrimiçi
                      </div>
                    </div>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowPasskeyModal(true)}
                  className="p-2 rounded-xl text-slate-300 hover:text-orange-400 hover:bg-slate-800 border border-transparent hover:border-slate-700 transition-all"
                  title="Face ID / Biyometrik Giriş Bağla"
                >
                  <ScanFace className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="p-2 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-950/40 border border-transparent hover:border-rose-800/50 transition-all"
                  title="Sistemden Güvenli Çıkış Yap"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* KATMAN 2: KATEGORİZE ÇALIŞMA ALANLARI SEKMELERİ (SIFIR YATAY KAYDIRMA) */}
          <div className="bg-[#121826] px-6">
            <div className="max-w-[1720px] mx-auto flex items-center justify-between gap-4">
              <nav className="flex items-center gap-1.5 py-1.5 overflow-visible">
                {permittedWorkspaces.map((ws) => {
                  const isCurrentWs = activeWorkspace?.id === ws.id;
                  const Icon = ws.icon;
                  return (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={() => {
                        setActiveWorkspaceId(ws.id);
                        // Eğer mevcut sayfa bu çalışma alanında değilse, çalışma alanının ilk izinli sayfasına geç
                        if (!ws.items.some((it) => pathname.startsWith(it.href))) {
                          const first = ws.items[0];
                          if (first) router.push(first.href);
                        }
                      }}
                      className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
                        isCurrentWs
                          ? "bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/25 font-black scale-[1.02]"
                          : "text-slate-300 hover:text-white hover:bg-slate-800/80"
                      }`}
                    >
                      <Icon className="w-4 h-4 stroke-[2.2]" />
                      <span>{ws.name}</span>
                      <span className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono ${
                        isCurrentWs ? "bg-white/20 text-white font-extrabold" : "bg-slate-800 text-slate-400"
                      }`}>
                        {ws.items.length}
                      </span>
                    </button>
                  );
                })}
              </nav>

              {/* Sağ: Tüm Modüller Başlatıcı Butonu */}
              <button
                type="button"
                onClick={() => setNovaLauncherOpen(true)}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-bold border border-slate-700 transition-all active:scale-95 flex-shrink-0"
              >
                <LayoutGrid className="w-4 h-4 text-orange-400" />
                <span>Tüm Modüller</span>
              </button>
            </div>
          </div>

          {/* KATMAN 3: SEÇİLİ ÇALIŞMA ALANININ ALT SAYFA ŞERİDİ (SUB-BAR) */}
          <div className="bg-[#0A0E17] border-t border-slate-800/90 px-6 py-2.5">
            <div className="max-w-[1720px] mx-auto flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-2 flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-orange-500" />
                  <span>Modüller:</span>
                </span>

                {activeWorkspace?.items.map((item) => {
                  const isActive = pathname.startsWith(item.href);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                        isActive
                          ? "bg-slate-800 text-white border border-orange-500/80 shadow-sm shadow-orange-500/10 font-extrabold"
                          : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 border border-slate-800/80"
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 ${isActive ? "text-orange-400" : "text-slate-500"}`} />
                      <span>{item.title}</span>
                      {item.href === "/staff/audit" && hasAuditRejection && (
                        <span className="ml-1 px-1.5 py-0.5 rounded-full text-[9px] font-black bg-rose-500 text-white animate-pulse">
                          Yeniden Say!
                        </span>
                      )}
                      {item.href === "/admin/users" && pendingPasswordResetCount > 0 && (
                        <span className="ml-1 px-1.5 py-0.5 rounded-full text-[9px] font-black bg-amber-500 text-white animate-pulse">
                          {pendingPasswordResetCount} Şifre
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>

              {/* Hızlı Kısayol Bilgisi */}
              <div className="hidden xl:flex items-center gap-3 text-[11px] text-slate-400">
                <span>HKN Otomotiv Kurumsal Komuta Konsolu</span>
                <span className="w-1 h-1 rounded-full bg-slate-600" />
                <span className="text-emerald-400 font-mono">Çevrimiçi & Aktif</span>
              </div>
            </div>
          </div>
        </header>

        {/* ── MOBİL ÜST UYGULAMA BARI (APP BAR) ── */}
        <header className="lg:hidden sticky top-0 z-40 bg-[#0E131F]/95 backdrop-blur-xl border-b border-slate-800 px-4 h-16 flex items-center justify-between shadow-lg text-white">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-orange-500 to-rose-600 flex items-center justify-center text-white shadow-md shadow-orange-500/20">
              <Wrench className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-black tracking-wider text-white block">HKN KOMUTA</span>
              <span className="text-[10px] text-orange-400 font-bold block truncate max-w-[140px]">
                {currentItem.title}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {renderNotificationBell("dark")}

            {/* Arama Butonu */}
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white"
              title="Arama Aç"
            >
              <Search className="w-4 h-4 text-orange-400" />
            </button>

            {/* Face ID Bağla */}
            <button
              type="button"
              onClick={() => setShowPasskeyModal(true)}
              className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-orange-400"
              title="Face ID / Biyometrik Bağla"
            >
              <ScanFace className="w-4 h-4" />
            </button>

            {/* Hızlı Tasarım Değiştirici (APEX PRO & Klasik) */}
            <button
              type="button"
              onClick={() => setUiDesignMode("apex")}
              className="px-2 py-1.5 rounded-xl bg-[#FF5400]/20 border border-[#FF5400]/50 text-[10.5px] font-black text-orange-300 flex items-center gap-1 active:scale-95"
              title="APEX PRO Karbon Kokpit"
            >
              <Sparkles className="w-3 h-3 text-[#FF5400]" />
              <span>Apex</span>
            </button>

            <button
              type="button"
              onClick={() => setUiDesignMode("classic")}
              className="px-2 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-[10.5px] font-bold text-slate-200 flex items-center gap-1 active:scale-95"
              title="Klasik Liquid Glass"
            >
              <Palette className="w-3 h-3 text-orange-400" />
              <span>Klasik</span>
            </button>

            {/* Çıkış */}
            <button
              type="button"
              onClick={handleLogout}
              className="p-2 rounded-xl text-slate-400 hover:text-rose-400"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Personel için Genel Yeniden Sayım Uyarısı */}
        {hasAuditRejection && pathname !== "/staff/audit" && (
          <div className="max-w-[1720px] mx-auto w-full px-4 sm:px-6 mt-4">
            <div className="p-4 rounded-2xl bg-rose-950/90 border-2 border-rose-500 text-rose-200 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in slide-in-from-top-2">
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-6 h-6 text-rose-400 flex-shrink-0 animate-bounce" />
                <div className="text-xs">
                  <strong className="text-white font-black text-sm block">Yönetici Sayımı Reddetti & Yeniden Sayım İstedi!</strong>
                  <span>Depo sayımında varyans/fark tespit edildi. Lütfen ilgili rafı baştan sayınız.</span>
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

        {/* ── İÇERİK KANVASI (FULL WIDTH ERGONOMİK & AYDINLIK PLAZA ÇALIŞMA ALANI) ── */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1720px] mx-auto w-full pb-28 lg:pb-12 text-slate-900">
          {children}
        </main>

        {/* ── MOBİL SABİT ALT DOCK (TAB BAR - NATIVE APP FEEL) ── */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-[#0E131F]/95 backdrop-blur-2xl border-t border-slate-800 z-50 h-16 px-2 flex items-center justify-around shadow-2xl">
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
            <div className="w-13 h-13 rounded-2xl bg-gradient-to-tr from-orange-500 via-amber-500 to-rose-600 text-white flex items-center justify-center shadow-lg shadow-orange-500/40 border-2 border-[#0E131F] active:scale-95 transition-transform">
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

          {/* Tab 5: Kasa */}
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

        {/* ── ⌘K GLOBAL KOMUT VE ARAMA PALETİ (COMMAND PALETTE) ── */}
        {commandPaletteOpen && (
          <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4">
            <div
              className="absolute inset-0 bg-black/75 backdrop-blur-md animate-in fade-in duration-200"
              onClick={() => setCommandPaletteOpen(false)}
            />
            <div className="relative w-full max-w-2xl bg-[#0E131F] border border-slate-700/80 rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 text-white flex flex-col max-h-[80vh]">
              {/* Arama Input Alanı */}
              <div className="p-4 border-b border-slate-800 flex items-center gap-3">
                <Search className="w-5 h-5 text-orange-400 flex-shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={commandSearchQuery}
                  onChange={(e) => setCommandSearchQuery(e.target.value)}
                  placeholder="Modül adı, sayfa veya işlem yazın... (Örn: stok, barkod, yedpa, kasa)"
                  className="w-full bg-transparent border-none text-sm text-white placeholder-slate-500 focus:outline-none font-medium"
                />
                <button
                  type="button"
                  onClick={() => setCommandPaletteOpen(false)}
                  className="px-2 py-1 rounded-lg bg-slate-800 text-[11px] font-mono text-slate-400 hover:text-white"
                >
                  ESC
                </button>
              </div>

              {/* Sonuç Listesi */}
              <div className="p-3 overflow-y-auto custom-scrollbar space-y-1">
                <div className="px-3 py-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Sistem Modülleri ({filteredCommandItems.length})
                </div>

                {filteredCommandItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setCommandPaletteOpen(false)}
                      className={`flex items-center justify-between p-3 rounded-2xl transition-all ${
                        isActive
                          ? "bg-orange-500 text-white font-bold"
                          : "hover:bg-slate-800 text-slate-200"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`p-2 rounded-xl ${isActive ? "bg-white/20 text-white" : "bg-slate-800 text-orange-400"}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs font-bold">{item.title}</div>
                          <div className={`text-[10px] ${isActive ? "text-orange-100" : "text-slate-400"}`}>{item.href}</div>
                        </div>
                      </div>
                      <ChevronRight className={`w-4 h-4 ${isActive ? "text-white" : "text-slate-600"}`} />
                    </Link>
                  );
                })}

                {/* Hızlı Aksiyonlar */}
                <div className="px-3 pt-3 pb-1 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Hızlı Aksiyonlar
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setUiDesignMode("classic");
                    setCommandPaletteOpen(false);
                  }}
                  className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-slate-800 text-slate-300 transition-all text-left"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-xl bg-slate-800 text-amber-400">
                      <Palette className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold">Klasik Tasarıma Geçiş Yap</div>
                      <div className="text-[10px] text-slate-400">Tasarım 1: Sol dikey menülü açık kurumsal arayüz</div>
                    </div>
                  </div>
                  <span className="text-[11px] text-orange-400 font-bold">Aktif Et →</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setUiDesignMode("apex");
                    setCommandPaletteOpen(false);
                  }}
                  className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-slate-800 text-slate-300 transition-all text-left"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-xl bg-[#FF5400]/20 text-[#FF5400]">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold">APEX PRO (Karbon Kokpit)</div>
                      <div className="text-[10px] text-slate-400">Tasarım 3: Koyu karbon kokpit & canlı telemetri barı</div>
                    </div>
                  </div>
                  <span className="text-[11px] text-orange-400 font-bold">Aktif Et →</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCommandPaletteOpen(false);
                    setShowPasskeyModal(true);
                  }}
                  className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-slate-800 text-slate-300 transition-all text-left"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-xl bg-slate-800 text-orange-400">
                      <ScanFace className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold">Face ID / Biyometrik Giriş Bağla</div>
                      <div className="text-[10px] text-slate-400">Bu cihazla şifresiz girişi etkinleştir</div>
                    </div>
                  </div>
                  <span className="text-[11px] text-orange-400 font-bold">Aç →</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    runDatabasePing();
                    setCommandPaletteOpen(false);
                  }}
                  className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-slate-800 text-slate-300 transition-all text-left"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-xl bg-slate-800 text-emerald-400">
                      <Radio className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold">Veritabanı Canlılık Testi (Ping)</div>
                      <div className="text-[10px] text-slate-400">Supabase bulut bağlantısını test et</div>
                    </div>
                  </div>
                  <span className={`text-[11px] font-mono font-bold ${dbHealth.isOnline ? "text-emerald-400" : "text-rose-400"}`}>
                    {dbHealth.isOnline ? `${dbHealth.latencyMs ?? 8} ms` : "HATA"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── TÜM MODÜLLER LAUNCHER MODALI (GRID LAUNCHPAD) ── */}
        {novaLauncherOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="absolute inset-0 bg-black/80 backdrop-blur-md animate-in fade-in"
              onClick={() => setNovaLauncherOpen(false)}
            />
            <div className="relative w-full max-w-4xl bg-[#0E131F] border border-slate-800 rounded-[32px] p-6 sm:p-8 max-h-[90vh] overflow-y-auto custom-scrollbar shadow-2xl animate-in zoom-in-95 duration-200 text-white">
              <div className="flex items-center justify-between pb-5 border-b border-slate-800 mb-6">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-xl font-black text-white">HKN Plaza Modül Merkezi</h3>
                    <span className="px-2 py-0.5 rounded-md bg-orange-500/20 text-orange-400 text-xs font-bold">
                      {visibleNavItems.length} Modül
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">Yetkili olduğunuz tüm operasyonel modüller</p>
                </div>
                <button
                  type="button"
                  onClick={() => setNovaLauncherOpen(false)}
                  className="p-2.5 rounded-2xl bg-slate-800 text-slate-400 hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Kategorize Izgara */}
              <div className="space-y-6">
                {permittedWorkspaces.map((ws) => {
                  const WsIcon = ws.icon;
                  return (
                    <div key={ws.id} className="space-y-3">
                      <div className="flex items-center gap-2 text-xs font-black text-orange-400 uppercase tracking-wider">
                        <WsIcon className="w-4 h-4" />
                        <span>{ws.name}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {ws.items.map((item) => {
                          const isActive = pathname.startsWith(item.href);
                          const Icon = item.icon;
                          return (
                            <Link
                              key={item.href}
                              href={item.href}
                              onClick={() => setNovaLauncherOpen(false)}
                              className={`p-4 rounded-2xl border transition-all flex items-start gap-3.5 group ${
                                isActive
                                  ? "bg-gradient-to-tr from-orange-500 to-amber-500 border-orange-400 text-white shadow-lg shadow-orange-500/20"
                                  : "bg-[#141B2B] border-slate-800 hover:border-slate-700 hover:bg-[#1A2337] text-slate-200"
                              }`}
                            >
                              <div className={`p-2.5 rounded-xl flex-shrink-0 ${
                                isActive ? "bg-white/20 text-white" : "bg-slate-800 text-orange-400 group-hover:scale-110 transition-transform"
                              }`}>
                                <Icon className="w-5 h-5" />
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-bold leading-snug">{item.title}</div>
                                {item.description && (
                                  <div className={`text-[10px] mt-1 line-clamp-2 ${isActive ? "text-orange-100" : "text-slate-400"}`}>
                                    {item.description}
                                  </div>
                                )}
                              </div>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Canlı Yönetici Bildirimleri ve Hızlı Onay Modalları */}
        {renderPasskeyModal()}
        {renderFloatingAlertAndModals()}
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // TASARIM 1: MEVCUT KLASİK KURUMSAL ARAYÜZ (HİÇBİR ŞEKİLDE BOZULMADAN KORUNDU)
  // ═══════════════════════════════════════════════════════════════════════════
  return (
    <div className="flex min-h-screen liquid-mesh text-slate-900 relative">
      <BarcodeListener onScan={handleGlobalScan} />

      {/* Sol Sidebar (Desktop) - Apple Liquid Glass Aesthetic */}
      <aside className="hidden lg:flex flex-col w-[276px] bg-white/70 backdrop-blur-3xl border-r border-white/60 z-20 shadow-[inset_0_1px_1px_rgba(255,255,255,0.8),_4px_0_32px_rgba(0,0,0,0.03)] sticky top-0 h-screen select-none">
        {/* Apple Liquid Glass Header (Brand & Bell) */}
        <div className="flex h-[76px] items-center justify-between px-5 border-b border-white/60 bg-white/40 backdrop-blur-xl flex-shrink-0 shadow-[inset_0_-1px_0_rgba(226,232,240,0.4)]">
          <div className="flex items-center gap-3.5">
            <div className="relative flex h-11 w-11 items-center justify-center rounded-[16px] bg-gradient-to-tr from-orange-500 via-amber-500 to-rose-500 text-white shadow-[0_8px_20px_-4px_rgba(249,115,22,0.4)] ring-1 ring-white/50 flex-shrink-0 overflow-hidden group">
              <div className="absolute inset-0 bg-gradient-to-b from-white/35 via-transparent to-transparent pointer-events-none" />
              <Wrench className="h-5 w-5 stroke-[2.2] relative z-10 drop-shadow-xs group-hover:rotate-12 transition-transform duration-300" />
            </div>
            <div>
              <div className="text-base font-black tracking-wider text-slate-900 drop-shadow-xs">
                HKN <span className="bg-gradient-to-r from-orange-600 to-rose-600 bg-clip-text text-transparent">PORTAL</span>
              </div>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_6px_rgba(16,185,129,0.8)]" />
                <span className="text-[9.5px] font-extrabold tracking-[0.16em] text-slate-400 uppercase">LIQUID GLASS</span>
              </div>
            </div>
          </div>
          {renderNotificationBell("apple")}
        </div>

        {/* Apple Liquid Glass Modül Arama Kutusu */}
        <div className="px-3 pt-3 pb-1 flex-shrink-0">
          <div className="relative flex items-center">
            <Search className="absolute left-3 w-3.5 h-3.5 text-slate-400 pointer-events-none stroke-[2.2]" />
            <input
              ref={sidebarSearchInputRef}
              type="text"
              value={sidebarSearchQuery}
              onChange={(e) => setSidebarSearchQuery(e.target.value)}
              placeholder="Modül ara..."
              className="w-full pl-8.5 pr-8 py-2 text-xs font-semibold text-slate-800 placeholder:text-slate-400 bg-white/60 hover:bg-white/80 focus:bg-white border border-white/80 focus:border-orange-400/70 rounded-xl shadow-[inset_0_1px_1px_rgba(255,255,255,1),_0_1px_3px_rgba(0,0,0,0.03)] backdrop-blur-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 transition-all"
            />
            {sidebarSearchQuery ? (
              <button
                type="button"
                onClick={() => {
                  setSidebarSearchQuery("");
                  sidebarSearchInputRef.current?.focus();
                }}
                className="absolute right-2 p-1 text-slate-400 hover:text-slate-700 rounded-md transition-colors"
                title="Aramayı Temizle"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <kbd className="absolute right-2 px-1.5 py-0.5 text-[9px] font-mono font-bold text-slate-400 bg-white/70 border border-slate-200/60 rounded-md pointer-events-none shadow-xs">
                ⌘K
              </kbd>
            )}
          </div>
        </div>

        {/* Scrollable Navigation List */}
        <div className="flex-1 px-3 py-2 space-y-1 overflow-y-auto custom-scrollbar">
          <div className="flex items-center justify-between px-3 pb-2 pt-1 text-[10px] font-extrabold text-slate-400/90 uppercase tracking-[0.16em]">
            <span>{sidebarSearchQuery.trim() ? "Arama Sonuçları" : "Operasyonel Modüller"}</span>
            <span
              className={`text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded-md border ${
                sidebarSearchQuery.trim()
                  ? "bg-orange-100 text-orange-700 border-orange-200"
                  : "bg-slate-100/90 text-slate-500 border-slate-200/50"
              }`}
            >
              {filteredSidebarNavItems.length}
            </span>
          </div>

          {filteredSidebarNavItems.length === 0 ? (
            <div className="py-8 px-4 text-center">
              <div className="w-10 h-10 mx-auto rounded-2xl bg-white/70 border border-white/80 shadow-xs flex items-center justify-center text-slate-400 mb-2">
                <Search className="w-4 h-4 stroke-[2]" />
              </div>
              <p className="text-xs font-bold text-slate-700">Sonuç bulunamadı</p>
              <p className="text-[11px] text-slate-400 mt-0.5">"{sidebarSearchQuery}" ile eşleşen modül yok</p>
              <button
                type="button"
                onClick={() => setSidebarSearchQuery("")}
                className="mt-3 px-3 py-1.5 text-xs font-bold text-orange-600 bg-orange-50 hover:bg-orange-100 border border-orange-200/60 rounded-xl transition-all shadow-xs"
              >
                Aramayı Temizle
              </button>
            </div>
          ) : (
            filteredSidebarNavItems.map((item) => {
              const isActive = pathname.startsWith(item.href);
              const Icon = item.icon;
              const appStyle = MODULE_APPLE_STYLES[item.href] || DEFAULT_APPLE_STYLE;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`group relative flex items-center gap-3 px-3 py-2.5 rounded-[15px] text-[13px] transition-all duration-200 ${
                    isActive
                      ? "bg-white/85 backdrop-blur-xl border border-white/95 shadow-[0_4px_16px_rgba(0,0,0,0.06),_inset_0_1px_1px_rgba(255,255,255,1)] text-slate-900 font-extrabold"
                      : "text-slate-600 hover:text-slate-900 hover:bg-white/50 hover:backdrop-blur-md border border-transparent hover:border-white/60 font-semibold"
                  }`}
                >
                  {/* Apple Liquid Active Accent Pill */}
                  {isActive && (
                    <span className="absolute -left-1 top-1/2 -translate-y-1/2 w-1.5 h-5 rounded-full bg-gradient-to-b from-orange-500 to-rose-500 shadow-[0_0_8px_rgba(249,115,22,0.7)]" />
                  )}

                  {/* Apple Squircle App Icon */}
                  <div
                    className={`relative flex items-center justify-center w-[34px] h-[34px] rounded-[11px] bg-gradient-to-tr ${appStyle.gradient} text-white ${appStyle.shadow} ${appStyle.border} border flex-shrink-0 transition-transform duration-200 group-hover:scale-105 overflow-hidden`}
                  >
                    <div className="absolute inset-0 bg-gradient-to-b from-white/35 via-transparent to-transparent pointer-events-none" />
                    <Icon className="w-4 h-4 stroke-[2.2] relative z-10 drop-shadow-xs" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <span className="truncate block font-semibold text-slate-800 leading-tight">{item.title}</span>
                    {sidebarSearchQuery.trim() && item.description && (
                      <span className="text-[10px] text-slate-400 truncate block font-medium mt-0.5">
                        {item.description}
                      </span>
                    )}
                  </div>

                  {item.href === "/staff/audit" && hasAuditRejection && (
                    <span className="ml-auto px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white backdrop-blur-md border border-rose-400/50 shadow-[0_2px_8px_rgba(244,63,94,0.4)] animate-pulse flex-shrink-0">
                      Yeniden Say!
                    </span>
                  )}
                  {item.href === "/admin/users" && pendingPasswordResetCount > 0 && (
                    <span className="ml-auto px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500 text-white backdrop-blur-md border border-amber-400/50 shadow-[0_2px_8px_rgba(245,158,11,0.4)] animate-pulse flex-shrink-0">
                      {pendingPasswordResetCount} Şifre
                    </span>
                  )}

                  {isActive && (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400/80 ml-auto flex-shrink-0" />
                  )}
                </Link>
              );
            })
          )}
        </div>

        {/* Bottom Panel with Apple Liquid Controls */}
        <div className="p-3.5 border-t border-white/60 bg-white/40 backdrop-blur-xl space-y-2.5 flex-shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]">
          {/* Supabase Bulut Veritabanı Canlılık & Ping Göstergesi */}
          <div
            onClick={runDatabasePing}
            title={
              dbHealth.isOnline
                ? `Supabase Bulut Veritabanı: Çevrimiçi\nYanıt Süresi: ${dbHealth.latencyMs} ms\nSon Kontrol: ${dbHealth.lastChecked}\n(Yeniden test etmek için tıklayın)`
                : `Supabase Bulut Veritabanı: BAĞLANTI HATASI!\n${dbHealth.error || "Sunucuya ulaşılamıyor"}\n(Tekrar denemek için tıklayın)`
            }
            className={`flex items-center justify-between p-2.5 px-3 rounded-2xl border text-xs cursor-pointer transition-all duration-200 select-none ${
              dbHealth.isOnline
                ? "bg-white/65 hover:bg-white/90 border-white/80 hover:border-white shadow-xs hover:shadow-sm"
                : "bg-rose-50/80 border-rose-200 hover:bg-rose-100/80"
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="relative flex h-2.5 w-2.5 flex-shrink-0">
                {dbHealth.isOnline ? (
                  <>
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
                  </>
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600 animate-bounce flex-shrink-0" />
                )}
              </span>
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className={`text-[11.5px] font-bold truncate ${dbHealth.isOnline ? "text-slate-700" : "text-rose-700 font-extrabold"}`}>
                  {dbHealth.isOnline ? "Terminal Hazır" : "Veritabanı Hatası"}
                </span>
              </div>
            </div>
            {dbHealth.isOnline && dbHealth.latencyMs !== null && (
              <span className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-500/12 border border-emerald-500/20 px-2 py-0.5 rounded-full flex-shrink-0">
                {dbHealth.latencyMs} ms
              </span>
            )}
          </div>

          {/* Tasarım Seçici (Nova & APEX PRO) */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setUiDesignMode("nova")}
              className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-2xl text-[11px] font-bold text-orange-700 bg-gradient-to-r from-orange-500/10 to-rose-500/10 hover:from-orange-500/20 hover:to-rose-500/20 border border-orange-500/25 transition-all shadow-xs active:scale-[0.98]"
              title="Tasarım 2: Yeni Nesil Nova Dock Arayüzü"
            >
              <Palette className="w-3.5 h-3.5 text-orange-600" />
              <span>Nova</span>
            </button>
            <button
              type="button"
              onClick={() => setUiDesignMode("apex")}
              className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-2xl text-[11px] font-black text-white bg-slate-900 hover:bg-slate-800 border border-slate-800 transition-all shadow-xs active:scale-[0.98]"
              title="Tasarım 3: APEX PRO Karbon Kokpit"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#FF5400]" />
              <span>APEX PRO</span>
            </button>
          </div>

          {/* Face ID / Biyometrik Giriş Bağla Butonu */}
          <button
            type="button"
            onClick={() => setShowPasskeyModal(true)}
            className="flex items-center justify-center gap-2 w-full py-2.5 px-3 rounded-2xl text-xs font-bold text-slate-700 hover:text-orange-700 bg-white/60 hover:bg-orange-50/80 border border-white/80 hover:border-orange-200 transition-all shadow-xs backdrop-blur-md active:scale-[0.98]"
            title="Bu cihaza Face ID / Parmak İzi bağla"
          >
            <ScanFace className="w-3.5 h-3.5 text-orange-600" />
            <span>Face ID / Biyometrik Bağla</span>
          </button>

          {/* Sistemden Çıkış Yap Butonu */}
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center justify-center gap-2 w-full py-2.5 px-3 rounded-2xl text-xs font-bold text-slate-600 hover:text-rose-600 bg-white/50 hover:bg-rose-50/80 border border-white/80 hover:border-rose-200/80 transition-all shadow-xs backdrop-blur-md active:scale-[0.98]"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sistemden Çıkış Yap</span>
          </button>
        </div>
      </aside>

      {/* Sağ İçerik Alanı - tam sayfanın doğal scroll'u çalışır */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        {/* Mobil Üst Bar - Apple Liquid Glass */}
        <header className="lg:hidden flex items-center justify-between h-[72px] px-4 bg-white/75 backdrop-blur-3xl border-b border-white/60 sticky top-0 z-30 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="relative flex h-10 w-10 items-center justify-center rounded-[14px] bg-gradient-to-tr from-orange-500 via-amber-500 to-rose-500 text-white shadow-lg shadow-orange-500/20 ring-1 ring-white/50 overflow-hidden flex-shrink-0">
              <div className="absolute inset-0 bg-gradient-to-b from-white/35 via-transparent to-transparent pointer-events-none" />
              <Wrench className="h-4.5 w-4.5 stroke-[2.2] relative z-10" />
            </div>
            <div>
              <div className="text-base font-black tracking-wider text-slate-900 drop-shadow-xs">
                HKN <span className="bg-gradient-to-r from-orange-600 to-rose-600 bg-clip-text text-transparent">PORTAL</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-[9px] text-slate-400 font-extrabold tracking-wider uppercase">LIQUID GLASS</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {renderNotificationBell("apple")}
            <button
              type="button"
              onClick={() => setUiDesignMode("apex")}
              className="px-2 py-1.5 rounded-xl bg-slate-900 text-white text-[10.5px] font-black flex items-center gap-1 active:scale-95 shadow-xs"
              title="APEX PRO Karbon Kokpit"
            >
              <Sparkles className="w-3 h-3 text-[#FF5400]" />
              <span>Apex</span>
            </button>
            <button
              type="button"
              onClick={() => setUiDesignMode("nova")}
              className="px-2 py-1.5 rounded-xl bg-orange-500/10 border border-orange-500/20 text-orange-700 text-[10.5px] font-bold flex items-center gap-1 active:scale-95 backdrop-blur-md shadow-xs"
              title="Yeni Nesil Komuta Arayüzüne geç"
            >
              <Palette className="w-3 h-3 text-orange-600" />
              <span>Nova</span>
            </button>
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="p-2 text-slate-600 hover:text-slate-900 bg-white/60 border border-white/80 rounded-xl backdrop-blur-md transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Mobil Menü Çekmecesi - Apple Liquid Glass */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-40">
            <div
              className="absolute inset-0 bg-slate-900/30 backdrop-blur-md transition-opacity"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="fixed inset-y-0 right-0 w-[300px] bg-white/85 backdrop-blur-3xl border-l border-white/70 shadow-2xl transform transition-transform duration-300 ease-in-out z-50 flex flex-col">
              <div className="flex items-center justify-between h-[72px] px-5 border-b border-white/60 bg-white/40 backdrop-blur-xl">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-orange-500 animate-pulse" />
                  <span className="text-xs font-black text-slate-800 tracking-widest uppercase">Portal Menü</span>
                </div>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 text-slate-400 hover:text-slate-700 hover:bg-white/70 rounded-xl transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Mobil Modül Arama Kutusu */}
              <div className="px-3 pt-3 pb-1 flex-shrink-0">
                <div className="relative flex items-center">
                  <Search className="absolute left-3 w-3.5 h-3.5 text-slate-400 pointer-events-none stroke-[2.2]" />
                  <input
                    type="text"
                    value={sidebarSearchQuery}
                    onChange={(e) => setSidebarSearchQuery(e.target.value)}
                    placeholder="Modüllerde ara..."
                    className="w-full pl-8.5 pr-8 py-2 text-xs font-semibold text-slate-800 placeholder:text-slate-400 bg-white/60 hover:bg-white/80 focus:bg-white border border-white/80 focus:border-orange-400/70 rounded-xl shadow-xs backdrop-blur-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 transition-all"
                  />
                  {sidebarSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setSidebarSearchQuery("")}
                      className="absolute right-2 p-1 text-slate-400 hover:text-slate-700 rounded-md transition-colors"
                      title="Aramayı Temizle"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 px-3 py-2 space-y-1 overflow-y-auto custom-scrollbar">
                {filteredSidebarNavItems.length === 0 ? (
                  <div className="py-8 px-4 text-center">
                    <p className="text-xs font-bold text-slate-700">Sonuç bulunamadı</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">"{sidebarSearchQuery}" ile eşleşen modül yok</p>
                    <button
                      type="button"
                      onClick={() => setSidebarSearchQuery("")}
                      className="mt-3 px-3 py-1.5 text-xs font-bold text-orange-600 bg-orange-50 hover:bg-orange-100 border border-orange-200/60 rounded-xl transition-all shadow-xs"
                    >
                      Aramayı Temizle
                    </button>
                  </div>
                ) : (
                  filteredSidebarNavItems.map((item) => {
                    const isActive = pathname.startsWith(item.href);
                    const Icon = item.icon;
                    const appStyle = MODULE_APPLE_STYLES[item.href] || DEFAULT_APPLE_STYLE;

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`group relative flex items-center gap-3 px-3 py-2.5 rounded-[15px] text-[13px] transition-all duration-200 ${
                          isActive
                            ? "bg-white/85 backdrop-blur-xl border border-white/95 shadow-[0_4px_16px_rgba(0,0,0,0.06),_inset_0_1px_1px_rgba(255,255,255,1)] text-slate-900 font-extrabold"
                            : "text-slate-600 hover:text-slate-900 hover:bg-white/50 hover:backdrop-blur-md border border-transparent hover:border-white/60 font-semibold"
                        }`}
                      >
                        {isActive && (
                          <span className="absolute -left-1 top-1/2 -translate-y-1/2 w-1.5 h-5 rounded-full bg-gradient-to-b from-orange-500 to-rose-500 shadow-[0_0_8px_rgba(249,115,22,0.7)]" />
                        )}

                        <div
                          className={`relative flex items-center justify-center w-[34px] h-[34px] rounded-[11px] bg-gradient-to-tr ${appStyle.gradient} text-white ${appStyle.shadow} ${appStyle.border} border flex-shrink-0 overflow-hidden`}
                        >
                          <div className="absolute inset-0 bg-gradient-to-b from-white/35 via-transparent to-transparent pointer-events-none" />
                          <Icon className="w-4 h-4 stroke-[2.2] relative z-10 drop-shadow-xs" />
                        </div>

                        <div className="flex-1 min-w-0">
                    <span className="truncate block font-semibold text-slate-800 leading-tight">{item.title}</span>
                    {sidebarSearchQuery.trim() && item.description && (
                      <span className="text-[10px] text-slate-400 truncate block font-medium mt-0.5">
                        {item.description}
                      </span>
                    )}
                  </div>

                        {item.href === "/staff/audit" && hasAuditRejection && (
                          <span className="ml-auto px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white shadow-sm animate-pulse flex-shrink-0">
                            Yeniden Say!
                          </span>
                        )}
                        {item.href === "/admin/users" && pendingPasswordResetCount > 0 && (
                          <span className="ml-auto px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500 text-white shadow-sm animate-pulse flex-shrink-0">
                            {pendingPasswordResetCount} Şifre
                          </span>
                        )}

                        {isActive && (
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400/80 ml-auto flex-shrink-0" />
                        )}
                      </Link>
                    );
                  })
                )}
              </div>

              <div className="p-3.5 border-t border-white/60 bg-white/40 backdrop-blur-xl space-y-2.5">
                {/* Supabase Bulut Veritabanı Canlılık & Ping Göstergesi (Mobil) */}
                <div
                  onClick={runDatabasePing}
                  className={`flex items-center justify-between p-2.5 px-3 rounded-2xl border text-xs cursor-pointer transition-all select-none ${
                    dbHealth.isOnline
                      ? "bg-white/65 border-white/80"
                      : "bg-rose-50 border-rose-200"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="relative flex h-2.5 w-2.5 flex-shrink-0">
                      {dbHealth.isOnline ? (
                        <>
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
                        </>
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5 text-rose-600 animate-bounce flex-shrink-0" />
                      )}
                    </span>
                    <span className={`text-[11.5px] font-bold truncate ${dbHealth.isOnline ? "text-slate-700" : "text-rose-700 font-extrabold"}`}>
                      {dbHealth.isOnline ? "Terminal Hazır" : "Veritabanı Hatası"}
                    </span>
                  </div>
                  {dbHealth.isOnline && dbHealth.latencyMs !== null && (
                    <span className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-500/12 border border-emerald-500/20 px-2 py-0.5 rounded-full flex-shrink-0">
                      {dbHealth.latencyMs} ms
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setUiDesignMode("nova");
                    }}
                    className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-2xl text-[11px] font-bold text-orange-700 bg-orange-50 border border-orange-200"
                  >
                    <Palette className="w-3.5 h-3.5 text-orange-600" />
                    <span>Nova</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setUiDesignMode("apex");
                    }}
                    className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-2xl text-[11px] font-black text-white bg-slate-900 border border-slate-800"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#FF5400]" />
                    <span>APEX PRO</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setShowPasskeyModal(true);
                  }}
                  className="flex items-center justify-center gap-2 w-full py-2.5 px-3 rounded-2xl text-xs font-bold text-slate-700 hover:text-orange-700 bg-white/60 hover:bg-orange-50/80 border border-white/80 hover:border-orange-200 transition-all shadow-xs"
                >
                  <ScanFace className="w-3.5 h-3.5 text-orange-600" />
                  <span>Face ID / Biyometrik Bağla</span>
                </button>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center justify-center gap-2 w-full py-2.5 px-3 rounded-2xl text-xs font-bold text-slate-600 hover:text-rose-600 bg-white/50 hover:bg-rose-50/80 border border-white/80 hover:border-rose-200/80 transition-all shadow-xs backdrop-blur-md active:scale-[0.98]"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sistemden Çıkış Yap</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Personel için Genel Yeniden Sayım Acil Uyarı Bandı */}
        {renderPasskeyModal()}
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

      {/* Canlı Yönetici Bildirimleri ve Hızlı Onay Modalları */}
      {renderFloatingAlertAndModals()}
    </div>
  );
}
