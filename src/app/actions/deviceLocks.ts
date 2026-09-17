"use server"

import { createClient } from "@/lib/supabase/server"

export async function removeDeviceLock(staffName: string) {
  try {
    const supabase = await createClient();
    const clean = (staffName || "").trim();
    if (!clean) return { success: false, error: "Personel adı belirtilmedi." };
    
    const { error } = await supabase
      .from("device_locks")
      .delete()
      .ilike("staff_name", clean);

    if (error) {
      console.error("removeDeviceLock error:", error);
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || "Bilinmeyen hata" };
  }
}

export async function forceRebindDevice(staffName: string, newDeviceId: string) {
  try {
    const supabase = await createClient();
    const clean = (staffName || "").trim();
    if (!clean || !newDeviceId) return { success: false, error: "Eksik bilgi." };

    // Önce mevcut kilidi sil
    await supabase.from("device_locks").delete().ilike("staff_name", clean);

    // Yeni cihazı kaydet
    const { error: insertErr } = await (supabase as any).from("device_locks").insert({
      staff_name: clean,
      device_id: newDeviceId
    });

    if (insertErr) return { success: false, error: insertErr.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || "Cihaz bağlanamadı" };
  }
}

export async function getAllDeviceLocks() {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("device_locks").select("*");
    if (error) return { success: false, data: [] };
    return { success: true, data: data || [] };
  } catch {
    return { success: false, data: [] };
  }
}

export async function resetAttendanceToday(staffName: string) {
  try {
    const supabase = await createClient();
    const clean = (staffName || "").trim();
    if (!clean) return { success: false, error: "Personel adı belirtilmedi." };

    const today = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().split("T")[0];
    const { error } = await supabase
      .from("attendance")
      .delete()
      .ilike("staff_name", clean)
      .eq("work_date", today);

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || "Sıfırlanamadı" };
  }
}
