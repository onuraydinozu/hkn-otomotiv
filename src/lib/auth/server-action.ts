import { cookies } from "next/headers";
import { SESSION_COOKIE, getFullSession, type SessionPayload } from "@/lib/auth/session";

export async function getActionSession(): Promise<SessionPayload | null> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(SESSION_COOKIE)?.value;
    return await getFullSession(raw);
  } catch {
    return null;
  }
}

export async function requireActionSession(): Promise<SessionPayload> {
  const session = await getActionSession();
  if (!session) {
    throw new Error("Oturum açmanız gerekiyor.");
  }
  return session;
}

export async function requireActionAdmin(): Promise<SessionPayload> {
  const session = await requireActionSession();
  if (session.role !== "admin") {
    throw new Error("Bu işlem için yönetici yetkisi gerekiyor.");
  }
  return session;
}
