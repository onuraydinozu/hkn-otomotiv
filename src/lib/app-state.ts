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
export function getSystemUsers(): SystemUser[] {
  if (typeof window === "undefined") return DEFAULT_USERS;
  const stored = localStorage.getItem("hkn_system_users");
  if (!stored) {
    localStorage.setItem("hkn_system_users", JSON.stringify(DEFAULT_USERS));
    return DEFAULT_USERS;
  }
  try {
    const parsed: SystemUser[] = JSON.parse(stored);
    // Eski kayıtlarda permissions yoksa varsayılanları ekle
    return parsed.map((u) => ({
      ...u,
      permissions: u.permissions || (u.role === "admin" ? ALL_PERMISSIONS : u.role === "counter" ? COUNTER_DEFAULT_PERMISSIONS : STAFF_DEFAULT_PERMISSIONS),
    }));
  } catch {
    return DEFAULT_USERS;
  }
}

export function saveSystemUser(user: Omit<SystemUser, "id" | "createdAt">): SystemUser {
  const current = getSystemUsers();
  const newUser: SystemUser = {
    ...user,
    id: `u-${Date.now()}`,
    createdAt: new Date().toISOString().slice(0, 10),
  };
  const updated = [newUser, ...current];
  if (typeof window !== "undefined") {
    localStorage.setItem("hkn_system_users", JSON.stringify(updated));
    window.dispatchEvent(new Event("hkn_users_updated"));
  }
  return newUser;
}


export function updateSystemUser(updatedUser: SystemUser): void {
  const users = getSystemUsers();
  const index = users.findIndex(u => u.id === updatedUser.id);
  if (index !== -1) {
    users[index] = updatedUser;
    if (typeof window !== "undefined") {
      localStorage.setItem("hkn_system_users", JSON.stringify(users));
      window.dispatchEvent(new Event("hkn_users_updated"));
    }
  }
}

export function deleteSystemUser(userId: string): void {
  const current = getSystemUsers();
  const updated = current.filter((u) => u.id !== userId);
  if (typeof window !== "undefined") {
    localStorage.setItem("hkn_system_users", JSON.stringify(updated));
    window.dispatchEvent(new Event("hkn_users_updated"));
  }
}

export function authenticateUser(email: string, pass: string): SystemUser | null {
  const input = email.trim().toLowerCase();
  const cleanPass = pass.trim();

  // onur / 58 her koşulda Admin girişi sağlar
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

  const users = getSystemUsers();
  const found = users.find(
    (u) =>
      (u.email.toLowerCase() === input || u.email.toLowerCase().split("@")[0] === input) &&
      u.password === cleanPass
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
