"use server";

import {
  readAllUsersSafe,
  upsertUser,
  deleteUser,
} from "@/lib/server/users-store";
import { requireActionSession, requireActionAdmin } from "@/lib/auth/server-action";
import type { SystemUser } from "@/lib/app-state";

export async function getCloudUsersAction(): Promise<SystemUser[]> {
  try {
    await requireActionSession();
    const list = await readAllUsersSafe();
    return list as SystemUser[];
  } catch {
    return [];
  }
}

export async function upsertCloudUserAction(user: SystemUser): Promise<SystemUser[]> {
  await requireActionAdmin();
  const next = await upsertUser(user);
  return next.map((u) => ({ ...u, password: "" }));
}

export async function deleteCloudUserAction(userId: string): Promise<boolean> {
  try {
    await requireActionAdmin();
    await deleteUser(userId);
    return true;
  } catch {
    return false;
  }
}
