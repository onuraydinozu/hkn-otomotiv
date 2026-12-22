"use client";

// ==========================================
// 1. SİLME GÜVENLİK ŞİFRESİ (DELETE SECURITY PIN)
// ==========================================
const DELETE_PIN_STORAGE_KEY = "hkn_delete_security_pin";
export const DEFAULT_DELETE_PIN = "5858";

/**
 * Güncel silme güvenlik şifresini getirir.
 * İlk kurulumda varsayılan olarak "5858" döner.
 */
export function getDeleteSecurityPin(): string {
  if (typeof window === "undefined") return DEFAULT_DELETE_PIN;
  try {
    const stored = localStorage.getItem(DELETE_PIN_STORAGE_KEY);
    return stored ? stored.trim() : DEFAULT_DELETE_PIN;
  } catch {
    return DEFAULT_DELETE_PIN;
  }
}

/**
 * Silme güvenlik şifresini günceller.
 */
export function setDeleteSecurityPin(newPin: string): boolean {
  if (typeof window === "undefined") return false;
  const clean = newPin.trim();
  if (!clean || clean.length < 3) return false;

  try {
    localStorage.setItem(DELETE_PIN_STORAGE_KEY, clean);
    window.dispatchEvent(new CustomEvent("hkn_security_pin_updated", { detail: clean }));

    // Bulut (Cloud KV) ile senkronize et
    fetch("/api/cloud-sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "security_settings",
        action: "save",
        payload: { deletePin: clean },
      }),
    }).catch(() => {});

    return true;
  } catch {
    return false;
  }
}

/**
 * Buluttan silme güvenlik şifresini çek ve senkronize et
 */
export async function syncSecuritySettingsFromCloud(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const roleCookie = document.cookie
      .split("; ")
      .find((c) => c.startsWith("hkn_role="))
      ?.split("=")[1];
    if (roleCookie !== "admin") return;

    const res = await fetch("/api/cloud-sync?type=security_settings");
    if (!res.ok) return;
    const json = await res.json();
    if (json.success && json.data?.deletePin) {
      localStorage.setItem(DELETE_PIN_STORAGE_KEY, json.data.deletePin);
      window.dispatchEvent(new CustomEvent("hkn_security_pin_updated", { detail: json.data.deletePin }));
    }
  } catch {}
}

if (typeof window !== "undefined") {
  setTimeout(() => {
    void syncSecuritySettingsFromCloud();
  }, 200);
  window.addEventListener("focus", () => {
    void syncSecuritySettingsFromCloud();
  });
}

/**
 * Girilen şifrenin doğruluğunu kontrol eder (yerel önbellek).
 */
export function verifyDeleteSecurityPin(inputPin: string): boolean {
  const currentPin = getDeleteSecurityPin();
  return inputPin.trim() === currentPin;
}

/**
 * Farklı cihaz ve personel oturumlarında güncel yönetici PIN kodunu
 * PIN değerini istemciye sızdırmadan doğrudan sunucu (Cloud KV) üzerinden doğrular.
 */
export async function verifyDeleteSecurityPinServer(inputPin: string): Promise<boolean> {
  const clean = (inputPin || "").trim();
  if (!clean) return false;
  if (typeof window === "undefined") return verifyDeleteSecurityPin(clean);
  try {
    const res = await fetch("/api/cloud-sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "security_settings",
        action: "verifyPin",
        payload: { pin: clean },
      }),
    });
    if (res.ok) {
      const json = await res.json();
      if (typeof json?.valid === "boolean") {
        return json.valid;
      }
    }
  } catch {}
  return verifyDeleteSecurityPin(clean);
}


// ==========================================
// 2. MICROSOFT AUTHENTICATOR (2FA - TOTP RFC 6238)
// ==========================================
const TWO_FACTOR_STORAGE_KEY = "hkn_2fa_settings";
// RFC 4648 Base32: Yalnızca A-Z ve 2-7 karakterleri geçerlidir (0, 1, 8, 9 içermez)
export const DEFAULT_2FA_SECRET = "HKNOTOMOTIVADMIN"; 
export const DEFAULT_2FA_ACCOUNT = "onuuraydin@gmail.com";

export interface TwoFactorSettings {
  isEnabled: boolean;
  secret: string;
  accountName: string;
  issuer: string;
}

/**
 * Bir metnin geçerli bir Base32 dizisi olup olmadığını denetler (RFC 4648).
 */
export function isValidBase32(str: string): boolean {
  if (!str) return false;
  const clean = str.replace(/[\s-]/g, "").toUpperCase();
  return /^[A-Z2-7]{8,}$/.test(clean);
}

/**
 * Yalnızca geçerli Base32 (A-Z ve 2-7) karakterlerinden oluşan rastgele bir gizli anahtar üretir.
 */
export function generateNewBase32Secret(length: number = 16): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let res = "";
  const cryptoObj = typeof window !== "undefined" ? window.crypto : (globalThis as any).crypto;
  if (cryptoObj && cryptoObj.getRandomValues) {
    const randomBytes = new Uint8Array(length);
    cryptoObj.getRandomValues(randomBytes);
    for (let i = 0; i < length; i++) {
      res += alphabet[randomBytes[i] % alphabet.length];
    }
  } else {
    for (let i = 0; i < length; i++) {
      res += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
  }
  return res;
}

/**
 * 2FA ayarlarını getirir.
 * Hem localStorage hem de cookie'lerden senkronize şekilde okur.
 */
export function get2FASettings(): TwoFactorSettings {
  const defaultSettings: TwoFactorSettings = {
    isEnabled: false,
    secret: DEFAULT_2FA_SECRET,
    accountName: DEFAULT_2FA_ACCOUNT,
    issuer: "HKN Otomotiv",
  };

  if (typeof window === "undefined") return defaultSettings;

  let isEnabled = false;
  let secret = DEFAULT_2FA_SECRET;
  let accountName = DEFAULT_2FA_ACCOUNT;
  let issuer = "HKN Otomotiv";

  try {
    // 1. LocalStorage kontrolü
    const raw = localStorage.getItem(TWO_FACTOR_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed.isEnabled === "boolean") isEnabled = parsed.isEnabled;
      if (parsed.secret && isValidBase32(parsed.secret)) secret = parsed.secret.replace(/[\s-]/g, "").toUpperCase();
      if (parsed.accountName && parsed.accountName !== "admin@hknotomotiv.com") accountName = parsed.accountName;
      if (parsed.issuer) issuer = parsed.issuer;
    }
  } catch {}

  // 2. Cookie kontrolü (LocalStorage boşsa veya farklı tarayıcı/pencere senkronu için)
  try {
    const cookieEnabled = document.cookie.match(/hkn_2fa_enabled=([^;]+)/);
    if (cookieEnabled) {
      isEnabled = cookieEnabled[1] === "1" || cookieEnabled[1] === "true";
    }
    const cookieSecret = document.cookie.match(/hkn_2fa_secret=([^;]+)/);
    if (cookieSecret && isValidBase32(decodeURIComponent(cookieSecret[1]))) {
      secret = decodeURIComponent(cookieSecret[1]).replace(/[\s-]/g, "").toUpperCase();
    }
    const cookieAccount = document.cookie.match(/hkn_2fa_account=([^;]+)/);
    if (cookieAccount) {
      const acc = decodeURIComponent(cookieAccount[1]);
      if (acc && acc !== "admin@hknotomotiv.com") accountName = acc;
    }
  } catch {}

  return { isEnabled, secret, accountName, issuer };
}

/**
 * 2FA ayarlarını günceller.
 * Hem localStorage hem de cookie ve BroadcastChannel'a senkronize yazar.
 */
export function set2FASettings(settings: Partial<TwoFactorSettings>): void {
  if (typeof window === "undefined") return;
  const current = get2FASettings();
  let secret = settings.secret ? settings.secret.replace(/[\s-]/g, "").toUpperCase() : current.secret;
  if (!isValidBase32(secret)) {
    secret = DEFAULT_2FA_SECRET;
  }

  const next: TwoFactorSettings = {
    ...current,
    ...settings,
    secret,
  };

  try {
    localStorage.setItem(TWO_FACTOR_STORAGE_KEY, JSON.stringify(next));
  } catch {}

  try {
    document.cookie = `hkn_2fa_enabled=${next.isEnabled ? "1" : "0"}; path=/; max-age=31536000; SameSite=Lax`;
    document.cookie = `hkn_2fa_secret=${encodeURIComponent(next.secret)}; path=/; max-age=31536000; SameSite=Lax`;
    document.cookie = `hkn_2fa_account=${encodeURIComponent(next.accountName)}; path=/; max-age=31536000; SameSite=Lax`;
  } catch {}

  window.dispatchEvent(new CustomEvent("hkn_2fa_settings_updated", { detail: next }));

  if ("BroadcastChannel" in window) {
    try {
      const bc = new BroadcastChannel("hkn_stock_channel");
      bc.postMessage({ type: "2FA_SETTINGS_UPDATED", settings: next });
    } catch {}
  }
}

/**
 * Microsoft Authenticator için standart otpauth:// formatında URI üretir.
 */
export function getTotpAuthUri(secret: string, accountName: string = DEFAULT_2FA_ACCOUNT, issuer: string = "HKN Otomotiv"): string {
  const cleanSecret = secret.replace(/[\s-]/g, "").toUpperCase();
  const encAccount = encodeURIComponent(accountName);
  const encIssuer = encodeURIComponent(issuer);
  return `otpauth://totp/${encIssuer}:${encAccount}?secret=${cleanSecret}&issuer=${encIssuer}&algorithm=SHA1&digits=6&period=30`;
}

/**
 * Microsoft Authenticator için taranabilir QR Kod görseli URL'si döner.
 */
export function getTotpQrCodeUrl(secret: string, accountName: string = DEFAULT_2FA_ACCOUNT, issuer: string = "HKN Otomotiv"): string {
  const otpAuth = getTotpAuthUri(secret, accountName, issuer);
  return `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(otpAuth)}&margin=10`;
}

// ----------------------------------------------------
// 100% PURE JAVASCRIPT SHA-1 & HMAC-SHA1 MOTORU (RFC 4226 / 6238)
// window.crypto.subtle bağımlılığı yoktur; HTTP, HTTPS, Mobil her yerde kesin ve aynı çalışır.
// ----------------------------------------------------
function pureSha1(bytes: Uint8Array): Uint8Array {
  const len = bytes.length;
  const bitLen = len * 8;
  const newLen = (((len + 8) >> 6) + 1) << 6;
  const padded = new Uint8Array(newLen);
  padded.set(bytes);
  padded[len] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(newLen - 4, bitLen >>> 0, false);
  view.setUint32(newLen - 8, Math.floor(bitLen / 0x100000000), false);

  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;

  const w = new Int32Array(80);

  for (let i = 0; i < newLen; i += 64) {
    for (let j = 0; j < 16; j++) {
      w[j] = view.getInt32(i + j * 4, false);
    }
    for (let j = 16; j < 80; j++) {
      const n = w[j - 3] ^ w[j - 8] ^ w[j - 14] ^ w[j - 16];
      w[j] = (n << 1) | (n >>> 31);
    }

    let a = h0, b = h1, c = h2, d = h3, e = h4;

    for (let j = 0; j < 80; j++) {
      let f = 0, k = 0;
      if (j < 20) {
        f = (b & c) | ((~b) & d);
        k = 0x5a827999;
      } else if (j < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (j < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }

      const temp = (((a << 5) | (a >>> 27)) + f + e + k + w[j]) | 0;
      e = d;
      d = c;
      c = (b << 30) | (b >>> 2);
      b = a;
      a = temp;
    }

    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
  }

  const result = new Uint8Array(20);
  const outView = new DataView(result.buffer);
  outView.setInt32(0, h0, false);
  outView.setInt32(4, h1, false);
  outView.setInt32(8, h2, false);
  outView.setInt32(12, h3, false);
  outView.setInt32(16, h4, false);
  return result;
}

function pureHmacSha1(key: Uint8Array, message: Uint8Array): Uint8Array {
  const blockSize = 64;
  let k = key;
  if (k.length > blockSize) {
    k = pureSha1(k);
  }
  const paddedKey = new Uint8Array(blockSize);
  paddedKey.set(k);

  const oPad = new Uint8Array(blockSize + 20);
  const iPad = new Uint8Array(blockSize + message.length);

  for (let i = 0; i < blockSize; i++) {
    oPad[i] = paddedKey[i] ^ 0x5c;
    iPad[i] = paddedKey[i] ^ 0x36;
  }
  iPad.set(message, blockSize);

  const innerHash = pureSha1(iPad);
  oPad.set(innerHash, blockSize);

  return pureSha1(oPad);
}

const RFC4648_BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32ToBytes(base32: string): Uint8Array {
  const clean = base32.toUpperCase().replace(/[\s-]/g, "");
  const bits: number[] = [];

  for (let i = 0; i < clean.length; i++) {
    const val = RFC4648_BASE32_ALPHABET.indexOf(clean[i]);
    if (val === -1) continue;
    for (let b = 4; b >= 0; b--) {
      bits.push((val >> b) & 1);
    }
  }

  const bytes = new Uint8Array(Math.floor(bits.length / 8));
  for (let i = 0; i < bytes.length; i++) {
    let byteVal = 0;
    for (let b = 0; b < 8; b++) {
      byteVal = (byteVal << 1) | bits[i * 8 + b];
    }
    bytes[i] = byteVal;
  }
  return bytes;
}

/**
 * Belirli bir zaman adımı (counter) için 6 haneli TOTP kodunu üretir.
 */
function generateHOTP(secretBytes: Uint8Array, counter: number): string {
  const counterBuffer = new Uint8Array(8);
  const view = new DataView(counterBuffer.buffer);
  view.setUint32(4, counter, false);

  const sigBytes = pureHmacSha1(secretBytes, counterBuffer);
  const offset = sigBytes[sigBytes.length - 1] & 0x0f;
  const binary =
    ((sigBytes[offset] & 0x7f) << 24) |
    ((sigBytes[offset + 1] & 0xff) << 16) |
    ((sigBytes[offset + 2] & 0xff) << 8) |
    (sigBytes[offset + 3] & 0xff);

  const otp = binary % 1000000;
  return String(otp).padStart(6, "0");
}

/**
 * Şu anki geçerli 6 haneli TOTP kodunu üretir.
 */
export async function getLiveTotpToken(secret: string, offsetSteps: number = 0): Promise<string> {
  const secretBytes = base32ToBytes(secret);
  const epoch = Math.floor(Date.now() / 1000);
  const timeStep = Math.floor(epoch / 30) + offsetSteps;
  return generateHOTP(secretBytes, timeStep);
}

/**
 * Kullanıcının Microsoft Authenticator'dan girdiği 6 haneli kodu doğrular.
 * Gelişmiş Zaman Toleransı: [-2, -1, 0, 1, 2] (Toplam 60 saniyelik tolerans penceresi)
 * Bu sayede telefon saati bilgisayardan 20-30 sn farklı olsa bile veya kodun son saniyelerinde basılsa bile sorunsuz doğrulanır.
 */
export async function verifyTotpCode(secret: string, inputCode: string): Promise<boolean> {
  const cleanInput = inputCode.trim().replace(/\D/g, "");
  if (cleanInput.length !== 6) {
    return false;
  }

  const secretBytes = base32ToBytes(secret);
  const epoch = Math.floor(Date.now() / 1000);
  const currentStep = Math.floor(epoch / 30);

  // [0, -1, 1, -2, 2]: Anlık adım, 30sn öncesi, 30sn sonrası, 60sn öncesi, 60sn sonrası
  const stepOffsets = [0, -1, 1, -2, 2];
  for (const stepOffset of stepOffsets) {
    try {
      const expectedCode = generateHOTP(secretBytes, currentStep + stepOffset);
      if (expectedCode === cleanInput) {
        return true;
      }
    } catch (err) {
      console.warn("TOTP verify error:", err);
    }
  }

  return false;
}
