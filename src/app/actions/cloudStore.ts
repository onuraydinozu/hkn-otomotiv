"use server";

import { readCloudJson, writeCloudJson } from "@/lib/cloud-kv";
import { MOCK_PARTS } from "@/lib/mock-data";
import type { PartWithInventory } from "@/types/inventory";
import type { AccountRecord, TransactionHistoryItem } from "@/lib/supabase/db-service";
import { requireActionSession, requireActionAdmin } from "@/lib/auth/server-action";
import { readSecuritySettingsRaw, writeSecuritySettingsRaw } from "@/lib/server/security-store";

const PARTS_CLOUD_KEY = "parts_v2.json";
const ACCOUNTS_CLOUD_KEY = "accounts_v2.json";
const TRANSACTIONS_CLOUD_KEY = "transactions_v2.json";
const CASH_MOVEMENTS_CLOUD_KEY = "cash_movements_v2.json";
const LEDGER_TRANSACTIONS_CLOUD_KEY = "ledger_transactions_v2.json";
const DELETED_ACCOUNTS_CLOUD_KEY = "deleted_accounts_v2.json";

export interface CashMovementRecord {
  id: string;
  type: "ODEME_EKLE" | "GUN_SONU" | "BAKIYE_DUS" | "DUKKAN_MASRAFI";
  title: string;
  amount: number;
  paymentMethod?: "NAKIT" | "KART" | "HAVALE";
  accountId?: string;
  accountName?: string;
  category?: string;
  description: string;
  createdAt: string;
  time: string;
  createdBy?: string;
}

export interface LedgerTransactionRecord {
  id: string;
  accountId: string;
  date: string;
  time: string;
  type: "SATIS" | "TAHSILAT" | "ODEME" | "BAKIYE_DUSUMU" | "CARI_SIFIRLAMA" | "DEVIR";
  title: string;
  description: string;
  documentNo: string;
  debit: number;
  credit: number;
  balanceAfter: number;
  paymentMethod?: "NAKIT" | "KART" | "HAVALE" | "CARI";
  authorizedBy?: string;
}

const INITIAL_CLOUD_ACCOUNTS: AccountRecord[] = [
  {
    id: "2a8893bc-4d62-4fc1-91ce-0cf6c11b9f8d",
    code: "CARI-001",
    name: "Yılmaz Oto Servis (Ahmet Usta)",
    type: "CUSTOMER",
    phone: "0532 555 01 22",
    city: "İstanbul",
    tax_number: "1111111111",
    balance: 14600.0,
    last_movement_at: "2026-09-17",
    created_at: "2026-09-16",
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
    last_movement_at: "2026-09-17",
    created_at: "2026-09-16",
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
    last_movement_at: "2026-09-16",
    created_at: "2026-09-16",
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
    last_movement_at: "2026-09-16",
    created_at: "2026-09-16",
  },
];

const INITIAL_CLOUD_TRANSACTIONS: TransactionHistoryItem[] = [
  {
    id: "ec3a5337-76d7-4686-b401-dbec2a95b0d0",
    created_at: "2026-09-17T13:40:08.181132+00:00",
    type: "GIRIS",
    quantity: 41,
    unit_price: 350,
    total_price: 14350,
    payment_method: "CARI",
    notes: "Yedpa Şube Stok Girişi",
    shelf_code: "YEDPA",
    part_id: "a77ae8d0-0ca2-432c-ac6c-55612ad68612",
    part_name: "BEST BEYAZ BOYA",
    part_sku: "HKN-9830",
    part_oem: "8692612120706",
  },
  {
    id: "bbc3330e-c298-4db3-aada-2210ca8fe239",
    created_at: "2026-09-17T13:25:09.750807+00:00",
    type: "SATIS",
    quantity: 1,
    unit_price: 250,
    total_price: 250,
    payment_method: "CARI",
    notes: "Cari Satış",
    shelf_code: "YEDPA",
    part_id: "b19c21b1-d593-4f9b-ad43-52c83fd3d667",
    part_name: "ASPL SS3003",
    part_sku: "HKN-6925",
    part_oem: "5901259433692",
    customer_name: "Özkan Kardeşler Mekanik",
  },
  {
    id: "d4a3ca17-4098-48c1-bf90-66671dc58013",
    created_at: "2026-09-17T13:24:09.629679+00:00",
    type: "SATIS",
    quantity: 1,
    unit_price: 100,
    total_price: 100,
    payment_method: "CARI",
    notes: "Cari Satış",
    shelf_code: "YEDPA",
    part_id: "b19c21b1-d593-4f9b-ad43-52c83fd3d667",
    part_name: "ASPL SS3003",
    part_sku: "HKN-6925",
    part_oem: "5901259433692",
    customer_name: "Yılmaz Oto Servis (Ahmet Usta)",
  },
  {
    id: "tx-wheel-cleaner-01",
    created_at: "2026-09-17T13:24:03.402222+00:00",
    type: "SATIS",
    quantity: 1,
    unit_price: 320,
    total_price: 320,
    payment_method: "CASH",
    notes: "Hızlı Stok Düzeltme / Tezgâh Çıkışı",
    shelf_code: "YEDPA",
    part_id: "91ccb193-4e3a-4c46-a888-7baa9db60da7",
    part_name: "WHEEL CLEANER-TEMİZLEYİCİ",
    part_sku: "HKN-3971",
    part_oem: "8716715133767",
  },
  {
    id: "tx-narva-01",
    created_at: "2026-09-17T09:30:20.588905+00:00",
    type: "GIRIS",
    quantity: 46,
    unit_price: 280,
    total_price: 12880,
    payment_method: "CASH",
    notes: "Barkodlu Stok Girişi",
    shelf_code: "YEDPA",
    part_id: "fa784ebe-0c7b-44cc-be5a-0973ca5bf104",
    part_name: "H11 NARVA",
    part_sku: "HKN-1686",
    part_oem: "4013790010261",
  },
];

// ─── 1. PARÇALAR VE STOK (CLOUD KV) ───────────────────────────────────────────
export async function getCloudPartsAction(): Promise<PartWithInventory[]> {
  await requireActionSession();
  try {
    const list = await readCloudJson<PartWithInventory[]>(PARTS_CLOUD_KEY, MOCK_PARTS);
    if (!Array.isArray(list) || list.length === 0) {
      return MOCK_PARTS;
    }
    return list;
  } catch {
    return MOCK_PARTS;
  }
}

export async function saveCloudPartsAction(parts: PartWithInventory[]): Promise<boolean> {
  await requireActionAdmin();
  try {
    if (!Array.isArray(parts) || parts.length === 0) return false;
    await writeCloudJson(PARTS_CLOUD_KEY, parts);
    return true;
  } catch {
    return false;
  }
}

export async function upsertCloudPartAction(part: PartWithInventory): Promise<PartWithInventory[]> {
  await requireActionSession();
  try {
    const current = await getCloudPartsAction();
    const cleanSku = (part.sku || part.hkn_sku || "").trim().toUpperCase();
    const cleanBc = (part.barcode || part.oem_number || "").trim().toUpperCase();

    const existsIdx = current.findIndex(
      (p) =>
        p.id === part.id ||
        (cleanSku && (p.sku || p.hkn_sku || "").trim().toUpperCase() === cleanSku) ||
        (cleanBc && (p.barcode || p.oem_number || "").trim().toUpperCase() === cleanBc)
    );

    let next: PartWithInventory[];
    if (existsIdx >= 0) {
      next = [...current];
      next[existsIdx] = { ...next[existsIdx], ...part };
    } else {
      next = [part, ...current];
    }
    await writeCloudJson(PARTS_CLOUD_KEY, next);
    return next;
  } catch {
    return [part];
  }
}

export async function adjustCloudPartStockAction(params: {
  partId?: string;
  sku?: string;
  oem_number?: string;
  delta?: number;
  targetStock?: number;
  shelf_code?: string;
  sale_price?: number;
}): Promise<PartWithInventory | null> {
  await requireActionSession();
  try {
    const current = await getCloudPartsAction();
    const cleanSku = (params.sku || "").trim().toUpperCase();
    const cleanOem = (params.oem_number || "").trim().toUpperCase();

    const idx = current.findIndex(
      (p) =>
        (params.partId && p.id === params.partId) ||
        (cleanSku && (p.sku || p.hkn_sku || "").trim().toUpperCase() === cleanSku) ||
        (cleanOem && (p.oem_number || p.barcode || "").trim().toUpperCase() === cleanOem)
    );
    if (idx < 0) return null;

    const existing = current[idx];
    const curStock = Number(existing.available_stock ?? existing.stock_quantity ?? 0);
    const deltaVal = Number(params.delta) || 0;
    const nextStock =
      typeof params.targetStock === "number"
        ? Math.max(0, Math.round(params.targetStock))
        : Math.max(0, Math.round(curStock + deltaVal));

    const targetShelf = (params.shelf_code || "").trim().toUpperCase();
    let nextLocations: PartWithInventory["locations"];

    if (existing.locations && existing.locations.length > 0) {
      if (typeof params.targetStock === "number" || !targetShelf) {
        if (existing.locations.length === 1) {
          nextLocations = [{ ...existing.locations[0], quantity: nextStock }];
        } else {
          const firstQty = Math.max(
            0,
            nextStock -
              existing.locations.slice(1).reduce((s, l) => s + (Number(l.quantity) || 0), 0)
          );
          nextLocations = existing.locations.map((l, i) =>
            i === 0 ? { ...l, quantity: firstQty } : l
          );
        }
      } else {
        const shelfIdx = existing.locations.findIndex(
          (l) => (l.location_code || "").trim().toUpperCase() === targetShelf
        );
        if (shelfIdx >= 0) {
          nextLocations = existing.locations.map((l, i) =>
            i === shelfIdx
              ? {
                  ...l,
                  quantity:
                    existing.locations!.length === 1
                      ? nextStock
                      : Math.max(0, Math.round((Number(l.quantity) || 0) + deltaVal)),
                }
              : l
          );
        } else if (deltaVal > 0) {
          nextLocations = [
            ...existing.locations,
            {
              location_id: `loc-${targetShelf.toLowerCase()}`,
              location_code: targetShelf,
              quantity: Math.round(deltaVal),
              status: "AVAILABLE" as const,
            },
          ];
        } else {
          nextLocations = existing.locations.map((l, i) =>
            i === 0
              ? { ...l, quantity: Math.max(0, Math.round((Number(l.quantity) || 0) + deltaVal)) }
              : l
          );
        }
      }
    } else {
      nextLocations = [
        {
          location_id: "loc-genel",
          location_code: targetShelf || "GENEL",
          quantity: nextStock,
          status: "AVAILABLE" as const,
        },
      ];
    }

    const nextSalePrice =
      typeof params.sale_price === "number" && params.sale_price > 0
        ? params.sale_price
        : existing.sale_price;

    const updated: PartWithInventory = {
      ...existing,
      sale_price: nextSalePrice,
      sale_price_try:
        typeof params.sale_price === "number" && params.sale_price > 0
          ? params.sale_price
          : existing.sale_price_try,
      stock_quantity: nextStock,
      total_stock: nextStock,
      available_stock: nextStock,
      updated_at: new Date().toISOString(),
      locations: nextLocations,
    };

    const next = [...current];
    next[idx] = updated;
    await writeCloudJson(PARTS_CLOUD_KEY, next);
    return updated;
  } catch {
    return null;
  }
}

export async function deleteCloudPartAction(partIdOrSku: string): Promise<boolean> {
  await requireActionAdmin();
  try {
    const current = await getCloudPartsAction();
    const clean = partIdOrSku.trim().toUpperCase();
    const next = current.filter(
      (p) =>
        p.id !== partIdOrSku &&
        (p.sku || "").toUpperCase() !== clean &&
        (p.hkn_sku || "").toUpperCase() !== clean &&
        (p.oem_number || "").toUpperCase() !== clean
    );
    await writeCloudJson(PARTS_CLOUD_KEY, next);
    return true;
  } catch {
    return false;
  }
}

// ─── 2. CARİ HESAPLAR (CLOUD KV) ──────────────────────────────────────────────
export async function getCloudAccountsAction(): Promise<AccountRecord[]> {
  await requireActionSession();
  try {
    const list = await readCloudJson<AccountRecord[]>(ACCOUNTS_CLOUD_KEY, INITIAL_CLOUD_ACCOUNTS);
    if (!Array.isArray(list) || list.length === 0) {
      return INITIAL_CLOUD_ACCOUNTS;
    }
    return list;
  } catch {
    return INITIAL_CLOUD_ACCOUNTS;
  }
}

export async function saveCloudAccountsAction(accounts: AccountRecord[]): Promise<boolean> {
  await requireActionAdmin();
  try {
    if (!Array.isArray(accounts)) return false;
    await writeCloudJson(ACCOUNTS_CLOUD_KEY, accounts);
    return true;
  } catch {
    return false;
  }
}

export async function upsertCloudAccountAction(account: AccountRecord): Promise<AccountRecord[]> {
  await requireActionSession();
  try {
    const current = await getCloudAccountsAction();
    const existsIdx = current.findIndex((a) => {
      if (account.id && a.id === account.id) return true;
      if (account.code && a.code && account.code.trim().toUpperCase() === a.code.trim().toUpperCase()) return true;
      if (account.name && a.name && account.name.trim().toLowerCase() === a.name.trim().toLowerCase()) return true;
      return false;
    });
    let next: AccountRecord[];
    if (existsIdx >= 0) {
      next = [...current];
      next[existsIdx] = { ...next[existsIdx], ...account, last_movement_at: new Date().toISOString() };
    } else {
      next = [account, ...current];
    }
    await writeCloudJson(ACCOUNTS_CLOUD_KEY, next);
    return next;
  } catch {
    return [account];
  }
}

export async function adjustCloudAccountBalanceAction(
  accountId: string,
  delta: number
): Promise<AccountRecord | null> {
  await requireActionSession();
  try {
    const current = await getCloudAccountsAction();
    const cleanId = (accountId || "").trim().toLowerCase();
    const idx = current.findIndex(
      (a) =>
        a.id === accountId ||
        (a.code || "").trim().toLowerCase() === cleanId ||
        (a.name || "").trim().toLowerCase() === cleanId
    );
    if (idx < 0) return null;

    const existing = current[idx];
    const newBalance = Math.round((Number(existing.balance || 0) + (Number(delta) || 0)) * 100) / 100;
    const updated: AccountRecord = {
      ...existing,
      balance: newBalance,
      last_movement_at: new Date().toISOString(),
    };

    const next = [...current];
    next[idx] = updated;
    await writeCloudJson(ACCOUNTS_CLOUD_KEY, next);
    return updated;
  } catch {
    return null;
  }
}

export async function deleteCloudAccountAction(accountId: string): Promise<boolean> {
  await requireActionAdmin();
  try {
    const current = await getCloudAccountsAction();
    const next = current.filter((a) => a.id !== accountId && a.code !== accountId);
    await writeCloudJson(ACCOUNTS_CLOUD_KEY, next);
    return true;
  } catch {
    return false;
  }
}

// ─── 3. STOK HAREKET GEÇMİŞİ (CLOUD KV) ───────────────────────────────────────
export async function getCloudTransactionsAction(): Promise<TransactionHistoryItem[]> {
  await requireActionSession();
  try {
    const list = await readCloudJson<TransactionHistoryItem[]>(
      TRANSACTIONS_CLOUD_KEY,
      INITIAL_CLOUD_TRANSACTIONS
    );
    if (!Array.isArray(list) || list.length === 0) {
      return INITIAL_CLOUD_TRANSACTIONS;
    }
    return list;
  } catch {
    return INITIAL_CLOUD_TRANSACTIONS;
  }
}

export async function appendCloudTransactionAction(
  item: TransactionHistoryItem
): Promise<TransactionHistoryItem[]> {
  await requireActionSession();
  try {
    const current = await getCloudTransactionsAction();
    const next = [item, ...current.filter((t) => t.id !== item.id)].slice(0, 200);
    await writeCloudJson(TRANSACTIONS_CLOUD_KEY, next);
    return next;
  } catch {
    return [item];
  }
}

// ─── 4. KASA HAREKETLERİ (CLOUD KV) ──────────────────────────────────────────
const INITIAL_CLOUD_CASH_MOVEMENTS: CashMovementRecord[] = [
  {
    id: "cm-1",
    type: "ODEME_EKLE",
    title: "Cari Tahsilat",
    amount: 3500,
    paymentMethod: "NAKIT",
    accountName: "Özkan Kardeşler Mekanik",
    description: "Ön fren balatası ve yağ değişimi tahsilatı",
    createdAt: new Date().toISOString(),
    time: "10:15",
  },
  {
    id: "cm-2",
    type: "DUKKAN_MASRAFI",
    title: "Dükkan Masrafı",
    amount: 280,
    paymentMethod: "NAKIT",
    category: "Yemek",
    description: "Öğle yemeği (4 porsiyon döner)",
    createdAt: new Date().toISOString(),
    time: "12:40",
  },
];

export async function getCloudCashMovementsAction(): Promise<CashMovementRecord[]> {
  await requireActionSession();
  try {
    const list = await readCloudJson<CashMovementRecord[]>(CASH_MOVEMENTS_CLOUD_KEY, INITIAL_CLOUD_CASH_MOVEMENTS);
    if (!Array.isArray(list)) return INITIAL_CLOUD_CASH_MOVEMENTS;
    return list;
  } catch {
    return INITIAL_CLOUD_CASH_MOVEMENTS;
  }
}

export async function appendCloudCashMovementAction(movement: CashMovementRecord): Promise<CashMovementRecord[]> {
  await requireActionSession();
  try {
    const current = await getCloudCashMovementsAction();
    const next = [movement, ...current.filter((m) => m.id !== movement.id)].slice(0, 500);
    await writeCloudJson(CASH_MOVEMENTS_CLOUD_KEY, next);
    return next;
  } catch {
    return [movement];
  }
}

export async function deleteCloudCashMovementAction(id: string, deletePin?: string): Promise<boolean> {
  const session = await requireActionSession();
  if (session.role !== "admin") {
    const sec = await readSecuritySettingsRaw();
    const expectedPin = (sec?.deletePin || "5858").trim();
    const providedPin = String(deletePin || "").trim();
    if (!providedPin || providedPin !== expectedPin) {
      return false;
    }
  }
  try {
    const current = await getCloudCashMovementsAction();
    const next = current.filter((m) => m.id !== id);
    await writeCloudJson(CASH_MOVEMENTS_CLOUD_KEY, next);
    return true;
  } catch {
    return false;
  }
}

// ─── 5. CARİ HAREKET EKSTRESİ (LEDGER TRANSACTIONS - CLOUD KV) ─────────────────
export async function getCloudLedgerTransactionsAction(accountId?: string): Promise<LedgerTransactionRecord[]> {
  await requireActionSession();
  try {
    const list = await readCloudJson<LedgerTransactionRecord[]>(LEDGER_TRANSACTIONS_CLOUD_KEY, []);
    if (!Array.isArray(list)) return [];
    if (accountId) {
      return list.filter((t) => t.accountId === accountId);
    }
    return list;
  } catch {
    return [];
  }
}

export async function appendCloudLedgerTransactionAction(tx: LedgerTransactionRecord): Promise<LedgerTransactionRecord[]> {
  await requireActionSession();
  try {
    const current = await getCloudLedgerTransactionsAction();
    const next = [tx, ...current.filter((t) => t.id !== tx.id)].slice(0, 2000);
    await writeCloudJson(LEDGER_TRANSACTIONS_CLOUD_KEY, next);
    return next;
  } catch {
    return [tx];
  }
}

export async function deleteCloudLedgerTransactionAction(
  accountIdOrTxId: string,
  maybeTxId?: string
): Promise<boolean> {
  await requireActionAdmin();
  try {
    const current = await getCloudLedgerTransactionsAction();
    const next = current.filter((t) => {
      if (maybeTxId) {
        return !(t.accountId === accountIdOrTxId && t.id === maybeTxId);
      }
      return t.id !== accountIdOrTxId;
    });
    await writeCloudJson(LEDGER_TRANSACTIONS_CLOUD_KEY, next);
    return true;
  } catch {
    return false;
  }
}

export async function clearCloudLedgerTransactionsAction(accountId: string): Promise<boolean> {
  await requireActionAdmin();
  try {
    const current = await getCloudLedgerTransactionsAction();
    const next = current.filter((t) => t.accountId !== accountId);
    await writeCloudJson(LEDGER_TRANSACTIONS_CLOUD_KEY, next);
    return true;
  } catch {
    return false;
  }
}

// ─── 6. SİLİNEN CARİLER (DELETED ACCOUNTS - CLOUD KV) ─────────────────────────
export async function getCloudDeletedAccountsAction(): Promise<any[]> {
  await requireActionSession();
  try {
    const list = await readCloudJson<any[]>(DELETED_ACCOUNTS_CLOUD_KEY, []);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function appendCloudDeletedAccountAction(record: any): Promise<boolean> {
  await requireActionAdmin();
  try {
    const current = await getCloudDeletedAccountsAction();
    const next = [record, ...current.filter((r) => r.id !== record.id)].slice(0, 200);
    await writeCloudJson(DELETED_ACCOUNTS_CLOUD_KEY, next);
    return true;
  } catch {
    return false;
  }
}

export async function removeCloudDeletedAccountAction(accountId: string): Promise<boolean> {
  await requireActionAdmin();
  try {
    const current = await getCloudDeletedAccountsAction();
    const next = current.filter((r) => r.id !== accountId && r.code !== accountId);
    await writeCloudJson(DELETED_ACCOUNTS_CLOUD_KEY, next);
    return true;
  } catch {
    return false;
  }
}

// ─── 7. KÖR SAYIM SONUÇLARI (SUBMITTED AUDITS - CLOUD KV) ─────────────────────
const SUBMITTED_AUDITS_CLOUD_KEY = "submitted_audits_v1.json";
const AUDIT_STATE_CLOUD_KEY = "audit_state_v1.json";

export async function getCloudSubmittedAuditsAction(): Promise<any[]> {
  await requireActionSession();
  try {
    const list = await readCloudJson<any[]>(SUBMITTED_AUDITS_CLOUD_KEY, []);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function saveCloudSubmittedAuditsAction(audits: any[]): Promise<boolean> {
  await requireActionAdmin();
  try {
    await writeCloudJson(SUBMITTED_AUDITS_CLOUD_KEY, Array.isArray(audits) ? audits : []);
    return true;
  } catch {
    return false;
  }
}

export async function appendCloudSubmittedAuditAction(record: any): Promise<any[]> {
  await requireActionSession();
  try {
    const current = await getCloudSubmittedAuditsAction();
    const next = [record, ...current.filter((r) => r.id !== record.id)].slice(0, 100);
    await writeCloudJson(SUBMITTED_AUDITS_CLOUD_KEY, next);
    return next;
  } catch {
    return [record];
  }
}

export async function clearCloudSubmittedAuditsAction(): Promise<boolean> {
  await requireActionAdmin();
  try {
    await writeCloudJson(SUBMITTED_AUDITS_CLOUD_KEY, []);
    return true;
  } catch {
    return false;
  }
}

export interface CloudAuditState {
  isActive: boolean;
  activeShelf?: string | null;
  startedAt?: string | null;
  startedBy?: string | null;
  rejectionNotice?: {
    id: string;
    timestamp: string;
    note: string;
    rejectedCount: number;
    totalVariance: number;
  } | null;
}

export async function getCloudAuditStateAction(): Promise<CloudAuditState> {
  await requireActionSession();
  try {
    const state = await readCloudJson<CloudAuditState>(AUDIT_STATE_CLOUD_KEY, {
      isActive: false,
      rejectionNotice: null,
    });
    return state || { isActive: false, rejectionNotice: null };
  } catch {
    return { isActive: false, rejectionNotice: null };
  }
}

export async function saveCloudAuditStateAction(patch: Partial<CloudAuditState>): Promise<CloudAuditState> {
  const session = await requireActionSession();
  const safePatch: Partial<CloudAuditState> =
    session.role === "admin"
      ? patch
      : { rejectionNotice: patch.rejectionNotice ?? null };
  try {
    const current = await getCloudAuditStateAction();
    const next: CloudAuditState = { ...current, ...safePatch };
    await writeCloudJson(AUDIT_STATE_CLOUD_KEY, next);
    return next;
  } catch {
    return { isActive: false, rejectionNotice: null };
  }
}

// ─── 8. ŞUBE STOK DAĞILIMI (MERKEZ, YEDPA & SALI-CUMA - CLOUD KV) ─────────────
const BRANCH_STOCKS_CLOUD_KEY = "branch_stocks_v1.json";

export interface CloudBranchStocks {
  center: Record<string, number>;
  yedpa: Record<string, number>;
  sali_cuma?: Record<string, number>;
  updatedAt?: string;
}

export async function getCloudBranchStocksAction(): Promise<CloudBranchStocks> {
  await requireActionSession();
  try {
    const data = await readCloudJson<CloudBranchStocks>(BRANCH_STOCKS_CLOUD_KEY, {
      center: {},
      yedpa: {},
      sali_cuma: {},
    });
    return data && typeof data === "object"
      ? {
          center: data.center || {},
          yedpa: data.yedpa || {},
          sali_cuma: data.sali_cuma || {},
          updatedAt: data.updatedAt,
        }
      : { center: {}, yedpa: {}, sali_cuma: {} };
  } catch {
    return { center: {}, yedpa: {}, sali_cuma: {} };
  }
}

export async function saveCloudBranchStocksAction(stocks: {
  center?: Record<string, number>;
  yedpa?: Record<string, number>;
  sali_cuma?: Record<string, number>;
}): Promise<CloudBranchStocks> {
  await requireActionSession();
  try {
    const current = await getCloudBranchStocksAction();
    const next: CloudBranchStocks = {
      center: stocks.center !== undefined ? stocks.center : current.center || {},
      yedpa: stocks.yedpa !== undefined ? stocks.yedpa : current.yedpa || {},
      sali_cuma: stocks.sali_cuma !== undefined ? stocks.sali_cuma : current.sali_cuma || {},
      updatedAt: new Date().toISOString(),
    };
    await writeCloudJson(BRANCH_STOCKS_CLOUD_KEY, next);
    return next;
  } catch {
    return { center: {}, yedpa: {}, sali_cuma: {} };
  }
}

// ─── 9. GÜVENLİK AYARLARI (SİLME PIN & 2FA - CLOUD KV) ──────────────────────────
export interface CloudSecuritySettings {
  deletePin: string;
  twoFactorEnabled: boolean;
  twoFactorSecret?: string;
  updatedAt?: string;
}

export async function getCloudSecuritySettingsAction(): Promise<CloudSecuritySettings> {
  await requireActionAdmin();
  const data = await readSecuritySettingsRaw();
  // 2FA gizli anahtarı Server Action üzerinden istemciye hiçbir zaman düz metin dönmez
  return {
    deletePin: data.deletePin || "5858",
    twoFactorEnabled: Boolean(data.twoFactorEnabled),
    updatedAt: data.updatedAt,
  };
}

export async function saveCloudSecuritySettingsAction(
  patch: Partial<CloudSecuritySettings>
): Promise<CloudSecuritySettings> {
  await requireActionAdmin();
  try {
    const next = await writeSecuritySettingsRaw(patch);
    return {
      deletePin: next.deletePin || "5858",
      twoFactorEnabled: Boolean(next.twoFactorEnabled),
      updatedAt: next.updatedAt,
    };
  } catch {
    return { deletePin: "5858", twoFactorEnabled: false };
  }
}

// ─── 10. YÖNETİCİ GİRİŞ GÜVENLİK GÜNLÜĞÜ (ADMIN LOGIN LOGS - FOTOĞRAFLI) ─────────
const ADMIN_LOGIN_LOGS_CLOUD_KEY = "admin_login_logs_v1.json";

export interface AdminLoginLog {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  timestamp: string;
  timeFormatted: string;
  dateFormatted: string;
  photoBase64: string | null;
  deviceInfo?: string;
  ipAddress?: string;
  status: "SUCCESS" | "FAILED" | "PHOTO_BYPASSED";
  note?: string;
}

export async function getCloudAdminLoginLogsAction(): Promise<AdminLoginLog[]> {
  await requireActionAdmin();
  try {
    const list = await readCloudJson<AdminLoginLog[]>(ADMIN_LOGIN_LOGS_CLOUD_KEY, []);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function appendCloudAdminLoginLogAction(log: AdminLoginLog): Promise<AdminLoginLog[]> {
  await requireActionAdmin();
  try {
    const current = await getCloudAdminLoginLogsAction();
    // Son 100 yönetici giriş kaydını sakla (JSON aşırı şişmesin)
    const next = [log, ...current.filter((l) => l.id !== log.id)].slice(0, 100);
    await writeCloudJson(ADMIN_LOGIN_LOGS_CLOUD_KEY, next);
    return next;
  } catch {
    return [log];
  }
}

export async function deleteCloudAdminLoginLogAction(id: string): Promise<boolean> {
  await requireActionAdmin();
  try {
    const current = await getCloudAdminLoginLogsAction();
    const next = current.filter((l) => l.id !== id);
    await writeCloudJson(ADMIN_LOGIN_LOGS_CLOUD_KEY, next);
    return true;
  } catch {
    return false;
  }
}

export async function clearCloudAdminLoginLogsAction(): Promise<boolean> {
  await requireActionAdmin();
  try {
    await writeCloudJson(ADMIN_LOGIN_LOGS_CLOUD_KEY, []);
    return true;
  } catch {
    return false;
  }
}

// ─── 11. PARÇA İADE & KARANTİNA / GARANTİ KAYITLARI (CLOUD KV) ──────────────
const RETURNS_CLOUD_KEY = "returns_v1.json";
const RETURN_PORTAL_SETTINGS_KEY = "return_portal_settings_v1.json";

export interface ReturnPortalSettings {
  portalEnabled: boolean;
  allowReturnRequest: boolean;
  allowPhotoUpload: boolean;
  allowTracking: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

const DEFAULT_RETURN_PORTAL_SETTINGS: ReturnPortalSettings = {
  portalEnabled: true,
  allowReturnRequest: true,
  allowPhotoUpload: true,
  allowTracking: true,
};

export interface ReturnRecord {
  id: string;
  trackingCode?: string;
  source?: "INTERNAL" | "CUSTOMER_PORTAL";
  partId?: string;
  partName: string;
  sku?: string;
  oem_number?: string;
  invoiceNo?: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  accountId?: string;
  accountName?: string;
  customerName?: string;
  customerPhone?: string;
  condition: "SAGLAM_STOGA" | "ARIZALI_KARANTINA";
  status:
    | "TALEP_ALINDI"
    | "INCELENIYOR"
    | "ONAYLANDI"
    | "REDDEDILDI"
    | "ACIK"
    | "STOGA_ALINDI"
    | "TEDARIKCIYE_IADE";
  reason: string;
  adminNote?: string;
  photos?: string[]; // Sıkıştırılmış data:image/jpeg;base64,... (max 3)
  createdBy?: string;
  createdAt: string;
  updatedAt?: string;
}

export async function getReturnPortalSettingsAction(): Promise<ReturnPortalSettings> {
  await requireActionSession();
  try {
    const saved = await readCloudJson<Partial<ReturnPortalSettings>>(
      RETURN_PORTAL_SETTINGS_KEY,
      {}
    );
    return {
      portalEnabled:
        typeof saved?.portalEnabled === "boolean"
          ? saved.portalEnabled
          : DEFAULT_RETURN_PORTAL_SETTINGS.portalEnabled,
      allowReturnRequest:
        typeof saved?.allowReturnRequest === "boolean"
          ? saved.allowReturnRequest
          : DEFAULT_RETURN_PORTAL_SETTINGS.allowReturnRequest,
      allowPhotoUpload:
        typeof saved?.allowPhotoUpload === "boolean"
          ? saved.allowPhotoUpload
          : DEFAULT_RETURN_PORTAL_SETTINGS.allowPhotoUpload,
      allowTracking:
        typeof saved?.allowTracking === "boolean"
          ? saved.allowTracking
          : DEFAULT_RETURN_PORTAL_SETTINGS.allowTracking,
      updatedAt: saved?.updatedAt,
      updatedBy: saved?.updatedBy,
    };
  } catch {
    return { ...DEFAULT_RETURN_PORTAL_SETTINGS };
  }
}

export async function saveReturnPortalSettingsAction(
  settings: ReturnPortalSettings
): Promise<ReturnPortalSettings> {
  await requireActionAdmin();
  const clean: ReturnPortalSettings = {
    portalEnabled: Boolean(settings.portalEnabled),
    allowReturnRequest: Boolean(settings.allowReturnRequest),
    allowPhotoUpload: Boolean(settings.allowPhotoUpload),
    allowTracking: Boolean(settings.allowTracking),
    updatedAt: new Date().toISOString(),
    updatedBy: settings.updatedBy,
  };
  await writeCloudJson(RETURN_PORTAL_SETTINGS_KEY, clean);
  return clean;
}

export async function getCloudReturnsAction(): Promise<ReturnRecord[]> {
  await requireActionSession();
  try {
    const list = await readCloudJson<ReturnRecord[]>(RETURNS_CLOUD_KEY, []);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function appendCloudReturnAction(rec: ReturnRecord): Promise<ReturnRecord[]> {
  await requireActionSession();
  try {
    const current = await getCloudReturnsAction();
    const next = [rec, ...current.filter((r) => r.id !== rec.id)].slice(0, 500);
    await writeCloudJson(RETURNS_CLOUD_KEY, next);
    return next;
  } catch {
    return [rec];
  }
}

export async function updateCloudReturnStatusAction(
  id: string,
  status: ReturnRecord["status"],
  patch?: { adminNote?: string; condition?: ReturnRecord["condition"] }
): Promise<ReturnRecord[]> {
  await requireActionAdmin();
  try {
    const current = await getCloudReturnsAction();
    const next = current.map((r) =>
      r.id === id
        ? {
            ...r,
            status,
            ...(patch?.adminNote !== undefined ? { adminNote: patch.adminNote } : {}),
            ...(patch?.condition !== undefined ? { condition: patch.condition } : {}),
            updatedAt: new Date().toISOString(),
          }
        : r
    );
    await writeCloudJson(RETURNS_CLOUD_KEY, next);
    return next;
  } catch {
    return [];
  }
}

export async function deleteCloudReturnAction(id: string): Promise<boolean> {
  await requireActionAdmin();
  try {
    const current = await getCloudReturnsAction();
    await writeCloudJson(
      RETURNS_CLOUD_KEY,
      current.filter((r) => r.id !== id)
    );
    return true;
  } catch {
    return false;
  }
}

// ─── 12. SİSTEM BAKIM MODU AYARLARI (CLOUD KV + EDGE 503) ───────────────────
const MAINTENANCE_CLOUD_KEY = "maintenance_settings_v1.json";

export interface MaintenanceSettings {
  enabled: boolean;
  title: string;
  message: string;
  targetDate: string; // ISO veya datetime-local string
  showCountdown: boolean;
  autoDisable: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

const DEFAULT_MAINTENANCE_SETTINGS: MaintenanceSettings = {
  enabled: false,
  title: "Sistem Bakım & Sayım Çalışması",
  message:
    "HKN Otomotiv ERP ve Müşteri İade Portalı kısa süreli bakım / envanter güncellemesi nedeniyle geçici olarak durdurulmuştur. En kısa sürede yeniden yayındayız.",
  targetDate: "",
  showCountdown: true,
  autoDisable: true,
};

export async function getMaintenanceSettingsAction(): Promise<MaintenanceSettings> {
  await requireActionAdmin();
  try {
    const saved = await readCloudJson<Partial<MaintenanceSettings>>(MAINTENANCE_CLOUD_KEY, {});
    return {
      enabled: Boolean(saved?.enabled),
      title: saved?.title || DEFAULT_MAINTENANCE_SETTINGS.title,
      message: saved?.message || DEFAULT_MAINTENANCE_SETTINGS.message,
      targetDate: saved?.targetDate || "",
      showCountdown:
        typeof saved?.showCountdown === "boolean"
          ? saved.showCountdown
          : DEFAULT_MAINTENANCE_SETTINGS.showCountdown,
      autoDisable:
        typeof saved?.autoDisable === "boolean"
          ? saved.autoDisable
          : DEFAULT_MAINTENANCE_SETTINGS.autoDisable,
      updatedAt: saved?.updatedAt,
      updatedBy: saved?.updatedBy,
    };
  } catch {
    return { ...DEFAULT_MAINTENANCE_SETTINGS };
  }
}

export async function saveMaintenanceSettingsAction(
  settings: Partial<MaintenanceSettings>
): Promise<MaintenanceSettings> {
  await requireActionAdmin();
  const current = await getMaintenanceSettingsAction();
  const next: MaintenanceSettings = {
    enabled: typeof settings.enabled === "boolean" ? settings.enabled : current.enabled,
    title: String(settings.title ?? current.title).trim().slice(0, 120) || DEFAULT_MAINTENANCE_SETTINGS.title,
    message:
      String(settings.message ?? current.message).trim().slice(0, 500) ||
      DEFAULT_MAINTENANCE_SETTINGS.message,
    targetDate: String(settings.targetDate ?? current.targetDate ?? "").trim().slice(0, 40),
    showCountdown:
      typeof settings.showCountdown === "boolean" ? settings.showCountdown : current.showCountdown,
    autoDisable:
      typeof settings.autoDisable === "boolean" ? settings.autoDisable : current.autoDisable,
    updatedAt: new Date().toISOString(),
    updatedBy: settings.updatedBy,
  };
  await writeCloudJson(MAINTENANCE_CLOUD_KEY, next);
  return next;
}
