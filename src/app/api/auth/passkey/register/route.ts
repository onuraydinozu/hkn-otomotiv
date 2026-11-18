import { NextRequest, NextResponse } from "next/server";
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { getRequestSession, cookieOpts } from "@/lib/auth/request";
import {
  CHALLENGE_COOKIE,
  CHALLENGE_MAX_AGE,
  getRpAndOrigin,
  readAllPasskeys,
  saveAllPasskeys,
  signChallengeCookie,
  uint8ToB64url,
  verifyChallengeCookie,
} from "@/lib/auth/webauthn";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getRequestSession(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Oturum gerekli" }, { status: 401 });
  }
  const all = await readAllPasskeys();
  const mine = all
    .filter((p) => p.userId === session.uid)
    .map(({ id, deviceLabel, createdAt, lastUsedAt }) => ({
      id,
      deviceLabel,
      createdAt,
      lastUsedAt,
    }));
  return NextResponse.json({ success: true, data: mine });
}

export async function POST(req: NextRequest) {
  const session = await getRequestSession(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Oturum gerekli" }, { status: 401 });
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "Geçersiz istek" }, { status: 400 });
  }

  const { rpID, origin } = getRpAndOrigin(req);

  if (body?.action === "options") {
    const all = await readAllPasskeys();
    const mine = all.filter((p) => p.userId === session.uid);

    const options = await generateRegistrationOptions({
      rpName: "HKN Otomotiv Portal",
      rpID,
      userName: session.email || session.name,
      userDisplayName: session.name,
      userID: new TextEncoder().encode(session.uid),
      attestationType: "none",
      excludeCredentials: mine.map((p) => ({
        id: p.id,
        transports: p.transports as any,
      })),
      authenticatorSelection: {
        residentKey: "required",
        requireResidentKey: true,
        userVerification: "required",
      },
    });

    const challengeCookie = await signChallengeCookie(options.challenge, session.uid);
    const res = NextResponse.json({ success: true, options });
    res.cookies.set(CHALLENGE_COOKIE, challengeCookie, cookieOpts(CHALLENGE_MAX_AGE));
    return res;
  }

  if (body?.action === "verify") {
    const saved = await verifyChallengeCookie(req.cookies.get(CHALLENGE_COOKIE)?.value);
    if (!saved || saved.userId !== session.uid) {
      return NextResponse.json(
        { success: false, error: "Doğrulama süresi doldu. Lütfen tekrar deneyin." },
        { status: 400 }
      );
    }

    try {
      const verification = await verifyRegistrationResponse({
        response: body.response,
        expectedChallenge: saved.challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        requireUserVerification: true,
      });

      if (!verification.verified || !verification.registrationInfo) {
        return NextResponse.json(
          { success: false, error: "Biyometrik kayıt doğrulanamadı." },
          { status: 400 }
        );
      }

      const { credential } = verification.registrationInfo;
      const all = await readAllPasskeys();
      const newEntry = {
        id: credential.id,
        userId: session.uid,
        publicKey: uint8ToB64url(credential.publicKey),
        counter: credential.counter,
        transports: credential.transports || body.response?.response?.transports || [],
        deviceLabel: String(body.deviceLabel || "Face ID / Biyometrik Cihaz").slice(0, 60),
        createdAt: new Date().toISOString(),
      };

      const filtered = all.filter((p) => p.id !== newEntry.id);
      await saveAllPasskeys([newEntry, ...filtered]);

      const res = NextResponse.json({
        success: true,
        passkey: {
          id: newEntry.id,
          deviceLabel: newEntry.deviceLabel,
          createdAt: newEntry.createdAt,
        },
      });
      res.cookies.set(CHALLENGE_COOKIE, "", cookieOpts(0));
      return res;
    } catch (err: any) {
      return NextResponse.json(
        { success: false, error: err?.message || "Biyometrik kayıt sırasında hata oluştu." },
        { status: 400 }
      );
    }
  }

  return NextResponse.json({ success: false, error: "Geçersiz işlem" }, { status: 400 });
}

export async function DELETE(req: NextRequest) {
  const session = await getRequestSession(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Oturum gerekli" }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ success: false, error: "Kayıt ID gerekli" }, { status: 400 });
  }
  const all = await readAllPasskeys();
  const next = all.filter((p) => !(p.id === id && p.userId === session.uid));
  await saveAllPasskeys(next);
  return NextResponse.json({ success: true });
}
