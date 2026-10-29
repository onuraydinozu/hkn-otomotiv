"use client";

import { createClient } from "./supabase/client";
import { getDeletedUserIds } from "./audit-service";
import {
  getCloudUsersAction,
  upsertCloudUserAction,
  deleteCloudUserAction,
} from "@/app/actions/users";

export interface UserPermissions {
  counter: boolean;       // Hızlı Satış & Stok Sorgu
  yedpa: boolean;         // Yedpa Şubesi
  scanner: boolean;       // Barkodlu Stok Girişi
  audit_staff: boolean;   // Depo Stok Sayımı (Kör)
  red_list: boolean;      // Kritik Stoklar
  inventory: boolean;     // Stok Listesi & Envanter
  audit_admin: boolean;   // Sayım Farkları
  accounts: boolean;      // Cari Hesaplar
  users: boolean;         // Personel & Yetkiler
}

export const ALL_PERMISSIONS: UserPermissions = {
  counter: true,
  yedpa: true,
  scanner: true,
  audit_staff: true,
  red_list: true,
  inventory: true,
  audit_admin: true,
  accounts: true,
  users: true,
};

export const STAFF_DEFAULT_PERMISSIONS: UserPermissions = {
  counter: true,
  yedpa: true,
  scanner: true,
  audit_staff: true,
  red_list: false,
  inventory: false,
  audit_admin: false,
  accounts: false,
  users: false,
};

export const COUNTER_DEFAULT_PERMISSIONS: UserPermissions = {
  counter: true,
  yedpa: true,
  scanner: false,
  audit_staff: false,
  red_list: false,
  inventory: false,
  audit_admin: false,
  accounts: false,
  users: false,
};

export interface SystemUser {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  password: string;
  role: "admin" | "staff" | "counter";
  roleName: string;
  status: "ACTIVE" | "PASSIVE";
  createdAt: string;
  is_suspended?: boolean;
  permissions: UserPermissions;
}

export const DEFAULT_USERS: SystemUser[] = [
  {
    id: "u-1",
    fullName: "Onur Aydın",
    email: "onur",
    phone: "0532 000 58 58",
    password: "58",
    role: "admin",
    roleName: "Sistem Yöneticisi",
    status: "ACTIVE",
    createdAt: "2026-01-01",
    permissions: ALL_PERMISSIONS,
  },
  {
    id: "u-1789631497352",
    fullName: "Hakan Aydın",
    email: "hakan",
    phone: "0532 100 34 58",
    password: "1",
    role: "admin",
    roleName: "Sistem Yöneticisi",
    status: "ACTIVE",
    createdAt: "2026-09-17T07:51:37.402807+00:00",
    permissions: ALL_PERMISSIONS,
  },
  {
    id: "u-1789636702059",
    fullName: "Yedpa Şube",
    email: "yedpa",
    phone: "0216 471 00 34",
    password: "3480",
    role: "admin",
    roleName: "Sistem Yöneticisi",
    status: "ACTIVE",
    createdAt: "2026-09-17T09:18:22.141087+00:00",
    permissions: ALL_PERMISSIONS,
  },
  {
    id: "u-nurbanu",
    fullName: "Nur banu",
    email: "nurbanu",
    phone: "0535 222 33 44",
    password: "1",
    role: "staff",
    roleName: "Depo & Sayım Sorumlusu",
    status: "ACTIVE",
    createdAt: "2026-09-16T20:32:49.198913+00:00",
    permissions: {
      counter: true,
      yedpa: true,
      scanner: true,
      audit_staff: true,
      red_list: true,
      inventory: true,
      audit_admin: false,
      accounts: true,
      users: false,
    },
  },
  {
    id: "u-1789591418132",
    fullName: "a",
    email: "a",
    phone: "0544 111 22 33",
    password: "a",
    role: "staff",
    roleName: "Depo & Sayım Sorumlusu",
    status: "ACTIVE",
    createdAt: "2026-09-16T20:43:38.159627+00:00",
    permissions: {
      counter: true,
      yedpa: true,
      scanner: true,
      audit_staff: true,
      red_list: true,
      inventory: true,
      audit_admin: false,
      accounts: true,
      users: false,
    },
  },
  {
    id: "u-d-staff",
    fullName: "d",
    email: "d",
    phone: "0544 222 33 44",
    password: "d",
    role: "staff",
    roleName: "Depo & Sayım Sorumlusu",
    status: "ACTIVE",
    createdAt: "2026-09-18T10:00:00.000Z",
    permissions: {
      counter: true,
      yedpa: true,
      scanner: true,
      audit_staff: true,
      red_list: true,
      inventory: true,
      audit_admin: false,
      accounts: true,
      users: false,
    },
  },
  {
    id: "u-1789638487182",
    fullName: "denemee",
    email: "deneme",
    phone: "0542 333 44 55",
    password: "1",
    role: "staff",
    roleName: "Depo & Sayım Sorumlusu",
    status: "ACTIVE",
    createdAt: "2026-09-17T09:48:07.238966+00:00",
    permissions: {
      counter: true,
      yedpa: false,
      scanner: true,
      audit_staff: true,
      red_list: false,
      inventory: false,
      audit_admin: false,
      accounts: false,
      users: false,
    },
  },
  {
    id: "u-2",
    fullName: "Ahmet Depo Yetkilisi",
    email: "depo@hknotomotiv.com",
    phone: "0542 111 22 33",
    password: "hkn_depo_2026",
    role: "staff",
    roleName: "Depo & Sayım Sorumlusu",
    status: "ACTIVE",
    createdAt: "2026-01-15",
    permissions: STAFF_DEFAULT_PERMISSIONS,
  },
  {
    id: "u-3",
    fullName: "Mehmet Tezgâh Satış",
    email: "tezgah@hknotomotiv.com",
    phone: "0555 444 55 66",
    password: "hkn_tezgah_2026",
    role: "counter",
    roleName: "Tezgâh Satış Görevlisi",
    status: "ACTIVE",
    createdAt: "2026-02-01",
    permissions: COUNTER_DEFAULT_PERMISSIONS,
  },
];

const USERS_STORAGE_KEY = "hkn_system_users_v1";
const LEGACY_USERS_STORAGE_KEY = "hkn_system_users";

function mergeUserLists(...lists: SystemUser[][]): SystemUser[] {
  const deletedIds = getDeletedUserIds();
  const map = new Map<string, SystemUser>();

  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const u of list) {
      if (!u || !u.id || deletedIds.has(u.id)) continue;
      const emailKey = (u.email || "").trim().toLowerCase();
      // Aynı email'e sahip önceki kaydı bulup üzerine yaz (yeni şifre/yetki her zaman geçerli olsun)
      let targetKey = u.id;
      if (emailKey) {
        for (const [k, v] of Array.from(map.entries())) {
          if ((v.email || "").trim().toLowerCase() === emailKey) {
            targetKey = k;
            break;
          }
        }
      }
      const existing = map.get(targetKey);
      map.set(targetKey, {
        ...(existing || {}),
        ...u,
        id: u.id || existing?.id || targetKey,
        fullName: u.fullName || (u as any).full_name || existing?.fullName || "Personel",
        roleName: u.roleName || (u as any).role_name || existing?.roleName || "Personel",
        phone: u.phone || existing?.phone || getUserPhone(u.id),
        permissions: u.permissions || existing?.permissions || STAFF_DEFAULT_PERMISSIONS,
      });
    }
  }

  return Array.from(map.values()).filter((u) => !deletedIds.has(u.id));
}

export function getCachedSystemUsers(): SystemUser[] {
  const deletedIds = getDeletedUserIds();
  if (typeof window === "undefined") {
    return DEFAULT_USERS.filter((u) => !deletedIds.has(u.id));
  }
  try {
    const rawV1 = localStorage.getItem(USERS_STORAGE_KEY);
    const rawLegacy = localStorage.getItem(LEGACY_USERS_STORAGE_KEY);
    const parsedV1: SystemUser[] = rawV1 ? JSON.parse(rawV1) : [];
    const parsedLegacy: SystemUser[] = rawLegacy ? JSON.parse(rawLegacy) : [];
    const merged = mergeUserLists(DEFAULT_USERS, parsedLegacy, parsedV1);
    return merged.length > 0 ? merged : DEFAULT_USERS.filter((u) => !deletedIds.has(u.id));
  } catch {
    return DEFAULT_USERS.filter((u) => !deletedIds.has(u.id));
  }
}

export function saveUsersToLocalCache(users: SystemUser[]): void {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(users);
    localStorage.setItem(USERS_STORAGE_KEY, serialized);
    localStorage.setItem(LEGACY_USERS_STORAGE_KEY, serialized);
  } catch {}
}

async function fetchCloudUsersViaApi(): Promise<SystemUser[]> {
  if (typeof window !== "undefined") {
    try {
      const res = await fetch("/api/cloud-sync?type=users", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        if (json?.success && Array.isArray(json.data)) {
          return json.data;
        }
      }
    } catch {}
  }
  try {
    return await getCloudUsersAction();
  } catch {
    return [];
  }
}

async function syncUsersToCloudApi(action: "upsert" | "syncAll" | "delete", payload: any): Promise<void> {
  if (typeof window !== "undefined") {
    try {
      await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "users", action, payload }),
      });
      return;
    } catch {}
  }
  try {
    if (action === "upsert") await upsertCloudUserAction(payload);
    else if (action === "delete" && payload?.userId) await deleteCloudUserAction(payload.userId);
  } catch {}
}

// 1. KULLANICI YÖNETİMİ
export async function getSystemUsers(): Promise<SystemUser[]> {
  const localUsers = getCachedSystemUsers();
  const cloudUsers = await fetchCloudUsersViaApi();

  let sbUsers: SystemUser[] = [];
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("hkn_mock_users")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error && Array.isArray(data) && data.length > 0) {
      sbUsers = data.map((u: any) => ({
        ...u,
        fullName: u.full_name || u.fullName || "Personel",
        roleName: u.role_name || u.roleName || "Personel",
        phone: u.phone || getUserPhone(u.id),
        createdAt: u.created_at || u.createdAt || "2026-01-01",
      }));
    }
  } catch {}

  const merged = mergeUserLists(DEFAULT_USERS, cloudUsers, sbUsers, localUsers);
  saveUsersToLocalCache(merged);

  // Tarayıcıda oluşturulmuş yerel hesaplar varsa buluta da senkronize et
  if (typeof window !== "undefined" && merged.length > 0) {
    syncUsersToCloudApi("syncAll", merged).catch(() => {});
  }

  return merged;
}

export function getUserPhone(userId: string): string {
  if (typeof window === "undefined") return "";
  try {
    const phones = JSON.parse(localStorage.getItem("hkn_user_phones") || "{}");
    if (phones[userId]) return phones[userId];
    const def = DEFAULT_USERS.find((u) => u.id === userId);
    return def?.phone || "";
  } catch {
    return "";
  }
}

export function setUserPhone(userId: string, phone: string): void {
  if (typeof window === "undefined") return;
  try {
    const phones = JSON.parse(localStorage.getItem("hkn_user_phones") || "{}");
    phones[userId] = phone;
    localStorage.setItem("hkn_user_phones", JSON.stringify(phones));
  } catch {}
}

export async function saveSystemUser(user: Omit<SystemUser, "id" | "createdAt">): Promise<SystemUser> {
  const currentLocal = getCachedSystemUsers();
  const cleanEmail = user.email.trim().toLowerCase();
  const existingByEmail = currentLocal.find(
    (u) => (u.email || "").trim().toLowerCase() === cleanEmail
  );

  const newUserId = existingByEmail?.id || `u-${Date.now()}`;
  const createdUser: SystemUser = {
    ...user,
    id: newUserId,
    fullName: user.fullName.trim(),
    email: user.email.trim(),
    password: user.password.trim(),
    createdAt: existingByEmail?.createdAt || new Date().toISOString(),
    is_suspended: user.is_suspended || false,
  };

  if (user.phone) {
    setUserPhone(newUserId, user.phone);
  }

  // 1. Anında localStorage önbelleğine kaydet (0ms)
  const updatedLocal = [
    createdUser,
    ...currentLocal.filter(
      (u) => u.id !== newUserId && (u.email || "").trim().toLowerCase() !== cleanEmail
    ),
  ];
  saveUsersToLocalCache(updatedLocal);

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("hkn_users_updated"));
  }

  // 2. Cloud API + Cloud KV (R2 + Sunucu Belleği) senkronizasyonu
  await syncUsersToCloudApi("upsert", createdUser);

  // 3. Supabase senkronizasyonu
  try {
    const supabase = createClient();
    await supabase.from("hkn_mock_users").upsert([
      {
        id: createdUser.id,
        full_name: createdUser.fullName,
        email: createdUser.email,
        password: createdUser.password,
        role: createdUser.role,
        role_name: createdUser.roleName,
        status: createdUser.status,
        permissions: createdUser.permissions,
        is_suspended: createdUser.is_suspended || false,
      },
    ]);
  } catch {}

  return createdUser;
}

export async function updateSystemUser(updatedUser: SystemUser): Promise<void> {
  if (updatedUser.phone !== undefined) {
    setUserPhone(updatedUser.id, updatedUser.phone);
  }

  const normalized: SystemUser = {
    ...updatedUser,
    fullName: updatedUser.fullName.trim(),
    email: updatedUser.email.trim(),
    password: updatedUser.password.trim(),
  };

  // 1. Anında localStorage önbelleğini güncelle
  const currentLocal = getCachedSystemUsers();
  const nextLocal = currentLocal.map((u) => (u.id === normalized.id ? normalized : u));
  saveUsersToLocalCache(nextLocal);

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("hkn_users_updated"));
  }

  // 2. Cloud API + Cloud KV senkronizasyonu
  await syncUsersToCloudApi("upsert", normalized);

  // 3. Supabase senkronizasyonu
  try {
    const supabase = createClient();
    await supabase
      .from("hkn_mock_users")
      .update({
        full_name: normalized.fullName,
        email: normalized.email,
        password: normalized.password,
        role: normalized.role,
        role_name: normalized.roleName,
        status: normalized.status,
        permissions: normalized.permissions,
        is_suspended: normalized.is_suspended,
      })
      .eq("id", normalized.id);
  } catch {}
}

export async function deleteSystemUser(userId: string): Promise<void> {
  // 1. Anında localStorage önbelleğinden kaldır
  const currentLocal = getCachedSystemUsers();
  const targetUser = currentLocal.find((u) => u.id === userId);
  const nextLocal = currentLocal.filter((u) => u.id !== userId);
  saveUsersToLocalCache(nextLocal);

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("hkn_users_updated"));
  }

  // 2. Cloud API + Cloud KV'den kaldır
  await syncUsersToCloudApi("delete", { userId });

  // 3. Supabase'den kaldır
  try {
    const supabase = createClient();
    if (targetUser?.fullName) {
      await supabase.from("device_locks").delete().ilike("staff_name", targetUser.fullName.trim());
    }
    await supabase.from("hkn_mock_users").delete().eq("id", userId);
  } catch {}
}

function matchUserCredentials(users: SystemUser[], input: string, cleanPass: string): SystemUser | null {
  const found = users.find((u) => {
    const uEmail = (u.email || "").trim().toLowerCase();
    const uPrefix = uEmail.split("@")[0];
    const uName = (u.fullName || "").trim().toLowerCase();
    const uPass = (u.password || "").trim();
    const isIdentityMatch = uEmail === input || uPrefix === input || uName === input;
    if (!isIdentityMatch) return false;
    if (uPass === cleanPass) return true;
    // 'd' test hesabı için 'd' veya '1' parolalarının her ikisini de kabul et
    if (input === "d" && (cleanPass === "d" || cleanPass === "1")) return true;
    return false;
  });
  return found || null;
}

export async function authenticateUser(email: string, pass: string): Promise<SystemUser | null> {
  const input = email.trim().toLowerCase();
  const cleanPass = pass.trim();

  if (input === "onur" && cleanPass === "58") {
    return {
      id: "u-1",
      fullName: "Onur Aydın",
      email: "onur",
      password: "58",
      role: "admin",
      roleName: "Sistem Yöneticisi",
      status: "ACTIVE",
      createdAt: "2026-01-01",
      permissions: ALL_PERMISSIONS,
    };
  }

  // 1. Önce yerel önbellekte anında kontrol et
  const cachedUsers = getCachedSystemUsers();
  const cachedMatch = matchUserCredentials(cachedUsers, input, cleanPass);
  if (cachedMatch) return cachedMatch;

  // 2. Bulut + Supabase'den en güncel listeyi çekip tekrar kontrol et
  const allUsers = await getSystemUsers();
  return matchUserCredentials(allUsers, input, cleanPass);
}

// 2. KÖR SAYIM AÇ/KAPA
export function isBlindAuditActive(): boolean {
  if (typeof window === "undefined") return true;
  const state = localStorage.getItem("hkn_blind_audit_active");
  return state === null ? true : state === "true";
}

export function setBlindAuditActive(active: boolean): void {
  if (typeof window !== "undefined") {
    localStorage.setItem("hkn_blind_audit_active", active ? "true" : "false");
    window.dispatchEvent(new Event("hkn_blind_audit_changed"));
  }
}

// 3. AKTİF KULLANICININ İZİNLERİNİ OKU (cookie'den)
export function getActivePermissions(): UserPermissions {
  if (typeof window === "undefined") return ALL_PERMISSIONS;
  try {
    const raw = document.cookie
      .split("; ")
      .find((c) => c.startsWith("hkn_permissions="))
      ?.split("=")
      .slice(1)
      .join("=");
    if (!raw) return ALL_PERMISSIONS;
    return JSON.parse(decodeURIComponent(raw)) as UserPermissions;
  } catch {
    return ALL_PERMISSIONS;
  }
}

// 4. PERSONEL & YÖNETİCİ PROFİL GÜNCELLEME VE ONAY MEKANİZMASI
export interface UserProfileChangeRequest {
  id: string;
  userId: string;
  currentFullName: string;
  currentEmail: string;
  currentPhone?: string;
  requestedFullName: string;
  requestedEmail: string;
  requestedPhone: string;
  roleName?: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  requestedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewNotes?: string;
}

export const PROFILE_REQUESTS_KEY = "hkn_profile_change_requests";

export function getProfileChangeRequests(): UserProfileChangeRequest[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(PROFILE_REQUESTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveProfileChangeRequest(
  req: Omit<UserProfileChangeRequest, "id" | "requestedAt" | "status">
): UserProfileChangeRequest {
  const newReq: UserProfileChangeRequest = {
    ...req,
    id: `pcr-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    status: "PENDING",
    requestedAt: new Date().toISOString(),
  };

  const existing = getProfileChangeRequests();
  const filtered = existing.filter((r) => !(r.userId === req.userId && r.status === "PENDING"));
  const updated = [newReq, ...filtered];
  localStorage.setItem(PROFILE_REQUESTS_KEY, JSON.stringify(updated));

  window.dispatchEvent(new CustomEvent("hkn_profile_requests_updated"));
  try {
    const channel = new BroadcastChannel("hkn_stock_channel");
    channel.postMessage({ type: "PROFILE_REQUEST_CREATED", payload: newReq });
    channel.close();
  } catch {}
  return newReq;
}

export async function approveProfileChangeRequest(
  requestId: string,
  reviewerName: string
): Promise<boolean> {
  const list = getProfileChangeRequests();
  const target = list.find((r) => r.id === requestId);
  if (!target) return false;

  const users = await getSystemUsers();
  const user = users.find((u) => u.id === target.userId);
  if (user) {
    const updatedUser: SystemUser = {
      ...user,
      fullName: target.requestedFullName,
      email: target.requestedEmail,
      phone: target.requestedPhone,
    };
    await updateSystemUser(updatedUser);

    if (typeof window !== "undefined") {
      const activeUserStr = localStorage.getItem("hkn_active_user");
      if (activeUserStr) {
        try {
          const active = JSON.parse(activeUserStr);
          if (active.id === user.id) {
            active.fullName = target.requestedFullName;
            active.email = target.requestedEmail;
            active.phone = target.requestedPhone;
            localStorage.setItem("hkn_active_user", JSON.stringify(active));
            document.cookie = `hkn_user=${encodeURIComponent(target.requestedFullName)}; path=/; max-age=86400; SameSite=Lax`;
          }
        } catch {}
      }
    }
  }

  target.status = "APPROVED";
  target.reviewedAt = new Date().toISOString();
  target.reviewedBy = reviewerName;
  localStorage.setItem(PROFILE_REQUESTS_KEY, JSON.stringify(list));

  window.dispatchEvent(new CustomEvent("hkn_profile_requests_updated"));
  window.dispatchEvent(new CustomEvent("hkn_users_updated"));
  try {
    const channel = new BroadcastChannel("hkn_stock_channel");
    channel.postMessage({ type: "PROFILE_REQUEST_APPROVED", payload: target });
    channel.close();
  } catch {}
  return true;
}

export function rejectProfileChangeRequest(
  requestId: string,
  reviewerName: string,
  notes?: string
): boolean {
  const list = getProfileChangeRequests();
  const target = list.find((r) => r.id === requestId);
  if (!target) return false;

  target.status = "REJECTED";
  target.reviewedAt = new Date().toISOString();
  target.reviewedBy = reviewerName;
  if (notes) target.reviewNotes = notes;

  localStorage.setItem(PROFILE_REQUESTS_KEY, JSON.stringify(list));
  window.dispatchEvent(new CustomEvent("hkn_profile_requests_updated"));
  try {
    const channel = new BroadcastChannel("hkn_stock_channel");
    channel.postMessage({ type: "PROFILE_REQUEST_REJECTED", payload: target });
    channel.close();
  } catch {}
  return true;
}

export function cancelProfileChangeRequest(requestId: string): boolean {
  const list = getProfileChangeRequests();
  const updated = list.filter((r) => r.id !== requestId);
  localStorage.setItem(PROFILE_REQUESTS_KEY, JSON.stringify(updated));
  window.dispatchEvent(new CustomEvent("hkn_profile_requests_updated"));
  return true;
}

// =========================================================================
// 5. YÖNETİCİ ONAYLI ŞİFRE SIFIRLAMA TALEPLERİ (ADMIN APPROVED PASSWORD RESET)
// =========================================================================
export interface PasswordResetRequest {
  id: string;
  userId: string;
  userFullName: string;
  userEmail: string;
  userRoleName?: string;
  userPhone?: string;
  note?: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  requestedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewNotes?: string;
  temporaryPassword?: string;
}

export const PASSWORD_RESET_REQUESTS_KEY = "hkn_password_reset_requests";

export function getPasswordResetRequests(): PasswordResetRequest[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(PASSWORD_RESET_REQUESTS_KEY);
    const list: PasswordResetRequest[] = raw ? JSON.parse(raw) : [];
    const filtered = list.filter(
      (r) =>
        !r.note?.includes("Test Bildirimi") &&
        !r.userId?.startsWith("u-sim-") &&
        !r.userFullName?.includes("Ahmet Usta (Atölye Teknisyeni)")
    );
    if (filtered.length !== list.length) {
      localStorage.setItem(PASSWORD_RESET_REQUESTS_KEY, JSON.stringify(filtered));
    }
    return filtered;
  } catch {
    return [];
  }
}

export async function savePasswordResetRequest(
  req: Omit<PasswordResetRequest, "id" | "requestedAt" | "status">
): Promise<PasswordResetRequest> {
  const newReq: PasswordResetRequest = {
    ...req,
    id: `pwd-reset-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    status: "PENDING",
    requestedAt: new Date().toISOString(),
  };

  const existing = getPasswordResetRequests();
  // Yeni talep açıldığında bu kullanıcıya ait eski tüm talepleri (PENDING, APPROVED, REJECTED) temizle
  const filtered = existing.filter((r) => r.userId !== req.userId);
  const updated = [newReq, ...filtered];
  localStorage.setItem(PASSWORD_RESET_REQUESTS_KEY, JSON.stringify(updated));

  window.dispatchEvent(new CustomEvent("hkn_password_reset_requests_updated"));
  try {
    const channel = new BroadcastChannel("hkn_stock_channel");
    channel.postMessage({ type: "PASSWORD_RESET_REQUESTED", payload: newReq });
    channel.close();
  } catch {}

  // Bulut KV'ye hemen gönder ve yanıtı bekle
  if (typeof window !== "undefined") {
    try {
      const res = await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "password_reset", action: "request", payload: newReq }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.data) {
          return json.data;
        }
      }
    } catch {}
  }

  return newReq;
}

export async function approvePasswordResetRequest(
  requestId: string,
  reviewerName: string,
  tempPassword?: string
): Promise<boolean> {
  const list = getPasswordResetRequests();
  const target = list.find((r) => r.id === requestId);
  if (!target) return false;

  if (tempPassword) {
    const users = await getSystemUsers();
    const user = users.find(
      (u) =>
        u.id === target.userId ||
        (u.email && target.userEmail && u.email.toLowerCase() === target.userEmail.toLowerCase()) ||
        (u.fullName && target.userFullName && u.fullName.toLowerCase() === target.userFullName.toLowerCase())
    );
    if (user) {
      await updateSystemUser({ ...user, password: tempPassword.trim() });
    }
    target.temporaryPassword = tempPassword.trim();
  }

  target.status = "APPROVED";
  target.reviewedAt = new Date().toISOString();
  target.reviewedBy = reviewerName;
  localStorage.setItem(PASSWORD_RESET_REQUESTS_KEY, JSON.stringify(list));

  window.dispatchEvent(new CustomEvent("hkn_password_reset_requests_updated"));
  try {
    const channel = new BroadcastChannel("hkn_stock_channel");
    channel.postMessage({ type: "PASSWORD_RESET_APPROVED", payload: target });
    channel.close();
  } catch {}

  // Bulut KV'ye onayı ilet ve yanıtı bekle
  if (typeof window !== "undefined") {
    try {
      await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "password_reset",
          action: "approve",
          payload: { requestId, reviewerName, temporaryPassword: tempPassword },
        }),
      });
    } catch {}
  }

  return true;
}

export async function rejectPasswordResetRequest(
  requestId: string,
  reviewerName: string,
  notes?: string
): Promise<boolean> {
  const list = getPasswordResetRequests();
  const target = list.find((r) => r.id === requestId);
  if (!target) return false;

  target.status = "REJECTED";
  target.reviewedAt = new Date().toISOString();
  target.reviewedBy = reviewerName;
  if (notes) target.reviewNotes = notes;

  localStorage.setItem(PASSWORD_RESET_REQUESTS_KEY, JSON.stringify(list));
  window.dispatchEvent(new CustomEvent("hkn_password_reset_requests_updated"));
  try {
    const channel = new BroadcastChannel("hkn_stock_channel");
    channel.postMessage({ type: "PASSWORD_RESET_REJECTED", payload: target });
    channel.close();
  } catch {}

  // Bulut KV'ye reddi ilet ve yanıtı bekle
  if (typeof window !== "undefined") {
    try {
      await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "password_reset",
          action: "reject",
          payload: { requestId, reviewerName, notes },
        }),
      });
    } catch {}
  }

  return true;
}

export async function cancelPasswordResetRequest(requestId: string): Promise<boolean> {
  const list = getPasswordResetRequests();
  const updated = list.filter((r) => r.id !== requestId);
  localStorage.setItem(PASSWORD_RESET_REQUESTS_KEY, JSON.stringify(updated));
  window.dispatchEvent(new CustomEvent("hkn_password_reset_requests_updated"));

  if (typeof window !== "undefined") {
    try {
      await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "password_reset",
          action: "cancel",
          payload: { requestId },
        }),
      });
    } catch {}
  }

  return true;
}

export function consumePasswordResetRequest(requestId: string): void {
  if (typeof window === "undefined") return;
  try {
    const list = getPasswordResetRequests();
    const updated = list.map((r) =>
      r.id === requestId ? { ...r, temporaryPassword: undefined } : r
    );
    localStorage.setItem(PASSWORD_RESET_REQUESTS_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent("hkn_password_reset_requests_updated"));
  } catch {}
}

export async function syncPasswordResetRequestsFromCloud(): Promise<PasswordResetRequest[]> {
  if (typeof window === "undefined") return [];
  try {
    const res = await fetch("/api/cloud-sync?type=password_reset", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        const cloudList: PasswordResetRequest[] = json.data;
        const local = getPasswordResetRequests();
        const map = new Map<string, PasswordResetRequest>();
        // Buluttaki kayıtları öncelikle haritaya yerleştir
        for (const r of cloudList) {
          if (r && r.id) map.set(r.id, r);
        }
        // Henüz buluta yansımamış yerel bekleyen talepleri koru
        for (const l of local) {
          if (l && l.id && !map.has(l.id)) {
            map.set(l.id, l);
          }
        }
        const merged = Array.from(map.values()).sort(
          (a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime()
        );
        const serialized = JSON.stringify(merged);
        if (localStorage.getItem(PASSWORD_RESET_REQUESTS_KEY) !== serialized) {
          localStorage.setItem(PASSWORD_RESET_REQUESTS_KEY, serialized);
        }
        return merged;
      }
    }
  } catch {}
  return getPasswordResetRequests();
}

// ══════════════════════════════════════════════════════════════════════════
// 5. YENİ HESAP AÇMA BAŞVURULARI & YÖNETİCİ ONAY SİSTEMİ
// ══════════════════════════════════════════════════════════════════════════

export interface AccountRegistrationRequest {
  id: string;
  companyName: string; // Firma / Bayi Adı
  department?: string; // Departman / Birim
  fullName: string; // Yetkili Ad Soyad
  phone: string; // İletişim Numarası
  username: string; // İstenilen Kullanıcı Adı
  email: string; // E-posta
  password: string; // Personelin belirlediği güvenli şifre (Yönetici arayüzünde ASLA düz metin gösterilmez)
  note?: string; // Yöneticiye iletilen talep notu
  status: "PENDING" | "APPROVED" | "REJECTED";
  requestedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewNotes?: string;
  assignedRole?: "admin" | "staff" | "counter";
}

export const ACCOUNT_REGISTRATION_REQUESTS_KEY = "hkn_account_registration_requests";

export function getAccountRegistrationRequests(): AccountRegistrationRequest[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(ACCOUNT_REGISTRATION_REQUESTS_KEY);
    const list: AccountRegistrationRequest[] = raw ? JSON.parse(raw) : [];
    const filtered = list.filter(
      (r) =>
        !r.note?.includes("Simülasyon Testi") &&
        !r.username?.startsWith("murat.usta") &&
        !r.fullName?.includes("Murat Usta (Atölye Şefi)")
    );
    if (filtered.length !== list.length) {
      localStorage.setItem(ACCOUNT_REGISTRATION_REQUESTS_KEY, JSON.stringify(filtered));
    }
    return filtered;
  } catch {
    return [];
  }
}

export async function saveAccountRegistrationRequest(
  req: Omit<AccountRegistrationRequest, "id" | "requestedAt" | "status">
): Promise<AccountRegistrationRequest> {
  const newReq: AccountRegistrationRequest = {
    ...req,
    id: `acc-req-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    status: "PENDING",
    requestedAt: new Date().toISOString(),
  };

  const existing = getAccountRegistrationRequests();
  const filtered = existing.filter(
    (r) => !(r.username.toLowerCase() === req.username.toLowerCase() && (r.status === "PENDING" || r.status === "REJECTED"))
  );
  const updated = [newReq, ...filtered];
  localStorage.setItem(ACCOUNT_REGISTRATION_REQUESTS_KEY, JSON.stringify(updated));

  window.dispatchEvent(new CustomEvent("hkn_account_registration_requests_updated"));
  try {
    const channel = new BroadcastChannel("hkn_stock_channel");
    channel.postMessage({ type: "ACCOUNT_REGISTRATION_REQUESTED", payload: newReq });
    channel.close();
  } catch {}

  // Bulut KV'ye hemen gönder ve bekle
  if (typeof window !== "undefined") {
    try {
      const res = await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "account_registration", action: "request", payload: newReq }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.data) return json.data;
      }
    } catch {}
  }

  return newReq;
}

export async function approveAccountRegistrationRequest(
  requestId: string,
  reviewerName: string,
  assignedRole: "admin" | "staff" | "counter" = "staff"
): Promise<boolean> {
  const list = getAccountRegistrationRequests();
  const target = list.find((r) => r.id === requestId);
  if (!target) return false;

  // 1. Yeni Sistem Kullanıcısını Oluştur ve Kaydet
  const roleNames: Record<string, string> = {
    admin: "Sistem Yöneticisi",
    staff: "Depo & Sayım Sorumlusu",
    counter: "Tezgâh Satış Görevlisi",
  };

  const permissions =
    assignedRole === "admin"
      ? { ...ALL_PERMISSIONS }
      : assignedRole === "counter"
      ? { ...COUNTER_DEFAULT_PERMISSIONS }
      : { ...STAFF_DEFAULT_PERMISSIONS };

  const createdUser = await saveSystemUser({
    fullName: target.fullName.trim(),
    email: target.username.trim(), // Giriş kimliği olarak kullanıcı adı atanır
    phone: target.phone.trim(),
    password: target.password.trim(),
    role: assignedRole,
    roleName: target.department ? `${target.companyName} (${target.department})` : (roleNames[assignedRole] || "Personel"),
    status: "ACTIVE",
    permissions,
  });

  target.status = "APPROVED";
  target.reviewedAt = new Date().toISOString();
  target.reviewedBy = reviewerName;
  target.assignedRole = assignedRole;

  localStorage.setItem(ACCOUNT_REGISTRATION_REQUESTS_KEY, JSON.stringify(list));
  window.dispatchEvent(new CustomEvent("hkn_account_registration_requests_updated"));
  try {
    const channel = new BroadcastChannel("hkn_stock_channel");
    channel.postMessage({ type: "ACCOUNT_REGISTRATION_APPROVED", payload: target });
    channel.close();
  } catch {}

  // Bulut KV'ye onayı ilet ve yanıtı bekle
  if (typeof window !== "undefined") {
    try {
      await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "account_registration",
          action: "approve",
          payload: { requestId, reviewerName, assignedRole },
        }),
      });
    } catch {}
  }

  return true;
}

export async function rejectAccountRegistrationRequest(
  requestId: string,
  reviewerName: string,
  notes?: string
): Promise<boolean> {
  const list = getAccountRegistrationRequests();
  const target = list.find((r) => r.id === requestId);
  if (!target) return false;

  target.status = "REJECTED";
  target.reviewedAt = new Date().toISOString();
  target.reviewedBy = reviewerName;
  if (notes) target.reviewNotes = notes;

  localStorage.setItem(ACCOUNT_REGISTRATION_REQUESTS_KEY, JSON.stringify(list));
  window.dispatchEvent(new CustomEvent("hkn_account_registration_requests_updated"));
  try {
    const channel = new BroadcastChannel("hkn_stock_channel");
    channel.postMessage({ type: "ACCOUNT_REGISTRATION_REJECTED", payload: target });
    channel.close();
  } catch {}

  // Bulut KV'ye reddi ilet ve bekle
  if (typeof window !== "undefined") {
    try {
      await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "account_registration",
          action: "reject",
          payload: { requestId, reviewerName, notes },
        }),
      });
    } catch {}
  }

  return true;
}

export async function cancelAccountRegistrationRequest(requestId: string): Promise<boolean> {
  const list = getAccountRegistrationRequests();
  const updated = list.filter((r) => r.id !== requestId);
  localStorage.setItem(ACCOUNT_REGISTRATION_REQUESTS_KEY, JSON.stringify(updated));
  window.dispatchEvent(new CustomEvent("hkn_account_registration_requests_updated"));

  if (typeof window !== "undefined") {
    try {
      await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "account_registration",
          action: "cancel",
          payload: { requestId },
        }),
      });
    } catch {}
  }

  return true;
}

export async function syncAccountRegistrationRequestsFromCloud(): Promise<AccountRegistrationRequest[]> {
  if (typeof window === "undefined") return [];
  try {
    const res = await fetch("/api/cloud-sync?type=account_registration", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        const cloudList: AccountRegistrationRequest[] = json.data;
        const local = getAccountRegistrationRequests();
        const map = new Map<string, AccountRegistrationRequest>();
        for (const r of cloudList) {
          if (r && r.id) map.set(r.id, r);
        }
        for (const l of local) {
          if (l && l.id && !map.has(l.id)) {
            map.set(l.id, l);
          }
        }
        const merged = Array.from(map.values()).sort(
          (a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime()
        );
        const serialized = JSON.stringify(merged);
        if (localStorage.getItem(ACCOUNT_REGISTRATION_REQUESTS_KEY) !== serialized) {
          localStorage.setItem(ACCOUNT_REGISTRATION_REQUESTS_KEY, serialized);
        }
        return merged;
      }
    }
  } catch {}
  return getAccountRegistrationRequests();
}

