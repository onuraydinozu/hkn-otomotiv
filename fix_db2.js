const fs = require('fs');
const path = 'src/lib/supabase/db-service.ts';
let content = fs.readFileSync(path, 'utf8');

const getAccountsFunc = `export async function getAccounts(): Promise<AccountRecord[]> {
  const supabase = createClient();
  try {
    const { data, error } = await supabase.from("customers").select("*");
    
    if (error || !data || data.length === 0) {
      const mockCustomers = [
        { name: "Genel Müşteri", phone: "5550000001", type: "INDIVIDUAL", balance: 0 },
        { name: "Ahmet Usta", phone: "5550000002", type: "B2B", balance: 5000 },
        { name: "Parçacı Mehmet", phone: "5550000003", type: "B2B", balance: -2500 }
      ];
      
      const { data: inserted } = await supabase.from("customers").insert(mockCustomers).select();
      if (inserted && inserted.length > 0) {
        return inserted.map(c => ({
          id: c.id,
          name: c.name,
          type: c.balance > 0 ? "USTA" : (c.balance < 0 ? "TEDARIKCI" : "MUSTERI"),
          balance: Number(c.balance) || 0
        }));
      }
      return [];
    }

    return data.map((c: any) => ({
      id: c.id,
      name: c.name,
      type: c.balance > 0 ? "USTA" : (c.balance < 0 ? "TEDARIKCI" : "MUSTERI"),
      balance: Number(c.balance) || 0
    }));
  } catch {
    return [];
  }
}`;
content = content.replace(/export async function getAccounts\(\): Promise<AccountRecord\[\]> \{[\s\S]*?^  \}$/m, getAccountsFunc);


const createTxFunc = `export async function createCounterTransaction(payload: CounterTransactionPayload) {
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
content = content.replace(/export async function createCounterTransaction\(payload: CounterTransactionPayload\) \{[\s\S]*?^  \}$/m, createTxFunc);


const createPartFunc = `export async function createPartInDb(part: {
  hkn_sku: string;
  oem_number: string;
  name: string;
  brand: string;
  category: string;
  shelf_code: string;
  initial_quantity: number;
  critical_threshold: number;
  sale_price: number;
}) {
  const supabase = createClient();

  try {
    let locationId = null;
    if (part.shelf_code) {
       const { data: locData } = await supabase.from("locations").select("id").eq("code", part.shelf_code).single();
       if (locData) {
         locationId = locData.id;
       } else {
         const { data: newLoc } = await supabase.from("locations").insert({ code: part.shelf_code, description: "Otomatik eklendi" }).select().single();
         if (newLoc) locationId = newLoc.id;
       }
    }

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
          location_id: locationId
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
    console.error("Failed to create part in DB:", err);
    return { success: false, error: err?.message || "Bilinmeyen hata" };
  }
}`;
content = content.replace(/export async function createPartInDb\(part: \{[\s\S]*?^  \}$/m, createPartFunc);

fs.writeFileSync(path, content);
