import type { NextRequest } from "next/server";
import { SESSION_COOKIE, getFullSession, type SessionPayload } from "./session";

export async function getRequestSession(req: NextRequest): Promise<SessionPayload | null> {
  return getFullSession(req.cookies.get(SESSION_COOKIE)?.value);
}

export function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "bilinmiyor";
}

export const isProd = process.env.NODE_ENV === "production";

export function cookieOpts(maxAge: number, httpOnly = true) {
  return {
    httpOnly,
    secure: isProd,
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}
