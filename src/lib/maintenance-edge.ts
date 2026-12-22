// Edge Runtime uyumlu Bakım Modu (503) okuyucu ve HTML şablonu

export interface EdgeMaintenanceConfig {
  enabled: boolean;
  title: string;
  message: string;
  targetDate: string;
  showCountdown: boolean;
  autoDisable: boolean;
}

const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID || "9606f11449e8ded6a8e6d163bdf6d7ae";
const R2_SECRET_ACCESS_KEY =
  process.env.R2_SECRET_ACCESS_KEY || "308686588b5eb39b50569a5405370db0ab2e88fb00647f0606e30bb364afdde2";
const R2_ENDPOINT =
  process.env.R2_ENDPOINT || "https://c073161abd234d3d9bf0a4923275ab9b.r2.cloudflarestorage.com";
const R2_BUCKET = process.env.R2_BUCKET_NAME || "bulusma-fotolari";
const OBJECT_KEY = "hkn-otomotiv-db/maintenance_settings_v1.json";

const globalCache = globalThis as unknown as {
  __hknEdgeMaintenance?: { data: EdgeMaintenanceConfig | null; fetchedAt: number };
};

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function sha256HexEdge(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return toHex(digest);
}

async function hmacRawEdge(key: ArrayBuffer | Uint8Array, data: string): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    key instanceof Uint8Array ? (key as unknown as BufferSource) : key,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(data));
}

export async function getEdgeMaintenanceSettings(): Promise<EdgeMaintenanceConfig | null> {
  const nowMs = Date.now();
  const cached = globalCache.__hknEdgeMaintenance;
  if (cached && nowMs - cached.fetchedAt < 5000) {
    return evaluateMaintenance(cached.data);
  }

  try {
    const url = new URL(`${R2_ENDPOINT}/${R2_BUCKET}/${OBJECT_KEY}`);
    const host = url.host;
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const dateStamp = amzDate.slice(0, 8);
    const payloadHash = await sha256HexEdge("");

    const canonicalHeaders =
      `host:${host}\n` +
      `x-amz-content-sha256:${payloadHash}\n` +
      `x-amz-date:${amzDate}\n`;
    const signedHeaders = "host;x-amz-content-sha256;x-amz-date";

    const canonicalRequest = [
      "GET",
      url.pathname,
      "",
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join("\n");

    const credentialScope = `${dateStamp}/auto/s3/aws4_request`;
    const stringToSign = [
      "AWS4-HMAC-SHA256",
      amzDate,
      credentialScope,
      await sha256HexEdge(canonicalRequest),
    ].join("\n");

    const kDate = await hmacRawEdge(
      new TextEncoder().encode("AWS4" + R2_SECRET_ACCESS_KEY),
      dateStamp
    );
    const kRegion = await hmacRawEdge(kDate, "auto");
    const kService = await hmacRawEdge(kRegion, "s3");
    const kSigning = await hmacRawEdge(kService, "aws4_request");
    const sigBuf = await hmacRawEdge(kSigning, stringToSign);
    const signature = toHex(sigBuf);

    const authHeader =
      `AWS4-HMAC-SHA256 Credential=${R2_ACCESS_KEY_ID}/${credentialScope}, ` +
      `SignedHeaders=${signedHeaders}, Signature=${signature}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);

    const res = await fetch(url.toString(), {
      method: "GET",
      headers: {
        Host: host,
        "x-amz-content-sha256": payloadHash,
        "x-amz-date": amzDate,
        Authorization: authHeader,
      },
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);

    let data: EdgeMaintenanceConfig | null = null;
    if (res.ok) {
      const json = (await res.json()) as Partial<EdgeMaintenanceConfig>;
      if (json && typeof json.enabled === "boolean") {
        data = {
          enabled: json.enabled,
          title: json.title || "Sistem Bakım & Sayım Çalışması",
          message:
            json.message ||
            "HKN Otomotiv sistemi kısa süreli bakım çalışması nedeniyle geçici olarak durdurulmuştur.",
          targetDate: json.targetDate || "",
          showCountdown: json.showCountdown !== false,
          autoDisable: json.autoDisable !== false,
        };
      }
    }

    globalCache.__hknEdgeMaintenance = { data, fetchedAt: nowMs };
    return evaluateMaintenance(data);
  } catch {
    globalCache.__hknEdgeMaintenance = { data: null, fetchedAt: nowMs };
    return null;
  }
}

function evaluateMaintenance(cfg: EdgeMaintenanceConfig | null): EdgeMaintenanceConfig | null {
  if (!cfg || !cfg.enabled) return null;
  if (cfg.autoDisable && cfg.targetDate) {
    const targetMs = new Date(cfg.targetDate).getTime();
    if (Number.isFinite(targetMs) && targetMs <= Date.now()) {
      return null;
    }
  }
  return cfg;
}

function escHtml(s: string): string {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderMaintenanceHtml(cfg: EdgeMaintenanceConfig): string {
  const title = escHtml(cfg.title);
  const message = escHtml(cfg.message);
  const targetIso = cfg.showCountdown && cfg.targetDate ? escHtml(cfg.targetDate) : "";

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title} | HKN Otomotiv</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
      padding: 20px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: radial-gradient(circle at top, #1e293b 0%, #090d16 70%); color: #f8fafc;
    }
    .card {
      max-width: 520px; width: 100%; background: rgba(15, 23, 42, 0.9);
      border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 28px;
      padding: 36px 28px; text-align: center; box-shadow: 0 25px 60px rgba(0, 0, 0, 0.5);
    }
    .badge {
      display: inline-block; padding: 6px 14px; border-radius: 999px;
      background: rgba(255, 84, 0, 0.15); border: 1px solid rgba(255, 84, 0, 0.4);
      color: #ff7a33; font-size: 11px; font-weight: 800; letter-spacing: 0.6px; margin-bottom: 16px;
    }
    .brand { font-size: 13px; font-weight: 900; letter-spacing: 1px; color: #94a3b8; margin-bottom: 6px; }
    .brand span { color: #ff5400; }
    h1 { font-size: 24px; font-weight: 900; margin: 8px 0 12px; line-height: 1.25; }
    p { font-size: 14px; color: #cbd5e1; line-height: 1.6; margin: 0 0 22px; }
    .countdown {
      display: none; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 24px;
    }
    .box {
      background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 16px; padding: 12px 6px;
    }
    .num { font-size: 22px; font-weight: 900; font-family: monospace; color: #ff7a33; }
    .lbl { font-size: 10px; color: #94a3b8; text-transform: uppercase; margin-top: 2px; font-weight: 700; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; }
    .btn {
      display: inline-flex; align-items: center; justify-content: center; padding: 11px 18px;
      border-radius: 14px; font-size: 13px; font-weight: 800; text-decoration: none; transition: opacity 0.15s;
    }
    .btn:hover { opacity: 0.9; }
    .btn-wa { background: #10b981; color: #fff; }
    .btn-admin { background: rgba(255,255,255,0.08); color: #e2e8f0; border: 1px solid rgba(255,255,255,0.14); }
  </style>
</head>
<body>
  <div class="card">
    <div class="brand">HKN <span>OTOMOTİV</span></div>
    <div class="badge">503 • PLANLI BAKIM MODU</div>
    <h1>${title}</h1>
    <p>${message}</p>
    <div id="cd" class="countdown">
      <div class="box"><div id="d" class="num">00</div><div class="lbl">Gün</div></div>
      <div class="box"><div id="h" class="num">00</div><div class="lbl">Saat</div></div>
      <div class="box"><div id="m" class="num">00</div><div class="lbl">Dakika</div></div>
      <div class="box"><div id="s" class="num">00</div><div class="lbl">Saniye</div></div>
    </div>
    <div class="actions">
      <a class="btn btn-wa" href="https://wa.me/905382015058" target="_blank" rel="noopener noreferrer">WhatsApp Destek (0538 201 5058)</a>
      <a class="btn btn-admin" href="/login">Yönetici Girişi</a>
    </div>
  </div>
  ${
    targetIso
      ? `<script>
    (function(){
      var target = new Date("${targetIso}").getTime();
      if (!isFinite(target) || target <= Date.now()) return;
      var el = document.getElementById("cd");
      if (el) el.style.display = "grid";
      function tick(){
        var diff = Math.max(0, target - Date.now());
        var d = Math.floor(diff / 86400000);
        var h = Math.floor((diff % 86400000) / 3600000);
        var m = Math.floor((diff % 3600000) / 60000);
        var s = Math.floor((diff % 60000) / 1000);
        document.getElementById("d").textContent = String(d).padStart(2,"0");
        document.getElementById("h").textContent = String(h).padStart(2,"0");
        document.getElementById("m").textContent = String(m).padStart(2,"0");
        document.getElementById("s").textContent = String(s).padStart(2,"0");
        if (diff <= 0) location.reload();
      }
      tick();
      setInterval(tick, 1000);
    })();
  </script>`
      : ""
  }
</body>
</html>`;
}
