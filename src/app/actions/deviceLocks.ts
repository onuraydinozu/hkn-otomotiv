"use server";

import { createClient } from "@/lib/supabase/server";
import { readCloudJson, writeCloudJson } from "@/lib/cloud-kv";
import { getMergedAttendanceRecords, type DeviceLockItem } from "./attendance";

const ATTENDANCE_CLOUD_KEY = "attendance_v1.json";
const DEVICE_LOCKS_CLOUD_KEY = "device_locks_v1.json";

export async function removeDeviceLock(staffName: string) {
  try {
    const clean = (staffName || "").trim();
    if (!clean) return { success: false, error: "Personel adı belirtilmedi." };

    const cloudLocks = await readCloudJson<DeviceLockItem[]>(DEVICE_LOCKS_CLOUD_KEY, []);
    const nextLocks = cloudLocks.filter(
      (l) => (l.staff_name || "").trim().toLowerCase() !== clean.toLowerCase()
    );
    await writeCloudJson(DEVICE_LOCKS_CLOUD_KEY, nextLocks);

    try {
      const supabase = await createClient();
      await supabase.from("device_locks").delete().ilike("staff_name", clean);
    } catch {}

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || "Bilinmeyen hata" };
  }
}

export async function forceRebindDevice(staffName: string, newDeviceId: string) {
  try {
    const clean = (staffName || "").trim();
    if (!clean || !newDeviceId) return { success: false, error: "Eksik bilgi." };

    const cloudLocks = await readCloudJson<DeviceLockItem[]>(DEVICE_LOCKS_CLOUD_KEY, []);
    const nextLocks = [
      ...cloudLocks.filter(
        (l) => (l.staff_name || "").trim().toLowerCase() !== clean.toLowerCase()
      ),
      { staff_name: clean, device_id: newDeviceId },
    ];
    await writeCloudJson(DEVICE_LOCKS_CLOUD_KEY, nextLocks);

    try {
      const supabase = await createClient();
      await supabase.from("device_locks").delete().ilike("staff_name", clean);
      await (supabase as any).from("device_locks").insert({
        staff_name: clean,
        device_id: newDeviceId,
      });
    } catch {}

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || "Cihaz bağlanamadı" };
  }
}

export async function getAllDeviceLocks() {
  try {
    const cloudLocks = await readCloudJson<DeviceLockItem[]>(DEVICE_LOCKS_CLOUD_KEY, []);
    let sbLocks: DeviceLockItem[] = [];
    try {
      const supabase = await createClient();
      const { data, error } = await supabase.from("device_locks").select("*");
      if (!error && Array.isArray(data)) {
        sbLocks = data as DeviceLockItem[];
      }
    } catch {}

    const map = new Map<string, DeviceLockItem>();
    for (const item of [...cloudLocks, ...sbLocks]) {
      if (item && item.staff_name) {
        map.set(item.staff_name.trim().toLowerCase(), item);
      }
    }
    return { success: true, data: Array.from(map.values()) };
  } catch {
    return { success: true, data: [] };
  }
}

export async function resetAttendanceToday(staffName: string) {
  try {
    const clean = (staffName || "").trim();
    if (!clean) return { success: false, error: "Personel adı belirtilmedi." };

    const today = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().split("T")[0];
    const allRecords = await getMergedAttendanceRecords();
    const nextRecords = allRecords.filter(
      (r) =>
        !(
          (r.staff_name || "").trim().toLowerCase() === clean.toLowerCase() &&
          r.work_date === today
        )
    );
    await writeCloudJson(ATTENDANCE_CLOUD_KEY, nextRecords);

    try {
      const supabase = await createClient();
      await supabase
        .from("attendance")
        .delete()
        .ilike("staff_name", clean)
        .eq("work_date", today);
    } catch {}

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || "Sıfırlanamadı" };
  }
}
