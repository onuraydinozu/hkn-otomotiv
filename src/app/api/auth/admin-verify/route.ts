import { NextRequest, NextResponse } from "next/server";
import {
  PENDING_COOKIE,
  PENDING_MAX_AGE,
  SESSION_COOKIE,
  SESSION_MAX_AGE,
  signSession,
  verifySession,
} from "@/lib/auth/session";
import { cookieOpts, getClientIp } from "@/lib/auth/request";
import { verifyTotp } from "@/lib/auth/totp";
import { getCloudSecuritySettingsAction, appendCloudAdminLoginLogAction } from "@/app/actions/cloudStore";
import { readAllUsersRaw } from "@/lib/server/users-store";
import { setDisplayCookies } from "@/lib/auth/display-cookies";

export const dynamic = "force-dynamic";

const MAX_PHOTO_CHARS = 400_000; // ~300 KB JPEG
const totpAttempts = new Map<string, { count: number; first: number }>();
const TOTP_WINDOW_MS = 10 * 60 * 1000;
const MAX_TOTP_ATTEMPTS = 6;

function tooManyTotp(key: string): boolean {
  const a = totpAttempts.get(key);
  if (!a) return false;
  if (Date.now() - a.first > TOTP_WINDOW_MS) {
    totpAttempts.delete(key);
    return false;
  }
  return a.count >= MAX_TOTP_ATTEMPTS;
}

function registerTotpFail(key: string) {
  const a = totpAttempts.get(key);
  if (!a || Date.now() - a.first > TOTP_WINDOW_MS) totpAttempts.set(key, { count: 1, first: Date.now() });
  else a.count++;
}

export async function POST(req: NextRequest) {
  const pending = await verifySession(req.cookies.get(PENDING_COOKIE)?.value);
  if (!pending || pending.stage !== "pending" || pending.role !== "admin") {
    return NextResponse.json(
      { success: false, error: "Doğrulama süresi doldu. Lütfen yeniden giriş yapın." },
      { status: 401 }
    );
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "Geçersiz istek" }, { status: 400 });
  }

  // ADIM 1: Microsoft Authenticator kodu
  if (body?.stage === "totp") {
    const rateKey = `${getClientIp(req)}|${pending.uid}`;
    if (tooManyTotp(rateKey)) {
      return NextResponse.json(
        { success: false, error: "Çok fazla hatalı doğrulama kodu. Lütfen 10 dakika sonra tekrar deneyin." },
        { status: 429 }
      );
    }
    const sec = await getCloudSecuritySettingsAction();
    if (!sec?.twoFactorEnabled || !sec?.twoFactorSecret) {
      const token = await signSession({ ...pending, totpOk: true }, PENDING_MAX_AGE);
      const res = NextResponse.json({ success: true });
      res.cookies.set(PENDING_COOKIE, token, cookieOpts(PENDING_MAX_AGE));
      return res;
    }
    if (!verifyTotp(sec.twoFactorSecret, String(body?.code || ""))) {
      registerTotpFail(rateKey);
      return NextResponse.json(
        { success: false, error: "Geçersiz veya süresi dolmuş kod! Telefonunuzdaki güncel 6 haneli kodu giriniz." },
        { status: 401 }
      );
    }
    totpAttempts.delete(rateKey);
    const token = await signSession({ ...pending, totpOk: true }, PENDING_MAX_AGE);
    const res = NextResponse.json({ success: true });
    res.cookies.set(PENDING_COOKIE, token, cookieOpts(PENDING_MAX_AGE));
    return res;
  }

  // ADIM 2: Güvenlik fotoğrafı (veya kayıt altına alınan fotoğrafsız geçiş)
  if (body?.stage === "photo") {
    if (!pending.totpOk) {
      return NextResponse.json({ success: false, error: "Önce 2 aşamalı doğrulamayı tamamlayın." }, { status: 401 });
    }

    let photo: string | null = typeof body?.photoBase64 === "string" ? body.photoBase64 : null;
    if (photo && (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo) || photo.length > MAX_PHOTO_CHARS)) {
      return NextResponse.json({ success: false, error: "Fotoğraf verisi geçersiz." }, { status: 400 });
    }

    const users = await readAllUsersRaw();
    const user = users.find((u) => u.id === pending.uid);
    if (!user || user.role !== "admin" || user.is_suspended || user.status === "PASSIVE") {
      return NextResponse.json({ success: false, error: "Hesap doğrulanamadı." }, { status: 403 });
    }

    const now = new Date();
    const status = photo ? "SUCCESS" : "PHOTO_BYPASSED";
    try {
      await appendCloudAdminLoginLogAction({
        id: `adm-log-${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
        userId: user.id,
        fullName: user.fullName,
        email: user.email,
        timestamp: now.toISOString(),
        timeFormatted: now.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" }),
        dateFormatted: now.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Istanbul" }),
        photoBase64: photo,
        deviceInfo: String(body?.deviceInfo || "Web Tarayıcı").slice(0, 60),
        ipAddress: getClientIp(req),
        status,
        note:
          status === "PHOTO_BYPASSED"
            ? "Kamera izni verilmedi veya donanım yok (Fotoğrafsız Giriş)"
            : "Yönetici güvenlik fotoğrafı ile giriş",
      } as any);
    } catch {}

    const token = await signSession(
      { uid: user.id, name: user.fullName, email: user.email, role: "admin", stage: "full" },
      SESSION_MAX_AGE
    );
    const res = NextResponse.json({ success: true });
    res.cookies.set(SESSION_COOKIE, token, cookieOpts(SESSION_MAX_AGE));
    res.cookies.set(PENDING_COOKIE, "", cookieOpts(0));
    setDisplayCookies(res, user);
    return res;
  }

  return NextResponse.json({ success: false, error: "Geçersiz adım" }, { status: 400 });
}
