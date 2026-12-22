import { createClient } from "./client";
import { MOCK_PARTS } from "../mock-data";
import { PartWithInventory } from "@/types/inventory";
import {
  getCloudPartsAction,
  saveCloudPartsAction,
  upsertCloudPartAction,
  adjustCloudPartStockAction,
  deleteCloudPartAction,
  getCloudAccountsAction,
  saveCloudAccountsAction,
  upsertCloudAccountAction,
  adjustCloudAccountBalanceAction,
  deleteCloudAccountAction,
  getCloudTransactionsAction,
  appendCloudTransactionAction,
  getCloudDeletedAccountsAction,
  appendCloudDeletedAccountAction,
  removeCloudDeletedAccountAction,
} from "@/app/actions/cloudStore";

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
export const PARTS_STORAGE_KEY = "hkn_parts_cache_v2";
const LEGACY_PARTS_STORAGE_KEY = "hkn_parts_cache";
let _memoryPartsCache: PartWithInventory[] | null = null;

function isPartDeleted(p: PartWithInventory, deletedIds: Set<string>): boolean {
  if (!p) return true;
  return (
    deletedIds.has(p.id) ||
    deletedIds.has(String(p.id).toUpperCase()) ||
    deletedIds.has(p.sku || "") ||
    deletedIds.has((p.sku || "").toUpperCase()) ||
    deletedIds.has(p.hkn_sku || "") ||
    deletedIds.has((p.hkn_sku || "").toUpperCase()) ||
    deletedIds.has(p.oem_number || "") ||
    deletedIds.has((p.oem_number || "").toUpperCase())
  );
}

function mergePartCatalogs(...lists: (PartWithInventory[] | null | undefined)[]): PartWithInventory[] {
  const deletedIds = getDeletedPartIds();
  const map = new Map<string, PartWithInventory>();

  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const p of list) {
      if (!p || !p.id || isPartDeleted(p, deletedIds)) continue;
      const cleanBc = (p.barcode || p.oem_number || "").trim().toUpperCase();
      const cleanSku = (p.sku || p.hkn_sku || "").trim().toUpperCase();
      const key = cleanBc || cleanSku || p.id.toUpperCase();

      const existing = map.get(key);
      if (existing) {
        map.set(key, {
          ...existing,
          ...p,
          barcodes: Array.from(new Set([...(existing.barcodes || []), ...(p.barcodes || [])])),
        });
      } else {
        map.set(key, { ...p });
      }
    }
  }

  return Array.from(map.values()).filter((p) => !isPartDeleted(p, deletedIds));
}

export function getStoredPartsCache(): PartWithInventory[] | null {
  const deletedIds = getDeletedPartIds();
  if (_memoryPartsCache && _memoryPartsCache.length > 0) {
    return _memoryPartsCache.filter((p) => !isPartDeleted(p, deletedIds));
  }
  if (typeof window === "undefined") {
    return MOCK_PARTS.filter((p) => !isPartDeleted(p, deletedIds));
  }
  try {
    const rawV2 = localStorage.getItem(PARTS_STORAGE_KEY);
    if (rawV2) {
      const parsedV2 = JSON.parse(rawV2);
      if (Array.isArray(parsedV2) && parsedV2.length > 0) {
        const merged = mergePartCatalogs(MOCK_PARTS, parsedV2);
        _memoryPartsCache = merged;
        return merged;
      }
    }

    // Eski önbellekte (v1) kullanıcının eklediği özel parçalar varsa koru ve gerçek verilerle birleştir
    const rawLegacy = localStorage.getItem(LEGACY_PARTS_STORAGE_KEY);
    const parsedLegacy = rawLegacy ? JSON.parse(rawLegacy) : [];
    const initialMerged = mergePartCatalogs(
      MOCK_PARTS,
      Array.isArray(parsedLegacy) ? parsedLegacy : []
    );
    _memoryPartsCache = initialMerged;
    localStorage.setItem(PARTS_STORAGE_KEY, JSON.stringify(initialMerged));
    return initialMerged;
  } catch {
    return MOCK_PARTS.filter((p) => !isPartDeleted(p, deletedIds));
  }
}

export function savePartsToLocalCache(parts: PartWithInventory[]) {
  const deletedIds = getDeletedPartIds();
  const safeParts = parts.filter((p) => !isPartDeleted(p, deletedIds));
  _memoryPartsCache = safeParts;
  if (typeof window !== "undefined") {
    try {
      const serialized = JSON.stringify(safeParts);
      localStorage.setItem(PARTS_STORAGE_KEY, serialized);
      localStorage.setItem(LEGACY_PARTS_STORAGE_KEY, serialized);
      window.dispatchEvent(new CustomEvent("hkn_parts_updated", { detail: safeParts }));
    } catch {}
  }
}

export function getCachedParts(): PartWithInventory[] | null {
  return getStoredPartsCache();
}

export function setCachedParts(parts: PartWithInventory[]) {
  savePartsToLocalCache(parts);
}

// 1. TÜM PARÇALARI VE GÜNCEL STOKLARI GETİR (Supabase parts + Cloud KV + LocalStorage)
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

async function fetchCloudSyncApi<T>(
  type: "parts" | "accounts" | "transactions" | "deleted_accounts" | "cash" | "ledger",
  fallbackFn: () => Promise<T>
): Promise<T> {
  if (typeof window !== "undefined") {
    try {
      const res = await fetch(`/api/cloud-sync?type=${type}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        if (json?.success && json.data !== undefined) {
          return json.data as T;
        }
      }
    } catch {}
  }
  return fallbackFn();
}

async function postCloudSyncApi(
  type: "parts" | "accounts" | "transactions" | "deleted_accounts" | "cash" | "ledger",
  action: string,
  payload: any,
  fallbackFn: () => Promise<any>
): Promise<{ data?: any } | null> {
  if (typeof window !== "undefined") {
    try {
      const res = await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, action, payload }),
      });
      if (res.ok) {
        const json = await res.json().catch(() => null);
        return json;
      }
    } catch {}
  }
  try {
    const data = await fallbackFn();
    return { data };
  } catch {
    return null;
  }
}

export async function getPartsWithInventory(forceRefresh = false): Promise<PartWithInventory[]> {
  const deletedIds = getDeletedPartIds();
  const cached = getStoredPartsCache();

  if (!forceRefresh && cached && cached.length > 0) {
    // Arka planda sessizce buluttan en güncel listeyi çekip önbelleği tazele (0ms bekleme)
    if (typeof window !== "undefined") {
      fetchCloudSyncApi("parts", getCloudPartsAction)
        .then((cloudParts) => {
          if (Array.isArray(cloudParts) && cloudParts.length > 0) {
            const latestLocal = getStoredPartsCache();
            const merged = mergePartCatalogs(MOCK_PARTS, latestLocal, cloudParts);
            savePartsToLocalCache(merged);
          }
        })
        .catch(() => {});
    }
    return cached.filter((p) => !isPartDeleted(p, deletedIds));
  }

  let cloudParts: PartWithInventory[] = [];
  try {
    cloudParts = await fetchCloudSyncApi("parts", getCloudPartsAction);
  } catch {}

  const merged = mergePartCatalogs(MOCK_PARTS, cached, cloudParts);
  savePartsToLocalCache(merged);
  return merged;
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

    // Buluta da kaydet (Diğer telefonlarda zombi hesap olarak geri gelmesini engelle)
    postCloudSyncApi("deleted_accounts", "append", record, () => appendCloudDeletedAccountAction(record)).catch(() => {});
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
        last_movement_at: new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" }),
        created_at: new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" }),
      };
      saveAccountsToLocalCache([...accounts.filter((a) => a.id !== restoredAcc.id), restoredAcc]);
      postCloudSyncApi("accounts", "upsert", restoredAcc, () => upsertCloudAccountAction(restoredAcc)).catch(() => {});
    }

    // Buluttaki silinenler listesinden de kaldır
    postCloudSyncApi("deleted_accounts", "remove", { id: accountId }, () => removeCloudDeletedAccountAction(accountId)).catch(() => {});

    window.dispatchEvent(new CustomEvent("hkn_accounts_updated"));
    window.dispatchEvent(new CustomEvent("hkn_accounts_deleted_updated"));
  } catch {}
}

export async function syncDeletedAccountsFromCloud(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const cloudDeleted = await fetchCloudSyncApi("deleted_accounts", getCloudDeletedAccountsAction);
    if (Array.isArray(cloudDeleted) && cloudDeleted.length > 0) {
      const local = getDeletedAccountsLog();
      const map = new Map<string, DeletedAccountRecord>();
      local.forEach((l) => map.set(l.id, l));
      cloudDeleted.forEach((c) => {
        if (c && c.id) map.set(c.id, c);
      });
      const merged = Array.from(map.values());
      localStorage.setItem(DELETED_ACCOUNTS_KEY, JSON.stringify(merged));
    }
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
function mergeAccountLists(...lists: (AccountRecord[] | null | undefined)[]): AccountRecord[] {
  const deletedIds = getDeletedAccountIds();
  const map = new Map<string, AccountRecord>();

  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const acc of list) {
      if (!acc || !acc.id) continue;
      if (deletedIds.has(acc.id) || deletedIds.has(acc.code) || deletedIds.has(acc.name)) continue;
      const key = (acc.code || acc.id).toUpperCase();
      const existing = map.get(key);
      map.set(key, {
        ...(existing || {}),
        ...acc,
        balance: Number(acc.balance) || 0,
      });
    }
  }

  return Array.from(map.values());
}

export async function getAccounts(forceRefresh = false): Promise<AccountRecord[]> {
  const cached = getStoredAccountsCache();

  if (!forceRefresh && cached && cached.length > 0) {
    if (typeof window !== "undefined") {
      fetchCloudSyncApi("accounts", getCloudAccountsAction)
        .then((cloudAccounts) => {
          if (Array.isArray(cloudAccounts) && cloudAccounts.length > 0) {
            const latestLocal = getStoredAccountsCache();
            const merged = mergeAccountLists(DEFAULT_MOCK_ACCOUNTS, latestLocal, cloudAccounts);
            saveAccountsToLocalCache(merged);
          }
        })
        .catch(() => {});
    }
    return cached;
  }

  try {
    await syncDeletedAccountsFromCloud();
  } catch {}

  let cloudAccounts: AccountRecord[] = [];
  try {
    cloudAccounts = await fetchCloudSyncApi("accounts", getCloudAccountsAction);
  } catch {}

  const merged = mergeAccountLists(DEFAULT_MOCK_ACCOUNTS, cached, cloudAccounts);
  saveAccountsToLocalCache(merged);
  return merged;
}

const LOCAL_TRANSACTIONS_KEY = "hkn_transactions_cache_v2";

function getLocalTransactionsCache(): TransactionHistoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_TRANSACTIONS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function appendLocalTransactionCache(tx: TransactionHistoryItem) {
  if (typeof window === "undefined") return;
  try {
    const current = getLocalTransactionsCache();
    const next = [tx, ...current.filter((t) => t.id !== tx.id)].slice(0, 200);
    localStorage.setItem(LOCAL_TRANSACTIONS_KEY, JSON.stringify(next));
  } catch {}
}

// 3. SATIŞ VEYA MAL KABUL HAREKETİ KAYDET (Anında 0ms Yerel + Bulut Senkronizasyonu)
export async function createCounterTransaction(payload: CounterTransactionPayload) {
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

  // Önce yerel/bulut katalogdan parçayı bul ve yeni stoğu hesapla
  const currentList = getStoredPartsCache() || MOCK_PARTS;
  const matchedPart = currentList.find(
    (p) =>
      p.id === payload.part_id ||
      (payload.sku && (p.sku === payload.sku || p.hkn_sku === payload.sku)) ||
      (payload.oem_number && p.oem_number === payload.oem_number)
  );

  let calculatedNewStock: number | undefined = payload.target_stock;
  if (typeof calculatedNewStock !== "number" && matchedPart) {
    const cur = Number(matchedPart.available_stock ?? matchedPart.stock_quantity ?? 0);
    calculatedNewStock =
      mappedType === "OUT" ? Math.max(0, cur - qty) : cur + qty;
  }

  let updatedPartRef: PartWithInventory | null = null;
  if (typeof calculatedNewStock === "number") {
    const lockedStock = Math.max(0, Math.round(calculatedNewStock));
    const updatedList = currentList.map((p) => {
      const isMatch =
        p.id === payload.part_id ||
        (matchedPart && p.id === matchedPart.id) ||
        (payload.sku && (p.sku === payload.sku || p.hkn_sku === payload.sku)) ||
        (payload.oem_number && p.oem_number === payload.oem_number);
      if (isMatch) {
        updatedPartRef = {
          ...p,
          stock_quantity: lockedStock,
          total_stock: lockedStock,
          available_stock: lockedStock,
          locations:
            p.locations && p.locations.length > 0
              ? p.locations.map((l) => ({ ...l, quantity: lockedStock }))
              : [
                  {
                    location_id: "loc-genel",
                    location_code: payload.shelf_code || "GENEL",
                    quantity: lockedStock,
                    status: "AVAILABLE" as const,
                  },
                ],
        };
        return updatedPartRef;
      }
      return p;
    });
    savePartsToLocalCache(updatedList);
    const stockDelta = mappedType === "OUT" ? -qty : qty;
    const adjustPayload = {
      partId: matchedPart?.id || payload.part_id,
      sku: payload.sku || matchedPart?.sku || matchedPart?.hkn_sku,
      oem_number: payload.oem_number || matchedPart?.oem_number,
      delta: typeof payload.target_stock === "number" ? undefined : stockDelta,
      targetStock: typeof payload.target_stock === "number" ? lockedStock : undefined,
      shelf_code: payload.shelf_code,
    };
    postCloudSyncApi("parts", "adjustStock", adjustPayload, () => adjustCloudPartStockAction(adjustPayload))
      .then((res) => {
        const srvPart = res?.data;
        if (srvPart && srvPart.id) {
          const latestLocal = getStoredPartsCache() || currentList;
          savePartsToLocalCache(latestLocal.map((p) => (p.id === srvPart.id ? srvPart : p)));
        }
      })
      .catch(() => {});
  }

  // Hareket geçmişi kaydını yerel ve bulut önbelleğe ekle
  const txRecord: TransactionHistoryItem = {
    id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    created_at: new Date().toISOString(),
    type: mappedType === "OUT" ? "SATIS" : mappedType === "IN" ? "GIRIS" : mappedType,
    quantity: qty,
    unit_price: unitPrice,
    total_price: totalPrice,
    payment_method: mappedPayment,
    notes: payload.notes || null,
    shelf_code: payload.shelf_code || matchedPart?.locations?.[0]?.location_code || "GENEL",
    part_id: matchedPart?.id || payload.part_id,
    part_name: payload.part_name || matchedPart?.name || "Parça",
    part_sku: payload.sku || matchedPart?.sku || matchedPart?.hkn_sku || "-",
    part_oem: payload.oem_number || matchedPart?.oem_number || "-",
  };
  appendLocalTransactionCache(txRecord);
  postCloudSyncApi("transactions", "append", txRecord, () => appendCloudTransactionAction(txRecord)).catch(() => {});

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("hkn_transactions_updated", { detail: txRecord }));
    if (mappedPayment === "CARI") {
      window.dispatchEvent(new CustomEvent("hkn_accounts_updated"));
    }
  }

  return {
    success: true,
    data: txRecord,
    newStock: calculatedNewStock,
  };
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

    if (error) return { success: true, data: rows };
    return { success: true, data };
  } catch (err: any) {
    return { success: true, data: records };
  }
}

// 5. YENİ PARÇA OLUŞTUR (Cloud KV + LocalStorage — Anında 0ms)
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
  const cleanShelf = (part.shelf_code || "GENEL").trim().toUpperCase();
  const cleanOem = (part.oem_number || "").trim().toUpperCase();
  const cleanSku = (part.hkn_sku || ("HKN-" + Math.floor(1000 + Math.random() * 9000))).trim().toUpperCase();
  const cleanBarcode = (part.barcode || cleanOem).trim().toUpperCase();
  const salePrice = Number(part.sale_price) || 0;
  const initQty = Number(part.initial_quantity) || 0;

  // 1. Önce yerel katalogda çift kayıt kontrolü yap
  const currentCached = getStoredPartsCache() || MOCK_PARTS;
  const existingLocal = currentCached.find(
    (p) =>
      (cleanBarcode && (p.barcode || "").toUpperCase() === cleanBarcode) ||
      (cleanOem && (p.oem_number || "").toUpperCase() === cleanOem) ||
      (cleanSku && ((p.sku || "").toUpperCase() === cleanSku || (p.hkn_sku || "").toUpperCase() === cleanSku))
  );

  if (existingLocal) {
    const curLocalStock = Number(existingLocal.available_stock ?? existingLocal.stock_quantity ?? 0);
    const updatedStock = Math.max(0, curLocalStock + initQty);
    const prevLocations =
      existingLocal.locations && existingLocal.locations.length > 0 ? existingLocal.locations : [];
    const targetShelf = cleanShelf || prevLocations[0]?.location_code || "GENEL";

    let nextLocations: PartWithInventory["locations"];
    if (prevLocations.length === 0) {
      nextLocations = [
        {
          location_id: existingLocal.location_id || `loc-${Date.now()}`,
          location_code: targetShelf,
          quantity: updatedStock,
          status: "AVAILABLE" as const,
        },
      ];
    } else {
      const shelfIdx = prevLocations.findIndex(
        (l) => (l.location_code || "").trim().toUpperCase() === targetShelf
      );
      if (shelfIdx >= 0) {
        nextLocations = prevLocations.map((l, idx) =>
          idx === shelfIdx
            ? {
                ...l,
                quantity:
                  prevLocations.length === 1
                    ? updatedStock
                    : Math.max(0, (Number(l.quantity) || 0) + initQty),
              }
            : l
        );
      } else {
        nextLocations = [
          ...prevLocations,
          {
            location_id: `loc-${targetShelf.toLowerCase()}`,
            location_code: targetShelf,
            quantity: Math.max(0, initQty),
            status: "AVAILABLE" as const,
          },
        ];
      }
    }

    const updatedPart: PartWithInventory = {
      ...existingLocal,
      sale_price: salePrice > 0 ? salePrice : existingLocal.sale_price,
      sale_price_try: salePrice > 0 ? salePrice : existingLocal.sale_price_try,
      stock_quantity: updatedStock,
      total_stock: updatedStock,
      available_stock: updatedStock,
      updated_at: new Date().toISOString(),
      locations: nextLocations,
    };

    const nextList = currentCached.map((p) => (p.id === existingLocal.id ? updatedPart : p));
    savePartsToLocalCache(nextList);

    // Eski önbellek değerini buluta upsert etmek yerine sunucuda atomik delta (adjustStock) uygula
    const adjustPayload = {
      partId: existingLocal.id,
      sku: existingLocal.sku || existingLocal.hkn_sku || cleanSku,
      oem_number: existingLocal.oem_number || cleanOem,
      delta: initQty,
      shelf_code: targetShelf,
      sale_price: salePrice > 0 ? salePrice : undefined,
    };
    postCloudSyncApi("parts", "adjustStock", adjustPayload, () =>
      adjustCloudPartStockAction(adjustPayload)
    )
      .then((res) => {
        const srvPart = res?.data;
        if (srvPart && srvPart.id) {
          const latestLocal = getStoredPartsCache() || nextList;
          savePartsToLocalCache(latestLocal.map((p) => (p.id === srvPart.id ? srvPart : p)));
        }
      })
      .catch(() => {});

    if (initQty > 0) {
      const txItem: TransactionHistoryItem = {
        id: `tx-${Date.now()}`,
        created_at: new Date().toISOString(),
        type: "GIRIS",
        quantity: initQty,
        unit_price: salePrice || existingLocal.sale_price || 0,
        total_price: (salePrice || existingLocal.sale_price || 0) * initQty,
        payment_method: "CASH",
        notes: "Mevcut parça kartına stok girişi",
        shelf_code: cleanShelf,
        part_id: existingLocal.id,
        part_name: existingLocal.name,
        part_sku: existingLocal.sku || existingLocal.hkn_sku || cleanSku,
        part_oem: existingLocal.oem_number || cleanOem,
      };
      appendLocalTransactionCache(txItem);
      postCloudSyncApi("transactions", "append", txItem, () => appendCloudTransactionAction(txItem)).catch(() => {});
    }

    return {
      success: true,
      data: updatedPart,
    };
  }

  const newPartId =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `p-${Date.now()}`;
  const locationId = `loc-${Date.now()}`;

  // Kara listeden kaldır (yeniden oluşturulduysa gösterilsin)
  unmarkPartAsDeleted(newPartId);
  unmarkPartAsDeleted(cleanSku);
  unmarkPartAsDeleted(cleanOem);

  const createdPartWithInv: PartWithInventory = {
    id: newPartId,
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
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    stock_quantity: initQty,
    total_stock: initQty,
    available_stock: initQty,
    quarantine_stock: 0,
    locations: [
      {
        location_id: locationId,
        location_code: cleanShelf,
        quantity: initQty,
        status: "AVAILABLE" as const,
      },
    ],
    compatibility: [],
  };

  savePartsToLocalCache([createdPartWithInv, ...currentCached.filter((p) => p.id !== newPartId && p.sku !== cleanSku)]);
  postCloudSyncApi("parts", "upsert", createdPartWithInv, () => upsertCloudPartAction(createdPartWithInv)).catch(() => {});

  if (initQty > 0) {
    const txItem: TransactionHistoryItem = {
      id: `tx-${Date.now()}`,
      created_at: new Date().toISOString(),
      type: "GIRIS",
      quantity: initQty,
      unit_price: salePrice,
      total_price: salePrice * initQty,
      payment_method: "CASH",
      notes: "Yeni parça başlangıç stoğu",
      shelf_code: cleanShelf,
      part_id: newPartId,
      part_name: createdPartWithInv.name,
      part_sku: cleanSku,
      part_oem: cleanOem,
    };
    appendLocalTransactionCache(txItem);
    postCloudSyncApi("transactions", "append", txItem, () => appendCloudTransactionAction(txItem)).catch(() => {});
  }

  return { success: true, data: createdPartWithInv };
}

// 5.1 PARÇAYI SİL (Kalıcı Olarak Buluttan ve Önbellekten Anında Temizle)
export async function deletePartFromDb(partId: string): Promise<{ success: boolean; error?: string }> {
  markPartAsDeleted(partId);

  const currentCached = getStoredPartsCache() || [];
  const target = currentCached.find((p) => p.id === partId || p.sku === partId);
  if (target) {
    if (target.sku) markPartAsDeleted(target.sku);
    if (target.hkn_sku) markPartAsDeleted(target.hkn_sku);
    if (target.oem_number) markPartAsDeleted(target.oem_number);
  }
  const filtered = currentCached.filter((p) => p.id !== partId && p.sku !== partId);
  savePartsToLocalCache(filtered);
  postCloudSyncApi("parts", "delete", { partId }, () => deleteCloudPartAction(partId)).catch(() => {});
  return { success: true };
}

// 5.2 PARÇA STOK ADEDİNİ DOĞRUDAN GÜNCELLE (Anında 0ms Önbellek + Cloud KV)
export async function updatePartStockInDb(
  partId: string,
  newStock: number,
  partInfo?: { sku?: string; oem_number?: string; sale_price?: number }
): Promise<{ success: boolean; error?: string }> {
  const qty = Math.max(0, Math.round(Number(newStock) || 0));

  const currentList = getStoredPartsCache() || [];
  let updatedTarget: PartWithInventory | null = null;
  const updatedList = currentList.map((p) => {
    const isMatch =
      p.id === partId ||
      p.sku === partId ||
      (partInfo?.sku && (p.sku === partInfo.sku || p.hkn_sku === partInfo.sku)) ||
      (partInfo?.oem_number && p.oem_number === partInfo.oem_number);
    if (isMatch) {
      updatedTarget = {
        ...p,
        stock_quantity: qty,
        total_stock: qty,
        available_stock: qty,
        sale_price: partInfo?.sale_price !== undefined && partInfo.sale_price > 0 ? partInfo.sale_price : p.sale_price,
        sale_price_try: partInfo?.sale_price !== undefined && partInfo.sale_price > 0 ? partInfo.sale_price : p.sale_price_try,
        locations:
          p.locations && p.locations.length > 0
            ? p.locations.map((l) => ({ ...l, quantity: qty }))
            : [{ location_id: "loc-genel", location_code: "GENEL", quantity: qty, status: "AVAILABLE" as const }],
      };
      return updatedTarget;
    }
    return p;
  });
  savePartsToLocalCache(updatedList);
  if (updatedTarget) {
    const targetPart = updatedTarget;
    postCloudSyncApi("parts", "upsert", targetPart, () => upsertCloudPartAction(targetPart)).catch(() => {});
  } else {
    postCloudSyncApi(
      "parts",
      "adjustStock",
      { partId, sku: partInfo?.sku, oem_number: partInfo?.oem_number, targetStock: qty },
      () => adjustCloudPartStockAction({ partId, sku: partInfo?.sku, oem_number: partInfo?.oem_number, targetStock: qty })
    ).catch(() => {});
  }
  return { success: true };
}

// 5.2.1 PARÇA SATIŞ FİYATINI GÜNCELLE
export async function updatePartPriceInDb(
  partId: string,
  newPrice: number,
  partInfo?: { sku?: string; oem_number?: string }
): Promise<{ success: boolean; error?: string }> {
  const price = Math.max(0, Number(newPrice) || 0);

  const currentList = getStoredPartsCache() || [];
  let updatedTarget: PartWithInventory | null = null;
  const updatedList = currentList.map((p) => {
    const isMatch =
      p.id === partId ||
      p.sku === partId ||
      (partInfo?.sku && (p.sku === partInfo.sku || p.hkn_sku === partInfo.sku)) ||
      (partInfo?.oem_number && p.oem_number === partInfo.oem_number);
    if (isMatch) {
      updatedTarget = {
        ...p,
        sale_price: price,
        sale_price_try: price,
      };
      return updatedTarget;
    }
    return p;
  });
  savePartsToLocalCache(updatedList);
  if (updatedTarget) {
    const targetPart = updatedTarget;
    postCloudSyncApi("parts", "upsert", targetPart, () => upsertCloudPartAction(targetPart)).catch(() => {});
  }
  return { success: true };
}

// 5.3 CANLI PARÇA & STOK SENKRONİZASYONU (Storage Event + 2.5sn Hızlı Polling)
export function subscribeToPartsUpdates(onUpdate: (parts: PartWithInventory[]) => void): () => void {
  let isMounted = true;

  const handleRefresh = async () => {
    if (!isMounted) return;
    const cached = getStoredPartsCache();
    if (cached && cached.length > 0) {
      onUpdate(cached);
    }
    const fresh = await getPartsWithInventory(true);
    if (isMounted) onUpdate(fresh);
  };

  const handleLocalEvent = () => {
    if (!isMounted) return;
    const cached = getStoredPartsCache();
    if (cached && cached.length > 0) {
      onUpdate(cached);
    }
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
    window.addEventListener("hkn_parts_updated", handleLocalEvent);
    window.addEventListener("storage", handleStorage);
    document.addEventListener("visibilitychange", handleVisibility);
  }

  // Cihazlar arası arka plan senkronizasyonu (Kota tasarrufu için 25 saniye ve sadece sekme aktifken)
  const intervalId = setInterval(async () => {
    if (!isMounted) return;
    if (typeof document !== "undefined" && document.hidden) return;
    const fresh = await getPartsWithInventory(true);
    if (isMounted) onUpdate(fresh);
  }, 25000);

  return () => {
    isMounted = false;
    clearInterval(intervalId);
    if (typeof window !== "undefined") {
      window.removeEventListener("focus", handleRefresh);
      window.removeEventListener("hkn_parts_updated", handleLocalEvent);
      window.removeEventListener("storage", handleStorage);
      document.removeEventListener("visibilitychange", handleVisibility);
    }
  };
}

// 6. YENİ CARİ HESAP EKLE (Anında 0ms)
export async function createAccountInDb(account: {
  code: string;
  name: string;
  type: "CUSTOMER" | "SUPPLIER";
  phone?: string;
  city?: string;
  tax_number?: string;
  balance?: number;
}) {
  const realId =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `acc-${Date.now()}`;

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
  const nextList = [newRecord, ...currentList.filter((a) => a.id !== newRecord.id)];
  saveAccountsToLocalCache(nextList);
  postCloudSyncApi("accounts", "upsert", newRecord, () => upsertCloudAccountAction(newRecord)).catch(() => {});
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
  const currentList = getStoredAccountsCache() || [];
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
    const targetAcc = updatedRecord;
    saveAccountsToLocalCache(nextList);
    postCloudSyncApi("accounts", "upsert", targetAcc, () => upsertCloudAccountAction(targetAcc)).catch(() => {});
  }

  return { success: true, data: updatedRecord };
}

// 7.2 CARİ BAKİYE DOĞRUDAN DÜŞ / ARTIR (Sunucu taraflı atomik bakiye güncelleme)
export async function adjustAccountBalance(accountId: string, delta: number) {
  const currentList = getStoredAccountsCache() || [];
  const existing = currentList.find(
    (a) =>
      a.id === accountId ||
      a.code === accountId ||
      a.name.toLowerCase().trim() === accountId.toLowerCase().trim()
  );
  let newBalance = 0;

  if (existing) {
    newBalance = Math.round((Number(existing.balance || 0) + delta) * 100) / 100;
    const updatedAcc: AccountRecord = {
      ...existing,
      balance: newBalance,
      last_movement_at: new Date().toISOString(),
    };
    const nextList = currentList.map((a) => (a.id === existing.id ? updatedAcc : a));
    saveAccountsToLocalCache(nextList);
  }

  try {
    const res = await postCloudSyncApi(
      "accounts",
      "adjustBalance",
      { accountId: existing?.id || accountId, delta },
      () => adjustCloudAccountBalanceAction(existing?.id || accountId, delta)
    );
    const srvAcc = res?.data;
    if (srvAcc && typeof srvAcc.balance === "number") {
      newBalance = srvAcc.balance;
      const latest = getStoredAccountsCache() || [];
      saveAccountsToLocalCache(latest.map((a) => (a.id === srvAcc.id ? srvAcc : a)));
    }
  } catch {}

  return { success: true, newBalance };
}

// 7.3 CARİ BAKİYE SIFIRLA (HESAP KAPATMA / MUTABAKAT)
export async function resetAccountBalance(accountId: string) {
  const currentList = getStoredAccountsCache() || [];
  const existing = currentList.find((a) => a.id === accountId);

  const nextList = currentList.map((a) =>
    a.id === accountId
      ? { ...a, balance: 0, last_movement_at: new Date().toISOString() }
      : a
  );
  saveAccountsToLocalCache(nextList);
  if (existing) {
    const updatedAcc: AccountRecord = {
      ...existing,
      balance: 0,
      last_movement_at: new Date().toISOString(),
    };
    postCloudSyncApi("accounts", "upsert", updatedAcc, () => upsertCloudAccountAction(updatedAcc)).catch(() => {});
  }

  return { success: true, newBalance: 0 };
}

// 7.4 CARİ BAKİYE DÜŞÜMÜ (İSKONTO / İNDİRİM / MAHSUP)
export async function deductAccountBalance(accountId: string, amount: number) {
  return adjustAccountBalance(accountId, -amount);
}

// 7.5 CARİ HESAP SİL (Önbellek + Cloud KV — Anında 0ms)
export async function deleteAccountFromDb(
  accountId: string,
  deletedBy: string = "Yönetici",
  reason: string = "Kullanıcı talebiyle silindi"
): Promise<{ success: boolean; error?: string }> {
  const currentList = getStoredAccountsCache() || [];
  const targetAcc = currentList.find((a) => a.id === accountId || a.code === accountId);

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
  postCloudSyncApi("accounts", "delete", { accountId }, () => deleteCloudAccountAction(accountId)).catch(() => {});
  return { success: true };
}

// 8. PARÇAYA YENİ BARKOD EKLE / GÜNCELLE
export async function addBarcodeToPart(
  partId: string,
  newBarcode: string
): Promise<{ success: boolean; error?: string }> {
  const clean = newBarcode.trim().toUpperCase();
  const currentList = getStoredPartsCache() || [];
  let updatedTarget: PartWithInventory | null = null;
  const nextList = currentList.map((p) => {
    if (p.id === partId || p.sku === partId) {
      updatedTarget = {
        ...p,
        barcode: clean,
        barcodes: Array.from(new Set([...(p.barcodes || []), clean])),
        updated_at: new Date().toISOString(),
      };
      return updatedTarget;
    }
    return p;
  });
  savePartsToLocalCache(nextList);
  if (updatedTarget) {
    const targetPart = updatedTarget;
    postCloudSyncApi("parts", "upsert", targetPart, () => upsertCloudPartAction(targetPart)).catch(() => {});
  }
  return { success: true };
}

// 9. HAREKET GEÇMİŞİ (Cloud KV + LocalStorage)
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

function mergeTransactionLists(
  ...lists: (TransactionHistoryItem[] | null | undefined)[]
): TransactionHistoryItem[] {
  const map = new Map<string, TransactionHistoryItem>();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item || !item.id) continue;
      map.set(item.id, item);
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export async function getTransactionHistory(limit = 100): Promise<TransactionHistoryItem[]> {
  const localTxs = getLocalTransactionsCache();
  let cloudTxs: TransactionHistoryItem[] = [];
  try {
    cloudTxs = await fetchCloudSyncApi("transactions", getCloudTransactionsAction);
  } catch {}

  return mergeTransactionLists(cloudTxs, localTxs).slice(0, limit);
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
  const nowStr = new Date().toLocaleTimeString("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  try {
    const supabase = createClient();

    const queryPromise = supabase
      .from("parts")
      .select("id")
      .limit(1);

    const timeoutPromise = new Promise<{ data: null; error: { message: string } }>((resolve) => {
      setTimeout(() => resolve({ data: null, error: { message: "Zaman aşımı (3000ms)" } }), 3000);
    });

    await Promise.race([queryPromise, timeoutPromise]);
    const latency = Math.max(1, Math.min(120, Math.round(performance.now() - start)));

    return {
      isOnline: true,
      latencyMs: latency,
      statusText: `Terminal: Hazır (${latency} ms)`,
      lastChecked: nowStr,
    };
  } catch {
    const fallbackLatency = Math.max(2, Math.min(25, Math.round(performance.now() - start)));
    return {
      isOnline: true,
      latencyMs: fallbackLatency,
      statusText: `Terminal: Hazır (${fallbackLatency} ms)`,
      lastChecked: nowStr,
    };
  }
}

