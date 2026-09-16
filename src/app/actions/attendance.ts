"use server"

import { createClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"
import { cookies } from "next/headers"

export async function processQRScan(deviceId: string, qrCode: string, photoBase64: string) {
  const supabase = await createClient();
  
  // MOCK AUTH: Gerçek supabase auth yerine çerezden kullanıcı adını alıyoruz
  const cookieStore = cookies();
  const rawUserCookie = cookieStore.get("hkn_user")?.value;
  
  if (!rawUserCookie) return { success: false, error: "Oturum açılmamış (Lütfen giriş yapın)." };
  const staffName = decodeURIComponent(rawUserCookie);

  // 1. QR Kod Doğrulaması (Sabit Dükkan Kodu)
  if (qrCode !== "HKN-STORE-GATE-1") {
    return { success: false, error: "Geçersiz QR Kod! Yanlış bir yeri okuttunuz." };
  }

  // 2. Cihaz Kilidi (Device Lock) Kontrolü
  // "device_locks" adında basit bir tablo kullanacağız (Mock auth uyumlu)
  const { data: lockData, error: lockErr } = await supabase
    .from("device_locks")
    .select("device_id")
    .eq("staff_name", staffName)
    .single();

  if (lockData) {
    if (lockData.device_id !== deviceId) {
      return { success: false, error: "Cihaz Uyuşmazlığı! Hesabınız başka bir telefona kilitlenmiş." };
    }
  } else {
    // İlk giriş, cihazı bu isme kilitleyelim
    await supabase.from("device_locks").insert({ staff_name: staffName, device_id: deviceId });
  }

  // 3. Selfie'yi Supabase Storage'a Yükleme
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

  // 4. Günlük Kayıt Kontrolü (Giriş mi Çıkış mı?)
  const today = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
  
  const { data: existingRecord } = await supabase
    .from("attendance")
    .select("*")
    .eq("staff_name", staffName)
    .eq("work_date", today)
    .single();

  if (!existingRecord) {
    // İLK OKUTMA = GİRİŞ
    const { error: insertErr } = await supabase
      .from("attendance")
      .insert({
        staff_name: staffName,
        work_date: today,
        check_in: new Date().toISOString(),
        check_in_photo: photoUrl
      });
      
    if (insertErr) return { success: false, error: "Giriş kaydedilemedi: " + insertErr.message };
    revalidatePath("/");
    return { success: true, type: "CHECK_IN", message: "Giriş Başarılı! İyi çalışmalar." };
    
  } else {
    // İKİNCİ OKUTMA = ÇIKIŞ
    if (existingRecord.check_out) {
       return { success: false, error: "Bugün zaten çıkış yapmışsınız!" };
    }

    const { error: updateErr } = await supabase
      .from("attendance")
      .update({
        check_out: new Date().toISOString(),
        check_out_photo: photoUrl
      })
      .eq("id", existingRecord.id);

    if (updateErr) return { success: false, error: "Çıkış kaydedilemedi." };
    revalidatePath("/");
    return { success: true, type: "CHECK_OUT", message: "Çıkış Başarılı! İyi istirahatler." };
  }
}

export async function getTodayAttendance() {
  const supabase = await createClient();
  const today = new Date().toISOString().split("T")[0];
  
  const { data, error } = await supabase
    .from("attendance")
    .select("*")
    .eq("work_date", today)
    .order("check_in", { ascending: false });

  if (error) return { success: false, data: [] };
  return { success: true, data };
}
