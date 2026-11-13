"use server";

import { readCloudJson, writeCloudJson } from "@/lib/cloud-kv";
import type { SystemUser } from "@/lib/app-state";

const USERS_CLOUD_KEY = "users_v2.json";
const LEGACY_USERS_CLOUD_KEY = "users_v1.json";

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
    id: "u-1789631497352",
    fullName: "Hakan Aydın",
    email: "hakan",
    phone: "0532 100 34 58",
    password: "1",
    role: "admin",
    roleName: "Sistem Yöneticisi",
    status: "ACTIVE",
    createdAt: "2026-09-17T07:51:37.402807+00:00",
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
    id: "u-1789636702059",
    fullName: "Yedpa Şube",
    email: "yedpa",
    phone: "0216 471 00 34",
    password: "3480",
    role: "admin",
    roleName: "Sistem Yöneticisi",
    status: "ACTIVE",
    createdAt: "2026-09-17T09:18:22.141087+00:00",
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
    id: "u-asude",
    fullName: "asude",
    email: "asude",
    phone: "0532 555 34 34",
    password: "1",
    role: "staff",
    roleName: "Satış & Depo Sorumlusu",
    status: "ACTIVE",
    createdAt: "2026-10-29T20:00:00.000Z",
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
];

function mergeUsers(base: SystemUser[], extra: SystemUser[]): SystemUser[] {
  const map = new Map<string, SystemUser>();
  for (const u of [...base, ...extra]) {
    if (!u || !u.id) continue;
    map.set(u.id, { ...(map.get(u.id) || {}), ...u });
  }
  return Array.from(map.values());
}

const DUMMY_EMAILS = new Set(["a", "d", "deneme", "denemee", "depo@hknotomotiv.com", "tezgah@hknotomotiv.com"]);
const DUMMY_NAMES = new Set(["a", "d", "denemee", "Ahmet Depo Yetkilisi", "Mehmet Tezgâh Satış"]);

export async function getCloudUsersAction(): Promise<SystemUser[]> {
  try {
    const listV2 = await readCloudJson<SystemUser[]>(USERS_CLOUD_KEY, []);
    const listV1 = await readCloudJson<SystemUser[]>(LEGACY_USERS_CLOUD_KEY, []);
    const merged = mergeUsers(
      INITIAL_CLOUD_USERS,
      mergeUsers(Array.isArray(listV1) ? listV1 : [], Array.isArray(listV2) ? listV2 : [])
    );
    const cleaned = merged.filter(
      (u) =>
        !DUMMY_EMAILS.has((u.email || "").toLowerCase().trim()) &&
        !DUMMY_NAMES.has((u.fullName || "").trim())
    );
    return cleaned.length > 0 ? cleaned : INITIAL_CLOUD_USERS;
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
