"use server";

import { readCloudJson, writeCloudJson } from "@/lib/cloud-kv";
import { MOCK_PARTS } from "@/lib/mock-data";
import type { PartWithInventory } from "@/types/inventory";
import type { AccountRecord, TransactionHistoryItem } from "@/lib/supabase/db-service";

const PARTS_CLOUD_KEY = "parts_v2.json";
const ACCOUNTS_CLOUD_KEY = "accounts_v2.json";
const TRANSACTIONS_CLOUD_KEY = "transactions_v2.json";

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
  try {
    if (!Array.isArray(parts) || parts.length === 0) return false;
    await writeCloudJson(PARTS_CLOUD_KEY, parts);
    return true;
  } catch {
    return false;
  }
}

export async function upsertCloudPartAction(part: PartWithInventory): Promise<PartWithInventory[]> {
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

export async function deleteCloudPartAction(partIdOrSku: string): Promise<boolean> {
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
  try {
    if (!Array.isArray(accounts)) return false;
    await writeCloudJson(ACCOUNTS_CLOUD_KEY, accounts);
    return true;
  } catch {
    return false;
  }
}

export async function upsertCloudAccountAction(account: AccountRecord): Promise<AccountRecord[]> {
  try {
    const current = await getCloudAccountsAction();
    const existsIdx = current.findIndex(
      (a) => a.id === account.id || a.code === account.code
    );
    let next: AccountRecord[];
    if (existsIdx >= 0) {
      next = [...current];
      next[existsIdx] = { ...next[existsIdx], ...account };
    } else {
      next = [account, ...current];
    }
    await writeCloudJson(ACCOUNTS_CLOUD_KEY, next);
    return next;
  } catch {
    return [account];
  }
}

export async function deleteCloudAccountAction(accountId: string): Promise<boolean> {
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
  try {
    const current = await getCloudTransactionsAction();
    const next = [item, ...current.filter((t) => t.id !== item.id)].slice(0, 200);
    await writeCloudJson(TRANSACTIONS_CLOUD_KEY, next);
    return next;
  } catch {
    return [item];
  }
}
