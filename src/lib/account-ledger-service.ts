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

export function generate5YearLedger(
  accountId: string,
  accountName: string,
  currentBalance: number
): Record<number, YearSummary> {
  const seedBase = stringToSeed(accountId + accountName);
  const years = [2022, 2023, 2024, 2025, 2026];
  const ledger: Record<number, YearSummary> = {};

  let runningBalance = Math.round((currentBalance * 0.25) / 100) * 100;
  if (runningBalance === 0) runningBalance = 15000;

  years.forEach((yr, yIdx) => {
    const openingBalance = runningBalance;
    let yearTotalDebit = 0;
    let yearTotalCredit = 0;
    const months: MonthSummary[] = [];

    const maxMonths = yr === 2026 ? 3 : 12;

    for (let m = 0; m < 12; m++) {
      const monthTxCount = m < maxMonths ? Math.floor(pseudoRandom(seedBase + yr * 100 + m) * 3) + 2 : 0;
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

          if (isSale) {
            const partDesc = PARTS_DESCRIPTIONS[Math.floor(pseudoRandom(txSeed + 1) * PARTS_DESCRIPTIONS.length)];
            const qty = Math.floor(pseudoRandom(txSeed + 2) * 4) + 1;
            const unitPrice = (Math.floor(pseudoRandom(txSeed + 3) * 35) + 10) * 100;
            const amount = qty * unitPrice;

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
            const isDiscount = t === 3;
            const collectionAmount = (Math.floor(pseudoRandom(txSeed + 5) * 40) + 15) * 100;
            const actualAmount = Math.min(collectionAmount, Math.max(2000, runningBalance - 5000));

            runningBalance -= actualAmount;
            monthCredit += actualAmount;
            yearTotalCredit += actualAmount;

            if (isDiscount) {
              monthTxs.push({
                id: `tx-${yr}-${m}-${t}`,
                accountId,
                date: dateStr,
                time: "15:30",
                type: "BAKIYE_DUSUMU",
                title: "Dönemsel İskonto / Fiyat Farkı Mahsubu",
                description: "Yıllık ciro hedefi iskonto indirimi ve mutabakat düşümü",
                documentNo: `ISK-${yr}-${m + 1}`,
                debit: 0,
                credit: actualAmount,
                balanceAfter: runningBalance,
                paymentMethod: "HAVALE",
              });
            } else {
              monthTxs.push({
                id: `tx-${yr}-${m}-${t}`,
                accountId,
                date: dateStr,
                time: "14:15",
                type: "TAHSILAT",
                title: "Cari Hesap Havalesi / Tahsilat",
                description: "Garanti BBVA Ticari Hesap Tahsilat Dekontu",
                documentNo: `DKN-${yr}${monthStr}${day}`,
                debit: 0,
                credit: actualAmount,
                balanceAfter: runningBalance,
                paymentMethod: "HAVALE",
              });
            }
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

    if (yr === 2026 && yIdx === years.length - 1) {
      const diff = currentBalance - runningBalance;
      if (Math.abs(diff) > 10 && months[2].transactions.length > 0) {
        const lastTx = months[2].transactions[months[2].transactions.length - 1];
        if (diff > 0) {
          lastTx.debit += diff;
          months[2].totalDebit += diff;
          yearTotalDebit += diff;
        } else {
          lastTx.credit += Math.abs(diff);
          months[2].totalCredit += Math.abs(diff);
          yearTotalCredit += Math.abs(diff);
        }
        runningBalance = currentBalance;
        lastTx.balanceAfter = currentBalance;
        months[2].closingBalance = currentBalance;
      }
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

  if (typeof window !== "undefined") {
    try {
      const customKey = `hkn_custom_ledger_txs_${accountId}`;
      const saved = localStorage.getItem(customKey);
      if (saved) {
        const extraTxs: LedgerTransaction[] = JSON.parse(saved);
        extraTxs.forEach((tx) => {
          const txYear = parseInt(tx.date.slice(0, 4), 10);
          const txMonth = parseInt(tx.date.slice(5, 7), 10) - 1;
          if (ledger[txYear] && ledger[txYear].months[txMonth]) {
            const m = ledger[txYear].months[txMonth];
            m.transactions.push(tx);
            m.transactions.sort((a, b) => a.date.localeCompare(b.date));
            m.totalDebit += tx.debit;
            m.totalCredit += tx.credit;
            m.netChange = m.totalDebit - m.totalCredit;
            m.transactionCount = m.transactions.length;
            ledger[txYear].totalDebit += tx.debit;
            ledger[txYear].totalCredit += tx.credit;
            ledger[txYear].closingBalance = tx.balanceAfter;
          }
        });
      }
    } catch (e) {
      console.warn("Custom ledger tx load error:", e);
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
    list.push(tx);
    localStorage.setItem(customKey, JSON.stringify(list));
  } catch (e) {
    console.error("Save custom ledger tx error:", e);
  }
}
