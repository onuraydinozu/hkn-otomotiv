import crypto from "crypto";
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
  adjustCloudPartStockAction,
  deleteCloudPartAction,
  getCloudAccountsAction,
  saveCloudAccountsAction,
  upsertCloudAccountAction,
  adjustCloudAccountBalanceAction,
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
  getCloudAdminLoginLogsAction,
  deleteCloudAdminLoginLogAction,
  clearCloudAdminLoginLogsAction,
  getCloudReturnsAction,
  appendCloudReturnAction,
  updateCloudReturnStatusAction,
  deleteCloudReturnAction,
  getReturnPortalSettingsAction,
  saveReturnPortalSettingsAction,
  getMaintenanceSettingsAction,
  saveMaintenanceSettingsAction,
} from "@/app/actions/cloudStore";
import { sendPushToCustomer } from "@/lib/push-service";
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
import { getRequestSession } from "@/lib/auth/request";
import { hashPassword, isHashedPassword } from "@/lib/auth/password";
import { setUserPasswordByMatch, addUserIfMissing, syncUsers, readAllUsersRaw } from "@/lib/server/users-store";
import { readSecuritySettingsRaw, writeSecuritySettingsRaw } from "@/lib/server/security-store";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// Bellek içi IP hız sınırlayıcıları (Brute-force, spam ve kuyruk taşması koruması)
const publicAuthRateMap = new Map<string, { count: number; resetAt: number }>();
const pinFailRateMap = new Map<string, { count: number; resetAt: number }>();

function getClientIp(req: NextRequest): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "unknown";
}

function checkRateLimit(
  store: Map<string, { count: number; resetAt: number }>,
  key: string,
  maxReq: number,
  windowMs: number
): boolean {
  const now = Date.now();
  if (store.size > 300) {
    store.forEach((v, k) => {
      if (now > v.resetAt) store.delete(k);
    });
  }
  const entry = store.get(key);
  if (!entry || now > entry.resetAt) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxReq) return false;
  entry.count += 1;
  return true;
}

function recordPinFailure(ip: string): void {
  const now = Date.now();
  const windowMs = 15 * 60_000;
  const entry = pinFailRateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    pinFailRateMap.set(ip, { count: 1, resetAt: now + windowMs });
  } else {
    entry.count += 1;
  }
}

function isPinLockedOut(ip: string): boolean {
  const entry = pinFailRateMap.get(ip);
  if (!entry) return false;
  if (Date.now() > entry.resetAt) {
    pinFailRateMap.delete(ip);
    return false;
  }
  return entry.count >= 5;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type") || "users";
  const session = await getRequestSession(req);

  try {
    // 1. Şifre sıfırlama ve hesap başvuru sorguları: oturumsuz ise yalnızca sunucu üretimi kriptografik requestId ile sorgulayabilir
    if (type === "password_reset") {
      const requestId = searchParams.get("requestId");
      if (!session || session.role !== "admin") {
        const ip = getClientIp(req);
        if (!checkRateLimit(publicAuthRateMap, `get-pwd:${ip}`, 30, 60_000)) {
          return NextResponse.json({ success: false, error: "Çok fazla sorgu gönderildi." }, { status: 429 });
        }
        if (!requestId || requestId.trim().length < 20) {
          return NextResponse.json({ success: false, error: "Yetkisiz erişim" }, { status: 401 });
        }
      }
      const raw = (await readCloudJson<any[]>("password_reset_requests.json", [])) || [];
      const clean = raw.filter(
        (r) =>
          !r.note?.includes("Test Bildirimi") &&
          !r.userId?.startsWith("u-sim-") &&
          !r.userFullName?.includes("Ahmet Usta (Atölye Teknisyeni)")
      );
      const sanitized = clean.map((r) => ({ ...r, password: "" }));
      if (requestId) {
        const item = sanitized.find((r) => r.id === requestId);
        if (item && (!session || session.role !== "admin")) {
          const allUsers = await readAllUsersRaw();
          const targetUser = allUsers.find((u) => u.id === item.userId);
          if (targetUser?.role === "admin") {
            return NextResponse.json({ success: true, data: [] });
          }
        }
        return NextResponse.json({ success: true, data: item ? [item] : [] });
      }
      return NextResponse.json({ success: true, data: sanitized });
    }

    if (type === "account_registration") {
      const requestId = searchParams.get("requestId");
      if (!session || session.role !== "admin") {
        const ip = getClientIp(req);
        if (!checkRateLimit(publicAuthRateMap, `get-reg:${ip}`, 30, 60_000)) {
          return NextResponse.json({ success: false, error: "Çok fazla sorgu gönderildi." }, { status: 429 });
        }
        if (!requestId || requestId.trim().length < 20) {
          return NextResponse.json({ success: false, error: "Yetkisiz erişim" }, { status: 401 });
        }
      }
      const raw = (await readCloudJson<any[]>("account_registration_requests.json", [])) || [];
      const clean = raw.filter(
        (r) =>
          !r.note?.includes("Simülasyon Testi") &&
          !r.username?.startsWith("murat.usta") &&
          !r.fullName?.includes("Murat Usta (Atölye Şefi)")
      );
      const sanitized = clean.map((r) => ({ ...r, password: "" }));
      if (requestId) {
        const item = sanitized.find((r) => r.id === requestId);
        return NextResponse.json({ success: true, data: item ? [item] : [] });
      }
      return NextResponse.json({ success: true, data: sanitized });
    }

    // Diğer tüm GET istekleri için geçerli bir oturum şarttır
    if (!session) {
      return NextResponse.json({ success: false, error: "Oturum açmanız gerekiyor" }, { status: 401 });
    }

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

    if (type === "returns") {
      const data = await getCloudReturnsAction();
      return NextResponse.json({ success: true, data });
    }

    if (type === "return_portal_settings") {
      const data = await getReturnPortalSettingsAction();
      return NextResponse.json({ success: true, data });
    }

    if (type === "maintenance_settings") {
      if (session.role !== "admin") {
        return NextResponse.json({ success: false, error: "Yönetici yetkisi gerekli" }, { status: 403 });
      }
      const data = await getMaintenanceSettingsAction();
      return NextResponse.json({ success: true, data });
    }

    // Yalnızca Yöneticiye açık uçlar:
    if (type === "security_settings") {
      if (session.role !== "admin") {
        return NextResponse.json({ success: false, error: "Yönetici yetkisi gerekli" }, { status: 403 });
      }
      const data = await readSecuritySettingsRaw();
      // 2FA gizli anahtarını istemciye maskeleyerek ilet
      return NextResponse.json({
        success: true,
        data: {
          deletePin: data.deletePin,
          twoFactorEnabled: Boolean(data.twoFactorEnabled),
          hasTwoFactorSecret: Boolean(data.twoFactorSecret),
          updatedAt: data.updatedAt,
        },
      });
    }

    if (type === "admin_login_logs") {
      if (session.role !== "admin") {
        return NextResponse.json({ success: false, error: "Yönetici yetkisi gerekli" }, { status: 403 });
      }
      const logId = searchParams.get("logId");
      const list = await getCloudAdminLoginLogsAction();
      if (logId) {
        const found = list.find((l) => l.id === logId);
        return NextResponse.json({ success: true, data: found || null });
      }
      // Son 15 fotoğrafı tabloda anında önizleme için gönder, daha eskilerini tıklandığında yükle
      const sanitized = list.map((l, idx) => ({
        ...l,
        hasPhoto: Boolean(l.photoBase64),
        photoBase64: idx < 15 ? l.photoBase64 : null,
      }));
      return NextResponse.json({ success: true, data: sanitized });
    }

    return NextResponse.json({ success: false, error: "Geçersiz sorgu türü" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || "Sunucu hatası" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { type, action, payload } = body || {};
    const session = await getRequestSession(req);

    // ── HALKA AÇIK İZİNLİ EYLEMLER (Giriş öncesi işlemler — Hız Sınırlı & Doğrulamalı) ──
    if (type === "password_reset" && action === "lookup" && payload?.identifier) {
      const ip = getClientIp(req);
      if (!checkRateLimit(publicAuthRateMap, `lookup:${ip}`, 12, 60_000)) {
        return NextResponse.json(
          { success: false, error: "Çok fazla deneme yaptınız. Lütfen 1 dakika sonra tekrar deneyin." },
          { status: 429 }
        );
      }
      const clean = String(payload.identifier || "").trim().toLowerCase();
      const inputPhone = clean.replace(/\D/g, "");
      if (!clean) {
        return NextResponse.json({ success: false, error: "Kullanıcı bilgisi gerekli." }, { status: 400 });
      }
      const allUsers = await readAllUsersRaw();
      const found = allUsers.find((u) => {
        const uEmail = (u.email || "").toLowerCase().trim();
        const uName = (u.fullName || "").toLowerCase().trim();
        const uPhone = (u.phone || "").replace(/\D/g, "");
        return (
          uEmail === clean ||
          uName === clean ||
          (inputPhone.length >= 7 && uPhone.includes(inputPhone))
        );
      });
      if (!found) {
        return NextResponse.json({ success: true, data: null });
      }
      if (found.role === "admin") {
        return NextResponse.json(
          {
            success: false,
            error: "Yönetici hesaplarının parolası güvenlik gereği halka açık ekrandan sıfırlanamaz.",
          },
          { status: 403 }
        );
      }
      return NextResponse.json({
        success: true,
        data: {
          id: found.id,
          fullName: found.fullName,
          email: found.email,
          role: found.role,
          roleName: found.roleName,
          is_suspended: found.is_suspended,
        },
      });
    }

    if (type === "password_reset" && action === "request" && payload) {
      const ip = getClientIp(req);
      if (!checkRateLimit(publicAuthRateMap, `pwd-req:${ip}`, 8, 60_000)) {
        return NextResponse.json(
          { success: false, error: "Çok fazla talep gönderildi. Lütfen biraz bekleyin." },
          { status: 429 }
        );
      }
      const allUsers = await readAllUsersRaw();
      const targetUser = allUsers.find(
        (u) =>
          (payload.userId && u.id === String(payload.userId)) ||
          (payload.userEmail &&
            (u.email || "").trim().toLowerCase() === String(payload.userEmail).trim().toLowerCase())
      );
      if (!targetUser) {
        return NextResponse.json({ success: false, error: "Kullanıcı hesabı bulunamadı." }, { status: 404 });
      }
      if (targetUser.role === "admin") {
        return NextResponse.json(
          { success: false, error: "Yönetici şifreleri bu ekrandan sıfırlanamaz." },
          { status: 403 }
        );
      }
      if (targetUser.is_suspended) {
        return NextResponse.json({ success: false, error: "Bu hesap askıya alınmıştır." }, { status: 403 });
      }

      const currentList = (await readCloudJson<any[]>("password_reset_requests.json", [])) || [];
      const filtered = currentList.filter((r: any) => r.userId !== targetUser.id);
      const newReq = {
        id: `pwd-reset-${crypto.randomBytes(16).toString("hex")}`,
        userId: targetUser.id,
        userFullName: targetUser.fullName,
        userEmail: targetUser.email,
        userRoleName: targetUser.roleName || "Personel",
        userPhone: String(payload.userPhone || targetUser.phone || "").trim().slice(0, 30),
        note: String(payload.note || "Şifre sıfırlama talebi").trim().slice(0, 300),
        status: "PENDING",
        requestedAt: new Date().toISOString(),
      };
      const updated = [newReq, ...filtered].slice(0, 100);
      await writeCloudJson("password_reset_requests.json", updated);
      return NextResponse.json({ success: true, data: newReq });
    }

    if (type === "password_reset" && (action === "verifyPin" || action === "resetWithPin") && payload) {
      const ip = getClientIp(req);
      if (isPinLockedOut(ip)) {
        return NextResponse.json(
          { success: false, error: "Çok fazla hatalı PIN denemesi! Güvenlik için 15 dakika kilitlendi." },
          { status: 429 }
        );
      }
      const allUsers = await readAllUsersRaw();
      const targetUser = allUsers.find(
        (u) =>
          (payload.userId && u.id === String(payload.userId)) ||
          (payload.identifier &&
            ((u.email || "").trim().toLowerCase() === String(payload.identifier).trim().toLowerCase() ||
              (u.fullName || "").trim().toLowerCase() === String(payload.identifier).trim().toLowerCase()))
      );
      if (!targetUser || targetUser.is_suspended) {
        return NextResponse.json({ success: false, error: "Geçerli bir personel hesabı seçilmedi." }, { status: 400 });
      }
      if (targetUser.role === "admin") {
        return NextResponse.json(
          { success: false, error: "Yönetici hesaplarının şifresi PIN ile sıfırlanamaz." },
          { status: 403 }
        );
      }
      const sec = await readSecuritySettingsRaw();
      const expectedPin = (sec?.deletePin || "5858").trim();
      const providedPin = String(payload.pin || "").trim();
      if (!providedPin || providedPin !== expectedPin) {
        recordPinFailure(ip);
        return NextResponse.json(
          { success: false, valid: false, error: "Girdiğiniz Plaza Güvenlik PIN kodu hatalı!" },
          { status: 403 }
        );
      }
      if (action === "verifyPin") {
        return NextResponse.json({ success: true, valid: true });
      }
      const newPw = String(payload.newPassword || "").trim();
      if (newPw.length < 2 || newPw.length > 128) {
        return NextResponse.json(
          { success: false, error: "Yeni şifre en az 2, en fazla 128 karakter olmalıdır." },
          { status: 400 }
        );
      }
      await setUserPasswordByMatch(
        { userId: targetUser.id, email: targetUser.email, fullName: targetUser.fullName },
        newPw
      );
      const currentList = (await readCloudJson<any[]>("password_reset_requests.json", [])) || [];
      const cleaned = currentList.filter((r: any) => r.userId !== targetUser.id);
      if (cleaned.length !== currentList.length) {
        await writeCloudJson("password_reset_requests.json", cleaned);
      }
      return NextResponse.json({ success: true });
    }

    if (type === "account_registration" && action === "request" && payload) {
      const ip = getClientIp(req);
      if (!checkRateLimit(publicAuthRateMap, `reg-req:${ip}`, 8, 60_000)) {
        return NextResponse.json(
          { success: false, error: "Çok fazla başvuru gönderildi. Lütfen biraz bekleyin." },
          { status: 429 }
        );
      }
      const cleanUsername = String(payload.username || "").trim();
      const cleanFullName = String(payload.fullName || "").trim();
      const rawPw = typeof payload.password === "string" ? payload.password.trim() : "";
      if (!cleanUsername || !cleanFullName || rawPw.length < 2) {
        return NextResponse.json(
          { success: false, error: "Ad soyad, kullanıcı adı ve şifre zorunludur." },
          { status: 400 }
        );
      }
      const allUsers = await readAllUsersRaw();
      const duplicateUser = allUsers.some(
        (u) => (u.email || "").trim().toLowerCase() === cleanUsername.toLowerCase()
      );
      if (duplicateUser) {
        return NextResponse.json(
          { success: false, error: "Bu kullanıcı adı sistemde zaten kayıtlı. Farklı bir kullanıcı adı seçin." },
          { status: 409 }
        );
      }

      const currentList = (await readCloudJson<any[]>("account_registration_requests.json", [])) || [];
      const filtered = currentList.filter(
        (r: any) =>
          !(
            String(r.username || "").toLowerCase() === cleanUsername.toLowerCase() &&
            (r.status === "PENDING" || r.status === "REJECTED")
          )
      );
      const hashedPw = isHashedPassword(rawPw) ? rawPw : hashPassword(rawPw);
      const newReq = {
        id: `acc-req-${crypto.randomBytes(16).toString("hex")}`,
        companyName: String(payload.companyName || "HKN Otomotiv").trim().slice(0, 120),
        department: String(payload.department || "").trim().slice(0, 80),
        fullName: cleanFullName.slice(0, 120),
        phone: String(payload.phone || "").trim().slice(0, 30),
        username: cleanUsername.slice(0, 80),
        email: String(payload.email || cleanUsername).trim().slice(0, 120),
        password: hashedPw,
        note: String(payload.note || "").trim().slice(0, 300),
        status: "PENDING",
        requestedAt: new Date().toISOString(),
      };
      const updated = [newReq, ...filtered].slice(0, 100);
      await writeCloudJson("account_registration_requests.json", updated);
      return NextResponse.json({ success: true, data: { ...newReq, password: "" } });
    }

    // ── GİRİŞ YAPILMIŞ OLMASI ZORUNLU EYLEMLER ──
    if (!session) {
      return NextResponse.json({ success: false, error: "Oturum açmanız gerekiyor" }, { status: 401 });
    }

    // ── YÖNETİCİ KONTROLLERİ ──
    if (type === "users") {
      if (session.role !== "admin") {
        return NextResponse.json({ success: false, error: "Yönetici yetkisi gerekli" }, { status: 403 });
      }
      if (action === "upsert" && payload) {
        const data = await upsertCloudUserAction(payload);
        return NextResponse.json({ success: true, data });
      }
      if (action === "syncAll" && Array.isArray(payload)) {
        const merged = await syncUsers(payload);
        return NextResponse.json({ success: true, data: merged.map((u) => ({ ...u, password: "" })) });
      }
      if (action === "delete" && payload?.userId) {
        await deleteCloudUserAction(payload.userId);
        return NextResponse.json({ success: true });
      }
    }

    if (type === "security_settings") {
      // Oturumlu tüm personel/yönetici cihazları PIN kodunu ifşa etmeden sunucuda doğrulayabilir
      if (action === "verifyPin") {
        const sec = await readSecuritySettingsRaw();
        const expectedPin = (sec?.deletePin || "5858").trim();
        const providedPin = String(payload?.pin || "").trim();
        return NextResponse.json({
          success: true,
          valid: Boolean(providedPin) && providedPin === expectedPin,
        });
      }
      if (session.role !== "admin") {
        return NextResponse.json({ success: false, error: "Yönetici yetkisi gerekli" }, { status: 403 });
      }
      if (action === "save" && payload) {
        const saved = await writeSecuritySettingsRaw(payload);
        return NextResponse.json({
          success: true,
          data: {
            deletePin: saved.deletePin,
            twoFactorEnabled: Boolean(saved.twoFactorEnabled),
            hasTwoFactorSecret: Boolean(saved.twoFactorSecret),
            updatedAt: saved.updatedAt,
          },
        });
      }
    }

    if (type === "admin_login_logs") {
      if (session.role !== "admin") {
        return NextResponse.json({ success: false, error: "Yönetici yetkisi gerekli" }, { status: 403 });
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

    if (type === "password_reset") {
      if (session.role !== "admin") {
        return NextResponse.json({ success: false, error: "Yönetici yetkisi gerekli" }, { status: 403 });
      }
      const currentList = (await readCloudJson<any[]>("password_reset_requests.json", [])) || [];

      if (action === "approve" && payload?.requestId) {
        const target = currentList.find((r: any) => r.id === payload.requestId);
        if (target) {
          target.status = "APPROVED";
          target.reviewedAt = new Date().toISOString();
          target.reviewedBy = session.name || payload.reviewerName || "Yönetici";
          target.temporaryPassword = payload.temporaryPassword;
          await writeCloudJson("password_reset_requests.json", currentList);

          if (payload.temporaryPassword) {
            await setUserPasswordByMatch(
              { userId: target.userId, email: target.userEmail, fullName: target.userFullName },
              String(payload.temporaryPassword).trim()
            );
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
          target.reviewedBy = session.name || payload.reviewerName || "Yönetici";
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

    if (type === "account_registration") {
      if (session.role !== "admin") {
        return NextResponse.json({ success: false, error: "Yönetici yetkisi gerekli" }, { status: 403 });
      }
      const currentList = (await readCloudJson<any[]>("account_registration_requests.json", [])) || [];

      if (action === "approve" && payload?.requestId) {
        const target = currentList.find((r: any) => r.id === payload.requestId);
        if (target) {
          const assignedRole: "admin" | "staff" | "counter" =
            payload.assignedRole === "admin" || payload.assignedRole === "counter"
              ? payload.assignedRole
              : "staff";
          target.status = "APPROVED";
          target.reviewedAt = new Date().toISOString();
          target.reviewedBy = session.name || payload.reviewerName || "Yönetici";
          target.assignedRole = assignedRole;
          await writeCloudJson("account_registration_requests.json", currentList);

          const isAdm = assignedRole === "admin";
          const isCtr = assignedRole === "counter";
          await addUserIfMissing({
            id: `u-${Date.now()}`,
            fullName: target.fullName.trim(),
            email: target.username.trim(),
            phone: target.phone?.trim() || "",
            password: target.password ? target.password.trim() : "",
            role: assignedRole,
            roleName: target.department
              ? `${target.companyName} (${target.department})`
              : isAdm
              ? "Sistem Yöneticisi"
              : isCtr
              ? "Tezgâh Satış Görevlisi"
              : "Depo & Sayım Sorumlusu",
            status: "ACTIVE",
            createdAt: new Date().toISOString(),
            permissions: {
              counter: true,
              yedpa: true,
              scanner: true,
              audit_staff: true,
              red_list: isAdm,
              inventory: isAdm,
              audit_admin: isAdm,
              accounts: isAdm || isCtr,
              users: isAdm,
            },
          });

          return NextResponse.json({ success: true, data: { ...target, password: "" } });
        }
        return NextResponse.json({ success: false, error: "Talep bulunamadı" });
      }

      if (action === "reject" && payload?.requestId) {
        const target = currentList.find((r: any) => r.id === payload.requestId);
        if (target) {
          target.status = "REJECTED";
          target.reviewedAt = new Date().toISOString();
          target.reviewedBy = session.name || payload.reviewerName || "Yönetici";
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

    // ── STOK, CARİ, KASA VE DENETİM İŞLEMLERİ (OTURUMLU TÜM PERSONEL/YÖNETİCİ) ──
    const requireAdmin = () =>
      NextResponse.json({ success: false, error: "Bu işlem için yönetici yetkisi gerekli" }, { status: 403 });

    if (type === "parts") {
      if (action === "saveAll" && Array.isArray(payload)) {
        if (session.role !== "admin") return requireAdmin();
        await saveCloudPartsAction(payload);
        return NextResponse.json({ success: true });
      }
      if (action === "upsert" && payload) {
        const data = await upsertCloudPartAction(payload);
        return NextResponse.json({ success: true, data });
      }
      if (action === "adjustStock" && payload) {
        const data = await adjustCloudPartStockAction(payload);
        return NextResponse.json({ success: true, data });
      }
      if (action === "delete" && payload?.partId) {
        if (session.role !== "admin") return requireAdmin();
        await deleteCloudPartAction(payload.partId);
        return NextResponse.json({ success: true });
      }
    }

    if (type === "accounts") {
      if (action === "saveAll" && Array.isArray(payload)) {
        if (session.role !== "admin") return requireAdmin();
        await saveCloudAccountsAction(payload);
        return NextResponse.json({ success: true });
      }
      if (action === "upsert" && payload) {
        const data = await upsertCloudAccountAction(payload);
        return NextResponse.json({ success: true, data });
      }
      if (action === "adjustBalance" && payload?.accountId) {
        const data = await adjustCloudAccountBalanceAction(
          String(payload.accountId),
          Number(payload.delta) || 0
        );
        return NextResponse.json({ success: true, data });
      }
      if (action === "delete" && payload?.accountId) {
        if (session.role !== "admin") return requireAdmin();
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
        const targetStaff =
          session.role === "admin" && payload.staffName ? String(payload.staffName) : session.name;
        const res = await processQRScan(
          payload.deviceId || "",
          payload.qrCode || "",
          payload.photoBase64 || "",
          payload.latitude ?? null,
          payload.longitude ?? null,
          targetStaff
        );
        return NextResponse.json(res);
      }
      if (session.role !== "admin") return requireAdmin();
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

    if (type === "cash" || type === "cash_movements") {
      if (action === "append" && payload) {
        const data = await appendCloudCashMovementAction(payload);
        return NextResponse.json({ success: true, data });
      }
      if (action === "delete" && (payload?.id || typeof payload === "string")) {
        const providedPin = String(payload?.deletePin || "").trim();
        if (session.role !== "admin") {
          const sec = await readSecuritySettingsRaw();
          const expectedPin = (sec?.deletePin || "5858").trim();
          if (!providedPin || providedPin !== expectedPin) {
            return NextResponse.json({ success: false, error: "Geçersiz güvenlik PIN kodu" }, { status: 403 });
          }
        }
        const id = payload?.id || payload;
        const ok = await deleteCloudCashMovementAction(id, providedPin);
        if (!ok) {
          return NextResponse.json({ success: false, error: "Kasa hareketi silinemedi" }, { status: 403 });
        }
        return NextResponse.json({ success: true });
      }
      if (action === "saveAll" && Array.isArray(payload)) {
        if (session.role !== "admin") return requireAdmin();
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
        if (session.role !== "admin") return requireAdmin();
        const txId = payload?.id || payload?.txId;
        const accountId = payload?.accountId;
        await deleteCloudLedgerTransactionAction(accountId, txId);
        return NextResponse.json({ success: true });
      }
      if (action === "clear" && payload?.accountId) {
        if (session.role !== "admin") return requireAdmin();
        await clearCloudLedgerTransactionsAction(payload.accountId);
        return NextResponse.json({ success: true });
      }
      if (action === "saveAll" && Array.isArray(payload)) {
        if (session.role !== "admin") return requireAdmin();
        await writeCloudJson("ledger_transactions_v2.json", payload);
        return NextResponse.json({ success: true });
      }
    }

    if (type === "deleted_accounts") {
      if (session.role !== "admin") return requireAdmin();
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

    if (type === "audit" || type === "submitted_audits") {
      if (action === "append" && payload) {
        const data = await appendCloudSubmittedAuditAction(payload);
        return NextResponse.json({ success: true, data });
      }
      if (action === "saveAll" && Array.isArray(payload)) {
        if (session.role !== "admin") return requireAdmin();
        await saveCloudSubmittedAuditsAction(payload);
        return NextResponse.json({ success: true });
      }
      if (action === "clear") {
        if (session.role !== "admin") return requireAdmin();
        await clearCloudSubmittedAuditsAction();
        return NextResponse.json({ success: true });
      }
    }

    if (type === "audit_state") {
      if (action === "save" && payload) {
        const safePatch =
          session.role === "admin"
            ? payload
            : { rejectionNotice: payload.rejectionNotice ?? null };
        const data = await saveCloudAuditStateAction(safePatch);
        return NextResponse.json({ success: true, data });
      }
    }

    if (type === "branch_stocks") {
      if (action === "save" && payload) {
        const data = await saveCloudBranchStocksAction(payload);
        return NextResponse.json({ success: true, data });
      }
    }

    if (type === "return_portal_settings") {
      if (action === "save" && payload) {
        if (session.role !== "admin") return requireAdmin();
        const data = await saveReturnPortalSettingsAction({
          ...payload,
          updatedBy: session.name || session.email,
        });
        return NextResponse.json({ success: true, data });
      }
    }

    if (type === "maintenance_settings") {
      if (action === "save" && payload) {
        if (session.role !== "admin") return requireAdmin();
        const data = await saveMaintenanceSettingsAction({
          ...payload,
          updatedBy: session.name || session.email,
        });
        return NextResponse.json({ success: true, data });
      }
    }

    if (type === "returns") {
      if (action === "append" && payload) {
        const partName = String(payload.partName || "").trim();
        const qty = Number(payload.quantity);
        if (!partName || !Number.isFinite(qty) || qty <= 0) {
          return NextResponse.json(
            { success: false, error: "Geçersiz iade kaydı (parça adı ve adet zorunlu)." },
            { status: 400 }
          );
        }
        const data = await appendCloudReturnAction({
          ...payload,
          id: String(payload.id || `ret-${Date.now()}`),
          partName: partName.slice(0, 160),
          quantity: Math.round(qty),
          createdBy: payload.createdBy || session.name || session.email,
        });
        return NextResponse.json({ success: true, data });
      }
      if (action === "updateStatus" && payload?.id && payload?.status) {
        if (session.role !== "admin") return requireAdmin();
        const data = await updateCloudReturnStatusAction(String(payload.id), payload.status, {
          adminNote: payload.adminNote,
          condition: payload.condition,
        });

        // Müşteri cihazına otomatik anlık mobil bildirim gönder
        const updated = Array.isArray(data)
          ? data.find((r) => r.id === String(payload.id))
          : null;
        if (updated && (updated.trackingCode || updated.customerPhone)) {
          const statusMap: Record<string, string> = {
            TALEP_ALINDI: "Talep Alındı",
            INCELENIYOR: "İnceleniyor",
            ONAYLANDI: "Onaylandı",
            STOGA_ALINDI: "Onaylandı & Stoğa Alındı",
            ACIK: "Garanti / Karantina İncelemesinde",
            TEDARIKCIYE_IADE: "Tedarikçiye / Garantiye Gönderildi",
            REDDEDILDI: "Talep Reddedildi",
          };
          const code = updated.trackingCode || updated.id.slice(-8).toUpperCase();
          const stLabel = statusMap[updated.status] || updated.status;
          sendPushToCustomer(
            { trackingCode: updated.trackingCode, phone: updated.customerPhone },
            {
              title: `HKN Otomotiv — ${code}`,
              body: `Durum: ${stLabel}${updated.adminNote ? ` • ${updated.adminNote}` : ""}`,
              url: `/iade?code=${encodeURIComponent(code)}`,
              tag: `return-status-${code}`,
            }
          ).catch((err) => console.error("[cloud-sync] Müşteri push hatası:", err));
        }

        return NextResponse.json({ success: true, data });
      }
      if (action === "delete" && payload?.id) {
        if (session.role !== "admin") return requireAdmin();
        await deleteCloudReturnAction(String(payload.id));
        return NextResponse.json({ success: true });
      }
    }

    return NextResponse.json({ success: false, error: "Geçersiz işlem" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || "Sunucu hatası" }, { status: 500 });
  }
}
