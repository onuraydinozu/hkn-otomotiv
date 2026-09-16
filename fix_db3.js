const fs = require('fs');
const path = 'src/lib/supabase/db-service.ts';
let content = fs.readFileSync(path, 'utf8');

// fix getAccounts
content = content.replace(/from\("accounts"\)/g, 'from("customers")');
content = content.replace(/const mockAccounts = \[[\s\S]*?\];/, `const mockAccounts = [
        { id: "acc-1", name: "Genel Müşteri", type: "INDIVIDUAL", balance: 0, phone: "555" },
        { id: "acc-2", name: "Ahmet Usta", type: "B2B", balance: 5000, phone: "555" },
        { id: "acc-3", name: "Parçacı Mehmet", type: "B2B", balance: -2500, phone: "555" },
      ];`);


// fix createCounterTransaction
const oldTxStart = 'export async function createCounterTransaction(payload: CounterTransactionPayload) {';
const txIndex = content.indexOf(oldTxStart);
if (txIndex !== -1) {
  let depth = 0;
  let txEnd = txIndex + oldTxStart.length;
  depth = 1;
  while (depth > 0 && txEnd < content.length) {
    if (content[txEnd] === '{') depth++;
    if (content[txEnd] === '}') depth--;
    txEnd++;
  }
  
  const txReplacement = `export async function createCounterTransaction(payload: CounterTransactionPayload) {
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

    if (error) return { success: false, error: error.message };
    return { success: true, data };
  } catch (err: any) {
    return { success: false, error: err?.message || "Bilinmeyen hata" };
  }
}`;
  content = content.substring(0, txIndex) + txReplacement + content.substring(txEnd);
}

// fix createPartInDb
const oldPartStart = 'export async function createPartInDb(part: {';
const partIndex = content.indexOf(oldPartStart);
if (partIndex !== -1) {
  let depth = 0;
  let partEnd = partIndex + oldPartStart.length;
  // First match closing brace of parameters
  while (partEnd < content.length && content[partEnd] !== '{') {
     partEnd++;
  }
  // Now match the body
  if (content[partEnd] === '{') {
    depth = 1;
    partEnd++;
    while (depth > 0 && partEnd < content.length) {
      if (content[partEnd] === '{') depth++;
      if (content[partEnd] === '}') depth--;
      partEnd++;
    }
  }

  const partReplacement = `export async function createPartInDb(part: {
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
       if (locData) locationId = locData.id;
       else {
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

    if (partError) return { success: false, error: partError.message };
    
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
  content = content.substring(0, partIndex) + partReplacement + content.substring(partEnd);
}

fs.writeFileSync(path, content);
