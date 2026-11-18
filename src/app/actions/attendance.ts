"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { readCloudJson, writeCloudJson } from "@/lib/cloud-kv";

const ATTENDANCE_CLOUD_KEY = "attendance_v1.json";
const DEVICE_LOCKS_CLOUD_KEY = "device_locks_v1.json";

export interface AttendanceRecordItem {
  id: string;
  staff_name: string;
  work_date: string;
  check_in: string;
  check_out?: string | null;
  check_in_photo?: string | null;
  check_out_photo?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  is_in_bounds?: boolean | null;
  distance_meters?: number | null;
  created_at?: string;
}

export interface DeviceLockItem {
  staff_name: string;
  device_id: string;
}

const INITIAL_ATTENDANCE_RECORDS: AttendanceRecordItem[] = [
  {
    id: "att-hist-1",
    staff_name: "hakan",
    work_date: "2026-09-17",
    check_in: "2026-09-17T10:27:00.000Z",
    check_out: "2026-09-17T10:28:00.000Z",
    check_in_photo: null,
    check_out_photo: null,
    latitude: 40.9912,
    longitude: 29.1523,
    is_in_bounds: true,
    distance_meters: 10,
    created_at: "2026-09-17T10:27:00.000Z",
  },
  {
    id: "att-hist-5",
    staff_name: "Nur banu",
    work_date: "2026-09-16",
    check_in: "2026-09-16T20:32:00.000Z",
    check_out: "2026-09-16T20:32:30.000Z",
    check_in_photo: null,
    check_out_photo: null,
    latitude: 40.9912,
    longitude: 29.1523,
    is_in_bounds: true,
    distance_meters: 15,
    created_at: "2026-09-16T20:32:00.000Z",
  },
  {
    id: "att-hist-6",
    staff_name: "Onur Aydın",
    work_date: "2026-09-16",
    check_in: "2026-09-16T19:56:00.000Z",
    check_out: "2026-09-16T19:57:00.000Z",
    check_in_photo: null,
    check_out_photo: null,
    latitude: 40.9912,
    longitude: 29.1523,
    is_in_bounds: true,
    distance_meters: 8,
    created_at: "2026-09-16T19:56:00.000Z",
  },
];

const STORE_DEFAULT_LAT = 40.9912;
const STORE_DEFAULT_LNG = 29.1523;
const YEDPA_BRANCH_LAT = 40.9839;
const YEDPA_BRANCH_LNG = 29.1678;

function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371e3; // meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

function mergeAttendanceRecords(...lists: AttendanceRecordItem[][]): AttendanceRecordItem[] {
  const map = new Map<string, AttendanceRecordItem>();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const r of list) {
      if (!r || !r.id) continue;
      const existing = map.get(r.id);
      map.set(r.id, {
        ...(existing || {}),
        ...r,
        check_out: r.check_out ?? existing?.check_out ?? null,
        check_in_photo: r.check_in_photo ?? existing?.check_in_photo ?? null,
        check_out_photo: r.check_out_photo ?? existing?.check_out_photo ?? null,
        latitude: r.latitude !== undefined ? r.latitude : existing?.latitude ?? null,
        longitude: r.longitude !== undefined ? r.longitude : existing?.longitude ?? null,
        is_in_bounds: r.is_in_bounds !== undefined ? r.is_in_bounds : existing?.is_in_bounds ?? null,
        distance_meters: r.distance_meters !== undefined ? r.distance_meters : existing?.distance_meters ?? null,
      });
    }
  }
  const sorted = Array.from(map.values()).sort(
    (a, b) => new Date(b.check_in).getTime() - new Date(a.check_in).getTime()
  );

  // JSON şişmesini ve Vercel 4.5MB limitini önlemek için:
  // Son 40 kayıt veya son 14 gün dışındaki eski selfie Base64 fotoğraflarını temizle,
  // ancak personel yoklama saatleri, konum ve devam geçmişini eksiksiz koru.
  const nowMs = Date.now();
  const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

  return sorted.map((record, index) => {
    const isOld = record.check_in && nowMs - new Date(record.check_in).getTime() > FOURTEEN_DAYS_MS;
    if (index > 40 || isOld) {
      return {
        ...record,
        check_in_photo: null,
        check_out_photo: null,
      };
    }
    return record;
  });
}

export async function getMergedAttendanceRecords(): Promise<AttendanceRecordItem[]> {
  const cloudRecords = await readCloudJson<AttendanceRecordItem[]>(
    ATTENDANCE_CLOUD_KEY,
    INITIAL_ATTENDANCE_RECORDS
  );
  return mergeAttendanceRecords(INITIAL_ATTENDANCE_RECORDS, cloudRecords);
}

export async function syncAttendanceRecordsAction(
  clientRecords: AttendanceRecordItem[]
): Promise<AttendanceRecordItem[]> {
  const current = await getMergedAttendanceRecords();
  const merged = mergeAttendanceRecords(current, clientRecords);
  await writeCloudJson(ATTENDANCE_CLOUD_KEY, merged);
  return merged;
}

export async function processQRScan(
  deviceId: string,
  qrCode: string,
  photoBase64: string,
  latitude: number | null = null,
  longitude: number | null = null,
  clientStaffName?: string
) {
  let rawUserCookie: string | undefined;
  try {
    const cookieStore = await cookies();
    rawUserCookie = cookieStore.get("hkn_user")?.value;
  } catch {}

  const rawStaffName =
    clientStaffName && clientStaffName.trim()
      ? clientStaffName.trim()
      : rawUserCookie
      ? decodeURIComponent(rawUserCookie).trim()
      : null;

  if (!rawStaffName) {
    return { success: false, error: "Oturum açılmamış (Lütfen giriş yapın)." };
  }
  const staffName = rawStaffName;

  if (qrCode !== "HKN-STORE-GATE-1") {
    return { success: false, error: "Geçersiz QR Kod! Yanlış bir yeri okuttunuz." };
  }

  const finalLat = typeof latitude === "number" && !Number.isNaN(latitude) ? latitude : null;
  const finalLng = typeof longitude === "number" && !Number.isNaN(longitude) ? longitude : null;

  let isInBounds: boolean | null = null;
  let distMeters: number | null = null;

  if (finalLat !== null && finalLng !== null) {
    const dCenter = calculateDistanceMeters(finalLat, finalLng, STORE_DEFAULT_LAT, STORE_DEFAULT_LNG);
    const dYedpa = calculateDistanceMeters(finalLat, finalLng, YEDPA_BRANCH_LAT, YEDPA_BRANCH_LNG);
    distMeters = Math.min(dCenter, dYedpa);
    // 1000m (1 km) tolerans sınırı: Ataşehir/Yedpa plaza içi kapalı alan GPS kayması dahil
    isInBounds = distMeters <= 1000;
  }

  // 1. Cihaz Kilidi ve Yoklama Kayıtlarını Paralel Çek (Hızlı Cloud KV - <150ms)
  const [cloudLocks, allRecords] = await Promise.all([
    readCloudJson<DeviceLockItem[]>(DEVICE_LOCKS_CLOUD_KEY, []),
    getMergedAttendanceRecords(),
  ]);

  const matchedLock = cloudLocks.find(
    (l) => (l.staff_name || "").trim().toLowerCase() === staffName.toLowerCase()
  );

  if (matchedLock) {
    if (matchedLock.device_id !== deviceId) {
      return {
        success: false,
        isDeviceMismatch: true,
        boundStaff: staffName,
        error: `Cihaz Uyuşmazlığı! Hesabınız başka bir telefona kilitlenmiş (${staffName}). Yöneticinizden cihaz kilidini kaldırmasını isteyiniz.`,
      };
    }
  } else if (deviceId) {
    // İlk defa bu telefondan okutuluyor, kilitle (arka planda kaydet)
    const nextLocks = [
      ...cloudLocks.filter(
        (l) => (l.staff_name || "").trim().toLowerCase() !== staffName.toLowerCase()
      ),
      { staff_name: staffName, device_id: deviceId },
    ];
    void writeCloudJson(DEVICE_LOCKS_CLOUD_KEY, nextLocks);
  }

  // 2. Selfie Fotoğrafı (Doğrudan sıkıştırılmış Base64 - 0ms bekleme)
  const photoUrl = photoBase64;

  // 3. Günlük Yoklama Kaydı (Türkiye Saati UTC+3)
  const today = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().split("T")[0];

  const latestRecord = allRecords.find(
    (r) =>
      (r.staff_name || "").trim().toLowerCase() === staffName.toLowerCase() &&
      r.work_date === today
  );

  if (!latestRecord || latestRecord.check_out) {
    // Çıkış yapıldıktan sonra 15 saniye içinde yanlışlıkla tekrar basmayı önle
    if (latestRecord && latestRecord.check_out) {
      const diffSeconds = (Date.now() - new Date(latestRecord.check_out).getTime()) / 1000;
      if (diffSeconds < 15) {
        return {
          success: false,
          error: "Az önce çıkış yaptınız! Lütfen bir sonraki girişiniz için bekleyin.",
        };
      }
    }

    const nowIso = new Date().toISOString();
    const newRecord: AttendanceRecordItem = {
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      staff_name: staffName,
      work_date: today,
      check_in: nowIso,
      check_out: null,
      check_in_photo: photoUrl,
      check_out_photo: null,
      latitude: finalLat,
      longitude: finalLng,
      is_in_bounds: isInBounds,
      distance_meters: distMeters,
      created_at: nowIso,
    };

    const updatedList = [newRecord, ...allRecords];
    await writeCloudJson(ATTENDANCE_CLOUD_KEY, updatedList);

    // Arka planda isteğe bağlı Supabase senkronizasyonu (kullanıcıyı asla bekletmez)
    void (async () => {
      try {
        const supabase = await createClient();
        await (supabase as any).from("attendance").insert({
          staff_name: staffName,
          work_date: today,
          check_in: nowIso,
          check_in_photo: photoUrl,
          latitude: finalLat,
          longitude: finalLng,
          is_in_bounds: isInBounds,
          distance_meters: distMeters,
        });
      } catch {}
    })();

    try {
      revalidatePath("/");
      revalidatePath("/admin/attendance");
      revalidatePath("/staff/attendance");
    } catch {}

    return {
      success: true,
      type: "CHECK_IN",
      message: "Giriş Başarılı! Mesainiz başlatıldı.",
      record: newRecord,
    };
  } else {
    // Açık kayıt var (check_in yapılmış, check_out henüz boş): ÇIKIŞ YAP
    const nowIso = new Date().toISOString();
    const updatedRecord: AttendanceRecordItem = {
      ...latestRecord,
      check_out: nowIso,
      check_out_photo: photoUrl,
      latitude: latestRecord.latitude ?? finalLat,
      longitude: latestRecord.longitude ?? finalLng,
      is_in_bounds: latestRecord.is_in_bounds ?? isInBounds,
      distance_meters: latestRecord.distance_meters ?? distMeters,
    };

    const updatedList = allRecords.map((r) => (r.id === latestRecord.id ? updatedRecord : r));
    await writeCloudJson(ATTENDANCE_CLOUD_KEY, updatedList);

    // Arka planda isteğe bağlı Supabase senkronizasyonu (kullanıcıyı asla bekletmez)
    void (async () => {
      try {
        const supabase = await createClient();
        await (supabase as any)
          .from("attendance")
          .update({
            check_out: nowIso,
            check_out_photo: photoUrl,
          })
          .eq("staff_name", latestRecord.staff_name)
          .eq("work_date", latestRecord.work_date)
          .is("check_out", null);
      } catch {}
    })();

    try {
      revalidatePath("/");
      revalidatePath("/admin/attendance");
      revalidatePath("/staff/attendance");
    } catch {}

    return {
      success: true,
      type: "CHECK_OUT",
      message: "Çıkış Başarılı! İyi dinlenmeler.",
      record: updatedRecord,
    };
  }
}

export async function getCurrentStaffStatus(staffName: string) {
  try {
    const clean = (staffName || "").trim();
    if (!clean) {
      return {
        hasRecordToday: false,
        isCurrentlyInStore: false,
        lastCheckIn: null,
        lastCheckOut: null,
        latitude: null,
        longitude: null,
      };
    }

    const today = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().split("T")[0];
    const allRecords = await getMergedAttendanceRecords();
    const data = allRecords.find(
      (r) =>
        (r.staff_name || "").trim().toLowerCase() === clean.toLowerCase() &&
        r.work_date === today
    );

    if (!data) {
      return {
        hasRecordToday: false,
        isCurrentlyInStore: false,
        lastCheckIn: null,
        lastCheckOut: null,
        latitude: null,
        longitude: null,
      };
    }

    return {
      hasRecordToday: true,
      isCurrentlyInStore: !data.check_out,
      lastCheckIn: data.check_in,
      lastCheckOut: data.check_out || null,
      latitude: data.latitude ?? null,
      longitude: data.longitude ?? null,
      isInBounds: data.is_in_bounds ?? null,
      distanceMeters: data.distance_meters ?? null,
    };
  } catch {
    return {
      hasRecordToday: false,
      isCurrentlyInStore: false,
      lastCheckIn: null,
      lastCheckOut: null,
      latitude: null,
      longitude: null,
    };
  }
}

export async function getTodayAttendance() {
  try {
    const today = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().split("T")[0];
    const allRecords = await getMergedAttendanceRecords();
    const todayData = allRecords.filter((r) => r.work_date === today);
    return { success: true, data: todayData };
  } catch {
    return { success: true, data: [] };
  }
}

export async function getAttendanceHistory(days = 365) {
  try {
    const pastDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
    const allRecords = await getMergedAttendanceRecords();
    const historyData = allRecords.filter((r) => !r.work_date || r.work_date >= pastDate);
    return { success: true, data: historyData };
  } catch {
    return { success: true, data: INITIAL_ATTENDANCE_RECORDS };
  }
}

export async function deleteAttendanceRecord(recordId: string) {
  try {
    const allRecords = await getMergedAttendanceRecords();
    const target = allRecords.find((r) => r.id === recordId);
    const nextList = allRecords.filter((r) => r.id !== recordId);
    await writeCloudJson(ATTENDANCE_CLOUD_KEY, nextList);

    void (async () => {
      try {
        const supabase = await createClient();
        if (target?.staff_name && target?.check_in) {
          await (supabase as any)
            .from("attendance")
            .delete()
            .eq("staff_name", target.staff_name)
            .eq("check_in", target.check_in);
        } else {
          await (supabase as any).from("attendance").delete().eq("id", recordId);
        }
      } catch {}
    })();

    try {
      revalidatePath("/admin/attendance");
      revalidatePath("/staff/attendance");
    } catch {}
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Kayıt silinirken bir hata oluştu" };
  }
}
