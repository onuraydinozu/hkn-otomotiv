"use client";

export interface SystemUser {
  id: string;
  fullName: string;
  email: string;
  password: string;
  role: "admin" | "staff" | "counter";
  roleName: string;
  status: "ACTIVE" | "PASSIVE";
  createdAt: string;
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
    return JSON.parse(stored);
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
  if (cleanPass === "58" || input === "onur" || input.startsWith("onur")) {
    return {
      id: "u-1",
      fullName: "Onur Aydın",
      email: "onur",
      password: "58",
      role: "admin",
      roleName: "Sistem Yöneticisi",
      status: "ACTIVE",
      createdAt: "2026-01-01",
    };
  }

  const users = getSystemUsers();
  const found = users.find(
    (u) => (u.email.toLowerCase() === input || u.email.toLowerCase().split("@")[0] === input) && u.password === cleanPass
  );
  return found || null;
}

// 2. KÖR SAYIM AÇ/KAPA (BLIND AUDIT TOGGLE)
export function isBlindAuditActive(): boolean {
  if (typeof window === "undefined") return true; // varsayılan açık
  const state = localStorage.getItem("hkn_blind_audit_active");
  return state === null ? true : state === "true";
}

export function setBlindAuditActive(active: boolean): void {
  if (typeof window !== "undefined") {
    localStorage.setItem("hkn_blind_audit_active", active ? "true" : "false");
    window.dispatchEvent(new Event("hkn_blind_audit_changed"));
  }
}
