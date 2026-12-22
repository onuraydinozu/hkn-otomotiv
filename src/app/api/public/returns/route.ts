import { NextRequest, NextResponse } from "next/server";
import {
  readReturnPortalSettingsRaw,
  readReturnsRaw,
  appendReturnRaw,
} from "@/lib/server/security-store";
import type { ReturnRecord } from "@/app/actions/cloudStore";
import { sendPushToAdmins } from "@/lib/push-service";

// Basit bellek içi rate-limit (IP başına dakikada 15 istek)
const rateMap = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string, maxPerMin = 15): boolean {
  const now = Date.now();
  if (rateMap.size > 200) {
    rateMap.forEach((v, k) => {
      if (v.resetAt < now) rateMap.delete(k);
    });
  }
  const cur = rateMap.get(ip);
  if (!cur || cur.resetAt < now) {
    rateMap.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (cur.count >= maxPerMin) return false;
  cur.count += 1;
  return true;
}

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

function projectPublicReturn(r: ReturnRecord) {
  return {
    id: r.id,
    trackingCode: r.trackingCode || r.id.slice(-8).toUpperCase(),
    customerName: r.customerName || r.accountName || "Müşteri",
    partName: r.partName,
    sku: r.sku || "",
    oem_number: r.oem_number || "",
    invoiceNo: r.invoiceNo || "",
    quantity: r.quantity,
    condition: r.condition,
    status: r.status,
    reason: r.reason,
    adminNote: r.adminNote || "",
    photos: Array.isArray(r.photos) ? r.photos : [],
    createdAt: r.createdAt,
    updatedAt: r.updatedAt || r.createdAt,
  };
}

export async function GET(request: NextRequest) {
  try {
    const settings = await readReturnPortalSettingsRaw();
    const { searchParams } = new URL(request.url);
    const mode = searchParams.get("mode");

    // 1. Sadece portal ayarlarını döndür (açık/kapalı anahtarlar)
    if (mode === "settings") {
      return NextResponse.json({
        success: true,
        settings: {
          portalEnabled: settings.portalEnabled,
          allowReturnRequest: settings.allowReturnRequest,
          allowPhotoUpload: settings.allowPhotoUpload,
          allowTracking: settings.allowTracking,
        },
      });
    }

    // 2. Takip Kodu veya Telefon ile İade Sorgulama
    if (!settings.portalEnabled || !settings.allowTracking) {
      return NextResponse.json(
        { success: false, error: "İade takip özelliği şu anda yönetici tarafından kapatılmıştır." },
        { status: 403 }
      );
    }

    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "unknown";
    if (!checkRateLimit(`track:${ip}`, 25)) {
      return NextResponse.json(
        { success: false, error: "Çok fazla sorgulama yapıldı. Lütfen 1 dakika bekleyin." },
        { status: 429 }
      );
    }

    const query = (searchParams.get("query") || "").trim();
    if (query.length < 4) {
      return NextResponse.json(
        { success: false, error: "Lütfen en az 4 karakterlik Takip Kodu veya Telefon numarası girin." },
        { status: 400 }
      );
    }

    const all = await readReturnsRaw();
    const qUpper = query.toUpperCase();
    const qPhone = normalizePhone(query);

    const matched = all.filter((r) => {
      if (r.trackingCode && r.trackingCode.toUpperCase() === qUpper) return true;
      if (r.invoiceNo && r.invoiceNo.trim().toUpperCase() === qUpper) return true;
      if (qPhone.length >= 10 && r.customerPhone) {
        return normalizePhone(r.customerPhone) === qPhone;
      }
      return false;
    });

    return NextResponse.json({
      success: true,
      data: matched.map(projectPublicReturn),
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Sorgulama sırasında hata oluştu." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const settings = await readReturnPortalSettingsRaw();
    if (!settings.portalEnabled || !settings.allowReturnRequest) {
      return NextResponse.json(
        { success: false, error: "Müşteri iade talebi oluşturma şu anda yönetici tarafından kapatılmıştır." },
        { status: 403 }
      );
    }

    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "unknown";
    if (!checkRateLimit(`create:${ip}`, 10)) {
      return NextResponse.json(
        { success: false, error: "Çok fazla talep gönderildi. Lütfen 1 dakika sonra tekrar deneyin." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ success: false, error: "Geçersiz istek gövdesi." }, { status: 400 });
    }

    const customerName = String(body.customerName || "").trim().slice(0, 120);
    const customerPhone = String(body.customerPhone || "").trim().slice(0, 30);
    const partName = String(body.partName || "").trim().slice(0, 160);
    const sku = String(body.sku || "").trim().slice(0, 60);
    const oem_number = String(body.oem_number || "").trim().slice(0, 60);
    const invoiceNo = String(body.invoiceNo || "").trim().slice(0, 60);
    const reason = String(body.reason || "").trim().slice(0, 600);
    const quantity = Math.max(1, Math.min(999, Math.round(Number(body.quantity) || 1)));
    const condition: ReturnRecord["condition"] =
      body.condition === "ARIZALI_KARANTINA" ? "ARIZALI_KARANTINA" : "SAGLAM_STOGA";

    if (!customerName || customerName.length < 2) {
      return NextResponse.json({ success: false, error: "Lütfen adınızı veya firma adını girin." }, { status: 400 });
    }
    if (normalizePhone(customerPhone).length < 10) {
      return NextResponse.json({ success: false, error: "Lütfen geçerli bir 10 haneli telefon numarası girin." }, { status: 400 });
    }
    if (!partName || partName.length < 2) {
      return NextResponse.json({ success: false, error: "Lütfen iade edilecek parça adını girin." }, { status: 400 });
    }
    if (!reason || reason.length < 3) {
      return NextResponse.json({ success: false, error: "Lütfen iade nedenini kısaca açıklayın." }, { status: 400 });
    }

    // Görseller (yalnızca allowPhotoUpload açıksa kabul edilir, max 3 adet, her biri max 250KB data URL)
    let safePhotos: string[] = [];
    if (settings.allowPhotoUpload && Array.isArray(body.photos)) {
      safePhotos = body.photos
        .filter(
          (p: unknown): p is string =>
            typeof p === "string" &&
            (p.startsWith("data:image/jpeg;base64,") ||
              p.startsWith("data:image/png;base64,") ||
              p.startsWith("data:image/webp;base64,")) &&
            p.length <= 280_000
        )
        .slice(0, 3);
    }

    const existingReturns = await readReturnsRaw();
    const existingCodes = new Set(
      existingReturns.map((r) => (r.trackingCode || "").toUpperCase()).filter(Boolean)
    );

    let randomCode = Math.floor(1000 + Math.random() * 9000);
    let trackingCode = `HKN-IADE-${randomCode}`;
    let attempts = 0;
    while (existingCodes.has(trackingCode) && attempts < 15) {
      randomCode = Math.floor(1000 + Math.random() * 9000);
      trackingCode = `HKN-IADE-${randomCode}`;
      attempts += 1;
    }
    if (existingCodes.has(trackingCode)) {
      randomCode = Math.floor(100000 + Math.random() * 900000);
      trackingCode = `HKN-IADE-${randomCode}`;
    }
    const nowIso = new Date().toISOString();

    const record: ReturnRecord = {
      id: `ret-cust-${Date.now()}-${randomCode}`,
      trackingCode,
      source: "CUSTOMER_PORTAL",
      partName,
      sku: sku || undefined,
      oem_number: oem_number || undefined,
      invoiceNo: invoiceNo || undefined,
      quantity,
      unitPrice: 0,
      totalAmount: 0,
      accountName: customerName,
      customerName,
      customerPhone,
      condition,
      status: "TALEP_ALINDI",
      reason,
      photos: safePhotos,
      createdBy: `Müşteri Portalı (${customerName})`,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await appendReturnRaw(record);

    // Yönetici cihazlarına anlık mobil/tarayıcı push bildirimi gönder (hata olursa talebi engelleme)
    sendPushToAdmins({
      title: "Yeni Müşteri İade Talebi!",
      body: `${customerName} • ${partName} (${quantity} Adet) — Kod: ${trackingCode}`,
      url: "/admin/returns",
      tag: `new-return-${trackingCode}`,
    }).catch((err) => console.error("[public/returns] Admin push hatası:", err));

    return NextResponse.json({
      success: true,
      trackingCode,
      data: projectPublicReturn(record),
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Talep kaydedilirken hata oluştu." },
      { status: 500 }
    );
  }
}
