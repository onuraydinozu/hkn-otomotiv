import { readCloudJson, writeCloudJson } from "@/lib/cloud-kv";
import type {
  CloudSecuritySettings,
  AdminLoginLog,
  ReturnPortalSettings,
  ReturnRecord,
} from "@/app/actions/cloudStore";

const SECURITY_SETTINGS_CLOUD_KEY = "security_settings_v1.json";
const ADMIN_LOGIN_LOGS_CLOUD_KEY = "admin_login_logs_v1.json";
const RETURNS_CLOUD_KEY = "returns_v1.json";
const RETURN_PORTAL_SETTINGS_KEY = "return_portal_settings_v1.json";

export async function readSecuritySettingsRaw(): Promise<CloudSecuritySettings> {
  try {
    const data = await readCloudJson<CloudSecuritySettings>(SECURITY_SETTINGS_CLOUD_KEY, {
      deletePin: "5858",
      twoFactorEnabled: false,
    });
    return data && typeof data === "object" ? data : { deletePin: "5858", twoFactorEnabled: false };
  } catch {
    return { deletePin: "5858", twoFactorEnabled: false };
  }
}

export async function writeSecuritySettingsRaw(
  patch: Partial<CloudSecuritySettings>
): Promise<CloudSecuritySettings> {
  const current = await readSecuritySettingsRaw();
  const next: CloudSecuritySettings = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  await writeCloudJson(SECURITY_SETTINGS_CLOUD_KEY, next);
  return next;
}

export async function appendAdminLoginLogRaw(log: AdminLoginLog): Promise<AdminLoginLog[]> {
  try {
    const current = await readCloudJson<AdminLoginLog[]>(ADMIN_LOGIN_LOGS_CLOUD_KEY, []);
    const safeList = Array.isArray(current) ? current : [];
    const next = [log, ...safeList.filter((l) => l.id !== log.id)].slice(0, 100);
    await writeCloudJson(ADMIN_LOGIN_LOGS_CLOUD_KEY, next);
    return next;
  } catch {
    return [log];
  }
}

export async function readReturnPortalSettingsRaw(): Promise<ReturnPortalSettings> {
  try {
    const saved = await readCloudJson<Partial<ReturnPortalSettings>>(RETURN_PORTAL_SETTINGS_KEY, {});
    return {
      portalEnabled: typeof saved?.portalEnabled === "boolean" ? saved.portalEnabled : true,
      allowReturnRequest: typeof saved?.allowReturnRequest === "boolean" ? saved.allowReturnRequest : true,
      allowPhotoUpload: typeof saved?.allowPhotoUpload === "boolean" ? saved.allowPhotoUpload : true,
      allowTracking: typeof saved?.allowTracking === "boolean" ? saved.allowTracking : true,
      updatedAt: saved?.updatedAt,
      updatedBy: saved?.updatedBy,
    };
  } catch {
    return {
      portalEnabled: true,
      allowReturnRequest: true,
      allowPhotoUpload: true,
      allowTracking: true,
    };
  }
}

export async function readReturnsRaw(): Promise<ReturnRecord[]> {
  try {
    const list = await readCloudJson<ReturnRecord[]>(RETURNS_CLOUD_KEY, []);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function appendReturnRaw(rec: ReturnRecord): Promise<ReturnRecord[]> {
  try {
    const current = await readReturnsRaw();
    const next = [rec, ...current.filter((r) => r.id !== rec.id)].slice(0, 500);
    await writeCloudJson(RETURNS_CLOUD_KEY, next);
    return next;
  } catch {
    return [rec];
  }
}
