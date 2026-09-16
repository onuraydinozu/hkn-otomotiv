import { createClient } from "./client";
import { MOCK_PARTS } from "../mock-data";
import { PartWithInventory } from "@/types/inventory";

export interface AccountRecord {
  id: string;
  code: string;
  name: string;
  type: "CUSTOMER" | "SUPPLIER";
  phone: string | null;
  city: string | null;
  tax_number?: string | null;
  balance: number;
  last_movement_at: string;
  created_at: string;
}

export interface CounterTransactionPayload {
  part_id: string;
  account_id?: string | null;
  type: "SATIS" | "GIRIS";
  payment_method: "NAKIT_KART" | "USTA_CARI" | "TEDARIKCI_FATURA";
  quantity: number;
  unit_price: number;
  total_price: number;
  shelf_code?: string;
  notes?: string;
}

// 1. TÜM PARÇALARI VE GÜNCEL STOKLARI GETİR
export async function getPartsWithInventory(): Promise<PartWithInventory[]> {
  const supabase = createClient();

  try {
    const { data: parts, error: partsError } = await supabase
      .from("parts")
      .select(`
        *,
        inventory_stocks (
          id,
          quantity,
          status,
          warehouse_locations (
            id,
            location_code,
            zone
          )
        )
      `)
      .order("created_at", { ascending: false });

    if (partsError || !parts || parts.length === 0) {
      console.warn("Supabase parts fetch fallback to mock data:", partsError?.message);
      return MOCK_PARTS;
    }

    return parts.map((p: any) => {
      const stocks = p.inventory_stocks || [];
      const totalStock = stocks.reduce((acc: number, s: any) => acc + (s.quantity || 0), 0);
      const availableStock = stocks
        .filter((s: any) => s.status === "AVAILABLE")
        .reduce((acc: number, s: any) => acc + (s.quantity || 0), 0);
      const quarantineStock = stocks
        .filter((s: any) => s.status === "QUARANTINE")
        .reduce((acc: number, s: any) => acc + (s.quantity || 0), 0);

      const locations = stocks.map((s: any) => ({
        location_id: s.warehouse_locations?.id || "loc-genel",
        location_code: s.warehouse_locations?.location_code || "B-02",
        quantity: s.quantity || 0,
        status: s.status || "AVAILABLE",
      }));

      return {
        id: p.id,
        hkn_sku: p.hkn_sku,
        name: p.name,
        description: p.description || "",
        brand: p.brand,
        oem_number: p.oem_number,
        superseded_by_id: p.superseded_by_id || null,
        category: p.category,
        condition: p.condition || "NEW_AFTERMARKET",
        unit: p.unit || "ADET",
        cost_price: Number(p.cost_price) || 0,
        sale_price: Number(p.sale_price) || 0,
        critical_stock_threshold: p.critical_stock_threshold || 3,
        created_at: p.created_at,
        updated_at: p.updated_at,
        total_stock: totalStock,
        available_stock: availableStock,
        quarantine_stock: quarantineStock,
        barcodes: p.barcodes || [],
        locations: locations.length > 0 ? locations : [
          {
            location_id: "loc-genel",
            location_code: "B-02",
            quantity: availableStock,
            status: "AVAILABLE",
          }
        ],
        compatibility: p.compatibility || [],
      };
    });
  } catch (err) {
    console.error("Supabase connection error:", err);
    return MOCK_PARTS;
  }
}

// 2. TÜM CARİ HESAPLARI GETİR
export async function getAccounts(): Promise<AccountRecord[]> {
  const supabase = createClient();

  try {
    const { data, error } = await supabase
      .from("customers")
      .select("*")
      .order("name", { ascending: true });

    if (error || !data || data.length === 0) {
      return [
        {
          id: "acc-1",
          code: "CARI-001",
          name: "Yılmaz Oto Servis (Ahmet Usta)",
          type: "CUSTOMER",
          phone: "0532 555 01 22",
          city: "İstanbul",
          tax_number: "6540129381",
          balance: 14500.0,
          last_movement_at: "2026-03-15",
          created_at: "2026-01-01",
        },
        {
          id: "acc-2",
          code: "CARI-002",
          name: "Özkan Kardeşler Mekanik (Mehmet Usta)",
          type: "CUSTOMER",
          phone: "0544 333 44 55",
          city: "Bursa",
          tax_number: "7788991122",
          balance: 8200.0,
          last_movement_at: "2026-03-12",
          created_at: "2026-01-10",
        },
        {
          id: "acc-3",
          code: "CARI-003",
          name: "Maysan Mando Dağıtım A.Ş.",
          type: "SUPPLIER",
          phone: "0216 444 00 11",
          city: "Kocaeli",
          tax_number: "1890348271",
          balance: -32000.0,
          last_movement_at: "2026-03-14",
          created_at: "2026-01-05",
        },
        {
          id: "acc-4",
          code: "CARI-004",
          name: "Bosch Türkiye Otomotiv Yedek Parça",
          type: "SUPPLIER",
          phone: "0212 333 22 11",
          city: "İstanbul",
          tax_number: "4455667788",
          balance: -65400.0,
          last_movement_at: "2026-03-10",
          created_at: "2026-01-02",
        },
      ];
    }

    return data.map((acc: any) => ({
      ...acc,
      balance: Number(acc.balance) || 0,
    }));
  } catch {
    return [];
  }
}

// 3. SATIŞ VEYA MAL KABUL HAREKETİ KAYDET (Otomatik Trigger Çalışır)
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

// 4. KÖR SAYIM KAYDI GÖNDER
export async function submitAuditRecords(
  sessionId: string,
  records: Array<{ partId: string; shelf: string; countedQty: number }>
) {
  const supabase = createClient();

  try {
    const rows = records.map((r) => ({
      session_id: sessionId,
      part_id: r.partId,
      location_code: r.shelf,
      counted_quantity: r.countedQty,
    }));

    const { data, error } = await supabase
      .from("audit_records")
      .insert(rows)
      .select();

    if (error) return { success: false, error: error.message };
    return { success: true, data };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

// 5. YENİ PARÇA OLUŞTUR (Supabase'e Ekle)
export async function createPartInDb(part: {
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
}

// 6. YENİ CARİ HESAP EKLE
export async function createAccountInDb(account: {
  code: string;
  name: string;
  type: "CUSTOMER" | "SUPPLIER";
  phone?: string;
  city?: string;
  tax_number?: string;
  balance?: number;
}) {
  const supabase = createClient();
  try {
    const { data, error } = await supabase
      .from("customers")
      .insert([account])
      .select()
      .single();
    if (error) return { success: false, error: error.message };
    return { success: true, account: data };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

// 7. CARİ TAHSİLAT / ÖDEME İŞLEMİ
export async function processAccountPayment(
  accountId: string,
  amount: number, // Pozitif tahsilat, Negatif ödeme
  type: "TAHSILAT" | "ODEME"
) {
  const supabase = createClient();
  try {
    const { data: current } = await supabase
      .from("customers")
      .select("balance")
      .eq("id", accountId)
      .single();

    if (!current) return { success: false, error: "Cari bulunamadı" };

    const newBalance =
      type === "TAHSILAT"
        ? Number(current.balance) - amount
        : Number(current.balance) + amount;

    const { error } = await supabase
      .from("customers")
      .update({ balance: newBalance, last_movement_at: new Date().toISOString() })
      .eq("id", accountId);

    if (error) return { success: false, error: error.message };
    return { success: true, newBalance };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

// 7. PARÇAYA YENİ BARKOD EKLE (Barkod Eşleştirme)
export async function addBarcodeToPart(partId: string, newBarcode: string) {
  const supabase = createClient();
  try {
    const { data: part } = await supabase
      .from("parts")
      .select("barcodes")
      .eq("id", partId)
      .maybeSingle();

    const currentBarcodes = part?.barcodes || [];
    if (!currentBarcodes.includes(newBarcode)) {
      const updated = [...currentBarcodes, newBarcode];
      await supabase.from("parts").update({ barcodes: updated }).eq("id", partId);
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

// 8. HAREKET GEÇMİŞİ (counter_transactions + parts join)
export interface TransactionHistoryItem {
  id: string;
  created_at: string;
  type: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  payment_method: string;
  notes: string | null;
  shelf_code: string | null;
  part_id: string;
  part_name: string;
  part_sku: string;
  part_oem: string;
}

export async function getTransactionHistory(limit = 100): Promise<TransactionHistoryItem[]> {
  const supabase = createClient();
  try {
    const { data, error } = await supabase
      .from("counter_transactions")
      .select(`
        id,
        created_at,
        type,
        quantity,
        unit_price,
        total_price,
        payment_method,
        notes,
        shelf_code,
        part_id,
        parts (
          name,
          hkn_sku,
          oem_number
        )
      `)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error || !data) {
      console.warn("Transaction history fetch error:", error?.message);
      return [];
    }

    return data.map((row: any) => ({
      id: row.id,
      created_at: row.created_at,
      type: row.type,
      quantity: row.quantity || 0,
      unit_price: Number(row.unit_price) || 0,
      total_price: Number(row.total_price) || 0,
      payment_method: row.payment_method || "",
      notes: row.notes || null,
      shelf_code: row.shelf_code || null,
      part_id: row.part_id,
      part_name: row.parts?.name || "Bilinmeyen Parça",
      part_sku: row.parts?.hkn_sku || "-",
      part_oem: row.parts?.oem_number || "-",
    }));
  } catch (err: any) {
    console.error("Transaction history error:", err);
    return [];
  }
}
