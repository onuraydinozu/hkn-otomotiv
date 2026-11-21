import type { NextRequest } from "next/server";
import { readCloudJson, writeCloudJson } from "@/lib/cloud-kv";
import { signSession, verifySession } from "@/lib/auth/session";

export const PASSKEYS_CLOUD_KEY = "passkeys_v1.json";
export const CHALLENGE_COOKIE = "hkn_webauthn_challenge";
export const CHALLENGE_MAX_AGE = 300; // 5 dakika

export interface StoredPasskey {
  id: string; // base64url credential ID
  userId: string;
  publicKey: string; // base64url encoded Uint8Array
  counter: number;
  transports?: string[];
  deviceLabel: string;
  createdAt: string;
  lastUsedAt?: string;
}

export function getRpAndOrigin(req: NextRequest): { rpID: string; origin: string } {
  const rawHost =
    req.headers.get("x-forwarded-host") ||
    req.headers.get("host") ||
    req.nextUrl.host ||
    "localhost:3000";
  const host = rawHost.split(",")[0].trim();
  const rawRpID = host.split(":")[0].toLowerCase();
  const rpID = rawRpID === "www.hknotomotiv.shop" ? "hknotomotiv.shop" : rawRpID;

  const protoHeader = req.headers.get("x-forwarded-proto");
  const proto = protoHeader
    ? protoHeader.split(",")[0].trim()
    : rpID === "localhost" || rpID === "127.0.0.1"
    ? "http"
    : "https";

  const originHeader = req.headers.get("origin");
  const origin = originHeader || `${proto}://${host}`;
  return { rpID, origin };
}

export function uint8ToB64url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64url");
}

export function b64urlToUint8(str: string): Uint8Array<ArrayBuffer> {
  const buf = Buffer.from(str, "base64url");
  const ab = new ArrayBuffer(buf.length);
  const view = new Uint8Array(ab);
  view.set(buf);
  return view;
}

export async function readAllPasskeys(): Promise<StoredPasskey[]> {
  try {
    const list = await readCloudJson<StoredPasskey[]>(PASSKEYS_CLOUD_KEY, []);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function saveAllPasskeys(list: StoredPasskey[]): Promise<void> {
  await writeCloudJson(PASSKEYS_CLOUD_KEY, list);
}

export async function signChallengeCookie(challenge: string, userId?: string): Promise<string> {
  // Challenge'ı mevcut HMAC-SHA256 imzalayıcı içinde güvenli bir biçimde sakla
  return signSession(
    {
      uid: userId || "anon",
      name: challenge,
      email: "webauthn",
      role: "staff",
      stage: "pending",
    },
    CHALLENGE_MAX_AGE
  );
}

export async function verifyChallengeCookie(
  token: string | undefined | null
): Promise<{ challenge: string; userId?: string } | null> {
  const s = await verifySession(token);
  if (!s || s.stage !== "pending" || s.email !== "webauthn" || !s.name) return null;
  return { challenge: s.name, userId: s.uid === "anon" ? undefined : s.uid };
}
