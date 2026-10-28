import { NextRequest, NextResponse } from "next/server";
import {
  getCloudUsersAction,
  upsertCloudUserAction,
  deleteCloudUserAction,
} from "@/app/actions/users";
import {
  getCloudPartsAction,
  saveCloudPartsAction,
  upsertCloudPartAction,
  deleteCloudPartAction,
  getCloudAccountsAction,
  saveCloudAccountsAction,
  upsertCloudAccountAction,
  deleteCloudAccountAction,
  getCloudTransactionsAction,
  appendCloudTransactionAction,
} from "@/app/actions/cloudStore";
import { writeCloudJson } from "@/lib/cloud-kv";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type") || "users";

  try {
    if (type === "users") {
      const data = await getCloudUsersAction();
      return NextResponse.json({ success: true, data });
    }
    if (type === "parts") {
      const data = await getCloudPartsAction();
      return NextResponse.json({ success: true, data });
    }
    if (type === "accounts") {
      const data = await getCloudAccountsAction();
      return NextResponse.json({ success: true, data });
    }
    if (type === "transactions") {
      const data = await getCloudTransactionsAction();
      return NextResponse.json({ success: true, data });
    }
    return NextResponse.json({ success: false, error: "Invalid type" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { type, action, payload } = body || {};

    if (type === "users") {
      if (action === "upsert" && payload) {
        const data = await upsertCloudUserAction(payload);
        return NextResponse.json({ success: true, data });
      }
      if (action === "syncAll" && Array.isArray(payload)) {
        const current = await getCloudUsersAction();
        const map = new Map<string, any>();
        for (const u of [...current, ...payload]) {
          if (!u || !u.id) continue;
          const emailKey = (u.email || "").trim().toLowerCase();
          // Aynı email ile daha yeni bir kayıt geldiyse onu güncelle
          const existingWithEmail = Array.from(map.values()).find(
            (x) => (x.email || "").trim().toLowerCase() === emailKey && emailKey !== ""
          );
          if (existingWithEmail && existingWithEmail.id !== u.id) {
            map.delete(existingWithEmail.id);
          }
          map.set(u.id, { ...(map.get(u.id) || {}), ...u });
        }
        const merged = Array.from(map.values());
        await writeCloudJson("users_v2.json", merged);
        return NextResponse.json({ success: true, data: merged });
      }
      if (action === "delete" && payload?.userId) {
        await deleteCloudUserAction(payload.userId);
        return NextResponse.json({ success: true });
      }
    }

    if (type === "parts") {
      if (action === "saveAll" && Array.isArray(payload)) {
        await saveCloudPartsAction(payload);
        return NextResponse.json({ success: true });
      }
      if (action === "upsert" && payload) {
        const data = await upsertCloudPartAction(payload);
        return NextResponse.json({ success: true, data });
      }
      if (action === "delete" && payload?.partId) {
        await deleteCloudPartAction(payload.partId);
        return NextResponse.json({ success: true });
      }
    }

    if (type === "accounts") {
      if (action === "saveAll" && Array.isArray(payload)) {
        await saveCloudAccountsAction(payload);
        return NextResponse.json({ success: true });
      }
      if (action === "upsert" && payload) {
        const data = await upsertCloudAccountAction(payload);
        return NextResponse.json({ success: true, data });
      }
      if (action === "delete" && payload?.accountId) {
        await deleteCloudAccountAction(payload.accountId);
        return NextResponse.json({ success: true });
      }
    }

    if (type === "transactions") {
      if (action === "append" && payload) {
        const data = await appendCloudTransactionAction(payload);
        return NextResponse.json({ success: true, data });
      }
    }

    return NextResponse.json({ success: false, error: "Invalid action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message }, { status: 500 });
  }
}
