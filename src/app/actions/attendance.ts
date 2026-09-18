"use server"

import { createClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"
import { cookies } from "next/headers"

export async function processQRScan(
  deviceId: string,
  qrCode: string,
  photoBase64: string,
  latitude: number | null = null,
  longitude: number | null = null,
  clientStaffName?: string
) {
  const supabase = await createClient();
  
  const cookieStore = cookies();
  const rawUserCookie = cookieStore.get("hkn_user")?.value;
  
  const rawStaffName = (clientStaffName && clientStaffName.trim()) 
    ? clientStaffName.trim() 
    : (rawUserCookie ? decodeURIComponent(rawUserCookie).trim() : null);

  if (!rawStaffName) return { success: false, error: "Oturum açılmamış (Lütfen giriş yapın)." };
  const staffName = rawStaffName;

  if (qrCode !== "HKN-STORE-GATE-1") {
    return { success: false, error: "Geçersiz QR Kod! Yanlış bir yeri okuttunuz." };
  }

  // 1. Cihaz Kilidi Kontrolü
  const { data: lockData } = await (supabase as any)
    .from("device_locks")
    .select("device_id")
    .ilike("staff_name", staffName)
    .maybeSingle();

  if (lockData) {
    if (lockData.device_id !== deviceId) {
      return {
        success: false,
        isDeviceMismatch: true,
        boundStaff: staffName,
        error: `Cihaz Uyuşmazlığı! Hesabınız başka bir telefona kilitlenmiş (${staffName}). Yöneticinizden cihaz kilidini kaldırmasını isteyiniz.`
      };
    }
  } else {
    // İlk defa bu telefondan okutuluyor, kilitle
    await (supabase as any).from("device_locks").insert({ staff_name: staffName, device_id: deviceId });
  }

  // 2. Selfie Fotoğrafını Yükleme
  const base64Data = photoBase64.replace(/^data:image\/\w+;base64,/, "");
  const buffer = Buffer.from(base64Data, 'base64');
  const fileName = `${staffName.replace(/[^a-zA-Z0-9]/g, "")}_${Date.now()}.jpg`;

  const { data: uploadData, error: uploadError } = await supabase.storage
    .from("attendance_photos")
    .upload(fileName, buffer, {
      contentType: "image/jpeg",
      upsert: false
    });

  if (uploadError) return { success: false, error: "Fotoğraf yüklenemedi: " + uploadError.message };
  
  const { data: publicUrlData } = supabase.storage.from("attendance_photos").getPublicUrl(fileName);
  const photoUrl = publicUrlData.publicUrl;

  // 3. Günlük Yoklama Kaydı
  const today = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().split("T")[0]; // Turkey Time (UTC+3) 
  
  // Personelin bugünkü en son kaydını bul
  const { data: latestRecord } = await (supabase as any)
    .from("attendance")
    .select("*")
    .ilike("staff_name", staffName)
    .eq("work_date", today)
    .order("check_in", { ascending: false })
    .limit(1)
    .maybeSingle();

  // Eğer bugün hiç kayıt yoksa VEYA son kayıt tamamlanmışsa (çıkış yapılmışsa): YENİ GİRİŞ YAP
  if (!latestRecord || latestRecord.check_out) {
    // Çıkış yapıldıktan sonra 30 saniye içinde yanlışlıkla tekrar basmayı önle
    if (latestRecord && latestRecord.check_out) {
      const diffSeconds = (Date.now() - new Date(latestRecord.check_out).getTime()) / 1000;
      if (diffSeconds < 30) {
        return { success: false, error: "Az önce çıkış yaptınız! Lütfen bir sonraki girişiniz için bekleyin." };
      }
    }

    const { error: insertErr } = await (supabase as any)
      .from("attendance")
      .insert({
        staff_name: staffName,
        work_date: today,
        check_in: new Date().toISOString(),
        check_in_photo: photoUrl,
        latitude: latitude,
        longitude: longitude
      });
      
    if (insertErr) return { success: false, error: "Giriş kaydedilemedi: " + insertErr.message };
    revalidatePath("/");
    return { success: true, type: "CHECK_IN", message: "Giriş Başarılı! Mesainiz başlatıldı." };
    
  } else {
    // Açık kayıt var (check_in yapılmış, check_out henüz boş): ÇIKIŞ YAP
    const { error: updateErr } = await (supabase as any)
      .from("attendance")
      .update({
        check_out: new Date().toISOString(),
        check_out_photo: photoUrl,
      })
      .eq("id", latestRecord.id);

    if (updateErr) return { success: false, error: "Çıkış kaydedilemedi: " + updateErr.message };
    revalidatePath("/");
    return { success: true, type: "CHECK_OUT", message: "Çıkış Başarılı! İyi dinlenmeler." };
  }
}

export async function getCurrentStaffStatus(staffName: string) {
  try {
    const supabase = await createClient();
    const clean = (staffName || "").trim();
    if (!clean) return { hasRecordToday: false, isCurrentlyInStore: false, lastCheckIn: null, lastCheckOut: null };

    const today = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().split("T")[0];
    const { data } = await (supabase as any)
      .from("attendance")
      .select("*")
      .ilike("staff_name", clean)
      .eq("work_date", today)
      .order("check_in", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!data) {
      return { hasRecordToday: false, isCurrentlyInStore: false, lastCheckIn: null, lastCheckOut: null };
    }

    return {
      hasRecordToday: true,
      isCurrentlyInStore: !data.check_out,
      lastCheckIn: data.check_in,
      lastCheckOut: data.check_out
    };
  } catch {
    return { hasRecordToday: false, isCurrentlyInStore: false, lastCheckIn: null, lastCheckOut: null };
  }
}

export async function getTodayAttendance() {
  const supabase = await createClient();
  const today = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().split("T")[0]; // Turkey Time (UTC+3)
  
  const { data, error } = await supabase
    .from("attendance")
    .select("*")
    .eq("work_date", today)
    .order("check_in", { ascending: false });

  if (error) return { success: false, data: [] };
  return { success: true, data };
}

export async function getAttendanceHistory(days = 365) {
  const supabase = await createClient();
  const pastDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
  
  const { data, error } = await supabase
    .from("attendance")
    .select("*")
    .gte("work_date", pastDate)
    .order("work_date", { ascending: false })
    .order("check_in", { ascending: false });

  if (error) return { success: false, data: [] };
  return { success: true, data };
}

export async function deleteAttendanceRecord(recordId: string) {
  const supabase = await createClient();
  try {
    const { error } = await (supabase as any)
      .from("attendance")
      .delete()
      .eq("id", recordId);

    if (error) {
      return { success: false, error: error.message };
    }
    revalidatePath("/admin/attendance");
    revalidatePath("/staff/attendance");
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Kayıt silinirken bir hata oluştu" };
  }
}
