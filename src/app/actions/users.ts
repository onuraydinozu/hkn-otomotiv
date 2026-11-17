"use server";

import {
  readAllUsersSafe,
  upsertUser,
  deleteUser,
} from "@/lib/server/users-store";
import type { SystemUser } from "@/lib/app-state";

export async function getCloudUsersAction(): Promise<SystemUser[]> {
  try {
    const list = await readAllUsersSafe();
    return list as SystemUser[];
  } catch {
    return [];
  }
}

export async function upsertCloudUserAction(user: SystemUser): Promise<SystemUser[]> {
  try {
    const next = await upsertUser(user);
    return next.map((u) => ({ ...u, password: "" }));
  } catch {
    return [user];
  }
}

export async function deleteCloudUserAction(userId: string): Promise<boolean> {
  try {
    await deleteUser(userId);
    return true;
  } catch {
    return false;
  }
}
