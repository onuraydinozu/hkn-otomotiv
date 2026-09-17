"use server"

import { createClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"

export async function searchParts(query: string) {
  const supabase = await createClient();
  const clean = (query || "").trim();
  if (!clean) {
    const { data } = await supabase
      .from("parts")
      .select(`
        id, sku, oem_number, name, brand, barcode, sale_price_try, stock_quantity,
        locations ( code )
      `)
      .limit(20);
    return { success: true, data: data || [], error: null };
  }
  
  // Trigram search implementation
  const { data, error } = await supabase
    .from("parts")
    .select(`
      id, sku, oem_number, name, brand, barcode, sale_price_try, stock_quantity,
      locations ( code )
    `)
    .or(`oem_number.ilike.%${clean}%,name.ilike.%${clean}%,barcode.ilike.%${clean}%,sku.ilike.%${clean}%`)
    .limit(20);

  if (error) {
    console.error("Search parts error:", error);
    return { success: false, data: null, error: error.message };
  }

  return { success: true, data, error: null };
}

export async function getPartEquivalents(partId: string) {
  const supabase = await createClient();
  
  // Cross-reference query
  const { data, error } = await (supabase as any)
    .from("part_equivalents")
    .select(`
      part_id_2,
      parts!part_id_2 ( id, oem_number, name, brand, stock_quantity, sale_price_try )
    `)
    .eq("part_id_1", partId);

  if (error) {
    console.error("Get equivalents error:", error);
    return { success: false, data: null, error: error.message };
  }

  return { success: true, data: (data || []).map((d: any) => d.parts), error: null };
}

export async function updatePartPrice(partId: string, salePrice: number) {
  const supabase = await createClient();
  
  const { error } = await (supabase as any)
    .from("parts")
    .update({ sale_price_try: salePrice, updated_at: new Date().toISOString() })
    .eq("id", partId);

  if (error) return { success: false, error: error.message };
  
  revalidatePath("/"); // Adjust according to your routing
  return { success: true, error: null };
}
