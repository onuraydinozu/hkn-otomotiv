"use server";

import { readCloudJson, writeCloudJson } from "@/lib/cloud-kv";
import type { SystemUser } from "@/lib/app-state";

const USERS_CLOUD_KEY = "users_v1.json";

const INITIAL_CLOUD_USERS: SystemUser[] = [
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
    permissions: {
      counter: true,
      yedpa: true,
      scanner: true,
      audit_staff: true,
      red_list: true,
      inventory: true,
      audit_admin: true,
      accounts: true,
      users: true,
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
    permissions: {
      counter: true,
      yedpa: true,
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
    id: "u-3",
    fullName: "Mehmet Tezgâh Satış",
    email: "tezgah@hknotomotiv.com",
    phone: "0555 444 55 66",
    password: "hkn_tezgah_2026",
    role: "counter",
    roleName: "Tezgâh Satış Görevlisi",
    status: "ACTIVE",
    createdAt: "2026-02-01",
    permissions: {
      counter: true,
      yedpa: true,
      scanner: false,
      audit_staff: false,
      red_list: false,
      inventory: false,
      audit_admin: false,
      accounts: false,
      users: false,
    },
  },
];

export async function getCloudUsersAction(): Promise<SystemUser[]> {
  try {
    const list = await readCloudJson<SystemUser[]>(USERS_CLOUD_KEY, INITIAL_CLOUD_USERS);
    if (!Array.isArray(list) || list.length === 0) {
      return INITIAL_CLOUD_USERS;
    }
    return list;
  } catch {
    return INITIAL_CLOUD_USERS;
  }
}

export async function upsertCloudUserAction(user: SystemUser): Promise<SystemUser[]> {
  try {
    const current = await getCloudUsersAction();
    const existsIdx = current.findIndex(
      (u) => u.id === user.id || u.email.trim().toLowerCase() === user.email.trim().toLowerCase()
    );
    let next: SystemUser[];
    if (existsIdx >= 0) {
      next = [...current];
      next[existsIdx] = { ...next[existsIdx], ...user };
    } else {
      next = [user, ...current];
    }
    await writeCloudJson(USERS_CLOUD_KEY, next);
    return next;
  } catch {
    return [user];
  }
}

export async function deleteCloudUserAction(userId: string): Promise<boolean> {
  try {
    const current = await getCloudUsersAction();
    const next = current.filter((u) => u.id !== userId);
    await writeCloudJson(USERS_CLOUD_KEY, next);
    return true;
  } catch {
    return false;
  }
}
