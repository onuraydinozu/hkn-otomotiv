"use server"

import { createClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"

type TransactionInput = {
  part_id: string;
  customer_id?: string;
  type: "IN" | "OUT" | "RETURN_IN" | "ADJUSTMENT";
  payment_method?: "CASH" | "CREDIT_CARD" | "CARI";
  quantity: number;
  unit_price: number;
}

export async function processTransaction(input: TransactionInput) {
  const supabase = await createClient();
  
  // Get current user
  const { data: { user } } = await supabase.auth.getUser();
  
  const total_price = input.quantity * input.unit_price;

  // Insert transaction - Trigger will handle stock and balance updates automatically!
  const { data, error } = await (supabase as any)
    .from("transactions")
    .insert({
      part_id: input.part_id,
      customer_id: input.customer_id || null,
      user_id: user?.id || null,
      type: input.type,
      payment_method: input.payment_method || null,
      quantity: input.quantity,
      unit_price: input.unit_price,
      total_price: total_price
    })
    .select()
    .single();

  if (error) {
    console.error("Transaction error:", error);
    return { success: false, error: error.message };
  }

  revalidatePath("/"); // Adjust paths as necessary
  return { success: true, data, error: null };
}

export async function getCustomers() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .select("*")
    .order("name");

  if (error) return { success: false, data: null, error: error.message };
  return { success: true, data, error: null };
}
