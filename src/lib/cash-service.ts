"use client";

import { processAccountPayment, adjustAccountBalance, updateAccountInDb, getAccounts } from "./supabase/db-service";

export type CashActionType = "ODEME_EKLE" | "GUN_SONU" | "BAKIYE_DUS" | "DUKKAN_MASRAFI";

export interface CashMovement {
  id: string;
  type: CashActionType;
  title: string;
  amount: number;
  paymentMethod?: "NAKIT" | "KART" | "HAVALE";
  paymentType?: "TAHSILAT" | "ODEME";
  accountId?: string;
  accountName?: string;
  category?: string;
  description: string;
  createdAt: string;
  time: string;
  createdBy?: string;
}

const STORAGE_KEY = "hkn_cash_movements";

const DEFAULT_MOVEMENTS: CashMovement[] = [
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
  }
];

export function getCashMovements(): CashMovement[] {
  if (typeof window === "undefined") return DEFAULT_MOVEMENTS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_MOVEMENTS));
      return DEFAULT_MOVEMENTS;
    }
    return JSON.parse(raw);
  } catch {
    return DEFAULT_MOVEMENTS;
  }
}

// Bulut (Cloud KV) ile iki yönlü canlı senkronizasyon (Farklı telefonlar ve web)
export async function syncCashMovementsFromCloud(): Promise<CashMovement[]> {
  if (typeof window === "undefined") return DEFAULT_MOVEMENTS;
  try {
    const res = await fetch(`/api/cloud-sync?type=cash&t=${Date.now()}`, { cache: "no-store" });
    const json = await res.json();
    if (json?.success && Array.isArray(json.data)) {
      const cloudMovements: CashMovement[] = json.data;
      const local = getCashMovements();
      const map = new Map<string, CashMovement>();
      // Önce local, sonra cloud ile güncelle
      local.forEach((m) => map.set(m.id, m));
      cloudMovements.forEach((m) => {
        if (m && m.id) map.set(m.id, m);
      });
      const merged = Array.from(map.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      window.dispatchEvent(new CustomEvent("hkn_cash_updated"));
      return merged;
    }
  } catch (e) {
    console.warn("syncCashMovementsFromCloud error:", e);
  }
  return getCashMovements();
}

export async function recordPayment(params: {
  accountId?: string;
  accountName: string;
  amount: number;
  paymentMethod: "NAKIT" | "KART" | "HAVALE";
  paymentType?: "TAHSILAT" | "ODEME";
  description?: string;
}): Promise<CashMovement> {
  const now = new Date();
  const timeStr = now.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

  let effectiveType: "TAHSILAT" | "ODEME" = params.paymentType || "TAHSILAT";

  // 1. Eğer cari seçildiyse türü belirle ve bakiyesini doğru yönde güncelle
  if (params.accountId) {
    try {
      if (!params.paymentType) {
        const accs = await getAccounts();
        const acc = accs?.find((a) => a.id === params.accountId);
        if (acc && (acc.type === "SUPPLIER" || Number(acc.balance) < 0)) {
          effectiveType = "ODEME";
        }
      }
      await processAccountPayment(params.accountId, params.amount, effectiveType);
    } catch (e) {
      console.warn("Account payment sync error:", e);
    }
  }

  const titlePrefix = effectiveType === "ODEME" ? "Tedarikçi Ödemesi Yapıldı" : "Ödeme / Tahsilat Alındı";

  const movement: CashMovement = {
    id: `cm-${Date.now()}`,
    type: "ODEME_EKLE",
    title: `${titlePrefix} - ${params.accountName}`,
    amount: params.amount,
    paymentMethod: params.paymentMethod,
    paymentType: effectiveType,
    accountId: params.accountId,
    accountName: params.accountName,
    description: params.description || `${params.paymentMethod} ${effectiveType === "ODEME" ? "ödeme yapıldı" : "tahsilat yapıldı"}`,
    createdAt: now.toISOString(),
    time: timeStr,
  };

  saveAndBroadcast(movement);
  return movement;
}

export async function recordDailyClosing(params: {
  cashAmount: number;
  posAmount: number;
  description?: string;
  dateStr?: string;
}): Promise<CashMovement> {
  const now = new Date();
  const timeStr = now.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
  const total = (params.cashAmount || 0) + (params.posAmount || 0);

  const desc = params.description 
    ? `Nakit: ${params.cashAmount} ₺ | POS: ${params.posAmount} ₺ - ${params.description}`
    : `Nakit: ${params.cashAmount} ₺ | POS: ${params.posAmount} ₺ (Gün Sonu)`;

  const movement: CashMovement = {
    id: `cm-${Date.now()}`,
    type: "GUN_SONU",
    title: "Gün Sonu Kasa Raporu",
    amount: total,
    paymentMethod: "NAKIT",
    description: desc,
    createdAt: now.toISOString(),
    time: timeStr,
  };

  saveAndBroadcast(movement);
  return movement;
}

export async function recordBalanceDeduction(params: {
  accountId?: string;
  accountName?: string;
  amount: number;
  reason: string;
}): Promise<CashMovement> {
  const now = new Date();
  const timeStr = now.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
  const finalName = params.accountName?.trim() || "Genel Kasa / Müşteri Seçilmedi";

  // Eğer cari seçilmişse bakiyesini düş (Alacak azalır: -tutar)
  if (params.accountId) {
    try {
      await adjustAccountBalance(params.accountId, -params.amount);
    } catch (e) {
      console.warn("Supabase balance adjust error:", e);
    }
  }

  const movement: CashMovement = {
    id: `cm-${Date.now()}`,
    type: "BAKIYE_DUS",
    title: `Bakiye Düşüldü - ${finalName}`,
    amount: params.amount,
    accountId: params.accountId || undefined,
    accountName: finalName,
    description: params.reason || "Mutabakat / İskonto ile bakiye düşümü",
    createdAt: now.toISOString(),
    time: timeStr,
  };

  saveAndBroadcast(movement);
  return movement;
}

export interface DeletedCashMovementLog {
  id: string;
  movement: CashMovement;
  deletedAt: string;
  deletedBy: string;
}

const DELETED_CASH_KEY = "hkn_deleted_cash_movements_log";

export function getDeletedCashMovementsLog(): DeletedCashMovementLog[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(DELETED_CASH_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

export function deleteCashMovement(
  id: string,
  deletedBy: string = "Yönetici",
  deletePin?: string
): boolean {
  if (typeof window === "undefined") return false;
  try {
    const list = getCashMovements();
    const target = list.find((m) => m.id === id);
    const updated = list.filter((m) => m.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));

    if (target) {
      const logEntry: DeletedCashMovementLog = {
        id: target.id,
        movement: target,
        deletedAt: new Date().toISOString(),
        deletedBy,
      };
      const prevLogs = getDeletedCashMovementsLog().filter((l) => l.id !== target.id);
      localStorage.setItem(DELETED_CASH_KEY, JSON.stringify([logEntry, ...prevLogs]));
    }

    window.dispatchEvent(new CustomEvent("hkn_cash_updated"));

    // Buluttan da anında sil (sunucu taraflı PIN doğrulamalı)
    fetch("/api/cloud-sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "cash", action: "delete", payload: { id, deletePin } }),
    }).catch(() => {});

    return true;
  } catch (e) {
    console.error("Delete cash movement error:", e);
    return false;
  }
}

export function restoreDeletedCashMovement(id: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const logs = getDeletedCashMovementsLog();
    const target = logs.find((l) => l.id === id);
    if (!target) return false;

    const currentMovements = getCashMovements().filter((m) => m.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify([target.movement, ...currentMovements]));
    localStorage.setItem(DELETED_CASH_KEY, JSON.stringify(logs.filter((l) => l.id !== id)));

    window.dispatchEvent(new CustomEvent("hkn_cash_updated"));

    // Buluta geri ekle
    fetch("/api/cloud-sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "cash", action: "append", payload: target.movement }),
    }).catch(() => {});

    return true;
  } catch {
    return false;
  }
}

export async function recordAccountReset(params: {
  accountId: string;
  accountName: string;
  previousBalance: number;
  reason?: string;
}): Promise<CashMovement> {
  const now = new Date();
  const timeStr = now.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

  try {
    await updateAccountInDb(params.accountId, { balance: 0 });
  } catch (e) {
    console.warn("Supabase account reset error:", e);
  }

  const movement: CashMovement = {
    id: `cm-${Date.now()}`,
    type: "BAKIYE_DUS",
    title: `Cari Sıfırlandı (Hesap Kapatıldı) - ${params.accountName}`,
    amount: Math.abs(params.previousBalance),
    accountId: params.accountId,
    accountName: params.accountName,
    description: params.reason || `Eski bakiye: ${params.previousBalance.toLocaleString("tr-TR")} ₺ sıfırlandı`,
    createdAt: now.toISOString(),
    time: timeStr,
  };

  saveAndBroadcast(movement);
  return movement;
}

export async function recordExpense(params: {
  category: string;
  amount: number;
  description: string;
  paymentMethod: "NAKIT" | "KART";
}): Promise<CashMovement> {
  const now = new Date();
  const timeStr = now.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

  const movement: CashMovement = {
    id: `cm-${Date.now()}`,
    type: "DUKKAN_MASRAFI",
    title: `Dükkan Masrafı (${params.category})`,
    amount: params.amount,
    paymentMethod: params.paymentMethod,
    category: params.category,
    description: params.description,
    createdAt: now.toISOString(),
    time: timeStr,
  };

  saveAndBroadcast(movement);
  return movement;
}

function saveAndBroadcast(movement: CashMovement) {
  if (typeof window === "undefined") return;
  try {
    const list = getCashMovements();
    const updated = [movement, ...list.filter((m) => m.id !== movement.id)];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent("hkn_cash_updated", { detail: movement }));

    // Anında bulut KV'ye de yaz (Tüm telefonlar ve web için)
    fetch("/api/cloud-sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "cash", action: "append", payload: movement }),
    }).catch(() => {});
  } catch (e) {
    console.error("Cash storage error:", e);
  }
}
