"use server"

import { createClient } from "@/lib/supabase/server"

export async function removeDeviceLock(staffName: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("device_locks").delete().eq("staff_name", staffName);
  if (error) return { success: false, error: error.message };
  return { success: true };
}
