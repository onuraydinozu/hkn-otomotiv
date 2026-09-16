"use server"

import { createClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"
import { v4 as uuidv4 } from "uuid"; // We will just use native crypto if uuid is not installed, wait next has crypto.

export async function processQRScan(deviceId: string, qrCode: string, photoBase64: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  
  if (!user) return { success: false, error: "Oturum açılmamış." };

  // 1. QR Kod Doğrulaması (Sabit Dükkan Kodu)
  if (qrCode !== "HKN-STORE-GATE-1") {
    return { success: false, error: "Geçersiz QR Kod! Yanlış bir yeri okuttunuz." };
  }

  // 2. Cihaz Kilidi (Device Lock) Kontrolü
  const { data: profile, error: profileErr } = await supabase
    .from("profiles")
    .select("device_id")
    .eq("id", user.id)
    .single();

  if (profileErr) return { success: false, error: "Profil bulunamadı." };

  if (profile.device_id) {
    // Daha önce cihaz kilitlenmiş, eşleşiyor mu?
    if (profile.device_id !== deviceId) {
      return { success: false, error: "Cihaz Uyuşmazlığı! Hesabınız başka bir telefona kilitlenmiş. Lütfen yöneticinizle görüşün." };
    }
  } else {
    // İlk giriş, cihazı bu hesaba kilitleyelim
    await supabase.from("profiles").update({ device_id: deviceId }).eq("id", user.id);
  }

  // 3. Selfie'yi Supabase Storage'a Yükleme
  // Fotoğrafı base64 formatından buffer'a çevir (data:image/jpeg;base64,.....)
  const base64Data = photoBase64.replace(/^data:image\/\w+;base64,/, "");
  const buffer = Buffer.from(base64Data, 'base64');
  const fileName = `${user.id}_${Date.now()}.jpg`;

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
  // Bugünkü kayıt var mı?
  const today = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
  
  const { data: existingRecord } = await supabase
    .from("attendance")
    .select("*")
    .eq("user_id", user.id)
    .eq("work_date", today)
    .single();

  if (!existingRecord) {
    // İLK OKUTMA = GİRİŞ (CHECK IN)
    const { error: insertErr } = await supabase
      .from("attendance")
      .insert({
        user_id: user.id,
        work_date: today,
        check_in: new Date().toISOString(),
        check_in_photo: photoUrl
      });
      
    if (insertErr) return { success: false, error: "Giriş kaydedilemedi." };
    revalidatePath("/");
    return { success: true, type: "CHECK_IN", message: "Giriş Başarılı! İyi çalışmalar." };
    
  } else {
    // İKİNCİ OKUTMA = ÇIKIŞ (CHECK OUT)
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
    .select(`
      id, check_in, check_out, check_in_photo, check_out_photo,
      profiles ( full_name, role )
    `)
    .eq("work_date", today)
    .order("check_in", { ascending: false });

  if (error) return { success: false, data: [] };
  return { success: true, data };
}
