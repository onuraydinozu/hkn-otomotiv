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

export async function getSystemUsers(): Promise<SystemUser[]> {
  const supabase = createClient();
  const { data, error } = await supabase.from("hkn_mock_users").select("*").order("created_at", { ascending: false });
  
  if (error) {
    console.error("Supabase Select Error:", error);
    if (typeof window !== "undefined") console.log("HATA DETAYI: ", error.message);
    return DEFAULT_USERS;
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
    return DEFAULT_USERS;
  }
  
  return data.map(u => ({
    ...u,
    fullName: u.full_name,
    roleName: u.role_name
  }));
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
     console.error("Supabase Insert Error:", error);
     if (typeof window !== "undefined") alert("Kayıt Hatası: " + error.message);
  }
  return { ...user, id: newUser.id, createdAt: new Date().toISOString() };
}

export async function updateSystemUser(updatedUser: SystemUser): Promise<void> {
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
  if (error && typeof window !== "undefined") alert("Güncelleme Hatası: " + error.message);
}

export async function deleteSystemUser(userId: string): Promise<void> {
  const supabase = createClient();
  const { data: user } = await supabase.from("hkn_mock_users").select("full_name").eq("id", userId).maybeSingle();
  if (user?.full_name) {
    await supabase.from("device_locks").delete().ilike("staff_name", user.full_name.trim());
  }
  const { error } = await supabase.from("hkn_mock_users").delete().eq("id", userId);
  if (error && typeof window !== "undefined") alert("Silme Hatası: " + error.message);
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
