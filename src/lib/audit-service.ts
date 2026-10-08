export const DELETED_USERS_KEY = "hkn_deleted_users_log";
export const DELETED_ATTENDANCE_KEY = "hkn_deleted_attendance_log";

export interface DeletedUserLog {
  id: string;
  fullName: string;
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

export function getDeletedUserIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(DELETED_USERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return new Set(parsed.map(i => i.id));
      }
    }
  } catch {}
  return new Set();
}

export function getDeletedUsersLog(): DeletedUserLog[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(DELETED_USERS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return [];
}

export function saveDeletedUser(log: DeletedUserLog) {
  if (typeof window === "undefined") return;
  const current = getDeletedUsersLog();
  current.push(log);
  localStorage.setItem(DELETED_USERS_KEY, JSON.stringify(current));
  window.dispatchEvent(new Event("hkn_users_deleted_updated"));
}

export function getDeletedAttendanceIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(DELETED_ATTENDANCE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return new Set(parsed.map(i => i.id));
      }
    }
  } catch {}
  return new Set();
}

export function getDeletedAttendanceLog(): DeletedAttendanceLog[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(DELETED_ATTENDANCE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return [];
}

export function saveDeletedAttendance(log: DeletedAttendanceLog) {
  if (typeof window === "undefined") return;
  const current = getDeletedAttendanceLog();
  current.push(log);
  localStorage.setItem(DELETED_ATTENDANCE_KEY, JSON.stringify(current));
  window.dispatchEvent(new Event("hkn_attendance_deleted_updated"));
}
