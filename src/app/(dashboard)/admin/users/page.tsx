"use client";

import React, { useState, useEffect } from "react";
import { removeDeviceLock, getAllDeviceLocks, resetAttendanceToday } from "@/app/actions/deviceLocks";
import {
  getSystemUsers,
  getCachedSystemUsers,
  saveSystemUser,
  updateSystemUser,
  deleteSystemUser,
  SystemUser,
  UserPermissions,
  ALL_PERMISSIONS,
  STAFF_DEFAULT_PERMISSIONS,
  COUNTER_DEFAULT_PERMISSIONS,
  PasswordResetRequest,
  getPasswordResetRequests,
  approvePasswordResetRequest,
  rejectPasswordResetRequest,
  syncPasswordResetRequestsFromCloud,
} from "@/lib/app-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { verifyDeleteSecurityPinServer } from "@/lib/security-service";
import { saveDeletedUser, getDeletedUsersLog, restoreDeletedUser, getActiveUserName, DeletedUserLog } from "@/lib/audit-service";
import {
  UserPlus,
  Users,
  Shield,
  Trash2,
  CheckCircle2,
  X,
  Sparkles,
  Lock,
  Unlock,
  RotateCcw,
  Smartphone,
  ChevronDown,
  ChevronUp,
  ToggleLeft,
  ToggleRight,
  Eye,
  AlertTriangle,
  KeyRound,
  Send,
  Check,
  Clock,
  Camera,
  Maximize2,
  RefreshCw,
} from "lucide-react";
import {
  getAdminLoginLogs,
  deleteAdminLoginLog,
  clearAdminLoginLogs,
  getAdminLoginPhoto,
  AdminLoginLog,
} from "@/lib/admin-login-service";

// İzin tanımları — türkçe etiket + açıklama
const PERMISSION_DEFS: { key: keyof UserPermissions; label: string; desc: string; group: string }[] = [
  { key: "counter",     label: "Hızlı Satış & Stok Sorgu",   desc: "Tezgâhtan satış yapabilir, stok sorgulayabilir",    group: "Satış" },
  { key: "yedpa",       label: "Yedpa Şubesi",               desc: "Yedpa şubesi sayfasına erişebilir",                group: "Satış" },
  { key: "scanner",     label: "Barkodlu Stok Girişi",       desc: "Kamera/terminal ile barkod okutup stok girebilir", group: "Depo" },
  { key: "audit_staff", label: "Depo Stok Sayımı (Kör)",     desc: "Kör sayım yapabilir (Stok miktarını görmez)",      group: "Depo" },
  { key: "red_list",    label: "Kritik Stoklar & Sipariş",   desc: "Kritik stok listesini ve sipariş ekranını görebilir", group: "Yönetim" },
  { key: "inventory",   label: "Stok Listesi & Envanter",    desc: "Tüm envanteri görebilir, Excel indirebilir",       group: "Yönetim" },
  { key: "audit_admin", label: "Sayım Farkları",             desc: "Sayım farklarını onaylayabilir ve raporlayabilir",  group: "Yönetim" },
  { key: "accounts",    label: "Cari Hesaplar",              desc: "Müşteri ve tedarikçi cari bakiyelerini görebilir", group: "Finans" },
  { key: "users",       label: "Personel & Yetkiler",        desc: "Kullanıcı ekleyebilir, silebilir, yetki verebilir", group: "Admin" },
];

const GROUPS = ["Satış", "Depo", "Yönetim", "Finans", "Admin"];

function PermissionToggle({
  permKey,
  value,
  onChange,
  disabled,
}: {
  permKey: keyof UserPermissions;
  value: boolean;
  onChange: (key: keyof UserPermissions, val: boolean) => void;
  disabled?: boolean;
}) {
  const def = PERMISSION_DEFS.find((d) => d.key === permKey)!;
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(permKey, !value)}
      className={`w-full flex items-start justify-between gap-3 p-3 rounded-xl border transition-all text-left ${
        value
          ? "bg-emerald-50 border-emerald-200 hover:bg-emerald-100"
          : "bg-white/60 border-slate-200 hover:bg-white"
      } ${disabled ? "opacity-40 cursor-not-allowed" : "cursor-pointer"}`}
    >
      <div className="flex-1 min-w-0">
        <p className={`text-xs font-bold ${value ? "text-emerald-900" : "text-slate-700"}`}>{def.label}</p>
        <p className="text-[10px] text-slate-500 mt-0.5 leading-relaxed">{def.desc}</p>
      </div>
      {value ? (
        <ToggleRight className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
      ) : (
        <ToggleLeft className="w-5 h-5 text-slate-400 flex-shrink-0 mt-0.5" />
      )}
    </button>
  );
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<SystemUser[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [viewingUser, setViewingUser] = useState<SystemUser | null>(null);

  // Silme Güvenlik Stateleri
  const [deleteTargetUser, setDeleteTargetUser] = useState<SystemUser | null>(null);
  const [deleteUserPinInput, setDeleteUserPinInput] = useState("");
  const [deleteUserPinError, setDeleteUserPinError] = useState<string | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);

  const [formData, setFormData] = useState<any>({
    fullName: "",
    email: "",
    password: "",
    role: "staff" as SystemUser["role"],
    roleName: "Depo & Sayım Sorumlusu",
    status: "ACTIVE" as SystemUser["status"],
    permissions: { ...STAFF_DEFAULT_PERMISSIONS } as UserPermissions,
  });

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    Satış: true, Depo: true, Yönetim: false, Finans: false, Admin: false,
  });

  const [deviceLocks, setDeviceLocks] = useState<Record<string, string>>({});

  const [deletedLogs, setDeletedLogs] = useState<DeletedUserLog[]>([]);

  // Yönetici Giriş Güvenlik Fotoğraf Günlüğü
  const [adminLoginLogs, setAdminLoginLogs] = useState<AdminLoginLog[]>([]);
  const [selectedPhotoModal, setSelectedPhotoModal] = useState<AdminLoginLog | null>(null);
  const [isLoadingAdminLogs, setIsLoadingAdminLogs] = useState(false);
  const [isLoadingPhotoDetail, setIsLoadingPhotoDetail] = useState(false);

  // Şifre Sıfırlama Talepleri (Yönetici Onayı)
  const [resetRequests, setResetRequests] = useState<PasswordResetRequest[]>([]);
  const [approvingReq, setApprovingReq] = useState<PasswordResetRequest | null>(null);
  const [tempPasswordInput, setTempPasswordInput] = useState("1234");
  const [isApprovingLoading, setIsApprovingLoading] = useState(false);

  const loadAdminLogs = async () => {
    setIsLoadingAdminLogs(true);
    try {
      const logs = await getAdminLoginLogs();
      setAdminLoginLogs(logs);
    } catch {}
    setIsLoadingAdminLogs(false);
  };

  const handleOpenPhoto = async (log: AdminLoginLog) => {
    setSelectedPhotoModal(log);
    if (!log.photoBase64 && (log.hasPhoto || log.status === "SUCCESS")) {
      setIsLoadingPhotoDetail(true);
      try {
        const photo = await getAdminLoginPhoto(log.id);
        if (photo) {
          setSelectedPhotoModal((prev) => (prev && prev.id === log.id ? { ...prev, photoBase64: photo } : prev));
        }
      } catch {}
      setIsLoadingPhotoDetail(false);
    }
  };

  const loadResetRequests = async () => {
    try {
      await syncPasswordResetRequestsFromCloud();
    } catch {}
    setResetRequests(getPasswordResetRequests());
  };

  const loadUsers = async () => {
    setUsers(getCachedSystemUsers());
    setDeletedLogs(getDeletedUsersLog());
    await loadResetRequests();
    await loadAdminLogs();
    try {
      const freshUsers = await getSystemUsers();
      if (freshUsers && freshUsers.length > 0) {
        setUsers(freshUsers);
      }
    } catch {}
    try {
      const locksRes = await getAllDeviceLocks();
      if (locksRes.success && locksRes.data) {
        const map: Record<string, string> = {};
        locksRes.data.forEach((l: any) => {
          if (l.staff_name) map[l.staff_name.trim().toLowerCase()] = l.device_id;
        });
        setDeviceLocks(map);
      }
    } catch {}
  };

  useEffect(() => {
    loadUsers();
    const handleDeletedUpdate = () => setDeletedLogs(getDeletedUsersLog());
    const handleResetUpdate = () => loadResetRequests();
    const handleAdminLogsUpdate = () => loadAdminLogs();

    // Buluttan şifre taleplerini canlı yenile (Kota tasarrufu için 30 saniyede bir ve sekme açıkken)
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && !document.hidden) {
        loadResetRequests();
      }
    }, 30000);

    window.addEventListener("hkn_users_updated", loadUsers);
    window.addEventListener("hkn_users_deleted_updated", handleDeletedUpdate);
    window.addEventListener("hkn_password_reset_requests_updated", handleResetUpdate);
    window.addEventListener("hkn_admin_login_logged", handleAdminLogsUpdate);
    window.addEventListener("storage", handleResetUpdate);

    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel("hkn_stock_channel");
      channel.onmessage = (e) => {
        if (
          e.data?.type === "PASSWORD_RESET_REQUESTED" ||
          e.data?.type === "PASSWORD_RESET_APPROVED" ||
          e.data?.type === "PASSWORD_RESET_REJECTED"
        ) {
          loadResetRequests();
        }
      };
    } catch {}

    return () => {
      clearInterval(interval);
      window.removeEventListener("hkn_users_updated", loadUsers);
      window.removeEventListener("hkn_users_deleted_updated", handleDeletedUpdate);
      window.removeEventListener("hkn_password_reset_requests_updated", handleResetUpdate);
      window.removeEventListener("hkn_admin_login_logged", handleAdminLogsUpdate);
      window.removeEventListener("storage", handleResetUpdate);
      if (channel) channel.close();
    };
  }, []);

  const handleApproveReset = async () => {
    if (!approvingReq) return;
    setIsApprovingLoading(true);
    try {
      const activeAdmin = getActiveUserName() || "Yönetici";
      await approvePasswordResetRequest(approvingReq.id, activeAdmin, tempPasswordInput.trim());
      showToast(`"${approvingReq.userFullName}" için geçici şifre (${tempPasswordInput.trim()}) onaylandı.`);
      setApprovingReq(null);
      loadResetRequests();
      loadUsers();
    } catch {
      showToast("Şifre sıfırlanırken hata oluştu.");
    } finally {
      setIsApprovingLoading(false);
    }
  };

  const handleRejectReset = (req: PasswordResetRequest) => {
    const activeAdmin = getActiveUserName() || "Yönetici";
    rejectPasswordResetRequest(req.id, activeAdmin, "Yönetici tarafından reddedildi.");
    showToast(`"${req.userFullName}" şifre sıfırlama talebi reddedildi.`);
    loadResetRequests();
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const handleRoleChange = (role: SystemUser["role"]) => {
    const roleNames: Record<SystemUser["role"], string> = {
      admin: "Sistem Yöneticisi",
      staff: "Depo & Sayım Sorumlusu",
      counter: "Tezgâh Satış Görevlisi",
    };
    const defaultPerms =
      role === "admin"
        ? { ...ALL_PERMISSIONS }
        : role === "counter"
        ? { ...COUNTER_DEFAULT_PERMISSIONS }
        : { ...STAFF_DEFAULT_PERMISSIONS };

    setFormData({ ...formData, role, roleName: roleNames[role], permissions: defaultPerms });
  };

  const handlePermChange = (key: keyof UserPermissions, val: boolean) => {
    if (formData.role === "admin") return; // Admin her zaman tam yetkili
    setFormData((prev: any) => ({ ...prev, permissions: { ...prev.permissions, [key]: val } }));
  };

  
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.fullName || !formData.email || !formData.password) return;
    
    if (formData.id) {
       await updateSystemUser(formData);
       showToast(`"${formData.fullName}" başarıyla güncellendi.`);
    } else {
       await saveSystemUser(formData);
       showToast(`"${formData.fullName}" başarıyla eklendi. Artık hemen giriş yapabilir!`);
    }
    
    setIsModalOpen(false);
    loadUsers();
    setFormData({
      fullName: "", email: "", password: "",
      role: "staff", roleName: "Depo & Sayım Sorumlusu",
      status: "ACTIVE", permissions: { ...STAFF_DEFAULT_PERMISSIONS },
    });
  };

  const handleDelete = (user: SystemUser) => {
    setDeleteTargetUser(user);
    setDeleteUserPinInput("");
    setDeleteUserPinError(null);
  };

  const handleDeleteUserConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTargetUser) return;
    if (!(await verifyDeleteSecurityPinServer(deleteUserPinInput))) {
      setDeleteUserPinError("Hatalı Silme Güvenlik Şifresi! Lütfen geçerli silme şifresini giriniz (Varsayılan: 5858).");
      return;
    }

    setIsDeletingUser(true);
    setDeleteUserPinError(null);
    
    // Log deletion to history
    saveDeletedUser({
      id: deleteTargetUser.id,
      fullName: deleteTargetUser.fullName,
      email: deleteTargetUser.email,
      role: deleteTargetUser.roleName || deleteTargetUser.role,
      deletedAt: new Date().toISOString(),
      deletedBy: `${getActiveUserName()} (Yönetici)`
    });

    await deleteSystemUser(deleteTargetUser.id);
    setIsDeletingUser(false);

    showToast(`"${deleteTargetUser.fullName}" adlı personel sistemden kalıcı olarak silindi.`);
    setDeleteTargetUser(null);
    setDeleteUserPinInput("");
    setDeleteUserPinError(null);
    loadUsers();
  };

  const handleRestoreUser = async (log: DeletedUserLog) => {
    restoreDeletedUser(log.id);
    showToast(`"${log.fullName}" personel kaydı geri yüklendi.`);
    loadUsers();
  };

  const toggleGroup = (g: string) =>
    setExpandedGroups((prev) => ({ ...prev, [g]: !prev[g] }));

  const enabledCount = Object.values(formData.permissions).filter(Boolean).length;

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* Toast */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-slate-900 text-white shadow-2xl animate-in slide-in-from-bottom-5">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
          <span className="text-xs font-semibold">{toastMsg}</span>
        </div>
      )}

      {/* Başlık */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-200/80 border border-slate-300 text-slate-800 text-xs font-semibold mb-2">
            <Shield className="w-3.5 h-3.5 text-orange-600" />
            <span>KULLANICI & ROL YÖNETİMİ</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 flex items-center gap-3">
            <Users className="w-7 h-7 text-slate-900" />
            Personel ve Yetki Yönetimi
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Yeni personel hesabı oluşturun, her modül için erişim iznini ayrı ayrı belirleyin.
          </p>
        </div>
        <Button
          type="button"
          onClick={() => {
    setFormData({
      fullName: "", email: "", password: "",
      role: "staff", roleName: "Depo & Sayım Sorumlusu",
      status: "ACTIVE", permissions: { ...STAFF_DEFAULT_PERMISSIONS },
    });
    setIsModalOpen(true);
  }}
          className="gap-2 text-xs font-bold h-11 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white shadow-md shadow-slate-900/10"
        >
          <UserPlus className="w-4 h-4 stroke-[2.5]" />
          <span>Yeni Personel Ekle</span>
        </Button>
      </div>

      {/* ── YÖNETİCİ ONAYLI ŞİFRE SIFIRLAMA TALEPLERİ PANELİ ── */}
      {resetRequests.filter((r) => r.status === "PENDING").length > 0 && (
        <div className="p-6 rounded-3xl bg-amber-500/10 border-2 border-amber-500/30 text-slate-900 shadow-xl animate-in slide-in-from-top-2 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-md shadow-amber-500/25">
                <KeyRound className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-black text-slate-950">
                    Bekleyen Şifre Sıfırlama Talepleri
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[11px] font-mono font-black animate-pulse">
                    {resetRequests.filter((r) => r.status === "PENDING").length} Yeni Talep
                  </span>
                </div>
                <p className="text-xs text-amber-900/80 font-medium">
                  Personel giriş ekranından şifre sıfırlama talebinde bulundu. Geçici şifre atayarak onaylayabilirsiniz.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {resetRequests
              .filter((r) => r.status === "PENDING")
              .map((req) => (
                <div
                  key={req.id}
                  className="p-4 rounded-2xl bg-white border border-amber-200 shadow-sm flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-black text-slate-900 flex items-center gap-2">
                        <span>{req.userFullName}</span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold">
                          {req.userRoleName}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 font-mono mt-0.5">
                        Kullanıcı: <strong>@{req.userEmail}</strong>
                        {req.userPhone && ` • Tel: ${req.userPhone}`}
                      </div>
                      {req.note && (
                        <p className="text-xs text-amber-950 bg-amber-50 p-2 rounded-xl mt-2 border border-amber-100 italic">
                          "{req.note}"
                        </p>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 whitespace-nowrap">
                      {new Date(req.requestedAt).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setApprovingReq(req);
                        setTempPasswordInput("1234");
                      }}
                      className="flex-1 h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                      <span>Onayla & Şifre Ata</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRejectReset(req)}
                      className="h-9 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs border border-rose-200 transition-all active:scale-95"
                    >
                      Reddet
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Personel Tablosu */}
      <div className="rounded-3xl liquid-glass-card overflow-hidden">
        <div className="p-5 border-b border-slate-200/70 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-slate-500" />
            <h3 className="text-base font-extrabold text-slate-900">Mevcut Personeller</h3>
          </div>
          <span className="text-xs font-mono font-bold text-slate-500 bg-slate-100 px-3 py-1 rounded-full">{users.length} Kayıt</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/80 border-b border-slate-200 text-xs font-bold text-slate-600">
              <tr className="text-[10.5px] font-black uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <th className="px-3 py-3">Personel</th>
                <th className="px-3 py-3">Kullanıcı</th>
                <th className="px-3 py-3 hidden xl:table-cell">Telefon</th>
                <th className="px-3 py-3">Parola</th>
                <th className="px-3 py-3">Rol</th>
                <th className="px-3 py-3">İzinler</th>
                <th className="px-3 py-3 text-right">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const activePerms = Object.entries(u.permissions || {}).filter(([, v]) => v).length;
                const totalPerms = PERMISSION_DEFS.length;
                return (
                  <tr key={u.id} className="hover:bg-white/90 transition-colors">
                    <td className="px-3 py-3">
                      <span className="font-bold text-slate-900 block text-xs sm:text-sm whitespace-nowrap">{u.fullName}</span>
                      <span className="xl:hidden text-[10px] font-mono text-slate-400 block">{u.phone || ""}</span>
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-slate-700 whitespace-nowrap">{u.email}</td>
                    <td className="px-3 py-3 text-xs text-slate-600 font-mono hidden xl:table-cell whitespace-nowrap">{u.phone || "—"}</td>
                    <td className="px-3 py-3 text-xs">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[10.5px] font-bold border border-slate-200 whitespace-nowrap">
                        <Lock className="w-3 h-3 text-slate-500 shrink-0" />
                        Korumalı
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <span className={`inline-block px-2 py-0.5 rounded-md text-[10.5px] font-bold whitespace-nowrap ${
                        u.role === "admin" ? "bg-purple-50 text-purple-800 border border-purple-200" :
                        u.role === "counter" ? "bg-blue-50 text-blue-800 border border-blue-200" :
                        "bg-orange-50 text-orange-800 border border-orange-200"
                      }`}>
                        {u.roleName}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1.5">
                        <div className="hidden xl:block flex-1 h-1.5 rounded-full bg-slate-200 max-w-[60px] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-500 transition-all"
                            style={{ width: `${(activePerms / totalPerms) * 100}%` }}
                          />
                        </div>
                        <span className="text-xs font-bold text-slate-700 font-mono">{activePerms}/{totalPerms}</span>
                        <button
                          type="button"
                          onClick={() => setViewingUser(u)}
                          className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700"
                          title="İzinleri Görüntüle"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                      {u.email !== "admin@hknotomotiv.com" && u.email !== "onur" && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setFormData(u);
                              setIsModalOpen(true);
                            }}
                            className="h-7 px-2 text-[11px] text-blue-600 hover:bg-blue-50 border-blue-200"
                          >
                            Düzenle
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              const updatedUser = { ...u, is_suspended: !u.is_suspended };
                              await updateSystemUser(updatedUser);
                              loadUsers();
                            }}
                            className={`h-7 px-2 text-[11px] ${u.is_suspended ? 'text-green-600 hover:bg-green-50 border-green-200' : 'text-amber-600 hover:bg-amber-50 border-amber-200'}`}
                          >
                            {u.is_suspended ? 'Aktifleştir' : 'Dondur'}
                          </Button>
                          {(() => {
                            const isLocked = !!deviceLocks[u.fullName.trim().toLowerCase()];
                            return (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={async () => {
                                    if (confirm(`"${u.fullName}" adlı personelin cihaz kilidini kaldırmak istiyor musunuz?\n\nKilit kaldırıldığında personel yeni bir telefondan QR okutarak sorunsuz giriş yapabilecektir.`)) {
                                      const res = await removeDeviceLock(u.fullName);
                                      if (res.success) {
                                        showToast(`"${u.fullName}" için cihaz kilidi başarıyla kaldırıldı.`);
                                        loadUsers();
                                      } else {
                                        alert("Cihaz kilidi kaldırılamadı: " + (res.error || "Bilinmeyen hata"));
                                      }
                                    }
                                  }}
                                  className={`h-8 px-2.5 text-xs font-semibold gap-1 ${
                                    isLocked
                                      ? 'text-amber-700 bg-amber-50 hover:bg-amber-100 border-amber-300'
                                      : 'text-slate-500 hover:bg-slate-50 border-slate-200'
                                  }`}
                                  title={isLocked ? "Cihaz Kilidi Aktif (Kaldırmak için tıklayın)" : "Cihaz Kilidi Yok (Serbest)"}
                                >
                                  {isLocked ? <Lock className="w-3.5 h-3.5 text-amber-600" /> : <Unlock className="w-3.5 h-3.5 text-slate-400" />}
                                  <span className="hidden sm:inline">{isLocked ? "Kilitli" : "Serbest"}</span>
                                </Button>

                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={async () => {
                                    if (confirm(`"${u.fullName}" adlı personelin BUGÜNKÜ giriş/çıkış yoklama kaydını sıfırlamak istiyor musunuz?\n\n(Bu işlem personelin bugün sıfırdan yeniden giriş yapabilmesini sağlar.)`)) {
                                      const res = await resetAttendanceToday(u.fullName);
                                      showToast(`"${u.fullName}" için bugünkü yoklama sıfırlandı.`);
                                    }
                                  }}
                                  className="h-7 px-2 text-xs text-indigo-600 hover:bg-indigo-50 border-indigo-200"
                                  title="Bugünkü Yoklama Kaydını Sıfırla"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </Button>
                              </>
                            );
                          })()}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleDelete(u)}
                            className="h-7 px-2 text-xs text-rose-600 hover:bg-rose-50 border-rose-200"
                            title="Personeli Şifreyle Sil"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </>
                      )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* YÖNETİCİ GİRİŞ GÜVENLİK GÜNLÜĞÜ (FOTOĞRAFLI GİRİŞLER) */}
      <div className="bg-white/80 dark:bg-slate-900/60 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-[#FF5400] shadow-sm">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-black text-slate-900 dark:text-white">
                  Yönetici Giriş Güvenlik Günlüğü
                </h2>
                <span className="text-xs font-mono font-bold text-orange-700 bg-orange-100 px-2.5 py-0.5 rounded-full">
                  {adminLoginLogs.length} Giriş Kaydı
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Tam yetkili yöneticilerin oturum açma anında çekilen güvenlik fotoğrafları, tarih, saat ve cihaz kayıtları.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isLoadingAdminLogs}
              onClick={loadAdminLogs}
              className="h-9 px-3 text-xs font-semibold gap-1.5 rounded-xl border-slate-200"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingAdminLogs ? "animate-spin" : ""}`} />
              <span>Yenile</span>
            </Button>
            {adminLoginLogs.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  if (confirm("Tüm yönetici giriş güvenlik fotoğraflarını ve geçmiş kayıtları temizlemek istiyor musunuz?")) {
                    await clearAdminLoginLogs();
                    loadAdminLogs();
                    showToast("Yönetici giriş güvenlik günlüğü temizlendi.");
                  }
                }}
                className="h-9 px-3 text-xs text-rose-600 hover:bg-rose-50 border-rose-200 rounded-xl"
              >
                <Trash2 className="w-3.5 h-3.5 mr-1" />
                <span>Günlüğü Temizle</span>
              </Button>
            )}
          </div>
        </div>

        {adminLoginLogs.length === 0 ? (
          <div className="py-12 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50">
            <Camera className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-bold text-slate-700">Henüz Kayıtlı Yönetici Girişi Yok</p>
            <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
              Tam yetkili bir yönetici (admin) hesabıyla giriş yapıldığında güvenlik kamerası ile çekilen fotoğraflar burada listelenecektir.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-black uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-4">Güvenlik Fotoğrafı</th>
                  <th className="py-3 px-4">Yönetici</th>
                  <th className="py-3 px-4">Giriş Zamanı</th>
                  <th className="py-3 px-4">Cihaz / Ortam</th>
                  <th className="py-3 px-4">Doğrulama Durumu</th>
                  <th className="py-3 px-4 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {adminLoginLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 px-4">
                      {log.photoBase64 || log.hasPhoto ? (
                        <button
                          type="button"
                          onClick={() => handleOpenPhoto(log)}
                          className="relative group w-14 h-14 rounded-xl overflow-hidden border-2 border-orange-500/40 hover:border-orange-500 shadow-sm transition flex items-center justify-center bg-orange-50/80 cursor-pointer text-[#FF5400]"
                          title="Fotoğrafı incele"
                        >
                          {log.photoBase64 ? (
                            <img
                              src={log.photoBase64}
                              alt={log.fullName}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                          ) : (
                            <Camera className="w-6 h-6 group-hover:scale-110 transition-transform" />
                          )}
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                            <Maximize2 className="w-4 h-4" />
                          </div>
                        </button>
                      ) : (
                        <div className="w-14 h-14 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center text-slate-400">
                          <Camera className="w-4 h-4 opacity-40 mb-0.5" />
                          <span className="text-[9px] font-mono">Yok</span>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-900 dark:text-white block text-sm">
                        {log.fullName}
                      </span>
                      <span className="text-xs font-mono text-slate-500">{log.email}</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block font-mono">
                        {log.timeFormatted}
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono">
                        {log.dateFormatted}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                        {log.deviceInfo || "Web Tarayıcı"}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      {log.status === "SUCCESS" && (log.photoBase64 || log.hasPhoto) ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          Fotoğraflı Giriş
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                          Fotoğrafsız Giriş
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          if (confirm(`Bu giriş kaydını silmek istediğinize emin misiniz?`)) {
                            await deleteAdminLoginLog(log.id);
                            loadAdminLogs();
                            showToast("Giriş kaydı silindi.");
                          }
                        }}
                        className="h-8 px-2 text-xs text-rose-600 hover:bg-rose-50 border-rose-200 rounded-lg"
                        title="Kaydı Sil"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* SİLİNEN PERSONELLER GEÇMİŞİ */}
      {deletedLogs.length > 0 && (
        <div className="bg-white/70 dark:bg-slate-900/50 backdrop-blur-md border border-rose-200/50 dark:border-rose-900/30 rounded-3xl p-6 sm:p-8">
          <div className="flex items-center justify-between mb-6">
            <div className="flex flex-col">
              <h2 className="text-xl font-black text-rose-900 dark:text-rose-100 flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-rose-500" />
                Silinen Personeller Geçmişi ({deletedLogs.length} Kayıt)
              </h2>
              <p className="text-sm text-slate-500">Sistemden silinen personel hesapları ve işlemi gerçekleştiren yönetici kayıtları.</p>
            </div>
          </div>
          
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-slate-100 dark:border-slate-800">
                  <th className="py-3 px-4 font-bold text-slate-400 text-xs uppercase tracking-wider">Silinen Personel</th>
                  <th className="py-3 px-4 font-bold text-slate-400 text-xs uppercase tracking-wider">Rolü</th>
                  <th className="py-3 px-4 font-bold text-slate-400 text-xs uppercase tracking-wider">Silinme Tarihi</th>
                  <th className="py-3 px-4 font-bold text-slate-400 text-xs uppercase tracking-wider">Silen Yetkili</th>
                  <th className="py-3 px-4 font-bold text-slate-400 text-xs uppercase tracking-wider text-right">İşlem</th>
                </tr>
              </thead>
              <tbody>
                {deletedLogs.map((log) => (
                  <tr key={`${log.id}-${log.deletedAt}`} className="border-b border-slate-50 dark:border-slate-800/50 hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors">
                    <td className="py-4 px-4 font-bold text-slate-700 dark:text-slate-300">
                      {log.fullName}
                      {log.email && <span className="block text-[11px] font-mono text-slate-400 font-normal">{log.email}</span>}
                    </td>
                    <td className="py-4 px-4">
                      <span className="inline-flex items-center px-2 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                        {log.role}
                      </span>
                    </td>
                    <td className="py-4 px-4 text-sm text-slate-500 font-mono">
                      {new Date(log.deletedAt).toLocaleString("tr-TR")}
                    </td>
                    <td className="py-4 px-4 text-sm font-semibold text-rose-600 dark:text-rose-400">
                      {log.deletedBy}
                    </td>
                    <td className="py-4 px-4 text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleRestoreUser(log)}
                        className="h-8 px-3 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-emerald-200 gap-1.5 rounded-xl"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Geri Al</span>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* İZİN GÖRÜNTÜLEME MODALI */}
      {viewingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-lg rounded-3xl liquid-glass-modal p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{viewingUser.fullName}</h3>
                <p className="text-xs text-slate-500">{viewingUser.roleName} • İzin Listesi</p>
              </div>
              <button type="button" onClick={() => setViewingUser(null)} className="p-2 rounded-xl hover:bg-slate-100 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2">
              {PERMISSION_DEFS.map((def) => {
                const hasIt = viewingUser.permissions?.[def.key] ?? false;
                return (
                  <div key={def.key} className={`flex items-center justify-between p-3 rounded-xl border ${hasIt ? "bg-emerald-50 border-emerald-200" : "bg-slate-50 border-slate-200"}`}>
                    <div>
                      <p className={`text-xs font-bold ${hasIt ? "text-emerald-900" : "text-slate-500"}`}>{def.label}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">{def.group}</p>
                    </div>
                    {hasIt ? (
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">Açık</span>
                    ) : (
                      <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">Kapalı</span>
                    )}
                  </div>
                );
              })}
            </div>
            <Button type="button" onClick={() => setViewingUser(null)} className="w-full h-11 rounded-xl bg-slate-900 text-white font-bold">
              Kapat
            </Button>
          </div>
        </div>
      )}

      {/* YENİ PERSONEL EKLEME / DÜZENLEME MODALI */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-2xl rounded-3xl liquid-glass-modal p-6 sm:p-8 space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {formData.id ? "Personel Hesabını Düzenle" : "Yeni Personel Hesabı Oluştur"}
                </h3>
                <p className="text-xs text-slate-500">Kullanıcı bilgileri ve modül erişim izinlerini belirleyin</p>
              </div>
              <button type="button" onClick={() => setIsModalOpen(false)} className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-5">
              {/* Temel Bilgiler */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Personel Adı Soyadı *</label>
                  <Input required placeholder="Ad ve soyad giriniz" value={formData.fullName} onChange={(e) => setFormData({ ...formData, fullName: e.target.value })} className="h-10 liquid-glass-input text-xs" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Kullanıcı Adı / E-Posta *</label>
                  <Input required placeholder="Kullanıcı adı veya e-posta" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} className="h-10 liquid-glass-input text-xs font-mono" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Giriş Parolası *</label>
                  <Input type="text" required placeholder="••••••••" value={formData.password} onChange={(e) => setFormData({ ...formData, password: e.target.value })} className="h-10 liquid-glass-input text-xs font-mono" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Telefon Numarası</label>
                  <Input placeholder="0532 123 45 67" value={formData.phone || ""} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} className="h-10 liquid-glass-input text-xs font-mono" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Temel Rol</label>
                  <select value={formData.role} onChange={(e) => handleRoleChange(e.target.value as SystemUser["role"])} className="w-full h-10 rounded-xl liquid-glass-input px-3 text-xs text-slate-900 font-bold outline-none">
                    <option value="staff">Depo & Sayım Sorumlusu</option>
                    <option value="counter">Tezgâh Satış Görevlisi</option>
                    <option value="admin">Sistem Yöneticisi (Tam Yetkili)</option>
                  </select>
                </div>
              </div>

              {/* İzin Bölümü */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4 text-orange-600" />
                    <span className="text-sm font-extrabold text-slate-900">Modül Erişim İzinleri</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded-full ${
                      formData.role === "admin" ? "bg-purple-100 text-purple-700" : "bg-slate-100 text-slate-600"
                    }`}>
                      {formData.role === "admin" ? "Tüm İzinler (Admin)" : `${enabledCount} / ${PERMISSION_DEFS.length} Açık`}
                    </span>
                  </div>
                </div>

                {formData.role === "admin" ? (
                  <div className="p-4 rounded-2xl bg-purple-50 border border-purple-200 text-center">
                    <Sparkles className="w-5 h-5 text-purple-600 mx-auto mb-1" />
                    <p className="text-xs font-bold text-purple-800">Sistem Yöneticisi tüm modüllere tam erişime sahiptir.</p>
                    <p className="text-[10px] text-purple-600 mt-0.5">İzinler ayrıca kısıtlanamaz.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {GROUPS.map((group) => {
                      const groupPerms = PERMISSION_DEFS.filter((d) => d.group === group);
                      const anyEnabled = groupPerms.some((d) => formData.permissions[d.key]);
                      const isOpen = expandedGroups[group];
                      return (
                        <div key={group} className="rounded-2xl border border-slate-200 overflow-hidden">
                          <button
                            type="button"
                            onClick={() => toggleGroup(group)}
                            className="w-full flex items-center justify-between p-3.5 bg-slate-50/80 hover:bg-slate-100/80 transition-colors"
                          >
                            <div className="flex items-center gap-2">
                              <span className={`w-2 h-2 rounded-full ${anyEnabled ? "bg-emerald-500" : "bg-slate-300"}`} />
                              <span className="text-xs font-extrabold text-slate-900">{group}</span>
                              <span className="text-[10px] text-slate-500">
                                ({groupPerms.filter((d) => formData.permissions[d.key]).length}/{groupPerms.length})
                              </span>
                            </div>
                            {isOpen ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                          </button>
                          {isOpen && (
                            <div className="p-3 space-y-2 bg-white/60">
                              {groupPerms.map((def) => (
                                <PermissionToggle
                                  key={def.key}
                                  permKey={def.key}
                                  value={formData.permissions[def.key]}
                                  onChange={handlePermChange}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-3 border-t border-slate-200">
                <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)} className="w-1/2 h-11 rounded-xl bg-white border-slate-200">
                  Vazgeç
                </Button>
                <Button type="submit" className="w-1/2 h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold">
                  {formData.id ? "Değişiklikleri Kaydet" : "Hesabı Aç & Kaydet"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PERSONEL SİLME GÜVENLİK MODALI */}
      {deleteTargetUser && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 w-full max-w-md shadow-2xl space-y-4 border border-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Personel Hesabını Sil</h3>
                  <p className="text-xs text-slate-500">Kritik Silme Güvenlik Onayı</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDeleteTargetUser(null);
                  setDeleteUserPinInput("");
                  setDeleteUserPinError(null);
                }}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Personel Adı:</span>
                <span className="font-bold text-slate-900">{deleteTargetUser.fullName}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Kullanıcı Adı / E-Posta:</span>
                <span className="font-semibold text-slate-800">{deleteTargetUser.email}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Görevi / Rolü:</span>
                <span className="font-semibold text-slate-700">{deleteTargetUser.roleName || deleteTargetUser.role}</span>
              </div>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl text-[11px] text-amber-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <span>Bu personelin hesabı ve cihaz kilidi kalıcı olarak silinecektir. Devam etmek için yönetici silme güvenlik şifresini giriniz.</span>
            </div>

            <form onSubmit={handleDeleteUserConfirm} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-800 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-slate-500" />
                    <span>Silme Güvenlik Şifresi *</span>
                  </span>
                  <span className="text-[10px] text-slate-400">Varsayılan: 5858</span>
                </label>
                <Input
                  autoFocus
                  required
                  type="password"
                  placeholder="Silme şifresini giriniz..."
                  value={deleteUserPinInput}
                  onChange={(e) => {
                    setDeleteUserPinInput(e.target.value);
                    if (deleteUserPinError) setDeleteUserPinError(null);
                  }}
                  className="h-11 rounded-xl text-xs font-mono font-bold border-slate-300 focus:border-rose-500 focus:ring-rose-500/20"
                />
              </div>

              {deleteUserPinError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700">
                  {deleteUserPinError}
                </div>
              )}

              <div className="flex gap-2 pt-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setDeleteTargetUser(null);
                    setDeleteUserPinInput("");
                    setDeleteUserPinError(null);
                  }}
                  className="w-1/2 h-11 rounded-xl bg-white border-slate-200 text-xs font-bold"
                >
                  Vazgeç
                </Button>
                <Button
                  type="submit"
                  disabled={isDeletingUser || !deleteUserPinInput.trim()}
                  className="w-1/2 h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
                >
                  {isDeletingUser ? "Siliniyor..." : "Personeli Onayla ve Sil"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── ŞİFRE SIFIRLAMA ONAY VE GEÇİCİ ŞİFRE BELİRLEME MODALI ── */}
      {approvingReq && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    Şifre Sıfırlamayı Onayla
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    {approvingReq.userFullName} ({approvingReq.userRoleName})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setApprovingReq(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
                <div>Personel: <strong>{approvingReq.userFullName}</strong></div>
                <div>Kullanıcı Adı: <strong className="font-mono text-slate-800">@{approvingReq.userEmail}</strong></div>
                {approvingReq.note && (
                  <div className="italic text-slate-500 pt-1 border-t border-slate-200">
                    "{approvingReq.note}"
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                  Personele Atanacak Geçici Şifre *
                </label>
                <div className="flex items-center gap-2">
                  <Input
                    type="text"
                    required
                    value={tempPasswordInput}
                    onChange={(e) => setTempPasswordInput(e.target.value)}
                    placeholder="Geçici şifre belirleyin"
                    className="h-11 rounded-xl text-base font-mono font-black text-slate-900 border-slate-300 focus:border-emerald-500 text-center"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setTempPasswordInput(Math.floor(1000 + Math.random() * 9000).toString())}
                    className="h-11 px-3 text-xs font-bold rounded-xl whitespace-nowrap bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700"
                  >
                    Rastgele
                  </Button>
                </div>
                <p className="text-[11px] text-slate-400">
                  Onayladığınızda personelin şifresi anında bu şifreyle güncellenecek ve personelin ekranına yansıtılacaktır.
                </p>
              </div>

              <div className="flex gap-2 pt-3 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setApprovingReq(null)}
                  className="w-1/3 h-11 rounded-xl bg-white border-slate-200 text-xs font-bold text-slate-600"
                >
                  Vazgeç
                </Button>
                <Button
                  type="button"
                  disabled={isApprovingLoading || !tempPasswordInput.trim()}
                  onClick={handleApproveReset}
                  className="w-2/3 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20"
                >
                  {isApprovingLoading ? "Onaylanıyor..." : "Onayla & Şifreyi Ata"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* YÖNETİCİ GİRİŞ FOTOĞRAFI BÜYÜTÜLMÜŞ İNCELEME MODALI */}
      {selectedPhotoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md animate-in fade-in-50">
          <div className="relative w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Camera className="w-4 h-4 text-[#FF5400]" />
                  <span>Giriş Güvenlik Fotoğrafı</span>
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedPhotoModal.fullName} ({selectedPhotoModal.email})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPhotoModal(null)}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isLoadingPhotoDetail ? (
              <div className="rounded-2xl border border-slate-200 p-12 text-center text-slate-500 flex flex-col items-center justify-center">
                <RefreshCw className="w-8 h-8 animate-spin text-[#FF5400] mb-2" />
                <p className="text-xs font-mono">Fotoğraf yükleniyor...</p>
              </div>
            ) : selectedPhotoModal.photoBase64 ? (
              <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-black flex items-center justify-center aspect-square shadow-inner">
                <img
                  src={selectedPhotoModal.photoBase64}
                  alt={selectedPhotoModal.fullName}
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-slate-400">
                <Camera className="w-8 h-8 mx-auto mb-2 opacity-40" />
                <p className="text-xs">Bu girişte kamera fotoğrafı kaydedilmemiş (Fotoğrafsız geçiş).</p>
              </div>
            )}

            <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3 text-xs space-y-1.5 font-mono text-slate-600 dark:text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-400">Tarih & Saat:</span>
                <span className="font-bold text-slate-800 dark:text-white">
                  {selectedPhotoModal.dateFormatted} • {selectedPhotoModal.timeFormatted}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Cihaz / Ortam:</span>
                <span>{selectedPhotoModal.deviceInfo || "Web Tarayıcı"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Doğrulama:</span>
                <span
                  className={`font-bold ${
                    selectedPhotoModal.status === "SUCCESS" ? "text-emerald-600" : "text-amber-600"
                  }`}
                >
                  {selectedPhotoModal.status === "SUCCESS"
                    ? "Fotoğraflı Onaylandı"
                    : "Fotoğrafsız Geçildi"}
                </span>
              </div>
              {selectedPhotoModal.note && (
                <div className="pt-1 text-[11px] text-slate-500 italic border-t border-slate-200/60">
                  {selectedPhotoModal.note}
                </div>
              )}
            </div>

            <Button
              type="button"
              onClick={() => setSelectedPhotoModal(null)}
              className="w-full h-11 rounded-xl bg-slate-900 hover:bg-black text-white font-bold"
            >
              Kapat
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
