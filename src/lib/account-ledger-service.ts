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

function pseudoRandom(seed: number) {
  const x = Math.sin(seed++) * 10000;
  return x - Math.floor(x);
}

function stringToSeed(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

const PARTS_DESCRIPTIONS = [
  "Brembo Ön Fren Disk & Seramik Balata Takımı",
  "Valeo Debriyaj Baskı Balata & Bilye Kiti",
  "Castrol Edge 5W-30 Tam Sentetik Motor Yağı (12 Adet)",
  "Bosch İridyum Buji & Ateşleme Bobini 4'lü Set",
  "Gates Triger Seti + Devirdaim Su Pompası",
  "Mann Bakım Filtre Seti (Yağ, Hava, Polen, Yakıt)",
  "Sachs Ön Amortisör & Takoz Takımı (Sağ/Sol)",
  "Lemförder Salıncak & Rot Başı Alt Takım Kiti",
  "Varta 74Ah EFB Start-Stop Akü",
  "Delphi Enjektör & Yakıt Rayı Temizlik Kiti"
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
  const seedBase = stringToSeed(accountId + accountName);
  const years = [2022, 2023, 2024, 2025, 2026];
  const ledger: Record<number, YearSummary> = {};

  // Kaydedilmiş özel hareketleri çek (sıfırlama, bakiye düşümü, tahsilat)
  const customTxs = getCustomLedgerTransactions(accountId);

  // Eğer cari sıfırlanmışsa (currentBalance === 0), eski hareketlerin şişmemesi için
  // makul bir referans tutar belirle (örn. 8.000 - 15.000 TL aralığı)
  let targetRef = currentBalance;
  if (targetRef === 0) {
    const lastReset = customTxs.find((t) => t.type === "CARI_SIFIRLAMA");
    if (lastReset) {
      targetRef = lastReset.credit > 0 ? lastReset.credit : (lastReset.debit > 0 ? -lastReset.debit : 12000);
    } else {
      targetRef = 10000;
    }
  }

  // Yıl başı açılışları için makul baz (gerçekçi sanayi cari dengesi)
  const isSupplier = targetRef < 0;
  let runningBalance = Math.round((targetRef * 0.35) / 100) * 100;
  if (runningBalance === 0) {
    runningBalance = isSupplier ? -4000 : 4000;
  }

  years.forEach((yr, yIdx) => {
    const openingBalance = runningBalance;
    let yearTotalDebit = 0;
    let yearTotalCredit = 0;
    const months: MonthSummary[] = [];

    // 2026 için Mart (3. ay) güncel aydır
    const maxMonths = yr === 2026 ? 3 : 12;

    for (let m = 0; m < 12; m++) {
      const monthTxCount = m < maxMonths ? (Math.floor(pseudoRandom(seedBase + yr * 100 + m) * 2) + 1) : 0;
      const monthTxs: LedgerTransaction[] = [];
      let monthDebit = 0;
      let monthCredit = 0;

      if (monthTxCount > 0) {
        for (let t = 0; t < monthTxCount; t++) {
          const txSeed = seedBase + yr * 1000 + m * 50 + t;
          const isSale = t % 2 === 0;
          const day = Math.min(28, Math.floor(pseudoRandom(txSeed) * 26) + 1);
          const dayStr = day < 10 ? `0${day}` : `${day}`;
          const monthStr = (m + 1) < 10 ? `0${m + 1}` : `${m + 1}`;
          const dateStr = `${yr}-${monthStr}-${dayStr}`;

          // Makul ve dengeli tutarlar (400 - 3.200 TL arası)
          const baseAmount = (Math.floor(pseudoRandom(txSeed + 3) * 25) + 5) * 100;

          if (isSale) {
            const partDesc = PARTS_DESCRIPTIONS[Math.floor(pseudoRandom(txSeed + 1) * PARTS_DESCRIPTIONS.length)];
            const qty = Math.floor(pseudoRandom(txSeed + 2) * 2) + 1;
            const amount = baseAmount;

            runningBalance += amount;
            monthDebit += amount;
            yearTotalDebit += amount;

            monthTxs.push({
              id: `tx-${yr}-${m}-${t}`,
              accountId,
              date: dateStr,
              time: `${10 + (t % 8)}:${(t * 15) % 60 < 10 ? "0" : ""}${(t * 15) % 60}`,
              type: "SATIS",
              title: `Toptan Parça Satışı - FT-${yr}${m + 1}${day}`,
              description: `${partDesc} (${qty} Adet)`,
              documentNo: `FT-${yr}${m + 1}${day}-${100 + t}`,
              debit: amount,
              credit: 0,
              balanceAfter: runningBalance,
              paymentMethod: "CARI",
            });
          } else {
            const collectionAmount = Math.min(baseAmount, Math.max(200, Math.abs(runningBalance) > 500 ? Math.abs(runningBalance) - 300 : baseAmount));

            runningBalance -= collectionAmount;
            monthCredit += collectionAmount;
            yearTotalCredit += collectionAmount;

            monthTxs.push({
              id: `tx-${yr}-${m}-${t}`,
              accountId,
              date: dateStr,
              time: "14:15",
              type: "TAHSILAT",
              title: "Cari Hesap Tahsilatı / Havale",
              description: "Garanti BBVA Ticari Hesap Tahsilat Dekontu",
              documentNo: `DKN-${yr}${monthStr}${day}`,
              debit: 0,
              credit: collectionAmount,
              balanceAfter: runningBalance,
              paymentMethod: "HAVALE",
            });
          }
        }
      }

      monthTxs.sort((a, b) => a.date.localeCompare(b.date));

      months.push({
        monthIndex: m,
        monthName: MONTH_NAMES[m],
        year: yr,
        totalDebit: monthDebit,
        totalCredit: monthCredit,
        netChange: monthDebit - monthCredit,
        closingBalance: runningBalance,
        transactionCount: monthTxs.length,
        transactions: monthTxs,
      });
    }

    ledger[yr] = {
      year: yr,
      openingBalance,
      totalDebit: yearTotalDebit,
      totalCredit: yearTotalCredit,
      closingBalance: runningBalance,
      months,
    };
  });

  // Kullanıcının yaptığı özel hareketleri (tahsilat, sıfırlama, bakiye düşümü) ekle
  customTxs.forEach((tx) => {
    const txYear = parseInt(tx.date.slice(0, 4), 10);
    const txMonth = parseInt(tx.date.slice(5, 7), 10) - 1;
    if (ledger[txYear] && ledger[txYear].months[txMonth]) {
      const m = ledger[txYear].months[txMonth];
      if (!m.transactions.some((existing) => existing.id === tx.id)) {
        m.transactions.push(tx);
        m.transactions.sort((a, b) => a.date.localeCompare(b.date));
        m.totalDebit += tx.debit;
        m.totalCredit += tx.credit;
        m.netChange = m.totalDebit - m.totalCredit;
        m.transactionCount = m.transactions.length;
        ledger[txYear].totalDebit += tx.debit;
        ledger[txYear].totalCredit += tx.credit;
      }
    }
  });

  // Cari yıl (2026) için kesin hesap mutabakatı ve senkronizasyon:
  if (ledger[2026]) {
    ledger[2026].closingBalance = currentBalance;

    if (currentBalance === 0) {
      // Eğer cari sıfırlanmışsa, Mart ve sonraki ayların bakiye kapanışı 0 ₺ olarak görünsün
      ledger[2026].months.forEach((m) => {
        if (m.monthIndex >= 2) {
          m.closingBalance = 0;
        }
      });
    } else {
      if (ledger[2026].months[2]) {
        ledger[2026].months[2].closingBalance = currentBalance;
      }
    }
  }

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
