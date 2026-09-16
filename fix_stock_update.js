const fs = require('fs');
const path = 'src/lib/supabase/db-service.ts';
let content = fs.readFileSync(path, 'utf8');

const txReplace = `
export async function createCounterTransaction(payload: CounterTransactionPayload) {
  const supabase = createClient();
  let mappedType = "IN";
  if (payload.type === "SATIS") mappedType = "OUT";

  let mappedPayment = "CASH";
  if (payload.payment_method === "USTA_CARI" || payload.payment_method === "TEDARIKCI_FATURA") mappedPayment = "CARI";

  try {
    const { data, error } = await supabase
      .from("transactions")
      .insert([{
         part_id: payload.part_id,
         customer_id: payload.account_id || null,
         type: mappedType,
         payment_method: mappedPayment,
         quantity: payload.quantity,
         unit_price: payload.unit_price,
         total_price: payload.total_price
      }])
      .select()
      .single();

    if (error) return { success: false, error: error.message };
    
    // ENTEGRE STOK DÜŞÜŞÜ (MANUEL TETİK)
    const { data: stocks } = await supabase.from("inventory_stocks").select("*").eq("part_id", payload.part_id).eq("status", "AVAILABLE");
    if (stocks && stocks.length > 0) {
      const stockRow = stocks[0];
      if (mappedType === "OUT") {
        await supabase.from("inventory_stocks").update({ quantity: Math.max(0, stockRow.quantity - payload.quantity) }).eq("id", stockRow.id);
      } else {
        await supabase.from("inventory_stocks").update({ quantity: stockRow.quantity + payload.quantity }).eq("id", stockRow.id);
      }
    } else if (mappedType === "IN") {
      // Create new stock row if none exists
      const { data: loc } = await supabase.from("warehouse_locations").select("id").limit(1);
      if (loc && loc.length > 0) {
         await supabase.from("inventory_stocks").insert({
           part_id: payload.part_id,
           warehouse_location_id: loc[0].id,
           quantity: payload.quantity,
           status: "AVAILABLE"
         });
      }
    }

    return { success: true, data };
  } catch (err: any) {
    return { success: false, error: err?.message || "Bilinmeyen hata" };
  }
}
`;

content = content.replace(/export async function createCounterTransaction[\s\S]*?^  \}\n\}/m, txReplace.trim());
fs.writeFileSync(path, content);
