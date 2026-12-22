import * as webpush from "web-push";
import { readCloudJson, writeCloudJson } from "@/lib/cloud-kv";

const VAPID_CLOUD_KEY = "push_vapid_v1.json";
const SUBS_CLOUD_KEY = "push_subscriptions_v1.json";

export interface PushSubscriptionJSON {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface StoredPushSubscription {
  id: string;
  role: "customer" | "admin";
  trackingCodes: string[];
  phone?: string;
  subscription: PushSubscriptionJSON;
  createdAt: string;
  updatedAt: string;
}

interface VapidConfig {
  publicKey: string;
  privateKey: string;
}

let cachedVapid: VapidConfig | null = null;

function normalizePhone(raw?: string): string {
  if (!raw) return "";
  const digits = raw.replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

async function getOrCreateVapidKeys(): Promise<VapidConfig> {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return {
      publicKey: process.env.VAPID_PUBLIC_KEY.trim(),
      privateKey: process.env.VAPID_PRIVATE_KEY.trim(),
    };
  }
  if (cachedVapid) return cachedVapid;

  const saved = await readCloudJson<Partial<VapidConfig>>(VAPID_CLOUD_KEY, {});
  if (saved?.publicKey && saved?.privateKey) {
    cachedVapid = { publicKey: saved.publicKey, privateKey: saved.privateKey };
    return cachedVapid;
  }

  const generated = webpush.generateVAPIDKeys();
  const next: VapidConfig = {
    publicKey: generated.publicKey,
    privateKey: generated.privateKey,
  };
  await writeCloudJson(VAPID_CLOUD_KEY, next);
  cachedVapid = next;
  return next;
}

export async function getPublicVapidKey(): Promise<string> {
  const keys = await getOrCreateVapidKeys();
  return keys.publicKey;
}

export async function savePushSubscription(input: {
  role: "customer" | "admin";
  trackingCode?: string;
  phone?: string;
  subscription: PushSubscriptionJSON;
}): Promise<boolean> {
  const endpoint = input.subscription?.endpoint;
  if (!endpoint || !input.subscription?.keys?.p256dh || !input.subscription?.keys?.auth) {
    return false;
  }

  const current = await readCloudJson<StoredPushSubscription[]>(SUBS_CLOUD_KEY, []);
  const list = Array.isArray(current) ? current : [];
  const now = new Date().toISOString();
  const normCode = input.trackingCode ? input.trackingCode.trim().toUpperCase() : "";
  const normPhone = normalizePhone(input.phone);

  const existingIdx = list.findIndex((s) => s.subscription?.endpoint === endpoint);
  if (existingIdx >= 0) {
    const prev = list[existingIdx];
    const mergedCodes = Array.from(
      new Set([...(prev.trackingCodes || []), ...(normCode ? [normCode] : [])])
    ).slice(-20);
    list[existingIdx] = {
      ...prev,
      role: input.role === "admin" ? "admin" : prev.role,
      trackingCodes: mergedCodes,
      phone: normPhone || prev.phone,
      subscription: input.subscription,
      updatedAt: now,
    };
  } else {
    list.unshift({
      id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: input.role,
      trackingCodes: normCode ? [normCode] : [],
      phone: normPhone || undefined,
      subscription: input.subscription,
      createdAt: now,
      updatedAt: now,
    });
  }

  await writeCloudJson(SUBS_CLOUD_KEY, list.slice(0, 300));
  return true;
}

async function dispatchPush(
  targets: StoredPushSubscription[],
  payload: { title: string; body: string; url: string; tag?: string }
): Promise<number> {
  if (targets.length === 0) return 0;

  const keys = await getOrCreateVapidKeys();
  webpush.setVapidDetails("mailto:info@hknotomotiv.com", keys.publicKey, keys.privateKey);

  const bodyStr = JSON.stringify(payload);
  const expiredEndpoints = new Set<string>();
  let sentCount = 0;

  await Promise.all(
    targets.map(async (t) => {
      try {
        await webpush.sendNotification(t.subscription as any, bodyStr, { TTL: 86400 });
        sentCount += 1;
      } catch (err: any) {
        const status = err?.statusCode;
        if (status === 404 || status === 410) {
          expiredEndpoints.add(t.subscription.endpoint);
        } else {
          console.error("[push-service] Bildirim gönderim hatası:", status, err?.message || err);
        }
      }
    })
  );

  // Süresi dolmuş abonelikleri temizle
  if (expiredEndpoints.size > 0) {
    try {
      const all = await readCloudJson<StoredPushSubscription[]>(SUBS_CLOUD_KEY, []);
      if (Array.isArray(all)) {
        await writeCloudJson(
          SUBS_CLOUD_KEY,
          all.filter((s) => !expiredEndpoints.has(s.subscription?.endpoint))
        );
      }
    } catch {}
  }

  return sentCount;
}

export async function sendPushToAdmins(payload: {
  title: string;
  body: string;
  url: string;
  tag?: string;
}): Promise<number> {
  const all = await readCloudJson<StoredPushSubscription[]>(SUBS_CLOUD_KEY, []);
  if (!Array.isArray(all)) return 0;
  const admins = all.filter((s) => s.role === "admin");
  return dispatchPush(admins, payload);
}

export async function sendPushToCustomer(
  match: { trackingCode?: string; phone?: string },
  payload: { title: string; body: string; url: string; tag?: string }
): Promise<number> {
  const all = await readCloudJson<StoredPushSubscription[]>(SUBS_CLOUD_KEY, []);
  if (!Array.isArray(all)) return 0;
  const targetCode = match.trackingCode ? match.trackingCode.trim().toUpperCase() : "";
  const targetPhone = normalizePhone(match.phone);

  const matched = all.filter((s) => {
    if (targetCode && Array.isArray(s.trackingCodes) && s.trackingCodes.includes(targetCode)) {
      return true;
    }
    if (targetPhone && targetPhone.length >= 10 && s.phone && s.phone === targetPhone) {
      return true;
    }
    return false;
  });

  return dispatchPush(matched, payload);
}
