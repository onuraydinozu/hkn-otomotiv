"use client";

import React, { useState, useEffect } from "react";
import { PasskeyManager } from "@/components/auth/passkey-manager";
import {
  User,
  Mail,
  Phone,
  Shield,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Save,
  Send,
  RotateCcw,
  Sparkles,
  Info,
  Check,
  X,
  Building2,
  Calendar,
  BookOpen,
  HelpCircle,
  Lock,
  Key,
  QrCode,
  Copy,
  Smartphone,
  ShieldCheck,
  Eye,
  EyeOff,
  ToggleLeft,
  ToggleRight,
  Wrench,
} from "lucide-react";
import type { MaintenanceSettings } from "@/app/actions/cloudStore";
import {
  SystemUser,
  UserProfileChangeRequest,
  getSystemUsers,
  getCachedSystemUsers,
  updateSystemUser,
  getProfileChangeRequests,
  saveProfileChangeRequest,
  approveProfileChangeRequest,
  rejectProfileChangeRequest,
  cancelProfileChangeRequest,
  DEFAULT_USERS,
} from "@/lib/app-state";
import {
  getDeleteSecurityPin,
  setDeleteSecurityPin,
  verifyDeleteSecurityPin,
  get2FASettings,
  set2FASettings,
  getTotpQrCodeUrl,
  verifyTotpCode,
  TwoFactorSettings,
  DEFAULT_DELETE_PIN,
  DEFAULT_2FA_SECRET,
  DEFAULT_2FA_ACCOUNT,
  generateNewBase32Secret,
} from "@/lib/security-service";
import { SystemTutorialModal } from "@/components/tutorial/system-tutorial-modal";
import { getUiDesignMode, setUiDesignMode, UiDesignMode } from "@/lib/ui-design";
import { Layout, Palette, Monitor } from "lucide-react";

export default function SettingsProfilePage() {
  const [activeUser, setActiveUser] = useState<SystemUser | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  // Form states
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  // Requests state
  const [allRequests, setAllRequests] = useState<UserProfileChangeRequest[]>([]);
  const [activePendingRequest, setActivePendingRequest] = useState<UserProfileChangeRequest | null>(null);

  // UI status
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);
  const [activeTab, setActiveTab] = useState<"profile" | "design" | "requests" | "security">("profile");
  const [currentDesign, setCurrentDesign] = useState<UiDesignMode>("classic");
  const [isTutorialOpen, setIsTutorialOpen] = useState(false);

  // Silme Şifresi Stateleri (Default 5858)
  const [currentPin, setCurrentPin] = useState(DEFAULT_DELETE_PIN);
  const [showCurrentPin, setShowCurrentPin] = useState(false);
  const [oldPinInput, setOldPinInput] = useState("");
  const [newPinInput, setNewPinInput] = useState("");
  const [confirmPinInput, setConfirmPinInput] = useState("");
  const [pinChangeMsg, setPinChangeMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // 2FA Microsoft Authenticator Stateleri
  const [twoFactorConfig, setTwoFactorConfig] = useState<TwoFactorSettings>({
    isEnabled: false,
    secret: DEFAULT_2FA_SECRET,
    accountName: DEFAULT_2FA_ACCOUNT,
    issuer: "HKN Otomotiv",
  });
  const [testTotpInput, setTestTotpInput] = useState("");
  const [testTotpResult, setTestTotpResult] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Sistem Bakım Modu (503 Koruması) Stateleri
  const [maintenance, setMaintenance] = useState<MaintenanceSettings>({
    enabled: false,
    title: "Sistem Bakım & Sayım Çalışması",
    message:
      "HKN Otomotiv ERP ve Müşteri İade Portalı kısa süreli bakım / envanter güncellemesi nedeniyle geçici olarak durdurulmuştur. En kısa sürede yeniden yayındayız.",
    targetDate: "",
    showCountdown: true,
    autoDisable: true,
  });
  const [savingMaintenance, setSavingMaintenance] = useState(false);

  // Başlangıçta güvenlik ayarlarını yükle
  useEffect(() => {
    if (typeof window !== "undefined") {
      setCurrentPin(getDeleteSecurityPin());
      setTwoFactorConfig(get2FASettings());
      setCurrentDesign(getUiDesignMode());

      // Yönetici ise bakım modu ayarlarını buluttan yükle
      fetch("/api/cloud-sync?type=maintenance_settings", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((res) => {
          if (res?.success && res.data) {
            setMaintenance(res.data);
          }
        })
        .catch(() => {});

      const handleDesignChange = (e: any) => {
        if (e?.detail) setCurrentDesign(e.detail);
      };
      window.addEventListener("hkn_ui_design_changed", handleDesignChange);

      const handlePinUpdate = (e: any) => {
        if (e?.detail) setCurrentPin(e.detail);
      };
      const handle2FAUpdate = (e: any) => {
        if (e?.detail) setTwoFactorConfig(e.detail);
      };

      window.addEventListener("hkn_security_pin_updated", handlePinUpdate);
      window.addEventListener("hkn_2fa_settings_updated", handle2FAUpdate);
      return () => {
        window.removeEventListener("hkn_ui_design_changed", handleDesignChange);
        window.removeEventListener("hkn_security_pin_updated", handlePinUpdate);
        window.removeEventListener("hkn_2fa_settings_updated", handle2FAUpdate);
      };
    }
  }, []);

  // Silme Şifresini Güncelleme
  const handleUpdateDeletePin = (e: React.FormEvent) => {
    e.preventDefault();
    setPinChangeMsg(null);

    if (oldPinInput.trim() !== currentPin) {
      setPinChangeMsg({ type: "error", text: "Mevcut silme güvenlik şifresini hatalı girdiniz!" });
      return;
    }

    if (newPinInput.trim().length < 3) {
      setPinChangeMsg({ type: "error", text: "Yeni şifre en az 3 karakter olmalıdır." });
      return;
    }

    if (newPinInput.trim() !== confirmPinInput.trim()) {
      setPinChangeMsg({ type: "error", text: "Yeni şifre ile şifre tekrarı uyuşmuyor!" });
      return;
    }

    const success = setDeleteSecurityPin(newPinInput.trim());
    if (success) {
      setCurrentPin(newPinInput.trim());
      setOldPinInput("");
      setNewPinInput("");
      setConfirmPinInput("");
      setPinChangeMsg({
        type: "success",
        text: `Silme güvenlik şifresi başarıyla güncellendi! Yeni Şifre: ${newPinInput.trim()}`,
      });
    } else {
      setPinChangeMsg({ type: "error", text: "Şifre kaydedilirken bir hata oluştu." });
    }
  };

  // 2FA Aç / Kapa
  const handleToggle2FA = () => {
    const nextState = !twoFactorConfig.isEnabled;
    set2FASettings({ isEnabled: nextState });
    setTwoFactorConfig((prev) => ({ ...prev, isEnabled: nextState }));
    setTestTotpResult(null);
    setMessage({
      type: "info",
      text: nextState
        ? "Microsoft Authenticator (2FA) doğrulaması AÇILDI. Yönetici girişlerinde 6 haneli kod istenecek."
        : "Microsoft Authenticator (2FA) doğrulaması KAPATILDI. Yönetici girişlerinde 6 haneli kod istenmeyecek.",
    });
  };

  // 2FA Kod Testi
  const handleTestTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    setTestTotpResult(null);
    if (!testTotpInput.trim() || testTotpInput.trim().length !== 6) {
      setTestTotpResult({ type: "error", text: "Lütfen 6 haneli doğrulama kodunu giriniz." });
      return;
    }

    const isValid = await verifyTotpCode(twoFactorConfig.secret, testTotpInput);
    if (isValid) {
      setTestTotpResult({
        type: "success",
        text: "Tebrikler! Kod başarıyla doğrulandı. Microsoft Authenticator uygulamanız eşleşti.",
      });
    } else {
      setTestTotpResult({
        type: "error",
        text: "Geçersiz veya süresi dolmuş kod! Lütfen telefonunuzdaki Microsoft Authenticator uygulamasındaki anlık kodu giriniz.",
      });
    }
  };

  const handleSaveMaintenance = async (override?: Partial<MaintenanceSettings>) => {
    const payload = { ...maintenance, ...(override || {}) };
    setMaintenance(payload);
    setSavingMaintenance(true);
    try {
      const res = await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "maintenance_settings",
          action: "save",
          payload,
        }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success && json.data) {
        setMaintenance(json.data);
        setMessage({
          type: json.data.enabled ? "info" : "success",
          text: json.data.enabled
            ? "Sistem Bakım Modu (503) AKTİF EDİLDİ! Yöneticiler hariç tüm erişimler bakım ekranına yönlendirilecek."
            : "Sistem Bakım Modu KAPATILDI. Tüm kullanıcılar ve müşteriler sisteme erişebilir.",
        });
      } else {
        setMessage({ type: "error", text: json?.error || "Bakım modu ayarları kaydedilemedi." });
      }
    } catch {
      setMessage({ type: "error", text: "Sunucuya bağlanılamadı." });
    } finally {
      setSavingMaintenance(false);
    }
  };

  // Gizli Anahtarı Kopyala
  const handleCopySecret = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(twoFactorConfig.secret);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2500);
    }
  };

  // Yeni Base32 Anahtar Üret (RFC 4648 Uyumlu)
  const handleGenerateNewSecret = () => {
    const newSecret = generateNewBase32Secret(16);
    set2FASettings({ secret: newSecret });
    setTwoFactorConfig((prev) => ({ ...prev, secret: newSecret }));
    setTestTotpResult(null);
    setMessage({
      type: "success",
      text: "Yeni RFC 4648 Base32 uyumlu gizli anahtar üretildi! Lütfen Microsoft Authenticator ile yeni QR kodu okutun.",
    });
  };

  // Load current user and requests
  const loadData = async () => {
    if (typeof window === "undefined") return;

    // Read cookie for role
    const roleMatch = document.cookie.match(/hkn_role=([^;]+)/);
    const role = roleMatch ? roleMatch[1] : "staff";
    const currentIsAdmin = role === "admin";
    setIsAdmin(currentIsAdmin);

    // Read active user name/id
    const userMatch = document.cookie.match(/hkn_user=([^;]+)/);
    const userName = userMatch ? decodeURIComponent(userMatch[1]) : "";

    // 1. ANINDA SENKRON OLARAK YEREL ÖNBELLEKTEN VE ÇEREZDEN YÜKLE (0ms Gecikme)
    const localUsers = getCachedSystemUsers();
    let found: SystemUser | undefined = undefined;

    if (userName) {
      found = localUsers.find(
        (u) =>
          u.fullName.toLowerCase() === userName.toLowerCase() ||
          u.email.toLowerCase() === userName.toLowerCase()
      );
    }

    if (!found && currentIsAdmin) {
      found = localUsers.find((u) => u.role === "admin") || DEFAULT_USERS.find((u) => u.role === "admin");
    } else if (!found) {
      found = localUsers.find((u) => u.role === "staff") || DEFAULT_USERS[0];
    }

    // Hala bulunamadıysa (örneğin ilk giriş veya temiz çerez), role göre varsayılan kullanıcı ata
    if (!found) {
      found = currentIsAdmin
        ? {
            id: "u-1",
            fullName: userName || "Onur Aydın",
            email: "onur@hkn-otomotiv.com",
            phone: "0532 000 58 58",
            password: "",
            role: "admin",
            roleName: "Sistem Yöneticisi",
            status: "ACTIVE",
            createdAt: "2026-01-01",
            permissions: (DEFAULT_USERS[0]?.permissions as any) || {},
          }
        : {
            id: "u-staff",
            fullName: userName || "Personel",
            email: "",
            phone: "",
            password: "",
            role: "staff",
            roleName: "Personel",
            status: "ACTIVE",
            createdAt: "2026-01-01",
            permissions: (DEFAULT_USERS.find((u) => u.role === "staff")?.permissions as any) || {},
          };
    }

    // Anında state'i doldur
    setActiveUser(found);
    setFullName(found.fullName);
    setEmail(found.email || "");
    setPhone(found.phone || "");

    // Talepleri yükle
    try {
      const requests = getProfileChangeRequests();
      setAllRequests(requests);

      const myPending = requests.find(
        (r) => (r.userId === found?.id || r.currentFullName === found?.fullName) && r.status === "PENDING"
      );
      setActivePendingRequest(myPending || null);
    } catch {}

    // 2. ARKA PLANDA BULUT VERİLERİNİ GÜNCELLE (HATA VERSE DE ARAYÜZÜ ASLA BOZMAZ)
    try {
      const cloudUsers = await getSystemUsers();
      if (Array.isArray(cloudUsers) && cloudUsers.length > 0) {
        let fresh: SystemUser | undefined = undefined;
        if (userName) {
          fresh = cloudUsers.find(
            (u) =>
              u.fullName.toLowerCase() === userName.toLowerCase() ||
              u.email.toLowerCase() === userName.toLowerCase()
          );
        }
        if (!fresh && currentIsAdmin) {
          fresh = cloudUsers.find((u) => u.role === "admin");
        }
        if (fresh) {
          setActiveUser(fresh);
          setFullName(fresh.fullName);
          setEmail(fresh.email || "");
          setPhone(fresh.phone || "");
        }
      }
    } catch (err) {
      console.warn("Could not sync cloud users in settings:", err);
    }
  };

  useEffect(() => {
    loadData();

    // Listen for broadcast events
    const handleUpdate = () => {
      loadData();
    };

    window.addEventListener("hkn_profile_requests_updated", handleUpdate);
    window.addEventListener("hkn_users_updated", handleUpdate);

    let bc: BroadcastChannel | null = null;
    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      bc = new BroadcastChannel("hkn_stock_channel");
      bc.onmessage = (ev) => {
        if (ev.data?.type === "PROFILE_REQUEST_UPDATED" || ev.data?.type === "USERS_UPDATED") {
          loadData();
        }
      };
    }

    return () => {
      window.removeEventListener("hkn_profile_requests_updated", handleUpdate);
      window.removeEventListener("hkn_users_updated", handleUpdate);
      if (bc) bc.close();
    };
  }, []);

  // Admin Direct Save
  const handleAdminSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setMessage({ type: "error", text: "İsim ve soyisim alanı boş bırakılamaz." });
      return;
    }

    const userToSave: SystemUser = activeUser || {
      id: "u-1",
      fullName: fullName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      password: "",
      role: "admin",
      roleName: "Sistem Yöneticisi",
      status: "ACTIVE",
      createdAt: "2026-01-01",
      permissions: (DEFAULT_USERS[0]?.permissions as any) || {},
    };

    setSubmitting(true);
    setMessage(null);
    try {
      await updateSystemUser({
        ...userToSave,
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
      });

      // Update cookie
      document.cookie = `hkn_user=${encodeURIComponent(fullName.trim())}; path=/; max-age=86400; SameSite=Lax`;

      setMessage({ type: "success", text: "Profil bilgileriniz anında güncellendi ve sisteme işlendi." });
      await loadData();
    } catch (err: any) {
      setMessage({ type: "error", text: "Güncelleme sırasında hata oluştu: " + err.message });
    } finally {
      setSubmitting(false);
    }
  };

  // Staff Submit For Approval
  const handleStaffSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeUser) return;
    if (!fullName.trim()) {
      setMessage({ type: "error", text: "İsim ve soyisim alanı boş bırakılamaz." });
      return;
    }

    // Has anything changed?
    const hasChanges =
      fullName.trim() !== activeUser.fullName ||
      email.trim() !== (activeUser.email || "") ||
      phone.trim() !== (activeUser.phone || "");

    if (!hasChanges) {
      setMessage({ type: "info", text: "Herhangi bir değişiklik yapmadınız." });
      return;
    }

    setSubmitting(true);
    setMessage(null);
    try {
      await saveProfileChangeRequest({
        userId: activeUser.id,
        currentFullName: activeUser.fullName,
        currentEmail: activeUser.email || "",
        currentPhone: activeUser.phone || "",
        requestedFullName: fullName.trim(),
        requestedEmail: email.trim(),
        requestedPhone: phone.trim(),
        roleName: activeUser.role === "admin" ? "Yönetici" : "Personel",
      });

      setMessage({
        type: "success",
        text: "Güncelleme talebiniz başarıyla yönetici onayına gönderildi. Yönetici onayladığında bilgileriniz otomatik güncellenecektir.",
      });
      loadData();
    } catch (err: any) {
      setMessage({ type: "error", text: "Talep gönderilirken hata oluştu: " + err.message });
    } finally {
      setSubmitting(false);
    }
  };

  // Staff Cancel Request
  const handleCancelRequest = async (reqId: string) => {
    if (!confirm("Bekleyen güncelleme talebinizi iptal etmek istediğinize emin misiniz?")) return;
    try {
      await cancelProfileChangeRequest(reqId);
      setMessage({ type: "info", text: "Güncelleme talebiniz geri çekildi." });
      loadData();
    } catch (err: any) {
      setMessage({ type: "error", text: "İptal edilirken hata oluştu: " + err.message });
    }
  };

  // Admin Approve Request
  const handleApproveRequest = async (req: UserProfileChangeRequest) => {
    if (!confirm(`${req.requestedFullName} adlı kullanıcının profil değişikliklerini onaylamak istiyor musunuz?`)) return;
    try {
      await approveProfileChangeRequest(req.id, activeUser?.fullName || "Yönetici");
      setMessage({ type: "success", text: `${req.requestedFullName} kullanıcısının değişiklikleri onaylandı ve uygulandı.` });
      loadData();
    } catch (err: any) {
      setMessage({ type: "error", text: "Onaylama sırasında hata oluştu: " + err.message });
    }
  };

  // Admin Reject Request
  const handleRejectRequest = async (req: UserProfileChangeRequest) => {
    const reason = prompt("Lütfen reddetme gerekçesini belirtin (isteğe bağlı):") || undefined;
    try {
      await rejectProfileChangeRequest(req.id, activeUser?.fullName || "Yönetici", reason);
      setMessage({ type: "info", text: `${req.requestedFullName} kullanıcısının talebi reddedildi.` });
      loadData();
    } catch (err: any) {
      setMessage({ type: "error", text: "İşlem sırasında hata: " + err.message });
    }
  };

  const pendingRequests = allRequests.filter((r) => r.status === "PENDING");
  const pastRequests = allRequests.filter((r) => r.status !== "PENDING");

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl p-6 rounded-[28px] border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-sky-500/20">
            <User className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
                Profil & Hesap Ayarları
              </h1>
              <span
                className={`px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider ${
                  isAdmin
                    ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                    : "bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20"
                }`}
              >
                {isAdmin ? "Yönetici (Admin)" : "Personel (Yetkili)"}
              </span>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              İsim, soyisim, e-posta ve telefon iletişim bilgilerinizi güncelleyin.
            </p>
          </div>
        </div>

        {/* Header Right Actions: Tutorial Button + Admin Tabs */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Web Sitesi Kullanıcı Öğretici Butonu (Hem Personel Hem Yönetici İçin) */}
          <button
            type="button"
            onClick={() => setIsTutorialOpen(true)}
            className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 hover:from-indigo-600 hover:to-pink-600 text-white font-bold text-xs sm:text-sm shadow-md shadow-indigo-500/20 hover:shadow-lg transition-all flex items-center gap-2 active:scale-95"
            title="Web sitesinde nerede ne nasıl yapılır adım adım öğrenin"
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>Kullanıcı Öğretici Rehberi</span>
            <span className="hidden sm:inline-block px-1.5 py-0.5 rounded-md bg-white/20 text-[10px] font-extrabold uppercase">
              Nasıl Yapılır?
            </span>
          </button>

          {/* Sekme Seçici - Hem Personel Hem Yönetici İçin */}
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700">
            <button
              onClick={() => setActiveTab("profile")}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                activeTab === "profile"
                  ? "bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm"
                  : "text-slate-500 hover:text-slate-700 dark:text-slate-400"
              }`}
            >
              Profilim
            </button>

            <button
              onClick={() => setActiveTab("design")}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-1.5 ${
                activeTab === "design"
                  ? "bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm text-orange-600 dark:text-orange-400"
                  : "text-slate-500 hover:text-slate-700 dark:text-slate-400"
              }`}
            >
              <Palette className="w-3.5 h-3.5 text-orange-500" />
              <span>Arayüz & Tasarım</span>
              <span className="px-1.5 py-0.2 rounded-md bg-orange-100 text-orange-700 text-[10px] font-black">
                2 Arayüz
              </span>
            </button>

            {isAdmin && (
              <>
                <button
                  onClick={() => setActiveTab("requests")}
                  className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-1.5 ${
                    activeTab === "requests"
                      ? "bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm"
                      : "text-slate-500 hover:text-slate-700 dark:text-slate-400"
                  }`}
                >
                  <span>Onay Talepleri</span>
                  {pendingRequests.length > 0 && (
                    <span className="w-5 h-5 rounded-full bg-rose-500 text-white text-[11px] flex items-center justify-center font-bold animate-pulse">
                      {pendingRequests.length}
                    </span>
                  )}
                </button>

                <button
                  onClick={() => setActiveTab("security")}
                  className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-1.5 ${
                    activeTab === "security"
                      ? "bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm"
                      : "text-slate-500 hover:text-slate-700 dark:text-slate-400"
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Güvenlik & 2FA</span>
                  {twoFactorConfig.isEnabled && (
                    <span className="w-2 h-2 rounded-full bg-emerald-500" title="2FA Aktif" />
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Global Message Alert */}
      {message && (
        <div
          className={`p-4 rounded-2xl border flex items-center gap-3 animate-in fade-in slide-in-from-top-2 duration-300 ${
            message.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-400"
              : message.type === "error"
              ? "bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-400"
              : "bg-sky-500/10 border-sky-500/20 text-sky-700 dark:text-sky-400"
          }`}
        >
          {message.type === "success" && <CheckCircle2 className="w-5 h-5 shrink-0" />}
          {message.type === "error" && <AlertCircle className="w-5 h-5 shrink-0" />}
          {message.type === "info" && <Info className="w-5 h-5 shrink-0" />}
          <p className="text-sm font-medium">{message.text}</p>
        </div>
      )}

      {/* Main Tab Content */}
      {activeTab === "profile" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Profile Card / Overview */}
          <div className="lg:col-span-1 space-y-6">
            <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl p-6 rounded-[28px] border border-slate-200/80 dark:border-slate-800 shadow-sm text-center">
              <div className="relative inline-block mb-4">
                <div className="w-24 h-24 rounded-[24px] bg-gradient-to-tr from-[#FF5400] via-orange-500 to-amber-500 text-white flex items-center justify-center text-3xl font-extrabold shadow-xl shadow-orange-500/20 mx-auto">
                  {fullName
                    ? fullName.charAt(0).toUpperCase()
                    : activeUser?.fullName
                    ? activeUser.fullName.charAt(0).toUpperCase()
                    : isAdmin
                    ? "O"
                    : "P"}
                </div>
                <div className="absolute -bottom-1 -right-1 w-7 h-7 rounded-xl bg-emerald-500 border-2 border-white dark:border-slate-900 flex items-center justify-center text-white" title="Aktif Kullanıcı">
                  <Check className="w-4 h-4 stroke-[3]" />
                </div>
              </div>

              <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">
                {fullName || activeUser?.fullName || (isAdmin ? "Onur Aydın" : "Personel")}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-semibold">
                {isAdmin || activeUser?.role === "admin" ? "Sistem Yöneticisi" : "Personel"}
              </p>

              <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-800/80 text-left space-y-3">
                <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
                  <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="truncate">{email || activeUser?.email || (isAdmin ? "onur@hkn-otomotiv.com" : "E-posta girilmedi")}</span>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
                  <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>{phone || activeUser?.phone || (isAdmin ? "0532 000 58 58" : "Telefon girilmedi")}</span>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
                  <Shield className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Yetki Düzeyi: {isAdmin || activeUser?.role === "admin" ? "Tam Yetkili (Yönetici)" : "Standart Personel"}</span>
                </div>
              </div>
            </div>

            {/* If Staff has a Pending Request, show status banner */}
            {!isAdmin && activePendingRequest && (
              <div className="bg-amber-500/10 border border-amber-500/20 rounded-[28px] p-5">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                    <Clock className="w-4 h-4 animate-spin" />
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-sm font-bold text-amber-800 dark:text-amber-300">
                      Onay Bekleyen Talep Var
                    </h3>
                    <p className="text-xs text-amber-700/80 dark:text-amber-400 leading-relaxed">
                      Bilgilerinizde yaptığınız değişiklikler yönetici onayına sunulmuştur. Yönetici onayladığında profilinize yansıyacaktır.
                    </p>
                    <div className="text-[11px] bg-white/60 dark:bg-slate-900/60 p-2.5 rounded-xl border border-amber-500/20 space-y-1">
                      <div><strong className="text-slate-700 dark:text-slate-300">Talep Edilen İsim:</strong> {activePendingRequest.requestedFullName}</div>
                      <div><strong className="text-slate-700 dark:text-slate-300">Talep Edilen E-Posta:</strong> {activePendingRequest.requestedEmail || "—"}</div>
                      <div><strong className="text-slate-700 dark:text-slate-300">Talep Edilen Telefon:</strong> {activePendingRequest.requestedPhone || "—"}</div>
                    </div>
                    <button
                      onClick={() => handleCancelRequest(activePendingRequest.id)}
                      className="text-xs font-semibold text-rose-600 hover:text-rose-700 flex items-center gap-1.5 pt-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Talebi Geri Çek (İptal Et)
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Interactive Tutorial Promo Card */}
            <div className="bg-gradient-to-br from-indigo-500/10 via-purple-500/10 to-pink-500/10 border border-indigo-500/20 rounded-[28px] p-5 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-600 to-purple-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/20 shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    Sistem Öğretici
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Nerede ne nasıl yapılır?
                  </p>
                </div>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Stok ekleme, hızlı satış, yoklama alma, şube transferi ve profil ayarlarını adım adım öğrenin.
              </p>
              <button
                type="button"
                onClick={() => setIsTutorialOpen(true)}
                className="w-full py-2.5 px-3 rounded-xl bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-800/60 hover:border-indigo-400 text-indigo-700 dark:text-indigo-300 text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-2 hover:bg-indigo-50/50"
              >
                <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                <span>Öğreticiyi Başlat</span>
              </button>
            </div>
          </div>

          {/* Edit Form */}
          <div className="lg:col-span-2">
            <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl p-7 rounded-[28px] border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-6">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
                <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-[#FF5400]" />
                  Bilgileri Düzenle
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {isAdmin
                    ? "Yönetici olarak bilgilerinizi doğrudan ve anında güncelleyebilirsiniz."
                    : "Personel olarak yaptığınız değişiklikler yönetici kontrolü ve onayına iletilir."}
                </p>
              </div>

              <form onSubmit={isAdmin ? handleAdminSave : handleStaffSubmitRequest} className="space-y-5">
                {/* Full Name */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    İsim ve Soyisim *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ad ve soyad"
                    className="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[#FF5400] transition-all"
                  />
                </div>

                {/* Email */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                    E-Posta Adresi
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="E-posta adresi"
                    className="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[#FF5400] transition-all"
                  />
                </div>

                {/* Phone */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    Telefon Numarası
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="05XX XXX XX XX"
                    className="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[#FF5400] transition-all"
                  />
                </div>

                {/* Information Box */}
                {!isAdmin && (
                  <div className="bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/50 rounded-2xl p-4 flex items-start gap-3 text-xs text-sky-800 dark:text-sky-300">
                    <Info className="w-4 h-4 shrink-0 text-sky-500 mt-0.5" />
                    <div>
                      <strong>Güvenlik ve İzin Bildirimi:</strong> Personel hesap bilgilerinin değiştirilmesi işletme güvenliği açısından yönetici onayına tabidir. Gönderdiğiniz talep yönetici panelinde onaylandığında anında profilinize işlenecektir.
                    </div>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="pt-3 flex items-center justify-end gap-3">
                  {isAdmin ? (
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-6 py-3 rounded-2xl bg-[#0E1116] hover:bg-slate-800 text-white font-bold text-sm shadow-md hover:shadow-lg transition-all flex items-center gap-2 disabled:opacity-50 cursor-pointer active:scale-95"
                    >
                      <Save className="w-4 h-4 text-[#FF5400]" />
                      {submitting ? "Kaydediliyor..." : "Değişiklikleri Kaydet (Anında Uygula)"}
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={submitting || !!activePendingRequest}
                      className="px-6 py-3 rounded-2xl bg-[#FF5400] hover:bg-orange-600 text-white font-bold text-sm shadow-md hover:shadow-lg transition-all flex items-center gap-2 disabled:opacity-50 cursor-pointer active:scale-95"
                    >
                      <Send className="w-4 h-4" />
                      {submitting
                        ? "İletiliyor..."
                        : activePendingRequest
                        ? "Onay Bekleyen Talep Var"
                        : "Yönetici Onayına Gönder"}
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Arayüz ve Tasarım Seçimi Sekmesi */}
      {activeTab === "design" && (
        <div className="space-y-6">
          <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl p-6 sm:p-8 rounded-[28px] border border-slate-200/80 dark:border-slate-800 shadow-sm">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-100 text-orange-800 text-xs font-bold mb-3">
                <Palette className="w-3.5 h-3.5 text-orange-600" />
                <span>ÇİFT ARAYÜZ SİSTEMİ</span>
              </div>
              <h2 className="text-2xl font-black text-slate-900 dark:text-slate-100">
                Arayüz & Tasarım Tercihi
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
                Sistemimizde mevcut tasarımı bozmadan üç bağımsız modern arayüz mimarisi sunulmaktadır.
                İstediğiniz tasarımı seçebilir ve istediğiniz an buradan veya üst bardan tek tıkla değiştirebilirsiniz.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-8">
              {/* TASARIM 1: KLASİK KURUMSAL */}
              <div
                className={`p-6 rounded-3xl border-2 transition-all relative flex flex-col justify-between ${
                  currentDesign === "classic"
                    ? "border-orange-500 bg-orange-50/20 shadow-xl shadow-orange-500/10 ring-4 ring-orange-500/10"
                    : "border-slate-200 bg-white hover:border-slate-300 hover:shadow-md"
                }`}
              >
                {currentDesign === "classic" && (
                  <div className="absolute -top-3 right-6 px-3 py-1 rounded-full bg-orange-600 text-white text-[11px] font-black uppercase tracking-wider shadow-sm flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                    <span>ŞU AN KULLANILIYOR</span>
                  </div>
                )}

                <div>
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-slate-100 to-slate-200 text-slate-700 flex items-center justify-center border border-slate-300">
                      <Layout className="w-6 h-6 text-slate-700" />
                    </div>
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Tasarım 1</span>
                      <h3 className="text-lg font-black text-slate-900">Klasik Kurumsal Arayüz</h3>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed mb-5">
                    Mevcut ve alışık olduğunuz orijinal tasarım. Sol tarafta dikey navigasyon menüsü, açık renkli cam & mesh arka plan ve ferah geniş sayfa yerleşimi.
                  </p>

                  <ul className="space-y-2 text-xs text-slate-600 mb-6">
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                      <span>Sol tarafta sabit dikey menü (Desktop)</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                      <span>Açık renkli Liquid Mesh & Glass dokusu</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                      <span>Geleneksel mobil çekmece menü</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setUiDesignMode("classic");
                    setCurrentDesign("classic");
                    setMessage({ type: "success", text: "Klasik Kurumsal Arayüz aktif edildi." });
                  }}
                  disabled={currentDesign === "classic"}
                  className={`w-full py-3 px-4 rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                    currentDesign === "classic"
                      ? "bg-slate-100 text-slate-400 cursor-default"
                      : "bg-slate-900 hover:bg-slate-800 text-white shadow-md active:scale-95"
                  }`}
                >
                  {currentDesign === "classic" ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Aktif Tasarım</span>
                    </>
                  ) : (
                    <span>Klasik Tasarımı Seç ve Kullan</span>
                  )}
                </button>
              </div>

              {/* TASARIM 2: YENİ NESİL KOMUTA MERKEZİ & MOBİL DOCK */}
              <div
                className={`p-6 rounded-3xl border-2 transition-all relative flex flex-col justify-between ${
                  currentDesign === "nova"
                    ? "border-orange-500 bg-orange-50/20 shadow-xl shadow-orange-500/10 ring-4 ring-orange-500/10"
                    : "border-slate-200 bg-white hover:border-slate-300 hover:shadow-md"
                }`}
              >
                {currentDesign === "nova" && (
                  <div className="absolute -top-3 right-6 px-3 py-1 rounded-full bg-orange-600 text-white text-[11px] font-black uppercase tracking-wider shadow-sm flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                    <span>ŞU AN KULLANILIYOR</span>
                  </div>
                )}

                <div>
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-orange-500 to-rose-600 text-white flex items-center justify-center shadow-lg shadow-orange-500/20">
                      <Monitor className="w-6 h-6 text-white" />
                    </div>
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-orange-600">Tasarım 2 • Yeni</span>
                      <h3 className="text-lg font-black text-slate-900">Yeni Nesil Komuta & Mobil Dock</h3>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed mb-5">
                    Masaüstünde şık üst yatay komuta şeridi (Command-Deck) ve mobilde tek başparmakla kolay kontrol sağlayan alt uygulama çubuğu (Bottom Dock) ile baştan sona yeniden tasarlandı.
                  </p>

                  <ul className="space-y-2 text-xs text-slate-600 mb-6">
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                      <span>Üst yatay komuta güvertesi & hızlı modül kategorileri</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                      <span><strong>Mobilde:</strong> Sabit alt menü (App Dock) ve tek tıkla modül tablosu</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                      <span>Modern Plaza & Endüstriyel Karbon vurgular</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setUiDesignMode("nova");
                    setCurrentDesign("nova");
                    setMessage({ type: "success", text: "Yeni Nesil Komuta & Mobil Dock Arayüzü aktif edildi!" });
                  }}
                  disabled={currentDesign === "nova"}
                  className={`w-full py-3 px-4 rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                    currentDesign === "nova"
                      ? "bg-slate-100 text-slate-400 cursor-default"
                      : "bg-gradient-to-r from-orange-600 to-rose-600 hover:from-orange-700 hover:to-rose-700 text-white shadow-md active:scale-95"
                  }`}
                >
                  {currentDesign === "nova" ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Aktif Tasarım</span>
                    </>
                  ) : (
                    <span>Yeni Nesil Tasarımı Seç ve Kullan</span>
                  )}
                </button>
              </div>

              {/* TASARIM 3: APEX PRO (KARBON KOKPİT & TELEMETRİ) */}
              <div
                className={`p-6 rounded-3xl border-2 transition-all relative flex flex-col justify-between ${
                  currentDesign === "apex"
                    ? "border-orange-500 bg-slate-950 text-white shadow-xl shadow-orange-500/20 ring-4 ring-orange-500/20"
                    : "border-slate-800 bg-slate-900 text-slate-100 hover:border-orange-500/50 hover:shadow-lg"
                }`}
              >
                {currentDesign === "apex" && (
                  <div className="absolute -top-3 right-6 px-3 py-1 rounded-full bg-orange-600 text-white text-[11px] font-black uppercase tracking-wider shadow-sm flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                    <span>ŞU AN KULLANILIYOR</span>
                  </div>
                )}

                <div>
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#FF5400] to-amber-500 text-white flex items-center justify-center shadow-lg shadow-orange-500/30">
                      <Sparkles className="w-6 h-6 text-white" />
                    </div>
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-orange-400">Tasarım 3 • Özel</span>
                      <h3 className="text-lg font-black text-white">APEX PRO (Karbon Kokpit)</h3>
                    </div>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed mb-5">
                    Otomotiv & servis terminallerinden esinlenen derin karbon siyahı kokpit kabuğu, canlı telemetri üst şeridi ve yüksek kontrastlı turuncu odak çizgileriyle hızlı operasyon arayüzü.
                  </p>

                  <ul className="space-y-2 text-xs text-slate-300 mb-6">
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                      <span>Karanlık karbon üst telemetri & canlı saat/ping çubuğu</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                      <span>Yüksek yoğunluklu dar sol ray + ⌘K hızlı komut arama</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                      <span>Yarış turuncusu (#FF5400) aktif modül göstergeleri</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setUiDesignMode("apex");
                    setCurrentDesign("apex");
                    setMessage({ type: "success", text: "APEX PRO (Karbon Kokpit) arayüzü aktif edildi!" });
                  }}
                  disabled={currentDesign === "apex"}
                  className={`w-full py-3 px-4 rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                    currentDesign === "apex"
                      ? "bg-slate-800 text-slate-400 cursor-default"
                      : "bg-[#FF5400] hover:bg-orange-600 text-white shadow-md active:scale-95"
                  }`}
                >
                  {currentDesign === "apex" ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Aktif Tasarım</span>
                    </>
                  ) : (
                    <span>APEX PRO Tasarımını Seç</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Admin Requests Tab */}
      {isAdmin && activeTab === "requests" && (
        <div className="space-y-6">
          {/* Pending Requests */}
          <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl p-6 rounded-[28px] border border-slate-200/80 dark:border-slate-800 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <Clock className="w-5 h-5 text-amber-500" />
                  Onay Bekleyen Personel Talepleri
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Personel tarafından iletilen isim, e-posta veya telefon güncelleme taleplerini inceleyin.
                </p>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20">
                {pendingRequests.length} Bekleyen Talep
              </span>
            </div>

            {pendingRequests.length === 0 ? (
              <div className="text-center py-12 text-slate-400 dark:text-slate-500 text-sm">
                <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-500/40 mb-2" />
                Bekleyen herhangi bir personel güncelleme talebi bulunmuyor.
              </div>
            ) : (
              <div className="space-y-4">
                {pendingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40 hover:border-indigo-500/30 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-800 dark:text-slate-100">
                          {req.currentFullName}
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                          {req.roleName || "Personel"}
                        </span>
                        <span className="text-xs text-slate-400">
                          • {new Date(req.requestedAt).toLocaleString("tr-TR")}
                        </span>
                      </div>

                      {/* Comparison Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-1">
                        <div className="bg-rose-500/5 border border-rose-500/10 rounded-xl p-3 space-y-1">
                          <span className="font-semibold text-rose-600 dark:text-rose-400 block text-[11px] uppercase tracking-wider">
                            Mevcut Bilgiler:
                          </span>
                          <div><strong>Ad:</strong> {req.currentFullName}</div>
                          <div><strong>E-Posta:</strong> {req.currentEmail || "—"}</div>
                          <div><strong>Telefon:</strong> {req.currentPhone || "—"}</div>
                        </div>

                        <div className="bg-emerald-500/5 border border-emerald-500/10 rounded-xl p-3 space-y-1">
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400 block text-[11px] uppercase tracking-wider">
                            Talep Edilen Yeni Bilgiler:
                          </span>
                          <div>
                            <strong>Ad:</strong>{" "}
                            <span className={req.requestedFullName !== req.currentFullName ? "font-bold text-emerald-600 dark:text-emerald-400" : ""}>
                              {req.requestedFullName}
                            </span>
                          </div>
                          <div>
                            <strong>E-Posta:</strong>{" "}
                            <span className={req.requestedEmail !== req.currentEmail ? "font-bold text-emerald-600 dark:text-emerald-400" : ""}>
                              {req.requestedEmail || "—"}
                            </span>
                          </div>
                          <div>
                            <strong>Telefon:</strong>{" "}
                            <span className={req.requestedPhone !== req.currentPhone ? "font-bold text-emerald-600 dark:text-emerald-400" : ""}>
                              {req.requestedPhone || "—"}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Approve / Reject Buttons */}
                    <div className="flex sm:flex-col md:flex-row items-center gap-2 shrink-0">
                      <button
                        onClick={() => handleApproveRequest(req)}
                        className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm transition-all"
                      >
                        <Check className="w-4 h-4" />
                        Onayla & Uygula
                      </button>
                      <button
                        onClick={() => handleRejectRequest(req)}
                        className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/40 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all border border-rose-200 dark:border-rose-800/40"
                      >
                        <X className="w-4 h-4" />
                        Reddet
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Past Requests History */}
          {pastRequests.length > 0 && (
            <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl p-6 rounded-[28px] border border-slate-200/80 dark:border-slate-800 shadow-sm">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 mb-3">
                Geçmiş Talep Geçmişi
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-600 dark:text-slate-400">
                  <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-700 dark:text-slate-300">
                    <tr>
                      <th className="p-3 rounded-l-xl">Personel</th>
                      <th className="p-3">Talep Edilen Bilgi</th>
                      <th className="p-3">Durum</th>
                      <th className="p-3">Tarih</th>
                      <th className="p-3 rounded-r-xl">İşlem Yapan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {pastRequests.slice(0, 10).map((r) => (
                      <tr key={r.id}>
                        <td className="p-3 font-semibold text-slate-800 dark:text-slate-200">
                          {r.currentFullName}
                        </td>
                        <td className="p-3">
                          {r.requestedFullName} • {r.requestedPhone || r.requestedEmail || "—"}
                        </td>
                        <td className="p-3">
                          {r.status === "APPROVED" ? (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 text-[11px] font-semibold">
                              Onaylandı
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-600 text-[11px] font-semibold">
                              Reddedildi
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-slate-400">
                          {new Date(r.requestedAt).toLocaleDateString("tr-TR")}
                        </td>
                        <td className="p-3 text-slate-400">{r.reviewedBy || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. TAB: GÜVENLİK & SİLME ŞİFRESİ & 2FA */}
      {isAdmin && activeTab === "security" && (
        <div className="space-y-6 animate-in fade-in duration-300">
          {/* 1. KART: SİLME GÜVENLİK ŞİFRESİ (DELETE PIN) */}
          {/* Face ID / Biyometrik Şifresiz Giriş */}
          <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl p-6 sm:p-7 rounded-[28px] border border-slate-200/80 dark:border-slate-800 shadow-sm">
            <PasskeyManager />
          </div>

          <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl p-6 sm:p-7 rounded-[28px] border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <Lock className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                      Kritik İşlem & Silme Güvenlik Şifresi
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                      Tüm Silmelerde Zorunlu
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Personel silme, giriş-çıkış (mesai) kayıtlarını silme, cari hesap kartı ve hareket silme işlemlerinde istenen güvenlik şifresi.
                  </p>
                </div>
              </div>

              {/* Mevcut Şifre Gösterici */}
              <div className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <span className="text-xs font-semibold text-slate-500">Mevcut Şifre:</span>
                <span className="font-mono font-black text-slate-900 dark:text-slate-100 text-sm">
                  {showCurrentPin ? currentPin : "••••"}
                </span>
                <button
                  type="button"
                  onClick={() => setShowCurrentPin(!showCurrentPin)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  title={showCurrentPin ? "Şifreyi Gizle" : "Şifreyi Göster"}
                >
                  {showCurrentPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Bilgilendirme Kutusu */}
            <div className="p-4 rounded-2xl bg-amber-50/80 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/40 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-3">
              <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <strong>Güvenlik İlkesi:</strong> İlk kurulumda sistem varsayılan silme şifresi <strong>5858</strong> olarak ayarlanmıştır. Personellerin veya yetkisiz kişilerin yanlışlıkla veya kasti kayıt silmesini engellemek için bu şifreyi periyodik olarak buradan değiştirebilirsiniz.
              </div>
            </div>

            {/* Şifre Değiştirme Formu */}
            <form onSubmit={handleUpdateDeletePin} className="space-y-4 max-w-xl">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Şifreyi Güncelle</h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Mevcut Şifre</label>
                  <input
                    type="password"
                    required
                    placeholder="Eski şifre..."
                    value={oldPinInput}
                    onChange={(e) => setOldPinInput(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono font-bold focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Yeni Şifre</label>
                  <input
                    type="password"
                    required
                    placeholder="Yeni şifre..."
                    value={newPinInput}
                    onChange={(e) => setNewPinInput(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono font-bold focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Yeni Şifre Tekrar</label>
                  <input
                    type="password"
                    required
                    placeholder="Tekrar girin..."
                    value={confirmPinInput}
                    onChange={(e) => setConfirmPinInput(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono font-bold focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
              </div>

              {pinChangeMsg && (
                <div
                  className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                    pinChangeMsg.type === "success"
                      ? "bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/30 dark:border-emerald-800 dark:text-emerald-300"
                      : "bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/30 dark:border-rose-800 dark:text-rose-300"
                  }`}
                >
                  {pinChangeMsg.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  )}
                  <span>{pinChangeMsg.text}</span>
                </div>
              )}

              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-md transition-all active:scale-95 flex items-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>Silme Şifresini Kaydet</span>
              </button>
            </form>
          </div>

          {/* 2. KART: MICROSOFT AUTHENTICATOR (2FA TOTP) */}
          <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl p-6 sm:p-7 rounded-[28px] border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-sky-500/10 border border-sky-500/20 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                  <Smartphone className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                      Microsoft Authenticator (2FA İki Adımlı Doğrulama)
                    </h2>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        twoFactorConfig.isEnabled
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {twoFactorConfig.isEnabled ? "AKTİF KORUMA" : "KAPALI"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Yönetici (Admin) girişlerinde Microsoft Authenticator veya Google Authenticator ile 6 haneli doğrulama kodu istenir.
                  </p>
                </div>
              </div>

              {/* Aç / Kapa Butonu */}
              <button
                type="button"
                onClick={handleToggle2FA}
                className={`px-4 py-2.5 rounded-2xl font-bold text-xs flex items-center gap-2 transition-all shadow-sm active:scale-95 ${
                  twoFactorConfig.isEnabled
                    ? "bg-rose-600 hover:bg-rose-700 text-white"
                    : "bg-emerald-600 hover:bg-emerald-700 text-white"
                }`}
              >
                {twoFactorConfig.isEnabled ? (
                  <>
                    <ToggleRight className="w-5 h-5" />
                    <span>2FA Korumasını Kapat</span>
                  </>
                ) : (
                  <>
                    <ToggleLeft className="w-5 h-5" />
                    <span>2FA Korumasını Aç</span>
                  </>
                )}
              </button>
            </div>

            {/* Authenticator Eşleştirme ve QR Kod Alanı */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
              {/* Sol: QR Kod */}
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-center space-y-3">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                  Telefon ile QR Kodu Tarayın
                </span>
                <div className="w-48 h-48 mx-auto bg-white p-2.5 rounded-2xl shadow-md border border-slate-200 flex items-center justify-center">
                  <img
                    src={getTotpQrCodeUrl(twoFactorConfig.secret, twoFactorConfig.accountName || DEFAULT_2FA_ACCOUNT)}
                    alt="Microsoft Authenticator QR Code"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-700/60 text-slate-700 dark:text-slate-200 text-[11px] font-mono font-medium">
                  <Mail className="w-3.5 h-3.5 text-sky-600" />
                  <span>{twoFactorConfig.accountName || DEFAULT_2FA_ACCOUNT}</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Microsoft Authenticator uygulamasından &quot;+&quot; butonuna basıp QR kodu kameranızla okutun.
                </p>
              </div>

              {/* Sağ: Adım Adım Kurulum ve Manuel Kod */}
              <div className="md:col-span-2 space-y-4">
                <div className="p-4 rounded-2xl bg-sky-50/80 dark:bg-sky-950/20 border border-sky-200/80 dark:border-sky-900/40 text-xs text-sky-900 dark:text-sky-200 space-y-2">
                  <h4 className="font-bold flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    <span>Kurulum Adımları</span>
                  </h4>
                  <ol className="list-decimal list-inside space-y-1 text-[11px] text-sky-800 dark:text-sky-300">
                    <li>Akıllı telefonunuza <strong>Microsoft Authenticator</strong> uygulamasını indirin.</li>
                    <li>Uygulamayı açıp <strong>Hesap Ekle (+)</strong> &gt; <strong>Diğer Hesap</strong> seçeneğini seçin.</li>
                    <li>Soldaki QR kodu kamerayla tarayın veya aşağıdaki gizli anahtarı manuel girin.</li>
                    <li>Aşağıdaki test alanından uygulamanın ürettiği 6 haneli kodu test edin.</li>
                  </ol>
                </div>

                {/* Manuel Gizli Anahtar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Manuel Kurulum Gizli Anahtarı (Base32)
                    </label>
                    <span className="text-[10px] font-semibold text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/40 px-2 py-0.5 rounded-md">
                      Microsoft Authenticator Uyumlu
                    </span>
                  </div>
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={twoFactorConfig.secret}
                      className="flex-1 h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-mono font-bold tracking-wider text-slate-800 dark:text-slate-200"
                    />
                    <button
                      type="button"
                      onClick={handleCopySecret}
                      className="h-11 px-4 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/50 text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 shadow-sm transition-all active:scale-95"
                    >
                      {copiedSecret ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-600" />
                          <span>Kopyalandı</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          <span>Kopyala</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleGenerateNewSecret}
                      title="Yeni Geçerli Base32 Anahtar Üret"
                      className="h-11 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 transition-all active:scale-95"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Yeni Anahtar</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Microsoft Authenticator Base32 standardı gereği sadece A-Z ve 2-7 karakterlerini kabul eder (0, 1, 8, 9 içermez).
                  </p>
                </div>

                {/* Kod Doğrulama Testi */}
                <form onSubmit={handleTestTotp} className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Uygulamadaki 6 Haneli Kodu Test Edin
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={6}
                      placeholder="Örn: 123456"
                      value={testTotpInput}
                      onChange={(e) => setTestTotpInput(e.target.value.replace(/\D/g, ""))}
                      className="w-40 h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono font-bold text-center tracking-widest focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
                    />
                    <button
                      type="submit"
                      disabled={testTotpInput.length !== 6}
                      className="h-11 px-5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold text-xs shadow-md transition-all active:scale-95 flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Kodu Doğrula</span>
                    </button>
                  </div>

                  {testTotpResult && (
                    <div
                      className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 animate-in fade-in duration-200 ${
                        testTotpResult.type === "success"
                          ? "bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/30 dark:border-emerald-800 dark:text-emerald-300"
                          : "bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/30 dark:border-rose-800 dark:text-rose-300"
                      }`}
                    >
                      {testTotpResult.type === "success" ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                      )}
                      <span>{testTotpResult.text}</span>
                    </div>
                  )}
                </form>
              </div>
            </div>
          </div>

          {/* KART 4: SİSTEM BAKIM MODU (SUNUCU SEVİYESİNDE 503 KORUMASI) */}
          <div className="bg-white/80 dark:bg-slate-900/60 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-[#FF5400]">
                  <Wrench className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
                      Sistem Bakım Modu (503 Koruması)
                    </h2>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        maintenance.enabled
                          ? "bg-rose-100 text-rose-700 border border-rose-200"
                          : "bg-emerald-100 text-emerald-700 border border-emerald-200"
                      }`}
                    >
                      {maintenance.enabled ? "BAKIM AKTİF (503)" : "SİSTEM YAYINDA"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Büyük stok sayımı veya güncelleme sırasında yönetici dışındaki tüm personel ve müşteri (`/iade`) erişimlerini geri sayımlı bakım ekranına alır.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={savingMaintenance}
                onClick={() => handleSaveMaintenance({ enabled: !maintenance.enabled })}
                className={`px-4 py-2.5 rounded-2xl text-xs font-black transition flex items-center gap-2 shrink-0 ${
                  maintenance.enabled
                    ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                    : "bg-rose-600 hover:bg-rose-700 text-white"
                }`}
              >
                {maintenance.enabled ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                <span>{maintenance.enabled ? "Bakım Modunu Kapat" : "Bakım Modunu Aç"}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Bakım Başlığı</label>
                <input
                  type="text"
                  value={maintenance.title}
                  onChange={(e) => setMaintenance((p) => ({ ...p, title: e.target.value }))}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Tahmini Bitiş Tarihi &amp; Saati (Geri Sayım / Oto Kapanma)
                </label>
                <input
                  type="datetime-local"
                  value={maintenance.targetDate}
                  onChange={(e) => setMaintenance((p) => ({ ...p, targetDate: e.target.value }))}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Ziyaretçi / Personel Açıklaması</label>
              <textarea
                rows={2}
                value={maintenance.message}
                onChange={(e) => setMaintenance((p) => ({ ...p, message: e.target.value }))}
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={maintenance.showCountdown}
                    onChange={(e) => setMaintenance((p) => ({ ...p, showCountdown: e.target.checked }))}
                    className="rounded border-slate-300"
                  />
                  <span>Geri sayım sayacını göster</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={maintenance.autoDisable}
                    onChange={(e) => setMaintenance((p) => ({ ...p, autoDisable: e.target.checked }))}
                    className="rounded border-slate-300"
                  />
                  <span>Hedef saatte otomatik açılsın</span>
                </label>
              </div>

              <button
                type="button"
                disabled={savingMaintenance}
                onClick={() => handleSaveMaintenance()}
                className="h-10 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black flex items-center gap-2 disabled:opacity-50"
              >
                <Save className="w-4 h-4 text-[#FF5400]" />
                <span>{savingMaintenance ? "Kaydediliyor..." : "Bakım Ayarlarını Kaydet"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* System Tutorial Interactive Modal */}
      <SystemTutorialModal
        isOpen={isTutorialOpen}
        onClose={() => setIsTutorialOpen(false)}
      />
    </div>
  );
}
