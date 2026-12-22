export const DELETED_USERS_KEY = "hkn_deleted_users_log";
export const DELETED_ATTENDANCE_KEY = "hkn_deleted_attendance_log";

export interface DeletedUserLog {
  id: string;
  fullName: string;
  email?: string;
  role: string;
  deletedAt: string;
  deletedBy: string;
}

export interface DeletedAttendanceLog {
  id: string;
  staffName: string;
  date: string;
  time: string;
  type: string;
  deletedAt: string;
  deletedBy: string;
}

export function getActiveUserName(): string {
  if (typeof document === "undefined") return "Yönetici";
  try {
    const raw = document.cookie
      .split("; ")
      .find((c) => c.startsWith("hkn_user="))
      ?.split("=")
      .slice(1)
      .join("=");
    if (raw) {
      const decoded = decodeURIComponent(raw).trim();
      if (decoded) return decoded;
    }
  } catch {}
  return "Yönetici";
}

export function getDeletedUserIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(DELETED_USERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return new Set(parsed.map((i) => i.id));
      }
    }
  } catch {}
  return new Set();
}

export function getDeletedUsersLog(): DeletedUserLog[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(DELETED_USERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

export function saveDeletedUser(log: DeletedUserLog) {
  if (typeof window === "undefined") return;
  const current = getDeletedUsersLog().filter((item) => item.id !== log.id);
  const next = [log, ...current].slice(0, 200);
  try {
    localStorage.setItem(DELETED_USERS_KEY, JSON.stringify(next));
  } catch {}
  window.dispatchEvent(new Event("hkn_users_deleted_updated"));
}

export function restoreDeletedUser(userId: string) {
  if (typeof window === "undefined") return;
  const current = getDeletedUsersLog().filter((item) => item.id !== userId);
  try {
    localStorage.setItem(DELETED_USERS_KEY, JSON.stringify(current));
  } catch {}
  window.dispatchEvent(new Event("hkn_users_deleted_updated"));
}

export function getDeletedAttendanceIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(DELETED_ATTENDANCE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return new Set(parsed.map((i) => i.id));
      }
    }
  } catch {}
  return new Set();
}

export function getDeletedAttendanceLog(): DeletedAttendanceLog[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(DELETED_ATTENDANCE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

export function saveDeletedAttendance(log: DeletedAttendanceLog) {
  if (typeof window === "undefined") return;
  const current = getDeletedAttendanceLog().filter((item) => item.id !== log.id);
  const next = [log, ...current].slice(0, 200);
  try {
    localStorage.setItem(DELETED_ATTENDANCE_KEY, JSON.stringify(next));
  } catch {}
  window.dispatchEvent(new Event("hkn_attendance_deleted_updated"));
}

export function saveDeletedAttendanceBatch(logs: DeletedAttendanceLog[]) {
  if (typeof window === "undefined" || logs.length === 0) return;
  const batchIds = new Set(logs.map((l) => l.id));
  const current = getDeletedAttendanceLog().filter((item) => !batchIds.has(item.id));
  const next = [...logs, ...current].slice(0, 200);
  try {
    localStorage.setItem(DELETED_ATTENDANCE_KEY, JSON.stringify(next));
  } catch {}
  window.dispatchEvent(new Event("hkn_attendance_deleted_updated"));
}

export function restoreDeletedAttendance(recordId: string) {
  if (typeof window === "undefined") return;
  const current = getDeletedAttendanceLog().filter((item) => item.id !== recordId);
  try {
    localStorage.setItem(DELETED_ATTENDANCE_KEY, JSON.stringify(current));
  } catch {}
  window.dispatchEvent(new Event("hkn_attendance_deleted_updated"));
}

