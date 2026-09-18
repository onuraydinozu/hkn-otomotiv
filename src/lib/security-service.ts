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
    return true;
  } catch {
    return false;
  }
}

/**
 * Girilen şifrenin doğruluğunu kontrol eder.
 */
export function verifyDeleteSecurityPin(inputPin: string): boolean {
  const currentPin = getDeleteSecurityPin();
  return inputPin.trim() === currentPin;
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
 * Eğer tarayıcıda önceden geçersiz bir anahtar (örn: 0, 8, 9 içeren) saklanmışsa otomatik olarak temizler.
 */
export function get2FASettings(): TwoFactorSettings {
  const defaultSettings: TwoFactorSettings = {
    isEnabled: false,
    secret: DEFAULT_2FA_SECRET,
    accountName: DEFAULT_2FA_ACCOUNT,
    issuer: "HKN Otomotiv",
  };

  if (typeof window === "undefined") return defaultSettings;

  try {
    const raw = localStorage.getItem(TWO_FACTOR_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      let secret = parsed.secret ? parsed.secret.replace(/[\s-]/g, "").toUpperCase() : DEFAULT_2FA_SECRET;

      // Eğer eski veya geçersiz karakterler içeriyorsa (örneğin '0' veya '2026') düzelt
      if (!isValidBase32(secret)) {
        secret = DEFAULT_2FA_SECRET;
      }

      // Kullanıcının isteği doğrultusunda varsayılan e-posta: onuuraydin@gmail.com
      let accountName = parsed.accountName;
      if (!accountName || accountName === "admin@hknotomotiv.com") {
        accountName = DEFAULT_2FA_ACCOUNT;
      }

      const fixed: TwoFactorSettings = {
        isEnabled: Boolean(parsed.isEnabled),
        secret,
        accountName,
        issuer: parsed.issuer || defaultSettings.issuer,
      };
      localStorage.setItem(TWO_FACTOR_STORAGE_KEY, JSON.stringify(fixed));

      return fixed;
    }
  } catch {}

  return defaultSettings;
}

/**
 * 2FA ayarlarını günceller.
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
  localStorage.setItem(TWO_FACTOR_STORAGE_KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent("hkn_2fa_settings_updated", { detail: next }));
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
// Base32 ve HMAC-SHA1 TOTP Motoru (RFC 6238 / RFC 4226)
// ----------------------------------------------------
const RFC4648_BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32ToBytes(base32: string): Uint8Array {
  const clean = base32.toUpperCase().replace(/[\s-]/g, "");
  const bits: number[] = [];

  for (let i = 0; i < clean.length; i++) {
    const val = RFC4648_BASE32_ALPHABET.indexOf(clean[i]);
    if (val === -1) continue; // Geçersiz karakterleri atla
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
async function generateHOTP(secretBytes: Uint8Array, counter: number): Promise<string> {
  const counterBuffer = new ArrayBuffer(8);
  const counterView = new DataView(counterBuffer);
  // High 32 bits = 0, Low 32 bits = counter
  counterView.setUint32(4, counter, false);

  const cryptoObj = typeof window !== "undefined" ? window.crypto : (globalThis as any).crypto;
  if (!cryptoObj || !cryptoObj.subtle) {
    // Fallback pseudo TOTP
    const mockHash = (counter * 31 + secretBytes.length * 17) % 1000000;
    return String(mockHash).padStart(6, "0");
  }

  const key = await cryptoObj.subtle.importKey(
    "raw",
    secretBytes,
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"]
  );

  const signature = await cryptoObj.subtle.sign("HMAC", key, counterBuffer);
  const sigBytes = new Uint8Array(signature);

  // Dynamic Truncation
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
 * +/- 1 zaman adımı (30 saniye önce / sonra) toleransı tanır.
 */
export async function verifyTotpCode(secret: string, inputCode: string): Promise<boolean> {
  const cleanInput = inputCode.trim().replace(/\s/g, "");
  if (cleanInput.length !== 6 || !/^\d{6}$/.test(cleanInput)) {
    return false;
  }

  const secretBytes = base32ToBytes(secret);
  const epoch = Math.floor(Date.now() / 1000);
  const currentStep = Math.floor(epoch / 30);

  // [-1, 0, +1] adımlarını dene (zaman kayması toleransı)
  for (const stepOffset of [0, -1, 1]) {
    try {
      const expectedCode = await generateHOTP(secretBytes, currentStep + stepOffset);
      if (expectedCode === cleanInput) {
        return true;
      }
    } catch (err) {
      console.warn("TOTP verify step error:", err);
    }
  }

  return false;
}
