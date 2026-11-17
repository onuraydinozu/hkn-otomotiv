// İmzalı oturum belirteci (HMAC-SHA256). Edge (middleware) ve Node (API) ortamlarında çalışır.

export const SESSION_COOKIE = "hkn_session";
export const PENDING_COOKIE = "hkn_pending";

export const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 gün
export const PENDING_MAX_AGE = 60 * 10; // 10 dakika (yönetici doğrulama adımları için)

export type SessionRole = "admin" | "staff" | "counter";

export interface SessionPayload {
  uid: string;
  name: string;
  email: string;
  role: SessionRole;
  stage: "full" | "pending";
  totpOk?: boolean;
  exp: number; // unix saniye
}

let warned = false;
function getSecret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 16) return s;
  if (!warned) {
    warned = true;
    console.warn(
      "[auth] SESSION_SECRET ortam değişkeni tanımlı değil. Geçici yedek anahtar kullanılıyor; Vercel'de SESSION_SECRET tanımlayın."
    );
  }
  return process.env.R2_SECRET_ACCESS_KEY || "hkn-gecici-oturum-anahtari-lutfen-SESSION_SECRET-tanimlayin";
}

function b64urlEncode(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlDecode(str: string): Uint8Array {
  const pad = str.length % 4 === 0 ? "" : "=".repeat(4 - (str.length % 4));
  const bin = atob(str.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function getKey(): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(getSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function signSession(
  payload: Omit<SessionPayload, "exp">,
  maxAgeSeconds: number
): Promise<string> {
  const full: SessionPayload = { ...payload, exp: Math.floor(Date.now() / 1000) + maxAgeSeconds };
  const body = b64urlEncode(new TextEncoder().encode(JSON.stringify(full)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await getKey(), new TextEncoder().encode(body)));
  return `${body}.${b64urlEncode(sig)}`;
}

export async function verifySession(token: string | undefined | null): Promise<SessionPayload | null> {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  try {
    const [body, sig] = parts;
    const ok = await crypto.subtle.verify(
      "HMAC",
      await getKey(),
      b64urlDecode(sig) as unknown as BufferSource,
      new TextEncoder().encode(body)
    );
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder().decode(b64urlDecode(body))) as SessionPayload;
    if (!payload || typeof payload.exp !== "number" || payload.exp < Math.floor(Date.now() / 1000)) return null;
    if (payload.role !== "admin" && payload.role !== "staff" && payload.role !== "counter") return null;
    return payload;
  } catch {
    return null;
  }
}

export async function getFullSession(token: string | undefined | null): Promise<SessionPayload | null> {
  const s = await verifySession(token);
  return s && s.stage === "full" ? s : null;
}
