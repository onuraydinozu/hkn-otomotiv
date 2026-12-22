import crypto from "crypto";

// Cloudflare R2 S3-compatible Cloud KV fallback (never pauses, works across all devices)
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID || "9606f11449e8ded6a8e6d163bdf6d7ae";
const R2_SECRET_ACCESS_KEY =
  process.env.R2_SECRET_ACCESS_KEY || "308686588b5eb39b50569a5405370db0ab2e88fb00647f0606e30bb364afdde2";
const R2_ENDPOINT =
  process.env.R2_ENDPOINT || "https://c073161abd234d3d9bf0a4923275ab9b.r2.cloudflarestorage.com";
const R2_BUCKET = process.env.R2_BUCKET_NAME || "bulusma-fotolari";
const KEY_PREFIX = "hkn-otomotiv-db";

// Global in-memory cache across warm serverless invocations
const globalStore = globalThis as unknown as {
  __hknCloudMemCache?: Record<string, { data: any; updatedAt: number }>;
};
if (!globalStore.__hknCloudMemCache) {
  globalStore.__hknCloudMemCache = {};
}

function hmac(key: crypto.BinaryLike, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

function sha256Hex(data: string | Buffer): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function getSignatureKey(secretKey: string, dateStamp: string, region: string, service: string): Buffer {
  const kDate = hmac("AWS4" + secretKey, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  return hmac(kService, "aws4_request");
}

async function r2Request(method: "GET" | "PUT", objectKey: string, body?: string): Promise<Response | null> {
  try {
    const url = new URL(`${R2_ENDPOINT}/${R2_BUCKET}/${KEY_PREFIX}/${objectKey}`);
    const host = url.host;
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const dateStamp = amzDate.slice(0, 8);
    const region = "auto";
    const service = "s3";

    const payload = body ?? "";
    const payloadHash = sha256Hex(payload);

    const canonicalUri = url.pathname;
    const canonicalQueryString = "";
    const canonicalHeaders =
      `host:${host}\n` +
      `x-amz-content-sha256:${payloadHash}\n` +
      `x-amz-date:${amzDate}\n`;
    const signedHeaders = "host;x-amz-content-sha256;x-amz-date";

    const canonicalRequest = [
      method,
      canonicalUri,
      canonicalQueryString,
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join("\n");

    const algorithm = "AWS4-HMAC-SHA256";
    const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
    const stringToSign = [
      algorithm,
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join("\n");

    const signingKey = getSignatureKey(R2_SECRET_ACCESS_KEY, dateStamp, region, service);
    const signature = crypto.createHmac("sha256", signingKey).update(stringToSign, "utf8").digest("hex");

    const authorizationHeader =
      `${algorithm} Credential=${R2_ACCESS_KEY_ID}/${credentialScope}, ` +
      `SignedHeaders=${signedHeaders}, Signature=${signature}`;

    const headers: Record<string, string> = {
      "x-amz-date": amzDate,
      "x-amz-content-sha256": payloadHash,
      Authorization: authorizationHeader,
    };
    if (method === "PUT") {
      headers["Content-Type"] = "application/json; charset=utf-8";
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    const response = await fetch(url.toString(), {
      method,
      headers,
      body: method === "PUT" ? payload : undefined,
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);
    if (!response.ok && response.status !== 404) {
      console.error(`[cloud-kv] R2 ${method} ${objectKey} HTTP ${response.status}`);
    }
    return response;
  } catch (err: any) {
    console.error(`[cloud-kv] R2 ${method} ${objectKey} error:`, err?.message || err);
    return null;
  }
}

export async function readCloudJson<T>(key: string, defaultValue: T): Promise<T> {
  const mem = globalStore.__hknCloudMemCache?.[key];
  const res = await r2Request("GET", key);
  if (res && res.ok) {
    try {
      const parsed = (await res.json()) as T;
      globalStore.__hknCloudMemCache![key] = { data: parsed, updatedAt: Date.now() };
      return parsed;
    } catch (err: any) {
      console.error(`[cloud-kv] JSON parse error for ${key}:`, err?.message || err);
    }
  }
  if (mem !== undefined) {
    return mem.data as T;
  }
  return defaultValue;
}

export async function writeCloudJson<T>(key: string, data: T): Promise<boolean> {
  const res = await r2Request("PUT", key, JSON.stringify(data));
  const ok = !!(res && res.ok);
  if (ok) {
    globalStore.__hknCloudMemCache![key] = { data, updatedAt: Date.now() };
  } else {
    console.error(`[cloud-kv] R2 write failed for ${key}`);
  }
  return ok;
}
