"use client";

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
  createdAt: string; is_suspended?: boolean;
  permissions: UserPermissions;
}

const DEFAULT_USERS: SystemUser[] = [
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

// 1. KULLANICI YÖNETİMİ
import { createClient } from "./supabase/client";

import { getDeletedUserIds } from "./audit-service";

export async function getSystemUsers(): Promise<SystemUser[]> {
  const supabase = createClient();
  const { data, error } = await supabase.from("hkn_mock_users").select("*").order("created_at", { ascending: false });
  
  const deletedIds = getDeletedUserIds();

  if (error) {
    console.error("Supabase Select Error:", error);
    if (typeof window !== "undefined") console.log("HATA DETAYI: ", error.message);
    return DEFAULT_USERS.filter(u => !deletedIds.has(u.id));
  }
  
  if (!data || data.length === 0) {
    // Eğer tablo boşsa, DEFAULT_USERS'ı veritabanına YAZALIM ki eskiler kaybolmasın!
    const defaultMock = DEFAULT_USERS.map(u => ({
       id: u.id,
       full_name: u.fullName,
       email: u.email,
       password: u.password,
       role: u.role,
       role_name: u.roleName,
       status: u.status,
       permissions: u.permissions,
       is_suspended: u.is_suspended || false
    }));
    await supabase.from("hkn_mock_users").insert(defaultMock);
    return DEFAULT_USERS.filter(u => !deletedIds.has(u.id));
  }
  
  return data.map(u => ({
    ...u,
    fullName: u.full_name,
    roleName: u.role_name,
    phone: u.phone || getUserPhone(u.id),
  })).filter(u => !deletedIds.has(u.id));
}

export function getUserPhone(userId: string): string {
  if (typeof window === "undefined") return "";
  try {
    const phones = JSON.parse(localStorage.getItem("hkn_user_phones") || "{}");
    if (phones[userId]) return phones[userId];
    const def = DEFAULT_USERS.find(u => u.id === userId);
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
  const supabase = createClient();
  const newUser = {
    id: `u-${Date.now()}`,
    full_name: user.fullName,
    email: user.email,
    password: user.password,
    role: user.role,
    role_name: user.roleName,
    status: user.status,
    permissions: user.permissions,
    is_suspended: user.is_suspended || false
  };
  const { error } = await supabase.from("hkn_mock_users").insert([newUser]);
  if (error) {
     console.warn("Supabase Insert Warning:", error.message);
  }
  if (user.phone) {
    setUserPhone(newUser.id, user.phone);
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("hkn_users_updated"));
  }
  return { ...user, id: newUser.id, createdAt: new Date().toISOString() };
}

export async function updateSystemUser(updatedUser: SystemUser): Promise<void> {
  if (updatedUser.phone !== undefined) {
    setUserPhone(updatedUser.id, updatedUser.phone);
  }
  const supabase = createClient();
  const { error } = await supabase.from("hkn_mock_users").update({
    full_name: updatedUser.fullName,
    email: updatedUser.email,
    password: updatedUser.password,
    role: updatedUser.role,
    role_name: updatedUser.roleName,
    status: updatedUser.status,
    permissions: updatedUser.permissions,
    is_suspended: updatedUser.is_suspended
  }).eq("id", updatedUser.id);
  if (error && typeof window !== "undefined") {
    console.warn("Supabase mock user update warning:", error.message);
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("hkn_users_updated"));
  }
}

export async function deleteSystemUser(userId: string): Promise<void> {
  const supabase = createClient();
  try {
    const { data: user } = await supabase.from("hkn_mock_users").select("full_name").eq("id", userId).maybeSingle();
    if (user?.full_name) {
      await supabase.from("device_locks").delete().ilike("staff_name", user.full_name.trim());
    }
    const { error } = await supabase.from("hkn_mock_users").delete().eq("id", userId);
    if (error && typeof window !== "undefined") {
      console.warn("Supabase mock user delete warning:", error.message);
    }
  } catch (e) {}
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("hkn_users_updated"));
  }
}

export async function authenticateUser(email: string, pass: string): Promise<SystemUser | null> {
  const input = email.trim().toLowerCase();
  const cleanPass = pass.trim();

  if (input === "onur" && cleanPass === "58") {
    return {
      id: "u-1", fullName: "Onur Aydın", email: "onur", password: "58", role: "admin",
      roleName: "Sistem Yöneticisi", status: "ACTIVE", createdAt: "2026-01-01", permissions: ALL_PERMISSIONS,
    };
  }

  const users = await getSystemUsers();
  const found = users.find(u => 
    (u.email.toLowerCase() === input || u.email.toLowerCase().split("@")[0] === input) && u.password === cleanPass
  );
  return found || null;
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
  // Kullanıcının daha önce beklemede olan başka talebi varsa onu güncelle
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

  // 1. Kullanıcı bilgilerini güncelle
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

    // Eğer tarayıcıda bu kullanıcı oturum açmışsa, çerezleri ve aktif oturumu hemen güncelle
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

  // 2. Talep durumunu APPROVED yap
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
