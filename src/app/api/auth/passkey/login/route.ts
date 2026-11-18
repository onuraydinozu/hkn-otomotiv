import { NextRequest, NextResponse } from "next/server";
import {
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import {
  SESSION_COOKIE,
  PENDING_COOKIE,
  SESSION_MAX_AGE,
  PENDING_MAX_AGE,
  signSession,
} from "@/lib/auth/session";
import { cookieOpts } from "@/lib/auth/request";
import { setDisplayCookies } from "@/lib/auth/display-cookies";
import { readAllUsersRaw, sanitizeUser } from "@/lib/server/users-store";
import {
  CHALLENGE_COOKIE,
  CHALLENGE_MAX_AGE,
  b64urlToUint8,
  getRpAndOrigin,
  readAllPasskeys,
  saveAllPasskeys,
  signChallengeCookie,
  verifyChallengeCookie,
} from "@/lib/auth/webauthn";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "Geçersiz istek" }, { status: 400 });
  }

  const { rpID, origin } = getRpAndOrigin(req);

  if (body?.action === "options") {
    const options = await generateAuthenticationOptions({
      rpID,
      userVerification: "required",
      allowCredentials: [], // Kullanıcı adı veya şifre olmadan cihazdaki kayıtlı Passkey'i seçtirir
    });

    const challengeCookie = await signChallengeCookie(options.challenge);
    const res = NextResponse.json({ success: true, options });
    res.cookies.set(CHALLENGE_COOKIE, challengeCookie, cookieOpts(CHALLENGE_MAX_AGE));
    return res;
  }

  if (body?.action === "verify") {
    const saved = await verifyChallengeCookie(req.cookies.get(CHALLENGE_COOKIE)?.value);
    if (!saved) {
      return NextResponse.json(
        { success: false, error: "Doğrulama süresi doldu. Lütfen tekrar deneyin." },
        { status: 400 }
      );
    }

    const credentialId = String(body?.response?.id || "");
    if (!credentialId) {
      return NextResponse.json({ success: false, error: "Geçersiz biyometrik yanıt." }, { status: 400 });
    }

    const allPasskeys = await readAllPasskeys();
    const passkey = allPasskeys.find((p) => p.id === credentialId);
    if (!passkey) {
      return NextResponse.json(
        { success: false, error: "Bu cihaza kayıtlı bir HKN Portal hesabı bulunamadı." },
        { status: 401 }
      );
    }

    const users = await readAllUsersRaw();
    const user = users.find((u) => u.id === passkey.userId);
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Eşleşen kullanıcı hesabı bulunamadı." },
        { status: 401 }
      );
    }

    if (user.is_suspended || user.status === "PASSIVE") {
      return NextResponse.json(
        { success: false, error: "Hesabınız yöneticiniz tarafından askıya alınmıştır!" },
        { status: 403 }
      );
    }

    try {
      const verification = await verifyAuthenticationResponse({
        response: body.response,
        expectedChallenge: saved.challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        credential: {
          id: passkey.id,
          publicKey: b64urlToUint8(passkey.publicKey),
          counter: passkey.counter,
          transports: passkey.transports as any,
        },
        requireUserVerification: true,
      });

      if (!verification.verified) {
        return NextResponse.json(
          { success: false, error: "Face ID / Biyometrik doğrulama başarısız." },
          { status: 401 }
        );
      }

      // Sayaç ve son kullanım tarihini güncelle
      const updatedPasskeys = allPasskeys.map((p) =>
        p.id === passkey.id
          ? {
              ...p,
              counter: verification.authenticationInfo.newCounter,
              lastUsedAt: new Date().toISOString(),
            }
          : p
      );
      await saveAllPasskeys(updatedPasskeys);
    } catch (err: any) {
      return NextResponse.json(
        { success: false, error: err?.message || "Biyometrik doğrulama hatası." },
        { status: 401 }
      );
    }

    const safeUser = sanitizeUser(user);
    const base = { uid: user.id, name: user.fullName, email: user.email, role: user.role };

    // Yönetici ise Face ID sonrası güvenlik fotoğrafı adımına yönlendir (2FA zaten biyometrik olarak doğrulandı)
    if (user.role === "admin") {
      const pending = await signSession({ ...base, stage: "pending", totpOk: true }, PENDING_MAX_AGE);
      const res = NextResponse.json({
        success: true,
        user: safeUser,
        next: "admin_verify",
        requires2fa: false,
      });
      res.cookies.set(CHALLENGE_COOKIE, "", cookieOpts(0));
      res.cookies.set(PENDING_COOKIE, pending, cookieOpts(PENDING_MAX_AGE));
      res.cookies.set(SESSION_COOKIE, "", cookieOpts(0));
      return res;
    }

    const token = await signSession({ ...base, stage: "full" }, SESSION_MAX_AGE);
    const res = NextResponse.json({ success: true, user: safeUser, next: "done" });
    res.cookies.set(CHALLENGE_COOKIE, "", cookieOpts(0));
    res.cookies.set(SESSION_COOKIE, token, cookieOpts(SESSION_MAX_AGE));
    res.cookies.set(PENDING_COOKIE, "", cookieOpts(0));
    setDisplayCookies(res, user);
    return res;
  }

  return NextResponse.json({ success: false, error: "Geçersiz işlem" }, { status: 400 });
}
