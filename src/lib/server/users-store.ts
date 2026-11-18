// SADECE SUNUCU: Kullanıcı deposu (Cloud KV). Şifreler hash'li saklanır, istemciye asla gönderilmez.
import { readCloudJson, writeCloudJson } from "@/lib/cloud-kv";
import { hashPassword, isHashedPassword, verifyPassword } from "@/lib/auth/password";
import type { SystemUser, UserPermissions } from "@/lib/app-state";

const USERS_CLOUD_KEY = "users_v2.json";
const LEGACY_USERS_CLOUD_KEY = "users_v1.json";

const ALL: UserPermissions = {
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

const STAFF_PERMS: UserPermissions = {
  counter: true,
  yedpa: true,
  scanner: true,
  audit_staff: true,
  red_list: true,
  inventory: true,
  audit_admin: false,
  accounts: true,
  users: false,
};

// Başlangıç hesapları (yalnızca bulutta kaydı yoksa kullanılır). Şifreler hash'lidir.
const SEED_USERS: SystemUser[] = [
  {
    id: "u-1",
    fullName: "Onur Aydın",
    email: "onur",
    phone: "0532 000 58 58",
    password: "scrypt$d546fb66309fb0ce97a00a086fcd2e81$99b84d66cbf9bc5632874c42ed31d5dea1bc4ce1d1923b5c722f3a5033460ed8",
    role: "admin",
    roleName: "Sistem Yöneticisi",
    status: "ACTIVE",
    createdAt: "2026-01-01",
    permissions: ALL,
  },
  {
    id: "u-1789631497352",
    fullName: "Hakan Aydın",
    email: "hakan",
    phone: "0532 100 34 58",
    password: "scrypt$6d23c341db18b09a690322e7604325db$b81eedb617db9d54bab2defeb08fdf8e94667780cb3d183744c6b3f705c61e1a",
    role: "admin",
    roleName: "Sistem Yöneticisi",
    status: "ACTIVE",
    createdAt: "2026-09-17T07:51:37.402807+00:00",
    permissions: ALL,
  },
  {
    id: "u-1789636702059",
    fullName: "Yedpa Şube",
    email: "yedpa",
    phone: "0216 471 00 34",
    password: "scrypt$bc5754f102281f13fd9d7e40f6c06f20$6a49ec2e76ed7f619f85aae23409c99415ca62ed98b212e2e5b78ee163a7fdb1",
    role: "admin",
    roleName: "Sistem Yöneticisi",
    status: "ACTIVE",
    createdAt: "2026-09-17T09:18:22.141087+00:00",
    permissions: ALL,
  },
  {
    id: "u-nurbanu",
    fullName: "Nur banu",
    email: "nurbanu",
    phone: "0535 222 33 44",
    password: "scrypt$6d23c341db18b09a690322e7604325db$b81eedb617db9d54bab2defeb08fdf8e94667780cb3d183744c6b3f705c61e1a",
    role: "staff",
    roleName: "Depo & Sayım Sorumlusu",
    status: "ACTIVE",
    createdAt: "2026-09-16T20:32:49.198913+00:00",
    permissions: STAFF_PERMS,
  },
  {
    id: "u-asude",
    fullName: "asude",
    email: "asude",
    phone: "0532 555 34 34",
    password: "scrypt$6d23c341db18b09a690322e7604325db$b81eedb617db9d54bab2defeb08fdf8e94667780cb3d183744c6b3f705c61e1a",
    role: "staff",
    roleName: "Satış & Depo Sorumlusu",
    status: "ACTIVE",
    createdAt: "2026-10-29T20:00:00.000Z",
    permissions: STAFF_PERMS,
  },
];

const DUMMY_EMAILS = new Set(["a", "d", "deneme", "denemee", "depo@hknotomotiv.com", "tezgah@hknotomotiv.com"]);
const DUMMY_NAMES = new Set(["a", "d", "denemee", "Ahmet Depo Yetkilisi", "Mehmet Tezgâh Satış"]);

function mergeById(...lists: SystemUser[][]): SystemUser[] {
  const map = new Map<string, SystemUser>();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const u of list) {
      if (!u || !u.id) continue;
      const prev = map.get(u.id);
      const next = { ...(prev || {}), ...u } as SystemUser;
      // Boş şifre alanı mevcut şifreyi silmesin
      if (!u.password && prev?.password) next.password = prev.password;
      map.set(u.id, next);
    }
  }
  return Array.from(map.values());
}

/** Tüm kullanıcıları (hash'li şifrelerle) okur. Düz metin şifre bulunursa hash'leyip geri yazar. */
export async function readAllUsersRaw(): Promise<SystemUser[]> {
  let listV1: SystemUser[] = [];
  let listV2: SystemUser[] = [];
  try {
    listV1 = (await readCloudJson<SystemUser[]>(LEGACY_USERS_CLOUD_KEY, [])) || [];
    listV2 = (await readCloudJson<SystemUser[]>(USERS_CLOUD_KEY, [])) || [];
  } catch {
    return SEED_USERS;
  }

  const merged = mergeById(SEED_USERS, listV1, listV2).filter(
    (u) => !DUMMY_EMAILS.has((u.email || "").toLowerCase().trim()) && !DUMMY_NAMES.has((u.fullName || "").trim())
  );

  let migrated = false;
  for (const u of merged) {
    if (u.password && !isHashedPassword(u.password)) {
      u.password = hashPassword(String(u.password).trim());
      migrated = true;
    }
  }
  if (migrated) {
    try {
      await writeCloudJson(USERS_CLOUD_KEY, merged);
    } catch {}
  }
  return merged.length > 0 ? merged : SEED_USERS;
}

export function sanitizeUser<T extends Partial<SystemUser>>(u: T): Omit<T, "password"> & { password: string } {
  const { password: _pw, ...rest } = u as any;
  return { ...rest, password: "" };
}

export async function readAllUsersSafe() {
  return (await readAllUsersRaw()).map(sanitizeUser);
}

export function findUserByIdentity(users: SystemUser[], identity: string): SystemUser | null {
  const input = identity.trim().toLowerCase();
  if (!input) return null;
  return (
    users.find((u) => {
      const email = (u.email || "").trim().toLowerCase();
      const prefix = email.split("@")[0];
      const name = (u.fullName || "").trim().toLowerCase();
      return email === input || prefix === input || name === input;
    }) || null
  );
}

export async function authenticate(identity: string, password: string): Promise<SystemUser | null> {
  const users = await readAllUsersRaw();
  const user = findUserByIdentity(users, identity);
  if (!user) {
    // Zamanlama farkıyla kullanıcı varlığını sızdırmamak için sahte doğrulama
    verifyPassword(password, SEED_USERS[0].password);
    return null;
  }

  // Onaylanmış kayıt taleplerinde şifresi boş kalmış hesapları otomatik onar
  if (!user.password) {
    try {
      const reqs = (await readCloudJson<any[]>("account_registration_requests.json", [])) || [];
      const uEmail = (user.email || "").trim().toLowerCase();
      const matchedReq = reqs.find(
        (r) =>
          r.status === "APPROVED" &&
          r.password &&
          String(r.username || "").trim().toLowerCase() === uEmail
      );
      if (matchedReq && verifyPassword(password, matchedReq.password)) {
        const rawPw = String(matchedReq.password).trim();
        user.password = isHashedPassword(rawPw) ? rawPw : hashPassword(rawPw);
        await writeCloudJson(USERS_CLOUD_KEY, users);
        return user;
      }
    } catch {}
    return null;
  }

  return verifyPassword(password, user.password) ? user : null;
}

/** İstemciden gelen kullanıcı kaydını uygular. Şifre yalnızca dolu ve düz metinse hash'lenip değiştirilir. */
function applyIncoming(existing: SystemUser | undefined, incoming: any, allowPassword: boolean): SystemUser {
  const { password, ...rest } = incoming || {};
  const next: SystemUser = { ...(existing || ({} as SystemUser)), ...rest };
  const pw = typeof password === "string" ? password.trim() : "";
  if (allowPassword && pw && !isHashedPassword(pw)) {
    next.password = hashPassword(pw);
  } else {
    next.password = existing?.password || "";
  }
  return next;
}

export async function upsertUser(incoming: any): Promise<SystemUser[]> {
  const current = await readAllUsersRaw();
  const email = String(incoming?.email || "").trim().toLowerCase();
  const idx = current.findIndex(
    (u) => u.id === incoming?.id || (email && (u.email || "").trim().toLowerCase() === email)
  );
  const next = [...current];
  if (idx >= 0) next[idx] = applyIncoming(current[idx], incoming, true);
  else next.unshift(applyIncoming(undefined, incoming, true));
  await writeCloudJson(USERS_CLOUD_KEY, next);
  return next;
}

/** Toplu senkronizasyon: şifre alanları YOK SAYILIR (eski önbelleklerin şifreleri ezmesini engeller). */
export async function syncUsers(incomingList: any[]): Promise<SystemUser[]> {
  const current = await readAllUsersRaw();
  const map = new Map<string, SystemUser>(current.map((u) => [u.id, u]));
  for (const inc of incomingList) {
    if (!inc || !inc.id) continue;
    const email = String(inc.email || "").trim().toLowerCase();
    let existing = map.get(inc.id);
    if (!existing && email) {
      existing = Array.from(map.values()).find((u) => (u.email || "").trim().toLowerCase() === email);
      if (existing) map.delete(existing.id);
    }
    // Şifresi olmayan yeni kayıtlar giriş yapamaz; yöneticinin şifre ataması gerekir.
    map.set(inc.id, applyIncoming(existing, inc, false));
  }
  const merged = Array.from(map.values());
  await writeCloudJson(USERS_CLOUD_KEY, merged);
  return merged;
}

export async function deleteUser(userId: string): Promise<void> {
  const current = await readAllUsersRaw();
  await writeCloudJson(
    USERS_CLOUD_KEY,
    current.filter((u) => u.id !== userId)
  );
}

export async function setUserPasswordByMatch(
  match: { userId?: string; email?: string; fullName?: string },
  plainPassword: string
): Promise<boolean> {
  const users = await readAllUsersRaw();
  const u = users.find(
    (x) =>
      (match.userId && x.id === match.userId) ||
      (x.email && match.email && x.email.toLowerCase() === match.email.toLowerCase()) ||
      (x.fullName && match.fullName && x.fullName.toLowerCase() === match.fullName.toLowerCase())
  );
  if (!u) return false;
  u.password = hashPassword(plainPassword.trim());
  await writeCloudJson(USERS_CLOUD_KEY, users);
  return true;
}

export async function addUserIfMissing(user: SystemUser & { password: string }): Promise<void> {
  const users = await readAllUsersRaw();
  const email = (user.email || "").trim().toLowerCase();
  const rawPw = (user.password || "").trim();
  const finalPw = !rawPw ? "" : isHashedPassword(rawPw) ? rawPw : hashPassword(rawPw);
  const existingIdx = users.findIndex((u) => (u.email || "").trim().toLowerCase() === email || u.id === user.id);
  if (existingIdx >= 0) {
    if (!users[existingIdx].password && finalPw) {
      users[existingIdx] = { ...users[existingIdx], password: finalPw };
      await writeCloudJson(USERS_CLOUD_KEY, users);
    }
    return;
  }
  users.unshift({ ...user, password: finalPw });
  await writeCloudJson(USERS_CLOUD_KEY, users);
}
