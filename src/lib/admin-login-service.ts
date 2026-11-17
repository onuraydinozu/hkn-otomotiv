"use client";

export interface AdminLoginLog {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  timestamp: string;
  timeFormatted: string;
  dateFormatted: string;
  photoBase64: string | null;
  hasPhoto?: boolean;
  deviceInfo?: string;
  status: "SUCCESS" | "FAILED" | "PHOTO_BYPASSED";
  note?: string;
}

const STORAGE_KEY = "hkn_admin_login_logs";

export function getLocalAdminLoginLogs(): AdminLoginLog[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export async function getAdminLoginLogs(): Promise<AdminLoginLog[]> {
  try {
    const res = await fetch("/api/cloud-sync?type=admin_login_logs");
    if (res.ok) {
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        if (typeof window !== "undefined") {
          try {
            // localStorage'a fotoğralsız hafif özet yazarak kotayı/belleği koru
            const stripped = json.data.map((x: any) => ({ ...x, photoBase64: null }));
            localStorage.setItem(STORAGE_KEY, JSON.stringify(stripped));
          } catch {}
        }
        return json.data;
      }
    }
  } catch {}
  return getLocalAdminLoginLogs();
}

export async function getAdminLoginPhoto(id: string): Promise<string | null> {
  try {
    const res = await fetch(`/api/cloud-sync?type=admin_login_logs&logId=${encodeURIComponent(id)}`);
    if (res.ok) {
      const json = await res.json();
      return json?.data?.photoBase64 || null;
    }
  } catch {}
  return null;
}

export async function recordAdminLogin(
  entry: Omit<AdminLoginLog, "id" | "timestamp" | "timeFormatted" | "dateFormatted">
): Promise<AdminLoginLog> {
  const now = new Date();
  const timeFormatted = now.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
  const dateFormatted = now.toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Istanbul",
  });

  const record: AdminLoginLog = {
    id: `adm-log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: now.toISOString(),
    timeFormatted,
    dateFormatted,
    ...entry,
  };

  // 1. Yerel önbelleğe yaz
  if (typeof window !== "undefined") {
    try {
      const existing = getLocalAdminLoginLogs();
      const updated = [record, ...existing.filter((x) => x.id !== record.id)].slice(0, 100);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent("hkn_admin_login_logged", { detail: record }));
    } catch {}
  }

  // 2. Buluta (Cloud KV) kaydet
  try {
    await fetch("/api/cloud-sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "admin_login_logs",
        action: "append",
        payload: record,
      }),
    });
  } catch {}

  return record;
}

export async function deleteAdminLoginLog(id: string): Promise<boolean> {
  if (typeof window !== "undefined") {
    try {
      const existing = getLocalAdminLoginLogs();
      const updated = existing.filter((x) => x.id !== id);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent("hkn_admin_login_logged"));
    } catch {}
  }

  try {
    await fetch("/api/cloud-sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "admin_login_logs",
        action: "delete",
        payload: { id },
      }),
    });
    return true;
  } catch {
    return false;
  }
}

export async function clearAdminLoginLogs(): Promise<boolean> {
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(STORAGE_KEY);
      window.dispatchEvent(new CustomEvent("hkn_admin_login_logged"));
    } catch {}
  }

  try {
    await fetch("/api/cloud-sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "admin_login_logs",
        action: "clear",
      }),
    });
    return true;
  } catch {
    return false;
  }
}
