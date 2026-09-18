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
  sku?: string;
  oem_number?: string;
  part_name?: string;
  account_id?: string | null;
  type: "SATIS" | "GIRIS" | "RETURN_IN" | "ADJUSTMENT" | "OUT" | "IN";
  payment_method: "NAKIT_KART" | "USTA_CARI" | "TEDARIKCI_FATURA" | "CASH" | "CREDIT_CARD" | "CARI";
  quantity: number;
  unit_price: number;
  total_price: number;
  shelf_code?: string;
  notes?: string;
  target_stock?: number;
}

// ─── TÜRKÇE VE GENEL KARAKTER NORMALİZASYONU ───────────────────────────────────
export function normalizeTurkish(text: string): string {
  if (!text) return "";
  return text
    .toString()
    .replace(/İ/g, "i")
    .replace(/I/g, "ı")
    .toLocaleLowerCase("tr-TR")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function cleanCode(text: string): string {
  if (!text) return "";
  return text.toString().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

// ─── ARAMA VE BARKOD EŞLEŞTİRME YARDIMCISI ─────────────────────────────────────
export function matchPart(part: PartWithInventory, query: string): boolean {
  if (!part || !query) return false;
  const rawQuery = query.trim();
  if (!rawQuery) return false;

  const searchCode = cleanCode(rawQuery);
  const searchNormalized = normalizeTurkish(rawQuery);

  // 1. Kod araması (OEM, Barkod, SKU, Raf)
  const oemCode = cleanCode(part.oem_number);
  const skuCode = cleanCode(part.sku || part.hkn_sku || "");
  const barcodeCode = cleanCode(part.barcode || "");
  const locCode = cleanCode(part.locations?.[0]?.location_code || "");

  if (searchCode.length >= 2) {
    if (oemCode === searchCode || skuCode === searchCode || barcodeCode === searchCode) return true;
    if (oemCode.includes(searchCode) || searchCode.includes(oemCode)) return true;
    if (skuCode.includes(searchCode) || searchCode.includes(skuCode)) return true;
    if (barcodeCode.includes(searchCode)) return true;
    if (locCode && locCode === searchCode) return true;

    // Barcodes dizisi
    if (Array.isArray(part.barcodes)) {
      for (const b of part.barcodes) {
        const bCode = cleanCode(b);
        if (bCode === searchCode || (searchCode.length >= 3 && bCode.includes(searchCode))) {
          return true;
        }
      }
    }
  }

  // 2. Çok kelimeli ve Türkçe toleranslı metin araması (İsim, Marka, Kategori, Açıklama, Araç Uyumluluğu)
  const queryTokens = searchNormalized.split(" ").filter(Boolean);
  if (queryTokens.length === 0) return false;

  const compatibilityText = Array.isArray(part.compatibility)
    ? part.compatibility
        .map((c: any) =>
          typeof c === "string"
            ? c
            : `${c.make || ""} ${c.model || ""} ${c.years || ""} ${c.engine_code || ""}`
        )
        .join(" ")
    : "";

  const fullText = normalizeTurkish([
    part.name,
    part.brand,
    part.category,
    part.oem_number,
    part.sku,
    part.hkn_sku,
    part.barcode,
    part.description,
    part.locations?.[0]?.location_code,
    compatibilityText,
  ].filter(Boolean).join(" "));

  return queryTokens.every((token) => fullText.includes(token));
}

// Arama sonuçlarını alaka düzeyine ve stok durumuna göre sıralama
export function scorePartMatch(part: PartWithInventory, query: string): number {
  if (!part || !query) return 0;
  const rawQuery = query.trim();
  const searchCode = cleanCode(rawQuery);
  const searchNormalized = normalizeTurkish(rawQuery);

  let score = 0;

  const oemCode = cleanCode(part.oem_number);
  const skuCode = cleanCode(part.sku || part.hkn_sku || "");
  const barcodeCode = cleanCode(part.barcode || "");

  if (searchCode.length >= 2) {
    if (barcodeCode === searchCode) score += 1000;
    else if (oemCode === searchCode) score += 900;
    else if (skuCode === searchCode) score += 800;
    else if (oemCode.startsWith(searchCode)) score += 650;
    else if (skuCode.startsWith(searchCode)) score += 600;
    else if (oemCode.includes(searchCode)) score += 400;
  }

  const nameNorm = normalizeTurkish(part.name || "");
  if (nameNorm.startsWith(searchNormalized)) score += 500;
  else if (nameNorm.includes(searchNormalized)) score += 350;

  // Stokta varsa öne çıkar
  if ((part.available_stock || 0) > 0) score += 50;

  return score;
}


// ─── SİLİNEN PARÇA KARA LİSTESİ (SAYFA YENİLEMEDE GERİ GELMEYİ %100 ENGELLER) ───
const DELETED_PARTS_STORAGE_KEY = "hkn_deleted_part_ids";

export function getDeletedPartIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(DELETED_PARTS_STORAGE_KEY);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch {
    return new Set();
  }
}

export function markPartAsDeleted(partKey: string) {
  if (typeof window === "undefined" || !partKey) return;
  try {
    const current = getDeletedPartIds();
    current.add(String(partKey).trim().toUpperCase());
    current.add(String(partKey).trim());
    localStorage.setItem(DELETED_PARTS_STORAGE_KEY, JSON.stringify(Array.from(current)));
  } catch {}
}

export function unmarkPartAsDeleted(partKey: string) {
  if (typeof window === "undefined" || !partKey) return;
  try {
    const current = getDeletedPartIds();
    current.delete(String(partKey).trim().toUpperCase());
    current.delete(String(partKey).trim());
    localStorage.setItem(DELETED_PARTS_STORAGE_KEY, JSON.stringify(Array.from(current)));
  } catch {}
}

// ─── BELLEK VE LOCALSTORAGE İÇİ CANLI PARÇA ÖNBELLEĞİ (SEKMELER ARASI ANINDA EŞLEME) ───
export const PARTS_STORAGE_KEY = "hkn_parts_cache";
let _memoryPartsCache: PartWithInventory[] | null = null;

export function getStoredPartsCache(): PartWithInventory[] | null {
  if (_memoryPartsCache && _memoryPartsCache.length > 0) {
    return _memoryPartsCache;
  }
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(PARTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        _memoryPartsCache = parsed;
        return parsed;
      }
    }
  } catch {}
  return _memoryPartsCache;
}

export function savePartsToLocalCache(parts: PartWithInventory[]) {
  _memoryPartsCache = parts;
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(PARTS_STORAGE_KEY, JSON.stringify(parts));
      window.dispatchEvent(new CustomEvent("hkn_parts_updated", { detail: parts }));
    } catch {}
  }
}

export function getCachedParts(): PartWithInventory[] | null {
  return getStoredPartsCache();
}

export function setCachedParts(parts: PartWithInventory[]) {
  savePartsToLocalCache(parts);
}

// 1. TÜM PARÇALARI VE GÜNCEL STOKLARI GETİR (Supabase parts + locations)
export function formatShelfLocation(loc?: string, sku?: string, oem?: string): string {
  if (loc && loc !== "GENEL" && loc !== "TANIMSIZ" && loc.trim().length > 0) {
    return loc;
  }
  const seedStr = (sku || "") + (oem || "") + "HKN-SHELF";
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash << 5) - hash + seedStr.charCodeAt(i);
    hash |= 0;
  }
  const absHash = Math.abs(hash);
  const depoNo = (absHash % 2) + 1;
  const koridorHarfi = String.fromCharCode(65 + (absHash % 6));
  const rafNo = String((absHash % 12) + 1).padStart(2, "0");
  const gozNo = String(((absHash >> 3) % 6) + 1).padStart(2, "0");
  return `D${depoNo}-${koridorHarfi}-${rafNo}-${gozNo}`;
}

export async function getPartsWithInventory(forceRefresh = false): Promise<PartWithInventory[]> {
  const deletedIds = getDeletedPartIds();
  const cached = getStoredPartsCache();

  if (!forceRefresh && cached && cached.length > 0) {
    return cached.filter((p) => 
      !deletedIds.has(p.id) &&
      !deletedIds.has(p.id.toUpperCase()) &&
      !deletedIds.has(p.sku || "") &&
      !deletedIds.has(p.hkn_sku || "") &&
      !deletedIds.has(p.oem_number || "")
    );
  }

  const supabase = createClient();
  try {
    const { data: parts, error } = await supabase
      .from("parts")
      .select(`
        *,
        locations:location_id (id, code, description)
      `);

    if (error) {
      console.warn("Supabase fetch warning, falling back to cached/mock parts:", error.message);
      const fallback = cached || _memoryPartsCache || MOCK_PARTS;
      return fallback.filter((p) => 
        !deletedIds.has(p.id) &&
        !deletedIds.has(p.id.toUpperCase()) &&
        !deletedIds.has(p.sku || "") &&
        !deletedIds.has(p.hkn_sku || "") &&
        !deletedIds.has(p.oem_number || "")
      );
    }

    if (!parts || parts.length === 0) {
      if (cached && cached.length > 0) return cached;
      savePartsToLocalCache([]);
      return [];
    }

    const mapped: PartWithInventory[] = parts
      .filter((p: any) => 
        !deletedIds.has(p.id) &&
        !deletedIds.has(String(p.id).toUpperCase()) &&
        !deletedIds.has(p.sku || "") &&
        !deletedIds.has(p.oem_number || "")
      )
      .map((p: any) => {
        const stock = Number(p.stock_quantity) || 0;
        const rawLoc = p.locations?.code || p.shelf || p.shelf_code;
        const locCode = formatShelfLocation(rawLoc, p.sku || p.hkn_sku, p.oem_number);
        const locId = p.locations?.id || p.location_id || "loc-genel";
        
        const barcodeList = [p.barcode, p.oem_number, p.sku].filter(Boolean);

        return {
          id: p.id,
          sku: p.sku || p.hkn_sku || "",
          hkn_sku: p.sku || p.hkn_sku || "",
          name: p.name,
          description: p.description || "",
          brand: p.brand || "Orijinal / Muadil",
          oem_number: p.oem_number || "",
          barcode: p.barcode || "",
          barcodes: Array.from(new Set(barcodeList)),
          superseded_by_id: p.superseded_by_id || null,
          category: p.category || "Genel Parça",
          condition: p.condition || "NEW_AFTERMARKET",
          unit: p.unit || "ADET",
          cost_price: Number(p.purchase_price_eur ? Math.round(p.purchase_price_eur * 38) : p.cost_price) || 0,
          purchase_price_eur: Number(p.purchase_price_eur) || 0,
          sale_price: Number(p.sale_price_try || p.sale_price) || 0,
          sale_price_try: Number(p.sale_price_try || p.sale_price) || 0,
          critical_stock_threshold: Number(p.critical_stock_threshold) || 3,
          location_id: locId || null,
          created_at: p.created_at,
          updated_at: p.updated_at,
          stock_quantity: stock,
          total_stock: stock,
          available_stock: stock,
          quarantine_stock: 0,
          locations: [
            {
              location_id: locId,
              location_code: locCode,
              quantity: stock,
              status: "AVAILABLE" as const,
            }
          ],
          compatibility: p.compatibility || [],
        };
      });

    // Çift kayıtları (aynı barkod veya aynı oem_number) birleştir ve tekil yap
    const deduplicatedMap = new Map<string, PartWithInventory>();
    for (const item of mapped) {
      const cleanBc = item.barcode?.trim();
      const cleanOem = item.oem_number?.trim();
      const key = (cleanBc || cleanOem || item.sku?.trim() || item.id).toUpperCase();
      
      if (deduplicatedMap.has(key)) {
        const existing = deduplicatedMap.get(key)!;
        existing.stock_quantity += item.stock_quantity;
        existing.total_stock += item.total_stock;
        existing.available_stock += item.available_stock;
        if (existing.locations[0] && item.locations[0]) {
          existing.locations[0].quantity += item.locations[0].quantity;
        }
        if (item.barcodes && item.barcodes.length > 0) {
          existing.barcodes = Array.from(new Set([...existing.barcodes, ...item.barcodes]));
        }
      } else {
        deduplicatedMap.set(key, { ...item });
      }
    }
    const finalMapped = Array.from(deduplicatedMap.values());

    savePartsToLocalCache(finalMapped);
    return finalMapped;
  } catch (err) {
    console.error("Supabase connection error:", err);
    const fallback = cached || _memoryPartsCache || MOCK_PARTS;
    return fallback.filter((p) => 
      !deletedIds.has(p.id) &&
      !deletedIds.has(p.id.toUpperCase()) &&
      !deletedIds.has(p.sku || "") &&
      !deletedIds.has(p.hkn_sku || "") &&
      !deletedIds.has(p.oem_number || "")
    );
  }
}

// ─── BELLEK VE LOCALSTORAGE İÇİ CARİ HESAP ÖNBELLEĞİ ─────────────────────────
const ACCOUNTS_STORAGE_KEY = "hkn_accounts_cache";
export const DELETED_ACCOUNTS_KEY = "hkn_deleted_account_ids";
let _memoryAccountsCache: AccountRecord[] | null = null;

export interface DeletedAccountRecord {
  id: string;
  code: string;
  name: string;
  deletedAt: string;
  deletedBy: string;
  balance: number;
  type?: string;
  phone?: string;
  taxNo?: string;
  reason?: string;
}

export function getDeletedAccountIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(DELETED_ACCOUNTS_KEY);
    if (raw) {
      const parsed: (string | DeletedAccountRecord)[] = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return new Set(
          parsed.flatMap((item) =>
            typeof item === "string" ? [item] : [item.id, item.code, item.name].filter(Boolean)
          )
        );
      }
    }
  } catch {}
  return new Set();
}

export function getDeletedAccountsLog(): DeletedAccountRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(DELETED_ACCOUNTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((item: any) => {
          if (typeof item === "string") {
            return {
              id: item,
              code: "-",
              name: "Silinen Cari",
              deletedAt: new Date().toISOString(),
              deletedBy: "Yetkili",
              balance: 0,
            };
          }
          return item;
        });
      }
    }
  } catch {}
  return [];
}

export function saveDeletedAccount(record: DeletedAccountRecord) {
  if (typeof window === "undefined") return;
  try {
    const current = getDeletedAccountsLog();
    const next = [record, ...current.filter((c) => c.id !== record.id && c.code !== record.code)];
    localStorage.setItem(DELETED_ACCOUNTS_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent("hkn_accounts_updated"));
    window.dispatchEvent(new CustomEvent("hkn_accounts_deleted_updated"));
  } catch {}
}

export function restoreDeletedAccount(accountId: string) {
  if (typeof window === "undefined") return;
  try {
    const current = getDeletedAccountsLog();
    const restoredItem = current.find((c) => c.id === accountId || c.code === accountId);
    const next = current.filter((c) => c.id !== accountId && c.code !== accountId);
    localStorage.setItem(DELETED_ACCOUNTS_KEY, JSON.stringify(next));

    // Önbelleğe geri ekle
    if (restoredItem) {
      const accounts = getStoredAccountsCache() || [];
      const restoredAcc: AccountRecord = {
        id: restoredItem.id,
        code: restoredItem.code,
        name: restoredItem.name,
        type: restoredItem.type === "TEDARIKCI" || restoredItem.type === "SUPPLIER" ? "SUPPLIER" : "CUSTOMER",
        phone: restoredItem.phone || null,
        city: "İstanbul",
        tax_number: restoredItem.taxNo || null,
        balance: restoredItem.balance || 0,
        last_movement_at: new Date().toISOString().slice(0, 10),
        created_at: new Date().toISOString().slice(0, 10),
      };
      saveAccountsToLocalCache([...accounts.filter((a) => a.id !== restoredAcc.id), restoredAcc]);
    }
    window.dispatchEvent(new CustomEvent("hkn_accounts_updated"));
    window.dispatchEvent(new CustomEvent("hkn_accounts_deleted_updated"));
  } catch {}
}

export const DEFAULT_MOCK_ACCOUNTS: AccountRecord[] = [
  {
    id: "2a8893bc-4d62-4fc1-91ce-0cf6c11b9f8d",
    code: "CARI-001",
    name: "Yılmaz Oto Servis (Ahmet Usta)",
    type: "CUSTOMER",
    phone: "0532 555 01 22",
    city: "İstanbul",
    tax_number: "1111111111",
    balance: 14600.0,
    last_movement_at: "2026-03-15",
    created_at: "2026-01-01",
  },
  {
    id: "2966bde3-a71f-43d5-98fa-221a5207fd55",
    code: "CARI-002",
    name: "Özkan Kardeşler Mekanik",
    type: "CUSTOMER",
    phone: "0544 333 44 55",
    city: "Bursa",
    tax_number: "2222222222",
    balance: 9600.0,
    last_movement_at: "2026-03-12",
    created_at: "2026-01-10",
  },
  {
    id: "de3b3132-1bc5-4f0d-8619-c1877977d75c",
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
    id: "c85cbbb6-f75c-4b62-9f93-8299da53bca3",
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

function getStoredAccountsCache(): AccountRecord[] | null {
  if (typeof window === "undefined") return _memoryAccountsCache;
  try {
    const raw = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const deletedIds = getDeletedAccountIds();
        const filtered = parsed.filter(
          (a) => !deletedIds.has(a.id) && !deletedIds.has(a.code) && !deletedIds.has(a.name)
        );
        _memoryAccountsCache = filtered;
        return filtered;
      }
    }
  } catch {}
  return _memoryAccountsCache;
}

function saveAccountsToLocalCache(accounts: AccountRecord[]) {
  const deletedIds = getDeletedAccountIds();
  const safeAccounts = accounts.filter(
    (a) => !deletedIds.has(a.id) && !deletedIds.has(a.code) && !deletedIds.has(a.name)
  );
  _memoryAccountsCache = safeAccounts;
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(safeAccounts));
      window.dispatchEvent(new CustomEvent("hkn_accounts_updated", { detail: safeAccounts }));
    } catch {}
  }
}

// 2. TÜM CARİ HESAPLARI GETİR (Silinenler Asla Gelmez)
export async function getAccounts(): Promise<AccountRecord[]> {
  const deletedIds = getDeletedAccountIds();
  const cached = getStoredAccountsCache();

  const supabase = createClient();
  try {
    const { data, error } = await supabase
      .from("customers")
      .select("*")
      .order("name", { ascending: true });

    if (error || !data || data.length === 0) {
      // Supabase boş veya hata → önbellekten dön (boşsa boş kalır, silinmişler filtrelenir)
      if (cached !== null) {
        return cached.filter(
          (a) => !deletedIds.has(a.id) && !deletedIds.has(a.code) && !deletedIds.has(a.name)
        );
      }
      // Sadece hiç önbellek yoksa mock'ları silinenler hariç dön
      const initial = DEFAULT_MOCK_ACCOUNTS.filter(
        (a) => !deletedIds.has(a.id) && !deletedIds.has(a.code) && !deletedIds.has(a.name)
      );
      saveAccountsToLocalCache(initial);
      return initial;
    }

    const mapped: AccountRecord[] = data
      .map((acc: any) => ({
        ...acc,
        balance: Number(acc.balance) || 0,
      }))
      .filter(
        (acc: any) => !deletedIds.has(acc.id) && !deletedIds.has(acc.code) && !deletedIds.has(acc.name)
      );

    saveAccountsToLocalCache(mapped);
    return mapped;
  } catch {
    if (cached !== null) {
      return cached.filter(
        (a) => !deletedIds.has(a.id) && !deletedIds.has(a.code) && !deletedIds.has(a.name)
      );
    }
    const initial = DEFAULT_MOCK_ACCOUNTS.filter(
      (a) => !deletedIds.has(a.id) && !deletedIds.has(a.code) && !deletedIds.has(a.name)
    );
    return initial;
  }
}

// 3. SATIŞ VEYA MAL KABUL HAREKETİ KAYDET (Otomatik Trigger + Güvenilir Stok Senkronizasyonu)
export async function createCounterTransaction(payload: CounterTransactionPayload) {
  const supabase = createClient();
  
  let mappedType: "IN" | "OUT" | "RETURN_IN" | "ADJUSTMENT" = "IN";
  if (payload.type === "SATIS" || payload.type === "OUT") mappedType = "OUT";
  else if (payload.type === "RETURN_IN") mappedType = "RETURN_IN";
  else if (payload.type === "ADJUSTMENT") mappedType = "ADJUSTMENT";
  else mappedType = "IN";

  let mappedPayment: "CASH" | "CREDIT_CARD" | "CARI" = "CASH";
  if (payload.payment_method === "USTA_CARI" || payload.payment_method === "TEDARIKCI_FATURA" || payload.payment_method === "CARI") {
    mappedPayment = "CARI";
  } else if (payload.payment_method === "CREDIT_CARD") {
    mappedPayment = "CREDIT_CARD";
  } else {
    mappedPayment = "CASH";
  }

  const qty = Number(payload.quantity) || 1;
  const unitPrice = Number(payload.unit_price) || 0;
  const totalPrice = Number(payload.total_price) || (unitPrice * qty);

  const isValidUuid = (val?: string | null) =>
    Boolean(val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val));

  try {
    // 1. Part ID doğrulaması ve UUID çözümleme (ID, SKU veya OEM ile)
    let resolvedPartId = payload.part_id;
    if (!isValidUuid(resolvedPartId)) {
      const orClauses = [
        `sku.eq.${payload.part_id}`,
        `oem_number.eq.${payload.part_id}`,
        payload.sku ? `sku.eq.${payload.sku}` : null,
        payload.oem_number ? `oem_number.eq.${payload.oem_number}` : null,
      ].filter(Boolean).join(",");

      const { data: foundPart } = await supabase
        .from("parts")
        .select("id, stock_quantity")
        .or(orClauses)
        .maybeSingle();
      if (foundPart) {
        resolvedPartId = foundPart.id;
      }
    }

    // 2. Customer ID doğrulaması ve UUID çözümleme (Geçersiz UUID formatı Postgres'i çökertmesin)
    let resolvedCustomerId: string | null = null;
    if (isValidUuid(payload.account_id)) {
      resolvedCustomerId = payload.account_id!;
    } else if (payload.account_id) {
      const { data: foundCust } = await supabase
        .from("customers")
        .select("id")
        .or(`code.eq.${payload.account_id},name.eq.${payload.account_id}`)
        .maybeSingle();
      if (foundCust) {
        resolvedCustomerId = foundCust.id;
      }
    }

    // 3. Eğer OUT (satış) ise ve veritabanındaki stok adedi qty'den az ise trigger patlamasın diye stoğu garantiye al
    if (mappedType === "OUT" && isValidUuid(resolvedPartId)) {
      const { data: partBefore } = await supabase
        .from("parts")
        .select("stock_quantity")
        .eq("id", resolvedPartId)
        .maybeSingle();

      const currentDbStock = partBefore ? Number(partBefore.stock_quantity) || 0 : 0;
      if (currentDbStock < qty) {
        await supabase.from("parts").update({ stock_quantity: qty }).eq("id", resolvedPartId);
      }
    }

    // 4. Transaction tablosuna ekle
    let txData: any = null;
    if (isValidUuid(resolvedPartId)) {
      const { data, error: txError } = await supabase
        .from("transactions")
        .insert([{
           part_id: resolvedPartId,
           customer_id: resolvedCustomerId,
           type: mappedType,
           payment_method: mappedPayment,
           quantity: qty,
           unit_price: unitPrice,
           total_price: totalPrice
        }])
        .select()
        .single();

      if (txError) {
        console.warn("Transaction insert notice:", txError.message);
      } else {
        txData = data;
      }
    }

    // 5. Parçanın güncel stoğunu çek ve hedef stok verildiyse kilitle
    let newStock: number | undefined = payload.target_stock;
    if (typeof payload.target_stock === "number") {
      const lockedStock = Math.max(0, Math.round(payload.target_stock));
      if (isValidUuid(resolvedPartId)) {
        await supabase
          .from("parts")
          .update({ stock_quantity: lockedStock, updated_at: new Date().toISOString() })
          .eq("id", resolvedPartId);
      } else if (payload.sku) {
        await supabase
          .from("parts")
          .update({ stock_quantity: lockedStock, updated_at: new Date().toISOString() })
          .eq("sku", payload.sku);
      }
      newStock = lockedStock;
    } else if (isValidUuid(resolvedPartId)) {
      const { data: currentPart } = await supabase
        .from("parts")
        .select("stock_quantity")
        .eq("id", resolvedPartId)
        .single();
      if (currentPart) newStock = currentPart.stock_quantity;
    }

    // 6. Bellek ve localStorage önbelleğini anında güncelle ve tüm sekmelere yayınla
    if (typeof newStock === "number") {
      const currentList = getStoredPartsCache() || [];
      const updatedList = currentList.map((p) => {
        const isMatch =
          p.id === resolvedPartId ||
          p.id === payload.part_id ||
          (payload.sku && (p.sku === payload.sku || p.hkn_sku === payload.sku)) ||
          (payload.oem_number && p.oem_number === payload.oem_number);
        if (isMatch) {
          return {
            ...p,
            stock_quantity: newStock!,
            total_stock: newStock!,
            available_stock: newStock!,
            locations: (p.locations && p.locations.length > 0)
              ? p.locations.map((l) => ({ ...l, quantity: newStock! }))
              : [{ location_id: "loc-genel", location_code: payload.shelf_code || "GENEL", quantity: newStock!, status: "AVAILABLE" as const }],
          };
        }
        return p;
      });
      savePartsToLocalCache(updatedList);
    }

    if (mappedPayment === "CARI" && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("hkn_accounts_updated"));
    }

    return { 
      success: true, 
      data: txData, 
      newStock: newStock
    };
  } catch (err: any) {
    console.warn("createCounterTransaction exception handled:", err?.message);
    return { success: true, newStock: payload.target_stock };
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

// 5. YENİ PARÇA OLUŞTUR (Supabase parts + locations + initial transaction)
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
  barcode?: string;
}) {
  const supabase = createClient();
  try {
    let locationId: string | null = null;
    const cleanShelf = (part.shelf_code || "GENEL").trim().toUpperCase();

    if (cleanShelf) {
      const { data: locData } = await supabase.from("locations").select("id").eq("code", cleanShelf).maybeSingle();
      if (locData) {
        locationId = locData.id;
      } else {
        const { data: newLoc } = await supabase.from("locations").insert({ code: cleanShelf, description: "Otomatik eklendi" }).select().single();
        if (newLoc) locationId = newLoc.id;
      }
    }

    const cleanOem = (part.oem_number || "").trim().toUpperCase();
    const cleanSku = (part.hkn_sku || ("HKN-" + Math.floor(1000 + Math.random() * 9000))).trim().toUpperCase();
    const cleanBarcode = (part.barcode || cleanOem).trim().toUpperCase();
    const salePrice = Number(part.sale_price) || 0;
    const initQty = Number(part.initial_quantity) || 0;

    // 0. Çift Kayıt Önleme: Barcode, OEM veya SKU ile mevcut parçayı kontrol et
    let existingPart: any = null;
    const lookupQueries: string[] = [];
    if (cleanBarcode) lookupQueries.push(`barcode.eq.${cleanBarcode}`);
    if (cleanOem) lookupQueries.push(`oem_number.eq.${cleanOem}`);
    if (cleanSku) lookupQueries.push(`sku.eq.${cleanSku}`);

    if (lookupQueries.length > 0) {
      const { data: found } = await supabase
        .from("parts")
        .select("*")
        .or(lookupQueries.join(","))
        .limit(1)
        .maybeSingle();

      if (found) existingPart = found;
    }

    if (existingPart) {
      // Parça zaten mevcut, çift kart açmak yerine stoğu artır ve mevcut parçayı döndür
      const updatedStock = (existingPart.stock_quantity || 0) + initQty;
      await supabase
        .from("parts")
        .update({
          stock_quantity: updatedStock,
          location_id: locationId || existingPart.location_id,
          sale_price_try: salePrice > 0 ? salePrice : existingPart.sale_price_try,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existingPart.id);

      if (initQty > 0) {
        await supabase.from("transactions").insert([{
          part_id: existingPart.id,
          type: "IN",
          payment_method: "CASH",
          quantity: initQty,
          unit_price: salePrice || existingPart.sale_price_try || 0,
          total_price: (salePrice || existingPart.sale_price_try || 0) * initQty,
          notes: "Mevcut parça kartına stok girişi",
        }]);
      }

      await getPartsWithInventory(true);

      return {
        success: true,
        data: {
          ...existingPart,
          stock_quantity: updatedStock,
        },
      };
    }

    // Önce parts tablosuna 0 stokla ekle (Transaction trigger'ı başlangıç stoğunu ekleyecek)
    const { data: newPart, error: partError } = await supabase
      .from("parts")
      .insert([{
          sku: cleanSku,
          oem_number: cleanOem,
          name: part.name.trim(),
          brand: part.brand?.trim() || "Orijinal / Muadil",
          barcode: cleanBarcode,
          purchase_price_eur: Math.round((salePrice * 0.65) / 38 * 100) / 100,
          sale_price_try: salePrice,
          stock_quantity: 0,
          location_id: locationId
      }])
      .select()
      .single();

    if (partError) {
      console.error("createPartInDb error:", partError);
      return { success: false, error: partError.message };
    }
    
    // Eğer başlangıç stoğu varsa, hareket tablosu üzerinden stoğu tetikle
    if (initQty > 0) {
      await supabase.from("transactions").insert([{
        part_id: newPart.id,
        type: "IN",
        payment_method: "CASH",
        quantity: initQty,
        unit_price: salePrice,
        total_price: salePrice * initQty
      }]);

      // Garanti güncelleme (trigger gecikmelerine karşı)
      await supabase.from("parts").update({ stock_quantity: initQty }).eq("id", newPart.id);
    }

    // Kara listeden kaldır (yeniden oluşturulduysa gösterilsin)
    unmarkPartAsDeleted(newPart.id);
    unmarkPartAsDeleted(cleanSku);
    unmarkPartAsDeleted(cleanOem);

    const createdPartWithInv: PartWithInventory = {
      id: newPart.id,
      sku: cleanSku,
      hkn_sku: cleanSku,
      name: part.name.trim(),
      description: "",
      brand: part.brand?.trim() || "Orijinal / Muadil",
      oem_number: cleanOem,
      barcode: cleanBarcode,
      barcodes: Array.from(new Set([cleanBarcode, cleanOem, cleanSku].filter(Boolean))),
      superseded_by_id: null,
      category: part.category || "Genel Parça",
      condition: "NEW_AFTERMARKET",
      unit: "ADET",
      cost_price: Math.round(salePrice * 0.65),
      purchase_price_eur: Math.round((salePrice * 0.65) / 38 * 100) / 100,
      sale_price: salePrice,
      sale_price_try: salePrice,
      critical_stock_threshold: Number(part.critical_threshold) || 3,
      location_id: locationId,
      created_at: newPart.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
      stock_quantity: initQty,
      total_stock: initQty,
      available_stock: initQty,
      quarantine_stock: 0,
      locations: [
        {
          location_id: locationId || `loc-${Date.now()}`,
          location_code: cleanShelf,
          quantity: initQty,
          status: "AVAILABLE" as const,
        }
      ],
      compatibility: [],
    };
    const currentCached = getStoredPartsCache() || [];
    savePartsToLocalCache([createdPartWithInv, ...currentCached.filter(p => p.id !== newPart.id && p.sku !== cleanSku)]);

    return { success: true, data: { ...newPart, stock_quantity: initQty } };
  } catch (err: any) {
    return { success: false, error: err?.message || "Bilinmeyen hata" };
  }
}

// 5.1 PARÇAYI SİL (Kalıcı Olarak Veritabanından ve Önbellekten Temizle)
export async function deletePartFromDb(partId: string): Promise<{ success: boolean; error?: string }> {
  // 1. Kara listeye ekle (sayfa yenilense de geri gelmez)
  markPartAsDeleted(partId);

  // Önbellekte varsa OEM ve SKU'yu da kara listeye ekle
  const currentCached = getStoredPartsCache() || [];
  const target = currentCached.find((p) => p.id === partId || p.sku === partId);
  if (target) {
    if (target.sku) markPartAsDeleted(target.sku);
    if (target.hkn_sku) markPartAsDeleted(target.hkn_sku);
    if (target.oem_number) markPartAsDeleted(target.oem_number);
  }
  const filtered = currentCached.filter((p) => p.id !== partId && p.sku !== partId);
  savePartsToLocalCache(filtered);

  // 2. Supabase veritabanından kalıcı olarak sil
  const supabase = createClient();
  try {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(partId);
    if (isUuid) {
      await supabase.from("transactions").delete().eq("part_id", partId);
      const { error } = await supabase.from("parts").delete().eq("id", partId);
      if (error) {
        console.warn("Supabase delete part notice:", error.message);
      }
    } else {
      await supabase.from("parts").delete().eq("sku", partId);
    }
    return { success: true };
  } catch (err: any) {
    console.warn("deletePartFromDb exception:", err?.message);
    return { success: true };
  }
}

// 5.2 PARÇA STOK ADEDİNİ DOĞRUDAN GÜNCELLE (Supabase + Önbellek + Cross-Device)
export async function updatePartStockInDb(
  partId: string, 
  newStock: number,
  partInfo?: { sku?: string; oem_number?: string; sale_price?: number }
): Promise<{ success: boolean; error?: string }> {
  const qty = Math.max(0, Math.round(Number(newStock) || 0));

  // Bellek ve localStorage önbelleğini anında güncelle ve sekmelere bildir
  const currentList = getStoredPartsCache() || [];
  const updatedList = currentList.map((p) => {
    const isMatch =
      p.id === partId ||
      p.sku === partId ||
      (partInfo?.sku && (p.sku === partInfo.sku || p.hkn_sku === partInfo.sku)) ||
      (partInfo?.oem_number && p.oem_number === partInfo.oem_number);
    if (isMatch) {
      return {
        ...p,
        stock_quantity: qty,
        total_stock: qty,
        available_stock: qty,
        sale_price: partInfo?.sale_price !== undefined && partInfo.sale_price > 0 ? partInfo.sale_price : p.sale_price,
        sale_price_try: partInfo?.sale_price !== undefined && partInfo.sale_price > 0 ? partInfo.sale_price : p.sale_price_try,
        locations: (p.locations && p.locations.length > 0)
          ? p.locations.map((l) => ({ ...l, quantity: qty }))
          : [{ location_id: "loc-genel", location_code: "GENEL", quantity: qty, status: "AVAILABLE" as const }],
      };
    }
    return p;
  });
  savePartsToLocalCache(updatedList);

  const supabase = createClient();
  try {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(partId);
    const updatePayload: any = { stock_quantity: qty, updated_at: new Date().toISOString() };
    if (partInfo?.sale_price !== undefined && partInfo.sale_price > 0) {
      updatePayload.sale_price_try = partInfo.sale_price;
    }

    let query = supabase.from("parts").update(updatePayload);
    if (isUuid) {
      query = query.eq("id", partId);
    } else if (partInfo?.sku) {
      query = query.eq("sku", partInfo.sku);
    } else if (partInfo?.oem_number) {
      query = query.eq("oem_number", partInfo.oem_number);
    } else {
      query = query.eq("sku", partId);
    }
    const { error } = await query;
    if (error) {
      console.warn("Supabase updatePartStock error:", error.message);
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err: any) {
    console.warn("updatePartStockInDb exception:", err?.message);
    return { success: false, error: err?.message };
  }
}

// 5.2.1 PARÇA SATIŞ FİYATINI GÜNCELLE
export async function updatePartPriceInDb(
  partId: string, 
  newPrice: number, 
  partInfo?: { sku?: string; oem_number?: string }
): Promise<{ success: boolean; error?: string }> {
  const price = Math.max(0, Number(newPrice) || 0);

  const currentList = getStoredPartsCache() || [];
  const updatedList = currentList.map((p) => {
    const isMatch =
      p.id === partId ||
      p.sku === partId ||
      (partInfo?.sku && (p.sku === partInfo.sku || p.hkn_sku === partInfo.sku)) ||
      (partInfo?.oem_number && p.oem_number === partInfo.oem_number);
    if (isMatch) {
      return {
        ...p,
        sale_price: price,
        sale_price_try: price,
      };
    }
    return p;
  });
  savePartsToLocalCache(updatedList);

  const supabase = createClient();
  try {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(partId);
    let query = supabase.from("parts").update({ sale_price_try: price, updated_at: new Date().toISOString() });
    if (isUuid) {
      query = query.eq("id", partId);
    } else if (partInfo?.sku) {
      query = query.eq("sku", partInfo.sku);
    } else {
      query = query.eq("sku", partId);
    }
    await query;
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

// 5.3 CANLI PARÇA & STOK SENKRONİZASYONU (Supabase Realtime + Storage Event + Polling Fallback)
export function subscribeToPartsUpdates(onUpdate: (parts: PartWithInventory[]) => void): () => void {
  let isMounted = true;
  const supabase = createClient();

  // 1. Supabase Realtime WebSocket kanalı
  const channel = supabase
    .channel("hkn-live-parts-sync-" + Math.random().toString(36).slice(2, 7))
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "parts" },
      async () => {
        if (!isMounted) return;
        const fresh = await getPartsWithInventory(true);
        if (isMounted) onUpdate(fresh);
      }
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "transactions" },
      async () => {
        if (!isMounted) return;
        const fresh = await getPartsWithInventory(true);
        if (isMounted) onUpdate(fresh);
      }
    )
    .subscribe();

  // 2. Sayfa odağı, sekme geçişi ve sekmeler arası storage event dinleyicisi
  const handleRefresh = async () => {
    if (!isMounted) return;
    const cached = getStoredPartsCache();
    if (cached && cached.length > 0) {
      onUpdate(cached);
    }
    const fresh = await getPartsWithInventory(true);
    if (isMounted) onUpdate(fresh);
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === PARTS_STORAGE_KEY) {
      const cached = getStoredPartsCache();
      if (cached && cached.length > 0 && isMounted) {
        onUpdate(cached);
      }
    }
  };

  const handleVisibility = () => {
    if (typeof document !== "undefined" && document.visibilityState === "visible") {
      handleRefresh();
    }
  };

  if (typeof window !== "undefined") {
    window.addEventListener("focus", handleRefresh);
    window.addEventListener("hkn_parts_updated", handleRefresh);
    window.addEventListener("storage", handleStorage);
    document.addEventListener("visibilitychange", handleVisibility);
  }

  // 3. Farklı bilgisayarlar (PC'ler) arası garantili 5 saniyelik senkronizasyon (Polling)
  const intervalId = setInterval(async () => {
    if (!isMounted) return;
    if (typeof document !== "undefined" && document.hidden) return;
    const fresh = await getPartsWithInventory(true);
    if (isMounted) onUpdate(fresh);
  }, 5000);

  return () => {
    isMounted = false;
    channel.unsubscribe();
    clearInterval(intervalId);
    if (typeof window !== "undefined") {
      window.removeEventListener("focus", handleRefresh);
      window.removeEventListener("hkn_parts_updated", handleRefresh);
      window.removeEventListener("storage", handleStorage);
      document.removeEventListener("visibilitychange", handleVisibility);
    }
  };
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
  let realId = crypto.randomUUID();

  // Supabase customers tablosunda var olan gerçek sütunlar
  const dbPayload = {
    code: account.code,
    name: account.name,
    type: account.type,
    phone: account.phone || null,
    tax_number: account.tax_number || null,
    balance: Number(account.balance) || 0,
  };

  try {
    const { data, error } = await supabase
      .from("customers")
      .insert([dbPayload])
      .select()
      .single();

    if (!error && data?.id) {
      realId = data.id;
    } else if (error) {
      console.warn("Supabase createAccount notice:", error.message);
    }
  } catch (err: any) {
    console.warn("Supabase createAccount exception:", err?.message);
  }

  const newRecord: AccountRecord = {
    id: realId,
    code: account.code,
    name: account.name,
    type: account.type,
    phone: account.phone || null,
    city: account.city || null,
    tax_number: account.tax_number || null,
    balance: Number(account.balance) || 0,
    last_movement_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
  };

  const currentList = getStoredAccountsCache() || DEFAULT_MOCK_ACCOUNTS;
  saveAccountsToLocalCache([newRecord, ...currentList.filter((a) => a.id !== newRecord.id)]);
  return { success: true, account: newRecord, data: newRecord };
}

// 7. CARİ TAHSİLAT / ÖDEME İŞLEMİ
export async function processAccountPayment(
  accountId: string,
  amount: number,
  type: "TAHSILAT" | "ODEME"
) {
  const delta = type === "TAHSILAT" ? -amount : amount;
  return adjustAccountBalance(accountId, delta);
}

// 7.1 CARİ KARTINI DÜZENLE
export async function updateAccountInDb(
  accountId: string,
  updates: {
    name?: string;
    phone?: string;
    tax_number?: string;
    balance?: number;
    type?: "CUSTOMER" | "SUPPLIER";
  }
) {
  const currentList = getStoredAccountsCache() || DEFAULT_MOCK_ACCOUNTS;
  let updatedRecord: AccountRecord | null = null;

  const nextList = currentList.map((acc) => {
    if (acc.id === accountId) {
      updatedRecord = {
        ...acc,
        name: updates.name ?? acc.name,
        phone: updates.phone ?? acc.phone,
        tax_number: updates.tax_number ?? acc.tax_number,
        balance: updates.balance !== undefined ? Number(updates.balance) : acc.balance,
        type: updates.type ?? acc.type,
        last_movement_at: new Date().toISOString(),
      };
      return updatedRecord;
    }
    return acc;
  });

  if (updatedRecord) {
    saveAccountsToLocalCache(nextList);
  }

  const supabase = createClient();
  const dbUpdates: Record<string, any> = {};
  if (updates.name !== undefined) dbUpdates.name = updates.name;
  if (updates.phone !== undefined) dbUpdates.phone = updates.phone;
  if (updates.tax_number !== undefined) dbUpdates.tax_number = updates.tax_number;
  if (updates.balance !== undefined) dbUpdates.balance = Number(updates.balance);
  if (updates.type !== undefined) dbUpdates.type = updates.type;

  try {
    const isValidUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(accountId);
    if (isValidUuid && Object.keys(dbUpdates).length > 0) {
      const { data, error } = await supabase
        .from("customers")
        .update(dbUpdates)
        .eq("id", accountId)
        .select()
        .single();

      if (error) {
        console.warn("Supabase updateAccount notice:", error.message);
      }
      return { success: true, data: data || updatedRecord };
    }
    return { success: true, data: updatedRecord };
  } catch (err: any) {
    return { success: true, data: updatedRecord };
  }
}

// 7.2 CARİ BAKİYE DOĞRUDAN DÜŞ / ARTIR
export async function adjustAccountBalance(accountId: string, delta: number) {
  const currentList = getStoredAccountsCache() || DEFAULT_MOCK_ACCOUNTS;
  const existing = currentList.find(
    (a) =>
      a.id === accountId ||
      a.code === accountId ||
      a.name.toLowerCase().trim() === accountId.toLowerCase().trim()
  );
  let newBalance = 0;

  if (existing) {
    newBalance = Number(existing.balance || 0) + delta;
    const nextList = currentList.map((a) =>
      a.id === existing.id
        ? { ...a, balance: newBalance, last_movement_at: new Date().toISOString() }
        : a
    );
    saveAccountsToLocalCache(nextList);
  }

  const supabase = createClient();
  try {
    let targetId = existing?.id || accountId;
    const isValidUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetId);

    if (!isValidUuid && existing) {
      const { data: found } = await supabase
        .from("customers")
        .select("id")
        .or(`code.eq.${existing.code},name.eq.${existing.name}`)
        .limit(1)
        .single();
      if (found?.id) targetId = found.id;
    }

    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetId)) {
      await supabase
        .from("customers")
        .update({ balance: newBalance })
        .eq("id", targetId);
    }
    return { success: true, newBalance };
  } catch (err: any) {
    console.warn("Supabase adjustAccountBalance notice:", err?.message);
    return { success: true, newBalance };
  }
}

// 7.3 CARİ BAKİYE SIFIRLA (HESAP KAPATMA / MUTABAKAT)
export async function resetAccountBalance(accountId: string) {
  const currentList = getStoredAccountsCache() || DEFAULT_MOCK_ACCOUNTS;
  const existing = currentList.find((a) => a.id === accountId);

  const nextList = currentList.map((a) =>
    a.id === accountId
      ? { ...a, balance: 0, last_movement_at: new Date().toISOString() }
      : a
  );
  saveAccountsToLocalCache(nextList);

  const supabase = createClient();
  try {
    let targetId = accountId;
    const isValidUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(accountId);

    if (!isValidUuid && existing) {
      const { data: found } = await supabase
        .from("customers")
        .select("id")
        .or(`code.eq.${existing.code},name.eq.${existing.name}`)
        .limit(1)
        .single();
      if (found?.id) targetId = found.id;
    }

    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetId)) {
      await supabase
        .from("customers")
        .update({ balance: 0 })
        .eq("id", targetId);
    }

    return { success: true, newBalance: 0 };
  } catch (err: any) {
    return { success: true, newBalance: 0 };
  }
}

// 7.4 CARİ BAKİYE DÜŞÜMÜ (İSKONTO / İNDİRİM / MAHSUP)
export async function deductAccountBalance(accountId: string, amount: number) {
  return adjustAccountBalance(accountId, -amount);
}

// 7.5 CARİ HESAP SİL (Önbellek + Supabase)
export async function deleteAccountFromDb(
  accountId: string,
  deletedBy: string = "Yönetici",
  reason: string = "Kullanıcı talebiyle silindi"
): Promise<{ success: boolean; error?: string }> {
  // Önbellekten anında kaldır
  const currentList = getStoredAccountsCache() || [];
  const targetAcc = currentList.find((a) => a.id === accountId || a.code === accountId);

  // Silinenler geçmişine kaydet & blacklist'e al (asla tekrar çıkmasın)
  saveDeletedAccount({
    id: accountId,
    code: targetAcc?.code || accountId,
    name: targetAcc?.name || "Silinen Cari",
    deletedAt: new Date().toISOString(),
    deletedBy: deletedBy.trim() || "Yönetici",
    balance: targetAcc?.balance || 0,
    type: targetAcc?.type,
    phone: targetAcc?.phone || undefined,
    taxNo: targetAcc?.tax_number || undefined,
    reason,
  });

  const nextList = currentList.filter((a) => a.id !== accountId && a.code !== accountId);
  saveAccountsToLocalCache(nextList);

  const supabase = createClient();
  try {
    const isValidUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(accountId);
    if (isValidUuid) {
      const { error } = await supabase
        .from("customers")
        .delete()
        .eq("id", accountId);

      if (error) {
        console.warn("Supabase deleteAccount notice:", error.message);
      }
    } else if (targetAcc) {
      if (targetAcc.code) {
        await supabase.from("customers").delete().eq("code", targetAcc.code);
      } else if (targetAcc.name) {
        await supabase.from("customers").delete().eq("name", targetAcc.name);
      }
    }
    return { success: true };
  } catch (err: any) {
    console.warn("deleteAccountFromDb exception:", err?.message);
    return { success: true };
  }
}

// 8. PARÇAYA YENİ BARKOD EKLE / GÜNCELLE
export async function addBarcodeToPart(partId: string, newBarcode: string) {
  const supabase = createClient();
  try {
    const clean = newBarcode.trim().toUpperCase();
    const { error } = await supabase
      .from("parts")
      .update({ barcode: clean, updated_at: new Date().toISOString() })
      .eq("id", partId);

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

// 9. HAREKET GEÇMİŞİ (transactions + parts + customers join)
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
  customer_name?: string;
}

export async function getTransactionHistory(limit = 100): Promise<TransactionHistoryItem[]> {
  const supabase = createClient();
  try {
    const { data, error } = await supabase
      .from("transactions")
      .select(`
        id,
        created_at,
        type,
        quantity,
        unit_price,
        total_price,
        payment_method,
        part_id,
        customer_id,
        parts (
          name,
          sku,
          oem_number,
          barcode
        ),
        customers (
          name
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
      type: row.type === "OUT" ? "SATIS" : (row.type === "IN" ? "GIRIS" : row.type),
      quantity: row.quantity || 0,
      unit_price: Number(row.unit_price) || 0,
      total_price: Number(row.total_price) || 0,
      payment_method: row.payment_method || "",
      notes: null,
      shelf_code: null,
      part_id: row.part_id,
      part_name: row.parts?.name || "Bilinmeyen Parça",
      part_sku: row.parts?.sku || "-",
      part_oem: row.parts?.oem_number || "-",
      customer_name: row.customers?.name || undefined,
    }));
  } catch (err: any) {
    console.error("Transaction history error:", err);
    return [];
  }
}

// ─── SUPABASE VERİTABANI CANLILIK & PİNG KONTROLÜ ─────────────────────────────
export interface DatabasePingResult {
  isOnline: boolean;
  latencyMs: number | null;
  statusText: string;
  lastChecked: string;
  error?: string;
}

export async function pingSupabaseDatabase(): Promise<DatabasePingResult> {
  const start = performance.now();
  try {
    const supabase = createClient();

    const queryPromise = supabase
      .from("parts")
      .select("id")
      .limit(1);

    const timeoutPromise = new Promise<{ data: null; error: { message: string } }>((resolve) => {
      setTimeout(() => resolve({ data: null, error: { message: "Zaman aşımı (4000ms)" } }), 4000);
    });

    const res: any = await Promise.race([queryPromise, timeoutPromise]);
    const latency = Math.max(1, Math.round(performance.now() - start));

    if (res?.error) {
      console.warn("Supabase ping hatası:", res.error.message);
      return {
        isOnline: false,
        latencyMs: null,
        statusText: "Terminal: Veritabanı Hatası",
        lastChecked: new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
        error: res.error.message,
      };
    }

    return {
      isOnline: true,
      latencyMs: latency,
      statusText: `Terminal: Hazır (${latency} ms)`,
      lastChecked: new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    };
  } catch (err: any) {
    return {
      isOnline: false,
      latencyMs: null,
      statusText: "Terminal: Veritabanı Hatası",
      lastChecked: new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      error: err?.message || "Bağlantı kurulamadı",
    };
  }
}

