import crypto from "crypto";

// Şifreler "scrypt$<salt-hex>$<hash-hex>" biçiminde saklanır.
const PREFIX = "scrypt$";

export function isHashedPassword(value: unknown): value is string {
  return typeof value === "string" && value.startsWith(PREFIX);
}

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(plain, salt, 32);
  return `${PREFIX}${salt.toString("hex")}$${hash.toString("hex")}`;
}

export function verifyPassword(plain: string, stored: string | undefined | null): boolean {
  if (!stored || typeof plain !== "string" || plain.length === 0) return false;
  try {
    if (isHashedPassword(stored)) {
      const [, saltHex, hashHex] = stored.split("$");
      const expected = Buffer.from(hashHex, "hex");
      const actual = crypto.scryptSync(plain, Buffer.from(saltHex, "hex"), expected.length);
      return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
    }
    // Eski düz metin kayıtlar (ilk girişte hash'e dönüştürülür)
    const a = Buffer.from(plain.trim());
    const b = Buffer.from(String(stored).trim());
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
