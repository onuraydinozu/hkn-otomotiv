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
  getCloudCashMovementsAction,
  appendCloudCashMovementAction,
  deleteCloudCashMovementAction,
  getCloudLedgerTransactionsAction,
  appendCloudLedgerTransactionAction,
  deleteCloudLedgerTransactionAction,
  clearCloudLedgerTransactionsAction,
  getCloudDeletedAccountsAction,
  appendCloudDeletedAccountAction,
  removeCloudDeletedAccountAction,
  getCloudSubmittedAuditsAction,
  saveCloudSubmittedAuditsAction,
  appendCloudSubmittedAuditAction,
  clearCloudSubmittedAuditsAction,
  getCloudAuditStateAction,
  saveCloudAuditStateAction,
  getCloudBranchStocksAction,
  saveCloudBranchStocksAction,
  getCloudSecuritySettingsAction,
  saveCloudSecuritySettingsAction,
  getCloudAdminLoginLogsAction,
  appendCloudAdminLoginLogAction,
  deleteCloudAdminLoginLogAction,
  clearCloudAdminLoginLogsAction,
} from "@/app/actions/cloudStore";
import {
  getMergedAttendanceRecords,
  syncAttendanceRecordsAction,
  processQRScan,
  deleteAttendanceRecord,
  getCurrentStaffStatus,
} from "@/app/actions/attendance";
import {
  resetAttendanceToday,
  forceRebindDevice,
} from "@/app/actions/deviceLocks";
import { writeCloudJson, readCloudJson } from "@/lib/cloud-kv";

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
    if (type === "attendance") {
      const staff = searchParams.get("staff");
      if (staff) {
        const status = await getCurrentStaffStatus(staff);
        return NextResponse.json({ success: true, data: status });
      }
      const data = await getMergedAttendanceRecords();
      return NextResponse.json({ success: true, data });
    }
    if (type === "password_reset") {
      const raw = (await readCloudJson<any[]>("password_reset_requests.json", [])) || [];
      const data = raw.filter(
        (r) =>
          !r.note?.includes("Test Bildirimi") &&
          !r.userId?.startsWith("u-sim-") &&
          !r.userFullName?.includes("Ahmet Usta (Atölye Teknisyeni)")
      );
      if (data.length !== raw.length) {
        await writeCloudJson("password_reset_requests.json", data);
      }
      return NextResponse.json({ success: true, data });
    }
    if (type === "cash" || type === "cash_movements") {
      const data = await getCloudCashMovementsAction();
      return NextResponse.json({ success: true, data });
    }
    if (type === "ledger" || type === "ledger_transactions") {
      const accountId = searchParams.get("accountId") || undefined;
      const data = await getCloudLedgerTransactionsAction(accountId);
      return NextResponse.json({ success: true, data });
    }
    if (type === "deleted_accounts") {
      const data = await getCloudDeletedAccountsAction();
      return NextResponse.json({ success: true, data });
    }
    if (type === "account_registration") {
      const raw = (await readCloudJson<any[]>("account_registration_requests.json", [])) || [];
      const data = raw.filter(
        (r) =>
          !r.note?.includes("Simülasyon Testi") &&
          !r.username?.startsWith("murat.usta") &&
          !r.fullName?.includes("Murat Usta (Atölye Şefi)")
      );
      if (data.length !== raw.length) {
        await writeCloudJson("account_registration_requests.json", data);
      }
      return NextResponse.json({ success: true, data });
    }
    if (type === "audit" || type === "submitted_audits") {
      const data = await getCloudSubmittedAuditsAction();
      return NextResponse.json({ success: true, data });
    }
    if (type === "audit_state") {
      const data = await getCloudAuditStateAction();
      return NextResponse.json({ success: true, data });
    }
    if (type === "branch_stocks") {
      const data = await getCloudBranchStocksAction();
      return NextResponse.json({ success: true, data });
    }
    if (type === "security_settings") {
      const data = await getCloudSecuritySettingsAction();
      return NextResponse.json({ success: true, data });
    }
    if (type === "admin_login_logs") {
      const data = await getCloudAdminLoginLogsAction();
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

    if (type === "attendance") {
      if (action === "scan" && payload) {
        const res = await processQRScan(
          payload.deviceId || "",
          payload.qrCode || "",
          payload.photoBase64 || "",
          payload.latitude ?? null,
          payload.longitude ?? null,
          payload.staffName || ""
        );
        return NextResponse.json(res);
      }
      if (action === "syncAll" && Array.isArray(payload)) {
        const data = await syncAttendanceRecordsAction(payload);
        return NextResponse.json({ success: true, data });
      }
      if (action === "delete" && payload?.recordId) {
        const res = await deleteAttendanceRecord(payload.recordId);
        return NextResponse.json(res);
      }
      if (action === "resetToday" && payload?.staffName) {
        const res = await resetAttendanceToday(payload.staffName);
        return NextResponse.json(res);
      }
      if (action === "rebindDevice" && payload?.staffName && payload?.deviceId) {
        const res = await forceRebindDevice(payload.staffName, payload.deviceId);
        return NextResponse.json(res);
      }
    }

    if (type === "password_reset") {
      const currentList = (await readCloudJson<any[]>("password_reset_requests.json", [])) || [];

      if (action === "request" && payload) {
        const filtered = currentList.filter((r: any) => r.userId !== payload.userId);
        const updated = [payload, ...filtered];
        await writeCloudJson("password_reset_requests.json", updated);
        return NextResponse.json({ success: true, data: payload });
      }

      if (action === "approve" && payload?.requestId) {
        const target = currentList.find((r: any) => r.id === payload.requestId);
        if (target) {
          target.status = "APPROVED";
          target.reviewedAt = new Date().toISOString();
          target.reviewedBy = payload.reviewerName || "Yönetici";
          target.temporaryPassword = payload.temporaryPassword;
          await writeCloudJson("password_reset_requests.json", currentList);

          // Bulut kullanıcıları içindeki şifreyi de hemen güncelle
          if (payload.temporaryPassword) {
            try {
              const users = (await readCloudJson<any[]>("users_v2.json", [])) || [];
              const u = users.find(
                (x: any) =>
                  (target.userId && x.id === target.userId) ||
                  (x.email && target.userEmail && x.email.toLowerCase() === target.userEmail.toLowerCase()) ||
                  (x.fullName && target.userFullName && x.fullName.toLowerCase() === target.userFullName.toLowerCase())
              );
              if (u) {
                u.password = String(payload.temporaryPassword).trim();
                await writeCloudJson("users_v2.json", users);
              }
            } catch {}
          }
          return NextResponse.json({ success: true, data: target });
        }
        return NextResponse.json({ success: false, error: "Talep bulunamadı" });
      }

      if (action === "reject" && payload?.requestId) {
        const target = currentList.find((r: any) => r.id === payload.requestId);
        if (target) {
          target.status = "REJECTED";
          target.reviewedAt = new Date().toISOString();
          target.reviewedBy = payload.reviewerName || "Yönetici";
          if (payload.notes) target.reviewNotes = payload.notes;
          await writeCloudJson("password_reset_requests.json", currentList);
          return NextResponse.json({ success: true, data: target });
        }
        return NextResponse.json({ success: false, error: "Talep bulunamadı" });
      }

      if (action === "cancel" && payload?.requestId) {
        const updated = currentList.filter((r: any) => r.id !== payload.requestId);
        await writeCloudJson("password_reset_requests.json", updated);
        return NextResponse.json({ success: true });
      }
    }

    if (type === "cash" || type === "cash_movements") {
      if (action === "append" && payload) {
        const data = await appendCloudCashMovementAction(payload);
        return NextResponse.json({ success: true, data });
      }
      if (action === "delete" && (payload?.id || typeof payload === "string")) {
        const id = payload?.id || payload;
        await deleteCloudCashMovementAction(id);
        return NextResponse.json({ success: true });
      }
      if (action === "saveAll" && Array.isArray(payload)) {
        await writeCloudJson("cash_movements_v2.json", payload);
        return NextResponse.json({ success: true });
      }
    }

    if (type === "ledger" || type === "ledger_transactions") {
      if (action === "append" && payload) {
        const data = await appendCloudLedgerTransactionAction(payload);
        return NextResponse.json({ success: true, data });
      }
      if (action === "delete" && (payload?.id || payload?.txId)) {
        const txId = payload?.id || payload?.txId;
        const accountId = payload?.accountId;
        await deleteCloudLedgerTransactionAction(accountId, txId);
        return NextResponse.json({ success: true });
      }
      if (action === "clear" && payload?.accountId) {
        await clearCloudLedgerTransactionsAction(payload.accountId);
        return NextResponse.json({ success: true });
      }
      if (action === "saveAll" && Array.isArray(payload)) {
        await writeCloudJson("ledger_transactions_v2.json", payload);
        return NextResponse.json({ success: true });
      }
    }

    if (type === "deleted_accounts") {
      if (action === "append" && payload) {
        await appendCloudDeletedAccountAction(payload);
        return NextResponse.json({ success: true });
      }
      if (action === "remove" && (payload?.id || typeof payload === "string")) {
        const id = payload?.id || payload;
        await removeCloudDeletedAccountAction(id);
        return NextResponse.json({ success: true });
      }
    }
    if (type === "account_registration") {
      const currentList = (await readCloudJson<any[]>("account_registration_requests.json", [])) || [];

      if (action === "request" && payload) {
        const filtered = currentList.filter(
          (r: any) => !(r.username === payload.username && (r.status === "PENDING" || r.status === "REJECTED"))
        );
        const updated = [payload, ...filtered];
        await writeCloudJson("account_registration_requests.json", updated);
        return NextResponse.json({ success: true, data: payload });
      }

      if (action === "approve" && payload?.requestId) {
        const target = currentList.find((r: any) => r.id === payload.requestId);
        if (target) {
          target.status = "APPROVED";
          target.reviewedAt = new Date().toISOString();
          target.reviewedBy = payload.reviewerName || "Yönetici";
          target.assignedRole = payload.assignedRole || "staff";
          await writeCloudJson("account_registration_requests.json", currentList);

          // Yeni kullanıcıyı bulut kullanıcılarına (users_v2.json) da hemen ekle
          try {
            const users = (await readCloudJson<any[]>("users_v2.json", [])) || [];
            const cleanUser = target.username.trim().toLowerCase();
            const exists = users.some(
              (u: any) => (u.email && u.email.toLowerCase() === cleanUser) || (u.id && u.id === target.id)
            );
            if (!exists) {
              const newUser = {
                id: `u-${Date.now()}`,
                fullName: target.fullName.trim(),
                email: target.username.trim(),
                phone: target.phone.trim(),
                password: target.password.trim(),
                role: target.assignedRole || "staff",
                roleName: target.department ? `${target.companyName} (${target.department})` : "Personel",
                status: "ACTIVE",
                createdAt: new Date().toISOString(),
              };
              users.unshift(newUser);
              await writeCloudJson("users_v2.json", users);
            }
          } catch {}

          return NextResponse.json({ success: true, data: target });
        }
        return NextResponse.json({ success: false, error: "Talep bulunamadı" });
      }

      if (action === "reject" && payload?.requestId) {
        const target = currentList.find((r: any) => r.id === payload.requestId);
        if (target) {
          target.status = "REJECTED";
          target.reviewedAt = new Date().toISOString();
          target.reviewedBy = payload.reviewerName || "Yönetici";
          if (payload.notes) target.reviewNotes = payload.notes;
          await writeCloudJson("account_registration_requests.json", currentList);
          return NextResponse.json({ success: true, data: target });
        }
        return NextResponse.json({ success: false, error: "Talep bulunamadı" });
      }

      if (action === "cancel" && payload?.requestId) {
        const updated = currentList.filter((r: any) => r.id !== payload.requestId);
        await writeCloudJson("account_registration_requests.json", updated);
        return NextResponse.json({ success: true });
      }
    }

    if (type === "audit" || type === "submitted_audits") {
      if (action === "append" && payload) {
        const data = await appendCloudSubmittedAuditAction(payload);
        return NextResponse.json({ success: true, data });
      }
      if (action === "saveAll" && Array.isArray(payload)) {
        await saveCloudSubmittedAuditsAction(payload);
        return NextResponse.json({ success: true });
      }
      if (action === "clear") {
        await clearCloudSubmittedAuditsAction();
        return NextResponse.json({ success: true });
      }
    }

    if (type === "audit_state") {
      if (action === "save" && payload) {
        const data = await saveCloudAuditStateAction(payload);
        return NextResponse.json({ success: true, data });
      }
    }

    if (type === "branch_stocks") {
      if (action === "save" && payload) {
        const data = await saveCloudBranchStocksAction(payload);
        return NextResponse.json({ success: true, data });
      }
    }

    if (type === "security_settings") {
      if (action === "save" && payload) {
        const data = await saveCloudSecuritySettingsAction(payload);
        return NextResponse.json({ success: true, data });
      }
    }

    if (type === "admin_login_logs") {
      if (action === "append" && payload) {
        const data = await appendCloudAdminLoginLogAction(payload);
        return NextResponse.json({ success: true, data });
      }
      if (action === "delete" && payload?.id) {
        await deleteCloudAdminLoginLogAction(payload.id);
        return NextResponse.json({ success: true });
      }
      if (action === "clear") {
        await clearCloudAdminLoginLogsAction();
        return NextResponse.json({ success: true });
      }
    }

    return NextResponse.json({ success: false, error: "Invalid action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message }, { status: 500 });
  }
}
