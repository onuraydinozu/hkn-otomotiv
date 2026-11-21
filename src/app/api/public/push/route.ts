import { NextRequest, NextResponse } from "next/server";
import { getPublicVapidKey, savePushSubscription } from "@/lib/push-service";
import { SESSION_COOKIE, getFullSession } from "@/lib/auth/session";

export async function GET() {
  try {
    const publicKey = await getPublicVapidKey();
    return NextResponse.json({ success: true, publicKey });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "VAPID anahtarı oluşturulamadı." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || !body.subscription?.endpoint) {
      return NextResponse.json(
        { success: false, error: "Geçersiz bildirim aboneliği." },
        { status: 400 }
      );
    }

    let role: "customer" | "admin" = "customer";
    if (body.role === "admin") {
      const session = await getFullSession(request.cookies.get(SESSION_COOKIE)?.value);
      if (session?.role === "admin") {
        role = "admin";
      }
    }

    const ok = await savePushSubscription({
      role,
      trackingCode: typeof body.trackingCode === "string" ? body.trackingCode : undefined,
      phone: typeof body.phone === "string" ? body.phone : undefined,
      subscription: body.subscription,
    });

    if (!ok) {
      return NextResponse.json(
        { success: false, error: "Abonelik bilgisi eksik." },
        { status: 400 }
      );
    }

    return NextResponse.json({ success: true, role });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Abonelik kaydedilemedi." },
      { status: 500 }
    );
  }
}
