"use client";

export interface LedgerTransaction {
  id: string;
  accountId: string;
  date: string; // "YYYY-MM-DD"
  time: string;
  type: "SATIS" | "TAHSILAT" | "ODEME" | "BAKIYE_DUSUMU" | "CARI_SIFIRLAMA" | "DEVIR";
  title: string;
  description: string;
  documentNo: string;
  debit: number; // Borç (Satış / Bakiye Artışı)
  credit: number; // Alacak (Tahsilat / Ödeme / Bakiye Azalışı)
  balanceAfter: number;
  paymentMethod?: "NAKIT" | "KART" | "HAVALE" | "CARI";
  authorizedBy?: string; // Silme veya işlem yapan yetkili adı soyadı
}

export interface MonthSummary {
  monthIndex: number; // 0 = Ocak, 11 = Aralık
  monthName: string;
  year: number;
  totalDebit: number;
  totalCredit: number;
  netChange: number;
  closingBalance: number;
  transactionCount: number;
  transactions: LedgerTransaction[];
}

export interface YearSummary {
  year: number;
  openingBalance: number;
  totalDebit: number;
  totalCredit: number;
  closingBalance: number;
  months: MonthSummary[];
}

const MONTH_NAMES = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"
];

export function getCustomLedgerTransactions(accountId: string): LedgerTransaction[] {
  if (typeof window === "undefined") return [];
  try {
    const customKey = `hkn_custom_ledger_txs_${accountId}`;
    const saved = localStorage.getItem(customKey);
    if (!saved) return [];
    return JSON.parse(saved);
  } catch (e) {
    return [];
  }
}

export function generate5YearLedger(
  accountId: string,
  accountName: string,
  currentBalance: number
): Record<number, YearSummary> {
  const currentYear = new Date().getFullYear();
  const startYear = currentYear - 4;
  const years: number[] = [];
  for (let y = startYear; y <= currentYear; y++) {
    years.push(y);
  }

  const ledger: Record<number, YearSummary> = {};

  // Sadece gerçek kaydedilmiş veya buluttan gelen hareketleri al
  const customTxs = getCustomLedgerTransactions(accountId);

  years.forEach((yr) => {
    const months: MonthSummary[] = [];
    for (let m = 0; m < 12; m++) {
      months.push({
        monthIndex: m,
        monthName: MONTH_NAMES[m],
        year: yr,
        totalDebit: 0,
        totalCredit: 0,
        netChange: 0,
        closingBalance: 0,
        transactionCount: 0,
        transactions: [],
      });
    }

    ledger[yr] = {
      year: yr,
      openingBalance: 0,
      totalDebit: 0,
      totalCredit: 0,
      closingBalance: 0,
      months,
    };
  });

  // Gerçek hareketleri tarih ve saat sırasına göre diz
  const sortedTxs = [...customTxs].sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")));

  let runningBalance = 0;
  sortedTxs.forEach((tx) => {
    const txYear = parseInt(tx.date.slice(0, 4), 10);
    const txMonth = parseInt(tx.date.slice(5, 7), 10) - 1;

    runningBalance += (Number(tx.debit) || 0) - (Number(tx.credit) || 0);
    tx.balanceAfter = runningBalance;

    if (ledger[txYear] && ledger[txYear].months[txMonth]) {
      const m = ledger[txYear].months[txMonth];
      if (!m.transactions.some((existing) => existing.id === tx.id)) {
        m.transactions.push(tx);
        m.totalDebit += Number(tx.debit) || 0;
        m.totalCredit += Number(tx.credit) || 0;
        m.netChange = m.totalDebit - m.totalCredit;
        m.closingBalance = runningBalance;
        m.transactionCount = m.transactions.length;

        ledger[txYear].totalDebit += Number(tx.debit) || 0;
        ledger[txYear].totalCredit += Number(tx.credit) || 0;
        ledger[txYear].closingBalance = runningBalance;
      }
    }
  });

  // Yıllar ve aylar boyunca kapanış ve devir bakiyelerini ardışık eşitle
  let lastKnownBalance = 0;
  years.forEach((yr) => {
    const ySummary = ledger[yr];
    if (!ySummary) return;
    ySummary.openingBalance = lastKnownBalance;

    let yearRunning = lastKnownBalance;
    ySummary.months.forEach((m) => {
      yearRunning += m.netChange;
      m.closingBalance = m.transactionCount > 0 ? m.closingBalance : yearRunning;
    });

    if (yr === currentYear && currentBalance !== 0 && ySummary.totalDebit === 0 && ySummary.totalCredit === 0) {
      // Hareket kaydedilmemiş ama mevcut bakiye varsa güncel aya ve yıla yansıt
      const currentMonth = new Date().getMonth();
      ySummary.closingBalance = currentBalance;
      if (ySummary.months[currentMonth]) {
        ySummary.months[currentMonth].closingBalance = currentBalance;
      }
    } else {
      ySummary.closingBalance = yearRunning;
    }

    lastKnownBalance = ySummary.closingBalance;
  });

  return ledger;
}

export function appendCustomLedgerTransaction(tx: LedgerTransaction) {
  if (typeof window === "undefined") return;
  try {
    const customKey = `hkn_custom_ledger_txs_${tx.accountId}`;
    const saved = localStorage.getItem(customKey);
    const list: LedgerTransaction[] = saved ? JSON.parse(saved) : [];
    const nextList = [tx, ...list.filter((t) => t.id !== tx.id)];
    localStorage.setItem(customKey, JSON.stringify(nextList));
    window.dispatchEvent(new CustomEvent("hkn_ledger_updated", { detail: { accountId: tx.accountId, tx } }));
    window.dispatchEvent(new CustomEvent("hkn_accounts_updated"));

    // Bulut (Cloud KV) ile anında senkronize et
    fetch("/api/cloud-sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "ledger", action: "append", payload: tx }),
    }).catch(() => {});
  } catch (e) {
    console.error("Save custom ledger tx error:", e);
  }
}

export function deleteCustomLedgerTransaction(accountId: string, txId: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const customKey = `hkn_custom_ledger_txs_${accountId}`;
    const saved = localStorage.getItem(customKey);
    if (!saved) return false;
    const list: LedgerTransaction[] = JSON.parse(saved);
    const updated = list.filter((t) => t.id !== txId);
    localStorage.setItem(customKey, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent("hkn_ledger_updated", { detail: { accountId, txId } }));
    window.dispatchEvent(new CustomEvent("hkn_accounts_updated"));

    // Buluttan da anında sil
    fetch("/api/cloud-sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "ledger", action: "delete", payload: { accountId, txId } }),
    }).catch(() => {});

    return true;
  } catch (e) {
    console.error("Delete custom ledger tx error:", e);
    return false;
  }
}

export function clearCustomLedgerTransactions(accountId: string) {
  if (typeof window === "undefined") return;
  try {
    const customKey = `hkn_custom_ledger_txs_${accountId}`;
    localStorage.removeItem(customKey);
    window.dispatchEvent(new CustomEvent("hkn_ledger_updated", { detail: { accountId } }));
    window.dispatchEvent(new CustomEvent("hkn_accounts_updated"));

    // Buluttan da temizle
    fetch("/api/cloud-sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "ledger", action: "clear", payload: { accountId } }),
    }).catch(() => {});
  } catch (e) {
    console.error("Clear custom ledger tx error:", e);
  }
}

// Buluttaki cari hareketleri yerel cihaza indir ve senkronize et
export async function syncLedgerTransactionsFromCloud(accountId?: string): Promise<LedgerTransaction[]> {
  if (typeof window === "undefined") return [];
  try {
    const url = accountId
      ? `/api/cloud-sync?type=ledger&accountId=${encodeURIComponent(accountId)}&t=${Date.now()}`
      : `/api/cloud-sync?type=ledger&t=${Date.now()}`;
    const res = await fetch(url, { cache: "no-store" });
    const json = await res.json();
    if (json?.success && Array.isArray(json.data)) {
      const cloudTxs: LedgerTransaction[] = json.data;

      if (accountId) {
        const customKey = `hkn_custom_ledger_txs_${accountId}`;
        const local = getCustomLedgerTransactions(accountId);
        const map = new Map<string, LedgerTransaction>();
        local.forEach((t) => map.set(t.id, t));
        cloudTxs.forEach((t) => {
          if (t.accountId === accountId) map.set(t.id, t);
        });
        const merged = Array.from(map.values());
        localStorage.setItem(customKey, JSON.stringify(merged));
        window.dispatchEvent(new CustomEvent("hkn_ledger_updated", { detail: { accountId } }));
        return merged;
      } else {
        const grouped = new Map<string, LedgerTransaction[]>();
        cloudTxs.forEach((t) => {
          if (!t.accountId) return;
          const list = grouped.get(t.accountId) || [];
          list.push(t);
          grouped.set(t.accountId, list);
        });
        grouped.forEach((txs, accId) => {
          const customKey = `hkn_custom_ledger_txs_${accId}`;
          const local = getCustomLedgerTransactions(accId);
          const map = new Map<string, LedgerTransaction>();
          local.forEach((t) => map.set(t.id, t));
          txs.forEach((t) => map.set(t.id, t));
          const merged = Array.from(map.values());
          localStorage.setItem(customKey, JSON.stringify(merged));
        });
        window.dispatchEvent(new CustomEvent("hkn_ledger_updated", { detail: {} }));
        return cloudTxs;
      }
    }
  } catch (e) {
    console.warn("syncLedgerTransactionsFromCloud error:", e);
  }
  return accountId ? getCustomLedgerTransactions(accountId) : [];
}
