import { NextRequest, NextResponse } from "next/server";
import { authenticate, sanitizeUser } from "@/lib/server/users-store";
import {
  SESSION_COOKIE,
  PENDING_COOKIE,
  SESSION_MAX_AGE,
  PENDING_MAX_AGE,
  signSession,
} from "@/lib/auth/session";
import { cookieOpts, getClientIp } from "@/lib/auth/request";
import { getCloudSecuritySettingsAction } from "@/app/actions/cloudStore";
import { setDisplayCookies } from "@/lib/auth/display-cookies";

export const dynamic = "force-dynamic";

// Basit kaba kuvvet koruması (sunucu örneği başına)
const attempts = new Map<string, { count: number; first: number }>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 8;

function tooMany(key: string): boolean {
  const a = attempts.get(key);
  if (!a) return false;
  if (Date.now() - a.first > WINDOW_MS) {
    attempts.delete(key);
    return false;
  }
  return a.count >= MAX_ATTEMPTS;
}

function registerFail(key: string) {
  const a = attempts.get(key);
  if (!a || Date.now() - a.first > WINDOW_MS) attempts.set(key, { count: 1, first: Date.now() });
  else a.count++;
}

export async function POST(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "Geçersiz istek" }, { status: 400 });
  }

  const identity = String(body?.username || "").trim();
  const password = String(body?.password || "");
  if (!identity || !password) {
    return NextResponse.json({ success: false, error: "Kullanıcı adı ve şifre gerekli." }, { status: 400 });
  }

  const key = `${getClientIp(req)}|${identity.toLowerCase()}`;
  if (tooMany(key)) {
    return NextResponse.json(
      { success: false, error: "Çok fazla hatalı deneme. Lütfen 10 dakika sonra tekrar deneyin." },
      { status: 429 }
    );
  }

  const user = await authenticate(identity, password);
  if (!user) {
    registerFail(key);
    return NextResponse.json(
      { success: false, error: "Geçersiz kullanıcı adı veya parola. Lütfen yöneticinizden yetki alınız." },
      { status: 401 }
    );
  }
  attempts.delete(key);

  if (user.is_suspended || user.status === "PASSIVE") {
    return NextResponse.json(
      { success: false, error: "Hesabınız yöneticiniz tarafından askıya alınmıştır!" },
      { status: 403 }
    );
  }

  const safeUser = sanitizeUser(user);
  const base = { uid: user.id, name: user.fullName, email: user.email, role: user.role };

  // Yönetici: önce 2FA (etkinse) ve güvenlik fotoğrafı adımı tamamlanmalı
  if (user.role === "admin") {
    let requires2fa = false;
    try {
      const sec = await getCloudSecuritySettingsAction();
      requires2fa = Boolean(sec?.twoFactorEnabled && sec?.twoFactorSecret);
    } catch {}

    const pending = await signSession({ ...base, stage: "pending", totpOk: !requires2fa }, PENDING_MAX_AGE);
    const res = NextResponse.json({ success: true, user: safeUser, next: "admin_verify", requires2fa });
    res.cookies.set(PENDING_COOKIE, pending, cookieOpts(PENDING_MAX_AGE));
    res.cookies.set(SESSION_COOKIE, "", cookieOpts(0));
    return res;
  }

  const token = await signSession({ ...base, stage: "full" }, SESSION_MAX_AGE);
  const res = NextResponse.json({ success: true, user: safeUser, next: "done" });
  res.cookies.set(SESSION_COOKIE, token, cookieOpts(SESSION_MAX_AGE));
  res.cookies.set(PENDING_COOKIE, "", cookieOpts(0));
  setDisplayCookies(res, user);
  return res;
}
