const fs = require('fs');
const path = 'src/lib/supabase/db-service.ts';
let content = fs.readFileSync(path, 'utf8');

// Update getAccounts
content = content.replace(/from\("accounts"\)/g, 'from("customers")');
content = content.replace(/const mockAccounts = \[[\s\S]*?\];/, `const mockAccounts = [
        { id: "acc-1", name: "Genel Müşteri", type: "INDIVIDUAL", balance: 0, phone: "555" },
        { id: "acc-2", name: "Ahmet Usta", type: "B2B", balance: 5000, phone: "555" },
        { id: "acc-3", name: "Parçacı Mehmet", type: "B2B", balance: -2500, phone: "555" },
      ];`);

// Update createCounterTransaction
const createTxReplacement = `export async function createCounterTransaction(payload: CounterTransactionPayload) {
  const supabase = createClient();

  let mappedType = "IN";
  if (payload.type === "SATIS") mappedType = "OUT";

  let mappedPayment = "CASH";
  if (payload.payment_method === "USTA_CARI") mappedPayment = "CARI";
  else if (payload.payment_method === "TEDARIKCI_FATURA") mappedPayment = "CARI";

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

    if (error) {
      console.error("Transaction insert error:", error);
      return { success: false, error: error.message };
    }
    return { success: true, data };
  } catch (err: any) {
    console.error("Failed to execute counter transaction:", err);
    return { success: false, error: err?.message || "Bilinmeyen hata" };
  }
}`;
content = content.replace(/export async function createCounterTransaction[\s\S]*?\n\n/m, createTxReplacement + '\n\n');

// Update createPartInDb
const createPartReplacement = `export async function createPartInDb(part: any) {
  const supabase = createClient();
  try {
    const { data: newPart, error: partError } = await supabase
      .from("parts")
      .insert([{
          sku: part.hkn_sku || ("HKN-" + Date.now()),
          oem_number: part.oem_number,
          name: part.name,
          brand: part.brand,
          purchase_price_eur: Math.round((part.sale_price || 0) * 0.65) / 35,
          sale_price_try: part.sale_price || 0,
          stock_quantity: part.initial_quantity || 0,
      }])
      .select()
      .single();

    if (partError) {
      console.error("Part insert error:", partError);
      return { success: false, error: partError.message };
    }
    
    if (part.initial_quantity > 0) {
       await supabase.from("transactions").insert([{
         part_id: newPart.id,
         type: "IN",
         payment_method: "CASH",
         quantity: part.initial_quantity,
         unit_price: newPart.sale_price_try,
         total_price: newPart.sale_price_try * part.initial_quantity
       }]);
    }
    return { success: true, data: newPart };
  } catch (err: any) {
    return { success: false, error: err?.message || "Bilinmeyen hata" };
  }
}`;
content = content.replace(/export async function createPartInDb[\s\S]*?\n\n/m, createPartReplacement + '\n\n');

fs.writeFileSync(path, content);
