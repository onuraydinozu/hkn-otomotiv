"use client";

import React, { useState, useEffect, useMemo } from "react";
import { 
  getAccounts, 
  createAccountInDb, 
  processAccountPayment, 
  updateAccountInDb,
  resetAccountBalance,
  deductAccountBalance,
  deleteAccountFromDb,
  getDeletedAccountsLog,
  restoreDeletedAccount,
  DeletedAccountRecord,
  syncDeletedAccountsFromCloud,
} from "@/lib/supabase/db-service";
import { 
  recordBalanceDeduction, 
  recordAccountReset 
} from "@/lib/cash-service";
import { 
  generate5YearLedger, 
  appendCustomLedgerTransaction, 
  deleteCustomLedgerTransaction,
  syncLedgerTransactionsFromCloud,
  LedgerTransaction, 
  YearSummary, 
  MonthSummary 
} from "@/lib/account-ledger-service";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { exportToExcel, printDocument, shareAccountStatementWhatsApp } from "@/lib/export-utils";
import { verifyDeleteSecurityPin } from "@/lib/security-service";
import {
  Users,
  Search,
  Plus,
  Download,
  CreditCard,
  ArrowUpRight,
  ArrowDownRight,
  Phone,
  Building2,
  CheckCircle2,
  X,
  FileText,
  Sparkles,
  Wallet,
  Edit2,
  Banknote,
  Calendar,
  RotateCcw,
  Scissors,
  Printer,
  ChevronRight,
  ArrowRight,
  AlertTriangle,
  History,
  TrendingUp,
  TrendingDown,
  Layers,
  CalendarDays,
  Trash2,
  Lock,
  MessageSquare,
} from "lucide-react";

interface AccountItem {
  id: string;
  code: string;
  name: string;
  type: "YETKILI_SERVIS" | "TOPTAN_MUSTERI" | "TEDARIKCI";
  taxNo: string;
  phone: string;
  balance: number; // Pozitif: Alacağımız var (Borçlu), Negatif: Borcumuz var
  lastMovement: string;
}

export default function AdminAccountsPage() {
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState<string>("ALL");

  // Supabase canlı carileri çek (önce cache, sonra gerçek veri)
  const loadLiveAccounts = async (force = false) => {
    const live = await getAccounts(force);
    if (live && live.length > 0) {
      const formatted: AccountItem[] = live.map((a) => ({
        id: a.id,
        code: a.code,
        name: a.name,
        type: a.type === "SUPPLIER" ? "TEDARIKCI" : "YETKILI_SERVIS",
        taxNo: a.tax_number || "Belirtilmedi",
        phone: a.phone || "-",
        balance: Number(a.balance) || 0,
        lastMovement: a.last_movement_at ? a.last_movement_at.slice(0, 10) : new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" }),
      }));
      setAccounts(formatted);
    } else {
      setAccounts([]);
    }
    setIsLoading(false);
  };

  const handleManualCloudRefresh = async () => {
    setIsRefreshing(true);
    try {
      await syncDeletedAccountsFromCloud();
      await syncLedgerTransactionsFromCloud();
      await loadLiveAccounts(true);
      showToast("Buluttan tüm cariler ve hareketler başarıyla senkronize edildi.");
    } catch {
      showToast("Bulut senkronizasyonunda hata oluştu.");
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadLiveAccounts();
    syncLedgerTransactionsFromCloud();
    syncDeletedAccountsFromCloud();

    const handleUpdate = () => {
      loadLiveAccounts();
    };

    const handleStorage = (e: StorageEvent) => {
      if (
        e.key === "hkn_accounts_cache" ||
        e.key === "hkn_parts_cache" ||
        e.key?.startsWith("hkn_custom_ledger_txs")
      ) {
        loadLiveAccounts();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        loadLiveAccounts(true);
        syncLedgerTransactionsFromCloud();
      }
    };

    window.addEventListener("hkn_accounts_updated", handleUpdate);
    window.addEventListener("hkn_ledger_updated", handleUpdate);
    window.addEventListener("storage", handleStorage);
    window.addEventListener("focus", handleUpdate);
    document.addEventListener("visibilitychange", handleVisibility);

    // Canlı arka plan bulut senkronizasyonu (Kota tasarrufu için 18 saniyede bir)
    const pollTimer = setInterval(async () => {
      if (typeof document !== "undefined" && !document.hidden) {
        await syncLedgerTransactionsFromCloud();
        await loadLiveAccounts(true);
      }
    }, 18000);

    return () => {
      window.removeEventListener("hkn_accounts_updated", handleUpdate);
      window.removeEventListener("hkn_ledger_updated", handleUpdate);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("focus", handleUpdate);
      document.removeEventListener("visibilitychange", handleVisibility);
      clearInterval(pollTimer);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Modallar
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [deletedLogs, setDeletedLogs] = useState<DeletedAccountRecord[]>([]);
  const [paymentModalAccount, setPaymentModalAccount] = useState<AccountItem | null>(null);
  const [editModalAccount, setEditModalAccount] = useState<AccountItem | null>(null);
  const [deductModalAccount, setDeductModalAccount] = useState<AccountItem | null>(null);
  const [resetModalAccount, setResetModalAccount] = useState<AccountItem | null>(null);
  const [calendarModalAccount, setCalendarModalAccount] = useState<AccountItem | null>(null);
  const [deleteModalTx, setDeleteModalTx] = useState<LedgerTransaction | null>(null);
  const [deleteAuthorizedName, setDeleteAuthorizedName] = useState<string>("");
  const [deleteTxPin, setDeleteTxPin] = useState<string>("");
  const [deleteTxPinError, setDeleteTxPinError] = useState<string | null>(null);

  const [deleteAccountTarget, setDeleteAccountTarget] = useState<AccountItem | null>(null);
  const [deleteAccountAuthName, setDeleteAccountAuthName] = useState<string>("");
  const [deleteAccountPin, setDeleteAccountPin] = useState<string>("");
  const [deleteAccountPinError, setDeleteAccountPinError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Silinenler geçmişini senkronize et
  useEffect(() => {
    setDeletedLogs(getDeletedAccountsLog());
    const handleDeletedUpdate = () => {
      setDeletedLogs(getDeletedAccountsLog());
    };
    window.addEventListener("hkn_accounts_deleted_updated", handleDeletedUpdate);
    return () => {
      window.removeEventListener("hkn_accounts_deleted_updated", handleDeletedUpdate);
    };
  }, []);

  // Ekstre modalı açıldığında ilgili carinin buluttaki hareketlerini de tazele
  useEffect(() => {
    if (calendarModalAccount) {
      syncLedgerTransactionsFromCloud(calendarModalAccount.id);
    }
  }, [calendarModalAccount]);

  // Form stateleri
  const [newAcc, setNewAcc] = useState({
    name: "",
    type: "YETKILI_SERVIS" as AccountItem["type"],
    taxNo: "",
    phone: "",
    initialBalance: "" as number | "",
  });

  const [editAcc, setEditAcc] = useState({
    name: "",
    type: "YETKILI_SERVIS" as AccountItem["type"],
    taxNo: "",
    phone: "",
    balance: 0 as number,
  });

  const [paymentAmount, setPaymentAmount] = useState<number | "">(5000);
  const [paymentType, setPaymentType] = useState<"TAHSILAT" | "ODEME">("TAHSILAT");
  const [paymentDesc, setPaymentDesc] = useState("");

  // Bakiye Düşme Form Stateleri
  const [deductAmount, setDeductAmount] = useState<number | "">(1000);
  const [deductReason, setDeductReason] = useState("İskonto / Fiyat İndirimi");
  const [deductDesc, setDeductDesc] = useState("");

  // Cari Sıfırlama Form Stateleri
  const [resetReason, setResetReason] = useState("Yıl Sonu Mutabakat & Hesap Kapatma");
  const [resetNote, setResetNote] = useState("");

  // 5 Yıllık Takvim Ekranı Stateleri
  const [calendarSelectedYear, setCalendarSelectedYear] = useState<number>(2026);
  const [calendarSelectedMonth, setCalendarSelectedMonth] = useState<number | null>(null);
  const [calendarTxFilter, setCalendarTxFilter] = useState<string>("ALL");
  const [calendarSearchText, setCalendarSearchText] = useState<string>("");

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Düzenleme modalını aç
  const handleOpenEdit = (acc: AccountItem) => {
    setEditModalAccount(acc);
    setEditAcc({
      name: acc.name,
      type: acc.type,
      taxNo: acc.taxNo === "Belirtilmedi" ? "" : acc.taxNo,
      phone: acc.phone === "-" ? "" : acc.phone,
      balance: acc.balance,
    });
  };

  // 1. Yeni Cari Ekleme
  const handleAddAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAcc.name) return;

    const created: AccountItem = {
      id: `acc-${Date.now()}`,
      code: `CAR-${Math.floor(1000 + Math.random() * 9000)}`,
      name: newAcc.name,
      type: newAcc.type,
      taxNo: newAcc.taxNo || "1111111111",
      phone: newAcc.phone || "0500 000 00 00",
      balance: Number(newAcc.initialBalance) || 0,
      lastMovement: new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" }),
    };

    const res = await createAccountInDb({
      code: created.code,
      name: created.name,
      type: created.type === "TEDARIKCI" ? "SUPPLIER" : "CUSTOMER",
      phone: created.phone,
      tax_number: created.taxNo,
      balance: created.balance,
    });

    if (res?.data?.id) {
      created.id = res.data.id;
    }

    await loadLiveAccounts();
    setIsAddModalOpen(false);
    setNewAcc({
      name: "",
      type: "YETKILI_SERVIS",
      taxNo: "",
      phone: "",
      initialBalance: 0,
    });
    showToast(`"${created.name}" cari kartı başarıyla açıldı.`);
  };

  // 1.1 Cari Kart Düzenleme Kaydet
  const handleEditAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModalAccount || !editAcc.name) return;

    try {
      await updateAccountInDb(editModalAccount.id, {
        name: editAcc.name,
        type: editAcc.type === "TEDARIKCI" ? "SUPPLIER" : "CUSTOMER",
        phone: editAcc.phone,
        tax_number: editAcc.taxNo,
        balance: editAcc.balance,
      });

      setAccounts((prev) =>
        prev.map((item) =>
          item.id === editModalAccount.id
            ? {
                ...item,
                name: editAcc.name,
                type: editAcc.type,
                phone: editAcc.phone || "-",
                taxNo: editAcc.taxNo || "Belirtilmedi",
                balance: editAcc.balance,
                lastMovement: new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" }),
              }
            : item
        )
      );

      showToast(`"${editAcc.name}" cari bilgileri güncellendi.`);
      setEditModalAccount(null);
    } catch (err: any) {
      showToast("Cari güncellenirken hata oluştu.");
    }
  };

  // 2. Ödeme Ekleme (Tahsilat / Ödeme)
  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalAccount || paymentAmount === "" || paymentAmount <= 0) return;

    await processAccountPayment(paymentModalAccount.id, paymentAmount, paymentType);

    const change = paymentType === "TAHSILAT" ? -paymentAmount : paymentAmount;
    const newBal = paymentModalAccount.balance + change;

    appendCustomLedgerTransaction({
      id: `tx-pay-${Date.now()}`,
      accountId: paymentModalAccount.id,
      date: new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" }),
      time: new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }),
      type: paymentType === "TAHSILAT" ? "TAHSILAT" : "ODEME",
      title: paymentType === "TAHSILAT" ? "Cari Tahsilat Makbuzu" : "Cari Ödeme Makbuzu",
      description: paymentDesc || (paymentType === "TAHSILAT" ? "Nakit/Banka Tahsilatı" : "Tedarikçi Ödemesi"),
      documentNo: `MAK-${Date.now().toString().slice(-6)}`,
      debit: paymentType === "ODEME" ? paymentAmount : 0,
      credit: paymentType === "TAHSILAT" ? paymentAmount : 0,
      balanceAfter: newBal,
      paymentMethod: "HAVALE",
    });

    setAccounts((prev) =>
      prev.map((item) => {
        if (item.id === paymentModalAccount.id) {
          return {
            ...item,
            balance: newBal,
            lastMovement: new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" }),
          };
        }
        return item;
      })
    );

    showToast(`${paymentModalAccount.name} için ${paymentAmount.toLocaleString("tr-TR")} ₺ ${paymentType === "TAHSILAT" ? "tahsilat" : "ödeme"} kaydedildi.`);
    setPaymentModalAccount(null);
    setPaymentAmount(5000);
    setPaymentDesc("");
  };

  // 3. Bakiye Düşme İşlemi
  const handleDeductBalanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deductModalAccount || deductAmount === "" || deductAmount <= 0) return;

    await deductAccountBalance(deductModalAccount.id, deductAmount);
    await recordBalanceDeduction({
      accountId: deductModalAccount.id,
      accountName: deductModalAccount.name,
      amount: deductAmount,
      reason: `${deductReason}: ${deductDesc || "Bakiye düşümü yapıldı"}`,
    });

    const newBal = deductModalAccount.balance - deductAmount;

    appendCustomLedgerTransaction({
      id: `tx-deduct-${Date.now()}`,
      accountId: deductModalAccount.id,
      date: new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" }),
      time: new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }),
      type: "BAKIYE_DUSUMU",
      title: `Bakiye Düşümü (${deductReason})`,
      description: deductDesc || `${deductReason} kapsamında düşülen bakiye`,
      documentNo: `BD-${Date.now().toString().slice(-6)}`,
      debit: 0,
      credit: deductAmount,
      balanceAfter: newBal,
      paymentMethod: "HAVALE",
    });

    setAccounts((prev) =>
      prev.map((item) =>
        item.id === deductModalAccount.id
          ? {
              ...item,
              balance: newBal,
              lastMovement: new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" }),
            }
          : item
      )
    );

    showToast(`${deductModalAccount.name} carisinden ${deductAmount.toLocaleString("tr-TR")} ₺ bakiye düşüldü.`);
    setDeductModalAccount(null);
    setDeductAmount(1000);
    setDeductDesc("");
  };

  // 4. Cari Sıfırlama İşlemi
  const handleResetAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetModalAccount) return;

    const oldBal = resetModalAccount.balance;
    await resetAccountBalance(resetModalAccount.id);
    await recordAccountReset({
      accountId: resetModalAccount.id,
      accountName: resetModalAccount.name,
      previousBalance: oldBal,
      reason: `${resetReason}: ${resetNote || "Hesap kapatma ve sıfırlama"}`,
    });

    appendCustomLedgerTransaction({
      id: `tx-reset-${Date.now()}`,
      accountId: resetModalAccount.id,
      date: new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" }),
      time: new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }),
      type: "CARI_SIFIRLAMA",
      title: "Cari Hesap Sıfırlama (Hesap Kapatıldı)",
      description: `${resetReason} - Eski bakiye: ${oldBal.toLocaleString("tr-TR")} ₺`,
      documentNo: `SF-${Date.now().toString().slice(-6)}`,
      debit: oldBal < 0 ? Math.abs(oldBal) : 0,
      credit: oldBal > 0 ? oldBal : 0,
      balanceAfter: 0,
      paymentMethod: "HAVALE",
    });

    setAccounts((prev) =>
      prev.map((item) =>
        item.id === resetModalAccount.id
          ? {
              ...item,
              balance: 0,
              lastMovement: new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" }),
            }
          : item
      )
    );

    showToast(`${resetModalAccount.name} carisi başarıyla sıfırlandı (Yeni Bakiye: 0 ₺).`);
    setResetModalAccount(null);
    setResetNote("");
  };

  // 4.1 Cari Hareketi Silme (Yetkili İsim Soyisim Onaylı + Güvenlik Şifresi)
  const handleDeleteTransactionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteModalTx || !calendarModalAccount) return;
    const authName = deleteAuthorizedName.trim();
    if (authName.length < 3) {
      showToast("Lütfen silme işlemini onaylamak için geçerli bir Yetkili Adı Soyadı girin.");
      return;
    }

    if (!verifyDeleteSecurityPin(deleteTxPin)) {
      setDeleteTxPinError("Hatalı Silme Güvenlik Şifresi! Lütfen geçerli şifreyi giriniz (Varsayılan: 5858).");
      return;
    }

    const tx = deleteModalTx;
    const deleted = deleteCustomLedgerTransaction(calendarModalAccount.id, tx.id);

    // Eğer işlem borç veya alacak yaratmış bir hareketse cari bakiyesini tersine düzelt
    let balanceDelta = 0;
    if (tx.debit > 0) {
      // Satış/borç silindiğinde cari bakiyesi düşer
      balanceDelta = -tx.debit;
    } else if (tx.credit > 0) {
      // Tahsilat/düşüm silindiğinde cari bakiyesi geri artar
      balanceDelta = tx.credit;
    }

    if (balanceDelta !== 0) {
      await deductAccountBalance(calendarModalAccount.id, -balanceDelta);
    }

    const updatedBal = calendarModalAccount.balance + balanceDelta;

    setAccounts((prev) =>
      prev.map((acc) =>
        acc.id === calendarModalAccount.id
          ? { ...acc, balance: updatedBal, lastMovement: new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" }) }
          : acc
      )
    );

    setCalendarModalAccount((prev) =>
      prev ? { ...prev, balance: updatedBal } : null
    );

    showToast(`"${tx.documentNo}" no'lu hareket yetkili [${authName}] tarafından silindi.`);
    setDeleteModalTx(null);
    setDeleteAuthorizedName("");
    setDeleteTxPin("");
    setDeleteTxPinError(null);
  };

  // 4.2 Cari Hesabı Komple Silme (Yetkili İsim Soyisim Onaylı + Güvenlik Şifresi)
  const handleDeleteAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteAccountTarget) return;
    const authName = deleteAccountAuthName.trim();
    if (authName.length < 3) {
      showToast("Lütfen cari silme işlemini onaylamak için geçerli bir Yetkili Adı Soyadı girin.");
      return;
    }

    if (!verifyDeleteSecurityPin(deleteAccountPin)) {
      setDeleteAccountPinError("Hatalı Silme Güvenlik Şifresi! Lütfen geçerli şifreyi giriniz (Varsayılan: 5858).");
      return;
    }

    const targetId = deleteAccountTarget.id;
    const targetName = deleteAccountTarget.name;

    await deleteAccountFromDb(targetId, authName, "Yönetici onayı ve silme şifresi ile silindi");

    setAccounts((prev) => prev.filter((a) => a.id !== targetId));
    setDeletedLogs(getDeletedAccountsLog());
    showToast(`"${targetName}" cari kartı yetkili [${authName}] tarafından silindi ve geçmişe kaydedildi.`);
    setDeleteAccountTarget(null);
    setDeleteAccountAuthName("");
    setDeleteAccountPin("");
    setDeleteAccountPinError(null);
  };

  // 4.3 Silinen Cariyi Geri Yükle / Kurtar
  const handleRestoreAccount = async (record: DeletedAccountRecord) => {
    restoreDeletedAccount(record.id);
    await loadLiveAccounts();
    setDeletedLogs(getDeletedAccountsLog());
    showToast(`"${record.name}" cari kartı başarıyla geri yüklendi ve aktif listeye alındı.`);
  };

  // 5. Cari Listesi Excel (.xlsx) İndir
  const handleExportAccounts = async () => {
    const headers = ["Cari Kodu", "Firma Ünvanı", "Cari Tipi", "Vergi No", "Telefon", "Bakiye (TL)", "Durum", "Son İşlem Tarihi"];
    const rows = filteredAccounts.map((a) => [
      a.code,
      a.name,
      a.type === "TEDARIKCI" ? "Toptancı Tedarikçi" : a.type === "YETKILI_SERVIS" ? "Yetkili Servis" : "Toptan Müşteri",
      a.taxNo || "-",
      a.phone || "-",
      a.balance,
      a.balance > 0 ? "Alacaklıyız (+)" : a.balance < 0 ? "Borçluyuz (-)" : "0 Bakiye",
      a.lastMovement || "-",
    ]);

    await exportToExcel({
      filename: `HKN_Cari_Hesaplar_Listesi_${new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" })}.xlsx`,
      sheetName: "Cari Hesaplar",
      headers,
      rows,
    });

    showToast("Cari hesap listesi Excel (.xlsx) olarak başarıyla indirildi.");
  };

  // 5.1 Tüm Cari Listesini Resmi A4 / PDF Olarak Yazdır
  const handlePrintAccountsList = () => {
    const headers = ["Cari Kodu", "Firma Ünvanı", "Tür", "Telefon", "Güncel Bakiye", "Durum"];
    const rows = filteredAccounts.map((a) => [
      a.code,
      a.name,
      a.type === "TEDARIKCI" ? "Tedarikçi" : "Müşteri",
      a.phone || "-",
      `${a.balance.toLocaleString("tr-TR")} ₺`,
      a.balance > 0 ? "Alacak (+)" : a.balance < 0 ? "Borç (-)" : "Sıfır",
    ]);

    const totalReceivable = filteredAccounts.filter((a) => a.balance > 0).reduce((sum, a) => sum + a.balance, 0);
    const totalPayable = filteredAccounts.filter((a) => a.balance < 0).reduce((sum, a) => sum + Math.abs(a.balance), 0);

    printDocument({
      title: "Cari Hesaplar ve Bakiye Döküm Listesi",
      subtitle: "HKN Otomotiv Finans & Muhasebe Birimi",
      badge: "RESMİ CARİ MİZAN",
      summaryCards: [
        { label: "Toplam Cari", value: `${filteredAccounts.length} Firma`, color: "#3b82f6" },
        { label: "Toplam Alacağımız", value: `${totalReceivable.toLocaleString("tr-TR")} ₺`, color: "#10b981" },
        { label: "Toplam Borcumuz", value: `${totalPayable.toLocaleString("tr-TR")} ₺`, color: "#ef4444" },
      ],
      headers,
      rows,
      footnote: "HKN Otomotiv ERP Cari Hesap Takip Sistemi Resmi Dökümüdür.",
    });
  };

  // Filtrelenmiş hesaplar
  const filteredAccounts = accounts.filter((a) => {
    const matchSearch =
      a.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.taxNo.includes(searchQuery);

    let matchType = true;
    if (selectedType === "RECEIVABLE") matchType = a.balance > 0;
    else if (selectedType === "PAYABLE") matchType = a.balance < 0;
    else if (selectedType !== "ALL") matchType = a.type === selectedType;

    return matchSearch && matchType;
  });

  const totalReceivables = accounts.filter((a) => a.balance > 0).reduce((acc, a) => acc + a.balance, 0);
  const totalPayables = accounts.filter((a) => a.balance < 0).reduce((acc, a) => acc + Math.abs(a.balance), 0);

  const activeCalendarAccount = useMemo(() => {
    if (!calendarModalAccount) return null;
    return accounts.find((a) => a.id === calendarModalAccount.id) || calendarModalAccount;
  }, [calendarModalAccount, accounts]);

  // 5 Yıllık Ekstre Verisi
  const ledgerData = useMemo(() => {
    if (!activeCalendarAccount) return null;
    return generate5YearLedger(
      activeCalendarAccount.id,
      activeCalendarAccount.name,
      activeCalendarAccount.balance
    );
  }, [activeCalendarAccount, accounts]);

  const activeYearSummary: YearSummary | null = useMemo(() => {
    if (!ledgerData || !calendarSelectedYear) return null;
    return ledgerData[calendarSelectedYear] || null;
  }, [ledgerData, calendarSelectedYear]);

  // Seçili ay veya tüm yılın hareket listesi
  const filteredCalendarTxs = useMemo(() => {
    if (!activeYearSummary) return [];
    let list: LedgerTransaction[] = [];

    if (calendarSelectedMonth !== null) {
      list = activeYearSummary.months[calendarSelectedMonth]?.transactions || [];
    } else {
      activeYearSummary.months.forEach((m) => {
        list.push(...m.transactions);
      });
    }

    if (calendarTxFilter !== "ALL") {
      list = list.filter((tx) => tx.type === calendarTxFilter);
    }

    if (calendarSearchText) {
      const q = calendarSearchText.toLowerCase();
      list = list.filter(
        (tx) =>
          tx.title.toLowerCase().includes(q) ||
          tx.description.toLowerCase().includes(q) ||
          tx.documentNo.toLowerCase().includes(q)
      );
    }

    return [...list].sort((a, b) => b.date.localeCompare(a.date));
  }, [activeYearSummary, calendarSelectedMonth, calendarTxFilter, calendarSearchText]);

  // Ekstre Yazdır (İzole Temiz A4 / PDF Motoru)
  const handlePrintLedger = () => {
    if (!calendarModalAccount || !activeYearSummary) return;

    const headers = ["Tarih", "Saat", "Evrak No", "İşlem Türü", "Açıklama", "Borç (TL)", "Alacak (TL)", "Bakiye (TL)"];
    const rows = filteredCalendarTxs.map((t) => [
      t.date,
      t.time,
      t.documentNo,
      t.type,
      t.description,
      t.debit > 0 ? `${t.debit.toLocaleString("tr-TR")} ₺` : "-",
      t.credit > 0 ? `${t.credit.toLocaleString("tr-TR")} ₺` : "-",
      `${t.balanceAfter.toLocaleString("tr-TR")} ₺`,
    ]);

    printDocument({
      title: `${calendarModalAccount.name} - Hesap Ekstresi`,
      subtitle: `${calendarSelectedYear} Yılı Detaylı Cari Hareket Ekstresi (${calendarSelectedMonth ? `${calendarSelectedMonth}. Ay` : "Tüm Yıl"})`,
      badge: calendarModalAccount.code,
      metaInfo: [
        { label: "Cari Kodu", value: calendarModalAccount.code },
        { label: "Vergi No", value: calendarModalAccount.taxNo || "-" },
        { label: "Telefon", value: calendarModalAccount.phone || "-" },
        { label: "Seçili Dönem", value: `${calendarSelectedYear} ${calendarSelectedMonth ? `(${calendarSelectedMonth}. Ay)` : ""}` },
      ],
      summaryCards: [
        { label: "Dönem Borç", value: `${activeYearSummary.totalDebit.toLocaleString("tr-TR")} ₺`, color: "#ef4444" },
        { label: "Dönem Alacak", value: `${activeYearSummary.totalCredit.toLocaleString("tr-TR")} ₺`, color: "#10b981" },
        { label: "Kapanış Bakiyesi", value: `${activeYearSummary.closingBalance.toLocaleString("tr-TR")} ₺`, color: "#3b82f6" },
      ],
      headers,
      rows,
      footnote: "HKN Otomotiv Resmi Cari Hesap Ekstresidir.",
    });
  };

  // Seçili Yıl Ekstresini Gerçek Excel (.xlsx) İndir
  const handleExportYearLedger = async () => {
    if (!calendarModalAccount || !activeYearSummary) return;

    const headers = ["Tarih", "Saat", "Evrak No", "İşlem Türü", "Açıklama", "Borç (TL)", "Alacak (TL)", "Kalan Bakiye (TL)"];
    const rows = filteredCalendarTxs.map((t) => [
      t.date,
      t.time,
      t.documentNo,
      t.type,
      t.description,
      t.debit,
      t.credit,
      t.balanceAfter,
    ]);

    await exportToExcel({
      filename: `HKN_Ekstre_${calendarModalAccount.code}_${calendarSelectedYear}.xlsx`,
      sheetName: `${calendarSelectedYear} Ekstre`,
      headers,
      rows,
    });

    showToast(`${calendarSelectedYear} yılı hesap ekstresi Excel (.xlsx) olarak başarıyla indirildi.`);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      {/* Toast Bildirim */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-slate-900 text-white shadow-2xl animate-in slide-in-from-bottom-5 border border-slate-700">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Üst Başlık & Butonlar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-200/80 border border-slate-300 text-slate-800 text-xs font-semibold mb-2">
            <Wallet className="w-3.5 h-3.5 text-orange-600" />
            <span>FİNANS & CARİ HESAPLAR</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 flex items-center gap-3">
            <Building2 className="w-7 h-7 text-slate-900" />
            Cari Hesap Takibi
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Yetkili oto servisleri, toptancı müşteriler ve yedek parça tedarikçileri bakiye, ödeme ve 5 yıllık geriye dönük takvim ekstresi.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Button
            type="button"
            variant="outline"
            disabled={isRefreshing}
            onClick={handleManualCloudRefresh}
            className="gap-2 text-xs font-semibold h-11 px-4 rounded-xl bg-white/80 hover:bg-white border-slate-200 text-slate-700 shadow-sm"
            title="Tüm telefonlardaki cari bakiyeleri ve hareketleri buluttan anında yeniler"
          >
            <RotateCcw className={`w-4 h-4 text-sky-600 ${isRefreshing ? "animate-spin" : ""}`} />
            <span>{isRefreshing ? "Senkronize Ediliyor..." : "Buluttan Yenile"}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() => setIsHistoryModalOpen(true)}
            className="gap-2 text-xs font-semibold h-11 px-4 rounded-xl bg-white/80 hover:bg-white border-slate-200 text-slate-700 shadow-sm relative"
          >
            <History className="w-4 h-4 text-amber-600" />
            <span>İşlem & Silme Geçmişi</span>
            {deletedLogs.length > 0 && (
              <span className="ml-1 px-2 py-0.5 text-[10px] font-black bg-rose-500 text-white rounded-full">
                {deletedLogs.length}
              </span>
            )}
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={handleExportAccounts}
            className="gap-2 text-xs font-semibold h-11 px-4 rounded-xl bg-white/80 hover:bg-white border-slate-200 text-slate-700 shadow-sm"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>Excel İndir (.xlsx)</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={handlePrintAccountsList}
            className="gap-2 text-xs font-semibold h-11 px-4 rounded-xl bg-white/80 hover:bg-white border-slate-200 text-slate-700 shadow-sm"
          >
            <Printer className="w-4 h-4 text-indigo-600" />
            <span>PDF İndir / Yazdır</span>
          </Button>

          <Button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="gap-2 text-xs font-bold h-11 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white shadow-md shadow-slate-900/10"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Yeni Cari Kart</span>
          </Button>
        </div>
      </div>

      {/* Finansal Özet Kartları (Liquid Glass) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-3xl liquid-glass-card space-y-1 min-w-0">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block truncate">Toplam Alacaklarımız</span>
          <div className="flex items-center justify-between gap-2 min-w-0">
            <span className="text-xl sm:text-2xl lg:text-3xl font-black text-emerald-700 font-mono truncate">
              +{totalReceivables.toLocaleString("tr-TR")} ₺
            </span>
            <span className="p-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex-shrink-0">
              <ArrowUpRight className="w-5 h-5" />
            </span>
          </div>
          <p className="text-[11px] text-slate-400 truncate">Servis ve müşterilerden tahsil edilecek bakiye</p>
        </div>

        <div className="p-5 rounded-3xl liquid-glass-card space-y-1 min-w-0">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block truncate">Tedarikçi Borçlarımız</span>
          <div className="flex items-center justify-between gap-2 min-w-0">
            <span className="text-xl sm:text-2xl lg:text-3xl font-black text-rose-600 font-mono truncate">
              -{totalPayables.toLocaleString("tr-TR")} ₺
            </span>
            <span className="p-2 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 flex-shrink-0">
              <ArrowDownRight className="w-5 h-5" />
            </span>
          </div>
          <p className="text-[11px] text-slate-400 truncate">Parça üretici ve distribütörlerine ödenecek</p>
        </div>

        <div className="p-5 rounded-3xl liquid-glass-card space-y-1 min-w-0">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block truncate">Net Cari Pozisyon</span>
          <div className="flex items-center justify-between gap-2 min-w-0">
            <span className="text-xl sm:text-2xl lg:text-3xl font-black text-slate-900 font-mono truncate">
              {(totalReceivables - totalPayables).toLocaleString("tr-TR")} ₺
            </span>
            <span className="p-2 rounded-xl bg-slate-100 text-slate-800 border border-slate-200 flex-shrink-0">
              <CreditCard className="w-5 h-5" />
            </span>
          </div>
          <p className="text-[11px] text-slate-400 truncate">Aktif {accounts.length} kayıtlı ticari cari kart</p>
        </div>
      </div>

      {/* Arama ve Filtre */}
      <div className="p-4 rounded-2xl liquid-glass-card space-y-3">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-96">
            <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
            <Input
              placeholder="Firma ünvanı, cari kodu veya vergi no ara..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 h-10 text-xs liquid-glass-input rounded-xl text-slate-900 placeholder:text-slate-400"
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: "ALL", label: "Tümü" },
              { id: "RECEIVABLE", label: "+ Alacaklarımız" },
              { id: "PAYABLE", label: "- Borçlarımız" },
              { id: "YETKILI_SERVIS", label: "Oto Servisleri" },
              { id: "TEDARIKCI", label: "Tedarikçiler" },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedType(item.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  selectedType === item.id
                    ? "bg-slate-900 text-white shadow-sm"
                    : "bg-white/60 text-slate-600 hover:bg-white border border-slate-200/60"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Cari Tablosu */}
      <div className="rounded-3xl liquid-glass-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/80 border-b border-slate-200/70 text-xs font-bold text-slate-600">
              <tr>
                <th className="px-5 py-3.5">Cari Kodu & Firma</th>
                <th className="px-5 py-3.5">Cari Tipi</th>
                <th className="px-5 py-3.5">Vergi No</th>
                <th className="px-5 py-3.5">Telefon</th>
                <th className="px-5 py-3.5">Bakiye Durumu</th>
                <th className="px-5 py-3.5 text-right">Hızlı İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAccounts.map((acc) => {
                const isReceivable = acc.balance > 0;
                const isPayable = acc.balance < 0;

                return (
                  <tr key={acc.id} className="hover:bg-white/90 transition-colors">
                    <td className="px-5 py-4">
                      <span className="font-extrabold text-slate-900 block">{acc.name}</span>
                      <span className="text-xs font-mono text-slate-500 font-semibold">{acc.code}</span>
                    </td>
                    <td className="px-5 py-4">
                      <span className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${
                        acc.type === "YETKILI_SERVIS" ? "bg-blue-50 text-blue-800 border border-blue-200" :
                        acc.type === "TOPTAN_MUSTERI" ? "bg-purple-50 text-purple-800 border border-purple-200" :
                        "bg-amber-50 text-amber-800 border border-amber-200"
                      }`}>
                        {acc.type === "YETKILI_SERVIS" ? "Yetkili Servis" : acc.type === "TOPTAN_MUSTERI" ? "Toptan Müşteri" : "Parça Tedarikçisi"}
                      </span>
                    </td>
                    <td className="px-5 py-4 font-mono text-xs text-slate-600">
                      {acc.taxNo}
                    </td>
                    <td className="px-5 py-4 font-mono text-xs text-slate-600">
                      {acc.phone}
                    </td>
                    <td className="px-5 py-4 font-mono">
                      <span className={`text-base font-black ${
                        isReceivable ? "text-emerald-700" : isPayable ? "text-rose-600" : "text-slate-600"
                      }`}>
                        {acc.balance.toLocaleString("tr-TR")} ₺
                      </span>
                      <span className="block text-[10px] text-slate-400 font-sans">
                        {isReceivable ? "Alacağımız Var" : isPayable ? "Borcumuz Var" : "Hesap Dengede"}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                        {/* 5 YILLIK TAKVİM & EKSTRE */}
                        <Button
                          size="sm"
                          onClick={() => {
                            setCalendarModalAccount(acc);
                            setCalendarSelectedYear(2026);
                            setCalendarSelectedMonth(null);
                          }}
                          className="h-8 px-2.5 text-xs font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg shadow-sm gap-1"
                          title="5 Yıllık Geriye Dönük Takvim & Ekstre"
                        >
                          <CalendarDays className="w-3.5 h-3.5 text-indigo-600" />
                          <span className="hidden sm:inline">5 Yıllık Takvim</span>
                        </Button>

                        {/* WHATSAPP EKSTRE / MUTABAKAT */}
                        <Button
                          size="sm"
                          onClick={() => shareAccountStatementWhatsApp(acc)}
                          className="h-8 px-2.5 text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg shadow-sm gap-1"
                          title="Güncel bakiye ve mutabakat özetini WhatsApp'tan gönder"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="hidden xl:inline">WhatsApp</span>
                        </Button>

                        {/* ÖDEME EKLE */}
                        <Button
                          size="sm"
                          onClick={() => {
                            setPaymentType("TAHSILAT");
                            setPaymentModalAccount(acc);
                          }}
                          className="h-8 px-2.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-sm gap-1"
                          title="Ödeme veya Tahsilat Ekle"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Ödeme</span>
                        </Button>

                        {/* BAKİYE DÜŞ */}
                        <Button
                          size="sm"
                          onClick={() => {
                            setDeductModalAccount(acc);
                            setDeductAmount(1000);
                            setDeductDesc("");
                          }}
                          className="h-8 px-2.5 text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg shadow-sm gap-1"
                          title="İskonto veya Tahsilat ile Bakiye Düş"
                        >
                          <Scissors className="w-3.5 h-3.5 text-amber-600" />
                          <span>Bakiye Düş</span>
                        </Button>

                        {/* CARİ SIFIRLA */}
                        <Button
                          size="sm"
                          onClick={() => {
                            setResetModalAccount(acc);
                            setResetReason("Yıl Sonu Mutabakat & Hesap Kapatma");
                            setResetNote("");
                          }}
                          className="h-8 px-2 text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg shadow-sm gap-1"
                          title="Bakiyeyi 0 ₺ Yap (Hesap Kapatma)"
                        >
                          <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                          <span className="hidden sm:inline">Sıfırla</span>
                        </Button>

                        {/* DÜZENLE */}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleOpenEdit(acc)}
                          className="h-8 px-2 text-xs font-bold text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg"
                          title="Cari Bilgilerini Düzenle"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </Button>

                        {/* CARİ SİL */}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setDeleteAccountTarget(acc);
                            setDeleteAccountAuthName("");
                          }}
                          className="h-8 px-2 text-xs font-bold text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                          title="Cari Kartını Kalıcı Olarak Sil (Yetkili İsim-Soyisim Onaylı)"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* 5 YILLIK GERİYE DÖNÜK TAKVİM & EKSTRE MODALI */}
      {/* ------------------------------------------------------------- */}
      {activeCalendarAccount && activeYearSummary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-md animate-in fade-in-50">
          <div className="relative w-full max-w-5xl rounded-3xl bg-white shadow-2xl border border-slate-200 p-4 sm:p-6 space-y-5 my-auto max-h-[92vh] overflow-y-auto flex flex-col">
            
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-3 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex-shrink-0">
                  <Calendar className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono font-bold text-slate-500">{activeCalendarAccount.code}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {activeCalendarAccount.type === "TEDARIKCI" ? "Tedarikçi" : "Müşteri / Servis"}
                    </span>
                  </div>
                  <h2 className="text-lg sm:text-xl font-black text-slate-900 break-words">{activeCalendarAccount.name}</h2>
                  <p className="text-xs text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                    <span>Vergi No: {activeCalendarAccount.taxNo}</span>
                    <span>•</span>
                    <span>Tel: {activeCalendarAccount.phone}</span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto">
                <div className="px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-right">
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">Güncel Bakiye</span>
                  <span className={`text-base font-black font-mono ${
                    activeCalendarAccount.balance > 0 ? "text-emerald-700" : activeCalendarAccount.balance < 0 ? "text-rose-600" : "text-slate-800"
                  }`}>
                    {activeCalendarAccount.balance.toLocaleString("tr-TR")} ₺
                  </span>
                </div>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleExportYearLedger}
                  className="h-10 px-3 rounded-xl gap-1.5 text-xs font-bold text-slate-700 border-slate-200 hover:bg-slate-50"
                  title="CSV Formatında İndir"
                >
                  <Download className="w-4 h-4 text-slate-500" />
                  <span className="hidden sm:inline">Excel / CSV</span>
                </Button>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={handlePrintLedger}
                  className="h-10 px-3 rounded-xl gap-1.5 text-xs font-bold text-slate-700 border-slate-200 hover:bg-slate-50"
                  title="Ekstreyi Yazdır"
                >
                  <Printer className="w-4 h-4 text-slate-500" />
                  <span className="hidden sm:inline">Yazdır</span>
                </Button>

                <button
                  type="button"
                  onClick={() => setCalendarModalAccount(null)}
                  className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Yıl Seçim Sekmeleri (Son 5 Yıl: 2026 - 2022) */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
              <div className="flex items-center gap-1.5 overflow-x-auto py-1 max-w-full">
                <span className="text-xs font-bold text-slate-500 mr-2 flex items-center gap-1 whitespace-nowrap">
                  <History className="w-3.5 h-3.5" />
                  <span>Dönem Seçimi:</span>
                </span>
                {[2026, 2025, 2024, 2023, 2022].map((yr) => {
                  const isSelected = calendarSelectedYear === yr;
                  return (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => {
                        setCalendarSelectedYear(yr);
                        setCalendarSelectedMonth(null);
                      }}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 whitespace-nowrap ${
                        isSelected
                          ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200"
                      }`}
                    >
                      <span>{yr}</span>
                      {yr === 2026 && (
                        <span className="px-1.5 py-0.2 rounded text-[9px] bg-white/20 uppercase font-bold">Cari Yıl</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {calendarSelectedMonth !== null && (
                <button
                  type="button"
                  onClick={() => setCalendarSelectedMonth(null)}
                  className="text-xs font-bold text-indigo-600 hover:text-indigo-800 hover:underline px-2 py-1 flex items-center gap-1"
                >
                  <span>← Tüm 12 Ayı Göster</span>
                </button>
              )}
            </div>

            {/* Yıllık Özet İstatistik Kartları */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                <span className="text-[10px] font-bold text-slate-500 uppercase block">Yıl Başı Devir</span>
                <span className="text-base font-black font-mono text-slate-800">
                  {activeYearSummary.openingBalance.toLocaleString("tr-TR")} ₺
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-blue-50 border border-blue-200">
                <span className="text-[10px] font-bold text-blue-600 uppercase block flex items-center gap-1">
                  <TrendingUp className="w-3 h-3" /> Toplam Satış (Borç)
                </span>
                <span className="text-base font-black font-mono text-blue-800">
                  +{activeYearSummary.totalDebit.toLocaleString("tr-TR")} ₺
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
                <span className="text-[10px] font-bold text-emerald-600 uppercase block flex items-center gap-1">
                  <TrendingDown className="w-3 h-3" /> Toplam Tahsilat / Düşüm
                </span>
                <span className="text-base font-black font-mono text-emerald-800">
                  -{activeYearSummary.totalCredit.toLocaleString("tr-TR")} ₺
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-slate-900 text-white">
                <span className="text-[10px] font-bold text-slate-300 uppercase block">
                  {calendarSelectedYear === 2026 ? "Dönem Sonu Bakiye" : "Yıl Kapanış Bakiyesi"}
                </span>
                <span className="text-base font-black font-mono text-white">
                  {activeYearSummary.closingBalance.toLocaleString("tr-TR")} ₺
                </span>
              </div>
            </div>

            {/* 12 Aylık Takvim Görünümü (Grid) */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <CalendarDays className="w-4 h-4 text-indigo-600 flex-shrink-0" />
                  <span>{calendarSelectedYear} Yılı 12 Aylık Hareket Takvimi (Aya Tıklayarak Detayını Açın)</span>
                </span>
                {calendarSelectedMonth !== null && (
                  <span className="text-xs font-bold text-indigo-600 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-200">
                    Filtre: {activeYearSummary.months[calendarSelectedMonth].monthName} {calendarSelectedYear}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
                {activeYearSummary.months.map((m, idx) => {
                  const isCurrentSelected = calendarSelectedMonth === idx;
                  const hasTx = m.transactionCount > 0;

                  return (
                    <button
                      key={m.monthIndex}
                      type="button"
                      onClick={() => setCalendarSelectedMonth(isCurrentSelected ? null : idx)}
                      className={`p-2 sm:p-2.5 rounded-2xl border text-left transition-all relative overflow-hidden flex flex-col justify-between ${
                        isCurrentSelected
                          ? "bg-indigo-50/90 border-indigo-500 shadow-md ring-2 ring-indigo-500/20"
                          : hasTx
                          ? "bg-white hover:bg-slate-50 border-slate-200 hover:border-indigo-300 shadow-sm"
                          : "bg-slate-50/60 border-slate-100 opacity-60 hover:opacity-100"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="text-xs font-black text-slate-900 truncate">{m.monthName}</span>
                        {hasTx ? (
                          <span className="text-[9px] sm:text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-700 whitespace-nowrap">
                            {m.transactionCount} İşlem
                          </span>
                        ) : (
                          <span className="text-[9px] text-slate-400 whitespace-nowrap">İşlem Yok</span>
                        )}
                      </div>

                      {hasTx ? (
                        <div className="space-y-0.5 text-[10px] sm:text-[11px] font-mono w-full">
                          <div className="flex justify-between items-center text-blue-700 gap-1">
                            <span className="font-sans text-[8px] sm:text-[9px] text-slate-400">Satış:</span>
                            <span className="truncate">+{m.totalDebit.toLocaleString("tr-TR")} ₺</span>
                          </div>
                          <div className="flex justify-between items-center text-emerald-700 gap-1">
                            <span className="font-sans text-[8px] sm:text-[9px] text-slate-400">Tahsil:</span>
                            <span className="truncate">-{m.totalCredit.toLocaleString("tr-TR")} ₺</span>
                          </div>
                          <div className="flex justify-between items-center font-bold text-slate-900 border-t border-slate-100 pt-0.5 gap-1">
                            <span className="font-sans text-[8px] sm:text-[9px] text-slate-400">Bakiye:</span>
                            <span className="truncate">{m.closingBalance.toLocaleString("tr-TR")} ₺</span>
                          </div>
                        </div>
                      ) : (
                        <div className="py-2 text-center text-[10px] text-slate-400">
                          Hareket bulunmuyor
                        </div>
                      )}

                      {isCurrentSelected && (
                        <div className="absolute top-1 right-1 w-2 h-2 rounded-full bg-indigo-600 animate-pulse" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Detaylı Hareketler Tablosu (Scrollable) */}
            <div className="flex flex-col space-y-2 border-t border-slate-100 pt-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black text-slate-900">
                    {calendarSelectedMonth !== null
                      ? `${activeYearSummary.months[calendarSelectedMonth].monthName} ${calendarSelectedYear} Hareketleri (${filteredCalendarTxs.length})`
                      : `${calendarSelectedYear} Tüm Yıl Hareketleri (${filteredCalendarTxs.length})`}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 sm:w-60 min-w-[160px]">
                    <Search className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-slate-400" />
                    <Input
                      placeholder="Evrak, parça veya açıklama..."
                      value={calendarSearchText}
                      onChange={(e) => setCalendarSearchText(e.target.value)}
                      className="pl-8 h-8 text-xs rounded-xl"
                    />
                  </div>

                  <select
                    value={calendarTxFilter}
                    onChange={(e) => setCalendarTxFilter(e.target.value)}
                    className="h-8 rounded-xl border border-slate-200 px-2.5 text-xs text-slate-700 outline-none bg-white font-semibold"
                  >
                    <option value="ALL">Tüm Hareketler</option>
                    <option value="SATIS">Yalnız Satışlar</option>
                    <option value="TAHSILAT">Yalnız Tahsilatlar</option>
                    <option value="BAKIYE_DUSUMU">Bakiye Düşümleri</option>
                    <option value="CARI_SIFIRLAMA">Sıfırlamalar</option>
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto overflow-y-auto max-h-64 border border-slate-200 rounded-2xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 font-bold text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5">Tarih & Saat</th>
                      <th className="px-3 py-2.5">Evrak / Belge No</th>
                      <th className="px-3 py-2.5">İşlem Türü</th>
                      <th className="px-3 py-2.5">Açıklama</th>
                      <th className="px-3 py-2.5 text-right">Borç (+Satış)</th>
                      <th className="px-3 py-2.5 text-right">Alacak (-Tahsil)</th>
                      <th className="px-3 py-2.5 text-right">Kalan Bakiye</th>
                      <th className="px-3 py-2.5 text-center">İşlem</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {filteredCalendarTxs.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-slate-400 font-sans">
                          Bu dönem veya filtrede herhangi bir işlem hareketi bulunamadı.
                        </td>
                      </tr>
                    ) : (
                      filteredCalendarTxs.map((tx) => {
                        const isSale = tx.type === "SATIS";
                        const isDeduction = tx.type === "BAKIYE_DUSUMU";
                        const isReset = tx.type === "CARI_SIFIRLAMA";
                        const isCollection = tx.type === "TAHSILAT";

                        return (
                          <tr key={tx.id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="px-3 py-2 text-slate-700 whitespace-nowrap">
                              <span>{tx.date}</span>
                              <span className="text-[10px] text-slate-400 ml-1.5">{tx.time}</span>
                            </td>
                            <td className="px-3 py-2 font-bold text-slate-800 whitespace-nowrap">
                              {tx.documentNo}
                            </td>
                            <td className="px-3 py-2 font-sans whitespace-nowrap">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                isSale ? "bg-blue-50 text-blue-800 border border-blue-200" :
                                isCollection ? "bg-emerald-50 text-emerald-800 border border-emerald-200" :
                                isDeduction ? "bg-amber-50 text-amber-800 border border-amber-200" :
                                isReset ? "bg-rose-50 text-rose-800 border border-rose-200" :
                                "bg-slate-100 text-slate-700"
                              }`}>
                                {isSale ? "Satış Faturası" :
                                 isCollection ? "Tahsilat" :
                                 isDeduction ? "Bakiye Düşümü" :
                                 isReset ? "Cari Sıfırlama" : "Ödeme"}
                              </span>
                            </td>
                            <td className="px-3 py-2 font-sans text-slate-700 max-w-xs truncate" title={tx.description}>
                              <span className="font-semibold">{tx.title}</span>
                              <span className="text-[10px] text-slate-400 block truncate">{tx.description}</span>
                            </td>
                            <td className="px-3 py-2 text-right font-bold text-blue-700 whitespace-nowrap">
                              {tx.debit > 0 ? `+${tx.debit.toLocaleString("tr-TR")} ₺` : "-"}
                            </td>
                            <td className="px-3 py-2 text-right font-bold text-emerald-700 whitespace-nowrap">
                              {tx.credit > 0 ? `-${tx.credit.toLocaleString("tr-TR")} ₺` : "-"}
                            </td>
                            <td className="px-3 py-2 text-right font-black text-slate-900 whitespace-nowrap">
                              {tx.balanceAfter.toLocaleString("tr-TR")} ₺
                            </td>
                            <td className="px-3 py-2 text-center whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteModalTx(tx);
                                  setDeleteAuthorizedName("");
                                }}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                                title="Bu cari hareketini sil (Yetkili İsim-Soyisim Onayı Gerekir)"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Alt Kısım Hızlı Butonlar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => {
                    setPaymentType("TAHSILAT");
                    setPaymentModalAccount(calendarModalAccount);
                  }}
                  className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Ödeme / Tahsilat Ekle</span>
                </Button>

                <Button
                  size="sm"
                  onClick={() => {
                    setDeductModalAccount(calendarModalAccount);
                    setDeductAmount(1000);
                    setDeductDesc("");
                  }}
                  className="h-9 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-xs font-bold gap-1.5"
                >
                  <Scissors className="w-3.5 h-3.5 text-amber-600" />
                  <span>Bakiye Düş</span>
                </Button>

                <Button
                  size="sm"
                  onClick={() => {
                    setResetModalAccount(calendarModalAccount);
                    setResetReason("Yıl Sonu Mutabakat & Hesap Kapatma");
                    setResetNote("");
                  }}
                  className="h-9 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                  <span>Cariyi Sıfırla</span>
                </Button>
              </div>

              <Button
                type="button"
                variant="outline"
                onClick={() => setCalendarModalAccount(null)}
                className="h-9 px-4 rounded-xl text-xs font-bold text-slate-700"
              >
                Pencereyi Kapat
              </Button>
            </div>

          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* BAKİYE DÜŞ MODALI */}
      {/* ------------------------------------------------------------- */}
      {deductModalAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-white shadow-2xl border border-slate-200 p-6 sm:p-8 space-y-5">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700">
                  <Scissors className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-mono font-bold text-slate-500">{deductModalAccount.code}</span>
                  <h3 className="text-lg font-black text-slate-900">{deductModalAccount.name}</h3>
                  <p className="text-xs text-slate-500">Cari Bakiyesinden İskonto / Düşüm Yap</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeductModalAccount(null)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Bakiye Durum Kartı */}
            <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-1">
              <div className="flex justify-between items-center text-xs">
                <span className="text-amber-800 font-bold">Mevcut Cari Bakiyesi:</span>
                <span className="font-mono font-black text-amber-900 text-sm">
                  {deductModalAccount.balance.toLocaleString("tr-TR")} ₺
                </span>
              </div>
              {deductAmount && Number(deductAmount) > 0 && (
                <div className="flex justify-between items-center text-xs pt-1 border-t border-amber-200/60">
                  <span className="text-slate-600 font-semibold">İşlem Sonrası Kalan:</span>
                  <span className="font-mono font-black text-slate-900 text-sm">
                    {(deductModalAccount.balance - Number(deductAmount)).toLocaleString("tr-TR")} ₺
                  </span>
                </div>
              )}
            </div>

            <form onSubmit={handleDeductBalanceSubmit} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Düşülecek Tutar (TL) *</label>
                <Input
                  type="number"
                  min="1"
                  step="any"
                  value={deductAmount}
                  onChange={(e) => setDeductAmount(e.target.value === "" ? "" : Number(e.target.value))}
                  placeholder="Örn: 2500"
                  className="h-11 text-lg font-black font-mono text-amber-900 rounded-xl"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Düşüm Nedeni *</label>
                <select
                  value={deductReason}
                  onChange={(e) => setDeductReason(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs text-slate-800 outline-none bg-white font-semibold"
                >
                  <option value="İskonto / Fiyat İndirimi">İskonto / Fiyat İndirimi</option>
                  <option value="Elden / Harici Tahsilat">Elden / Harici Tahsilat Yapıldı</option>
                  <option value="Karşılıklı Mahsuplaşma">Karşılıklı Mahsuplaşma (Takas)</option>
                  <option value="Hatalı Bakiye Düzeltmesi">Hatalı Bakiye Düzeltmesi</option>
                  <option value="Müşteri Memnuniyeti / İkram">Müşteri Memnuniyeti / Özel İkram</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Açıklama / Fatura & Evrak No</label>
                <Input
                  placeholder="Örn: 2026/03 İskonto Protokolü gereğince düşüldü"
                  value={deductDesc}
                  onChange={(e) => setDeductDesc(e.target.value)}
                  className="h-10 text-xs rounded-xl"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-slate-200">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDeductModalAccount(null)}
                  className="w-1/2 h-11 rounded-xl bg-white border-slate-200"
                >
                  Vazgeç
                </Button>
                <Button
                  type="submit"
                  className="w-1/2 h-11 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold"
                >
                  Bakiyeden Düş
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* CARİ SIFIRLAMA MODALI */}
      {/* ------------------------------------------------------------- */}
      {resetModalAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-white shadow-2xl border border-slate-200 p-6 sm:p-8 space-y-5">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-mono font-bold text-slate-500">{resetModalAccount.code}</span>
                  <h3 className="text-lg font-black text-slate-900">Cari Hesabı Sıfırla</h3>
                  <p className="text-xs text-rose-600 font-semibold">Hesap Kapatma & Mutabakat</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResetModalAccount(null)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 space-y-2">
              <div className="flex items-center gap-2 text-rose-800 font-bold text-xs">
                <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                <span>Dikkat: Bu işlem cari bakiyesini 0 ₺ yapacaktır.</span>
              </div>
              <p className="text-xs text-slate-600">
                <strong>{resetModalAccount.name}</strong> firmasına ait güncel{" "}
                <strong className="text-rose-700 font-mono text-sm">{resetModalAccount.balance.toLocaleString("tr-TR")} ₺</strong>{" "}
                tutarındaki bakiye tamamen kapatılıp sıfırlanacaktır.
              </p>
            </div>

            <form onSubmit={handleResetAccountSubmit} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Sıfırlama / Kapatma Gerekçesi *</label>
                <select
                  value={resetReason}
                  onChange={(e) => setResetReason(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs text-slate-800 outline-none bg-white font-semibold"
                >
                  <option value="Yıl Sonu Mutabakat & Hesap Kapatma">Yıl Sonu Mutabakat & Hesap Kapatma</option>
                  <option value="Nakit Tahsil Edildi ve Kapatıldı">Nakit Tahsil Edildi ve Kapatıldı</option>
                  <option value="Banka Havalesi İle Tam Kapatıldı">Banka Havalesi İle Tam Kapatıldı</option>
                  <option value="Barter / Karşılıklı Mal Takası">Barter / Karşılıklı Mal Takası</option>
                  <option value="Şüpheli Alacak / Zarar Kapatma">Şüpheli Alacak / Zarar Kapatma</option>
                  <option value="Diğer Anlaşmalı Kapatma">Diğer Anlaşmalı Kapatma</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Açıklama / Mutabakat Notu</label>
                <Input
                  placeholder="Örn: Islak imzalı mutabakat mektubu ile hesap kapatıldı"
                  value={resetNote}
                  onChange={(e) => setResetNote(e.target.value)}
                  className="h-10 text-xs rounded-xl"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-slate-200">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setResetModalAccount(null)}
                  className="w-1/2 h-11 rounded-xl bg-white border-slate-200"
                >
                  Vazgeç
                </Button>
                <Button
                  type="submit"
                  className="w-1/2 h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold"
                >
                  Evet, Cariyi Sıfırla (0 ₺)
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* ÖDEME EKLE MODALI */}
      {/* ------------------------------------------------------------- */}
      {paymentModalAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl liquid-glass-modal p-6 sm:p-8 space-y-5">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <span className="text-xs font-mono font-bold text-slate-500">{paymentModalAccount.code}</span>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">{paymentModalAccount.name}</h3>
                <p className="text-xs text-slate-500 mt-1 font-mono">
                  Mevcut Bakiye: <strong>{paymentModalAccount.balance.toLocaleString("tr-TR")} ₺</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModalAccount(null)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handlePaymentSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-2 p-1.5 rounded-xl bg-slate-100">
                <button
                  type="button"
                  onClick={() => setPaymentType("TAHSILAT")}
                  className={`py-2 rounded-lg text-xs font-bold transition-all ${
                    paymentType === "TAHSILAT" ? "bg-emerald-700 text-white shadow-sm" : "text-slate-600"
                  }`}
                >
                  Tahsilat Al (+ Para Girişi)
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentType("ODEME")}
                  className={`py-2 rounded-lg text-xs font-bold transition-all ${
                    paymentType === "ODEME" ? "bg-slate-900 text-white shadow-sm" : "text-slate-600"
                  }`}
                >
                  Ödeme Yap (- Para Çıkışı)
                </button>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">İşlem Tutarı (TL) *</label>
                <Input
                  type="number"
                  min="1"
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value === "" ? "" : Number(e.target.value))}
                  className="h-11 liquid-glass-input text-lg font-black font-mono text-slate-900 rounded-xl"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Açıklama / Belge No</label>
                <Input
                  placeholder="Örn: Havale / Nakit Tahsilat Makbuzu"
                  value={paymentDesc}
                  onChange={(e) => setPaymentDesc(e.target.value)}
                  className="h-10 liquid-glass-input text-xs rounded-xl"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-slate-200">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPaymentModalAccount(null)}
                  className="w-1/2 h-11 rounded-xl bg-white border-slate-200"
                >
                  Vazgeç
                </Button>
                <Button
                  type="submit"
                  className="w-1/2 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                >
                  Ödemeyi Kaydet
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* CARİ DÜZENLE MODALI */}
      {/* ------------------------------------------------------------- */}
      {editModalAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl liquid-glass-modal p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <span className="text-xs font-mono font-bold text-slate-500">{editModalAccount.code}</span>
                <h3 className="text-lg font-bold text-slate-900">Cari Kartı Düzenle</h3>
                <p className="text-xs text-slate-500">Cari bilgileri ve bakiye düzeltme</p>
              </div>
              <button
                type="button"
                onClick={() => setEditModalAccount(null)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditAccountSubmit} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Firma Resmi Ünvanı *</label>
                <Input
                  required
                  value={editAcc.name}
                  onChange={(e) => setEditAcc({ ...editAcc, name: e.target.value })}
                  className="h-10 liquid-glass-input text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Cari Tipi</label>
                  <select
                    value={editAcc.type}
                    onChange={(e) => setEditAcc({ ...editAcc, type: e.target.value as AccountItem["type"] })}
                    className="w-full h-10 rounded-xl liquid-glass-input px-3 text-xs text-slate-800 outline-none"
                  >
                    <option value="YETKILI_SERVIS">Yetkili / Özel Servis</option>
                    <option value="TOPTAN_MUSTERI">Toptan Müşteri</option>
                    <option value="TEDARIKCI">Parça Tedarikçisi</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Vergi / TC No</label>
                  <Input
                    value={editAcc.taxNo}
                    onChange={(e) => setEditAcc({ ...editAcc, taxNo: e.target.value })}
                    className="h-10 liquid-glass-input text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Telefon</label>
                  <Input
                    value={editAcc.phone}
                    onChange={(e) => setEditAcc({ ...editAcc, phone: e.target.value })}
                    className="h-10 liquid-glass-input text-xs font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Güncel Bakiye (TL)</label>
                  <Input
                    type="number"
                    value={editAcc.balance}
                    onChange={(e) => setEditAcc({ ...editAcc, balance: Number(e.target.value) })}
                    className="h-10 liquid-glass-input text-xs font-mono font-bold"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-3 border-t border-slate-200">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditModalAccount(null)}
                  className="w-1/2 h-11 rounded-xl bg-white border-slate-200"
                >
                  Vazgeç
                </Button>
                <Button
                  type="submit"
                  className="w-1/2 h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold"
                >
                  Değişiklikleri Kaydet
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* YENİ CARİ KART EKLEME MODALI */}
      {/* ------------------------------------------------------------- */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl liquid-glass-modal p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Yeni Cari Kart Aç</h3>
                <p className="text-xs text-slate-500">Müşteri, servis veya tedarikçi tanımlayın</p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddAccountSubmit} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Firma Resmi Ünvanı *</label>
                <Input
                  required
                  placeholder="Firma / cari unvanını giriniz"
                  value={newAcc.name}
                  onChange={(e) => setNewAcc({ ...newAcc, name: e.target.value })}
                  className="h-10 liquid-glass-input text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Cari Tipi</label>
                  <select
                    value={newAcc.type}
                    onChange={(e) => setNewAcc({ ...newAcc, type: e.target.value as AccountItem["type"] })}
                    className="w-full h-10 rounded-xl liquid-glass-input px-3 text-xs text-slate-800 outline-none"
                  >
                    <option value="YETKILI_SERVIS">Yetkili / Özel Servis</option>
                    <option value="TOPTAN_MUSTERI">Toptancı Müşteri</option>
                    <option value="TEDARIKCI">Parça Tedarikçisi</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Vergi / TC No</label>
                  <Input
                    placeholder="10 veya 11 haneli no"
                    value={newAcc.taxNo}
                    onChange={(e) => setNewAcc({ ...newAcc, taxNo: e.target.value })}
                    className="h-10 liquid-glass-input text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Telefon</label>
                  <Input
                    placeholder="05XX XXX XX XX"
                    value={newAcc.phone}
                    onChange={(e) => setNewAcc({ ...newAcc, phone: e.target.value })}
                    className="h-10 liquid-glass-input text-xs font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Açılış Bakiyesi (TL)</label>
                  <Input
                    type="number"
                    value={newAcc.initialBalance}
                    onChange={(e) => setNewAcc({ ...newAcc, initialBalance: e.target.value === "" ? "" : Number(e.target.value) })}
                    className="h-10 liquid-glass-input text-xs font-mono"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-3 border-t border-slate-200">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsAddModalOpen(false)}
                  className="w-1/2 h-11 rounded-xl bg-white border-slate-200"
                >
                  Vazgeç
                </Button>
                <Button
                  type="submit"
                  className="w-1/2 h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold"
                >
                  Cariyi Kaydet
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* CARİ HAREKETİ SİLME ONAY MODALI (İSİM SOYİSİM DOĞRULAMALI) */}
      {/* ------------------------------------------------------------- */}
      {deleteModalTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-white shadow-2xl border border-rose-200 p-6 sm:p-8 space-y-5">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-mono font-bold text-slate-400">{deleteModalTx.documentNo}</span>
                  <h3 className="text-lg font-black text-slate-900">Cari Hareketini Sil</h3>
                  <p className="text-xs text-rose-600 font-semibold">Yetkili Onayı Gerektirir</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDeleteModalTx(null);
                  setDeleteAuthorizedName("");
                }}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Tarih / Saat:</span>
                <span className="font-mono font-bold text-slate-800">{deleteModalTx.date} {deleteModalTx.time}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">İşlem Başlığı:</span>
                <span className="font-bold text-slate-800 truncate max-w-[200px]">{deleteModalTx.title}</span>
              </div>
              <div className="flex justify-between items-center border-t border-slate-200 pt-2 font-mono">
                <span className="text-slate-600">İşlem Tutarı:</span>
                <span className="font-black text-rose-700 text-sm">
                  {deleteModalTx.debit > 0
                    ? `+${deleteModalTx.debit.toLocaleString("tr-TR")} ₺ (Borç)`
                    : `-${deleteModalTx.credit.toLocaleString("tr-TR")} ₺ (Alacak)`}
                </span>
              </div>
            </div>

            <form onSubmit={handleDeleteTransactionSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-800 flex items-center justify-between">
                  <span>Silme İşlemini Onaylayan Yetkili Adı Soyadı *</span>
                  <span className="text-[10px] text-rose-600 font-normal">Zorunlu Alan</span>
                </label>
                <Input
                  autoFocus
                  required
                  placeholder="Yetkili ad ve soyadını giriniz"
                  value={deleteAuthorizedName}
                  onChange={(e) => setDeleteAuthorizedName(e.target.value)}
                  className="h-11 rounded-xl text-xs font-semibold border-slate-300 focus:border-rose-500 focus:ring-rose-500/20"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-800 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-slate-500" />
                    <span>Silme Güvenlik Şifresi *</span>
                  </span>
                  <span className="text-[10px] text-slate-400">Varsayılan: 5858</span>
                </label>
                <Input
                  required
                  type="password"
                  placeholder="Silme şifresini giriniz..."
                  value={deleteTxPin}
                  onChange={(e) => {
                    setDeleteTxPin(e.target.value);
                    if (deleteTxPinError) setDeleteTxPinError(null);
                  }}
                  className="h-11 rounded-xl text-xs font-mono font-bold border-slate-300 focus:border-rose-500 focus:ring-rose-500/20"
                />
                <p className="text-[10px] text-slate-500">
                  Bu hareket silindiğinde ilgili tutar cari bakiyesine otomatik olarak yansıtılacak ve işlem günlüğüne kaydedilecektir.
                </p>
              </div>

              {deleteTxPinError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700">
                  {deleteTxPinError}
                </div>
              )}

              <div className="flex gap-2 pt-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setDeleteModalTx(null);
                    setDeleteAuthorizedName("");
                    setDeleteTxPin("");
                    setDeleteTxPinError(null);
                  }}
                  className="w-1/2 h-11 rounded-xl bg-white border-slate-200 text-xs font-bold"
                >
                  Vazgeç
                </Button>
                <Button
                  type="submit"
                  disabled={deleteAuthorizedName.trim().length < 3 || !deleteTxPin.trim()}
                  className="w-1/2 h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
                >
                  Hareketi Onayla ve Sil
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* ------------------------------------------------------------- */}
      {/* CARİ KARTINI SİLME ONAY MODALI (İSİM SOYİSİM DOĞRULAMALI) */}
      {/* ------------------------------------------------------------- */}
      {deleteAccountTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-white shadow-2xl border border-rose-200 p-6 sm:p-8 space-y-5">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-mono font-bold text-slate-400">{deleteAccountTarget.code}</span>
                  <h3 className="text-lg font-black text-slate-900">Cari Hesabı Sil</h3>
                  <p className="text-xs text-rose-600 font-semibold">Yetkili Onayı Gerektirir</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDeleteAccountTarget(null);
                  setDeleteAccountAuthName("");
                }}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-rose-50/60 border border-rose-100 space-y-2 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-slate-600">Cari Adı:</span>
                <span className="font-bold text-slate-900">{deleteAccountTarget.name}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-600">Cari Tipi:</span>
                <span className="font-semibold text-slate-800">{deleteAccountTarget.type}</span>
              </div>
              <div className="flex justify-between items-center border-t border-rose-200/60 pt-2 font-mono">
                <span className="text-slate-600">Mevcut Bakiye:</span>
                <span className="font-black text-slate-900 text-sm">
                  {deleteAccountTarget.balance.toLocaleString("tr-TR")} ₺
                </span>
              </div>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <span>Bu cari hesap sistemden ve veritabanından kalıcı olarak silinecektir. Bu işlem geri alınamaz.</span>
            </div>

            <form onSubmit={handleDeleteAccountSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-800 flex items-center justify-between">
                  <span>Silme İşlemini Onaylayan Yetkili Adı Soyadı *</span>
                  <span className="text-[10px] text-rose-600 font-normal">Zorunlu Alan</span>
                </label>
                <Input
                  autoFocus
                  required
                  placeholder="Yetkili ad ve soyadını giriniz"
                  value={deleteAccountAuthName}
                  onChange={(e) => setDeleteAccountAuthName(e.target.value)}
                  className="h-11 rounded-xl text-xs font-semibold border-slate-300 focus:border-rose-500 focus:ring-rose-500/20"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-800 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-slate-500" />
                    <span>Silme Güvenlik Şifresi *</span>
                  </span>
                  <span className="text-[10px] text-slate-400">Varsayılan: 5858</span>
                </label>
                <Input
                  required
                  type="password"
                  placeholder="Silme şifresini giriniz..."
                  value={deleteAccountPin}
                  onChange={(e) => {
                    setDeleteAccountPin(e.target.value);
                    if (deleteAccountPinError) setDeleteAccountPinError(null);
                  }}
                  className="h-11 rounded-xl text-xs font-mono font-bold border-slate-300 focus:border-rose-500 focus:ring-rose-500/20"
                />
              </div>

              {deleteAccountPinError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700">
                  {deleteAccountPinError}
                </div>
              )}

              <div className="flex gap-2 pt-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setDeleteAccountTarget(null);
                    setDeleteAccountAuthName("");
                    setDeleteAccountPin("");
                    setDeleteAccountPinError(null);
                  }}
                  className="w-1/2 h-11 rounded-xl bg-white border-slate-200 text-xs font-bold"
                >
                  Vazgeç
                </Button>
                <Button
                  type="submit"
                  disabled={deleteAccountAuthName.trim().length < 3 || !deleteAccountPin.trim()}
                  className="w-1/2 h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
                >
                  Cariyi Onayla ve Sil
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 8. CARİ İŞLEM & SİLME GEÇMİŞİ MODALI */}
      {isHistoryModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 w-full max-w-3xl shadow-2xl space-y-4 border border-slate-100 max-h-[88vh] flex flex-col">
            {/* Modal Başlık */}
            <div className="flex justify-between items-start border-b border-slate-100 pb-3 flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                    <span>Cari İşlem & Silme Geçmişi</span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
                      {deletedLogs.length} Kayıt
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Sistemden silinen cari hesaplar, işlemi yapan yetkili, tarih/saat ve son bakiye denetim kayıtları.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsHistoryModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Bilgilendirme Bannerı */}
            <div className="p-3 bg-amber-50/80 border border-amber-200/80 rounded-2xl text-[11px] text-amber-900 flex items-start gap-2.5 flex-shrink-0">
              <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <div>
                <strong>Güvenli Arşiv & Kurtarma:</strong> Silinen cari hesaplar listenizden ve sayfa yenilemelerinde kalıcı olarak gizlenir. Dilediğiniz zaman aşağıdaki <strong>&quot;Geri Al (Kurtar)&quot;</strong> butonuna basarak cariyi eski bakiyesi ve hareketleriyle tekrar aktif edebilirsiniz.
              </div>
            </div>

            {/* Silinen Cariler Listesi */}
            <div className="flex-1 overflow-y-auto pr-1 space-y-2.5 min-h-[220px]">
              {deletedLogs.length === 0 ? (
                <div className="py-14 text-center space-y-3">
                  <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                    <History className="w-7 h-7" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-800">Henüz Silinmiş Cari Hesap Yok</h4>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Sistemden silinen cari kartlar silen yetkilinin adı, tarihi ve bakiyesi ile birlikte burada arşivlenir.
                  </p>
                </div>
              ) : (
                deletedLogs.map((item) => {
                  const dateStr = item.deletedAt
                    ? new Date(item.deletedAt).toLocaleString("tr-TR", {
                        day: "2-digit",
                        month: "2-digit",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : "-";

                  return (
                    <div
                      key={item.id}
                      className="p-4 rounded-2xl bg-slate-50 hover:bg-slate-100/80 border border-slate-200/90 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm"
                    >
                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-slate-900 text-sm truncate">
                            {item.name}
                          </span>
                          <span className="px-2 py-0.5 rounded-lg bg-slate-200 text-slate-700 font-mono text-[10px] font-bold">
                            {item.code || "KODSUZ"}
                          </span>
                          <span className="px-2 py-0.5 rounded-lg bg-rose-100 text-rose-700 text-[10px] font-extrabold">
                            SİLİNDİ
                          </span>
                          {item.type && (
                            <span className="px-2 py-0.5 rounded-lg bg-blue-50 text-blue-700 text-[10px] font-semibold">
                              {item.type === "TEDARIKCI" || item.type === "SUPPLIER" ? "Tedarikçi" : "Müşteri / Servis"}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                          <span className="flex items-center gap-1">
                            <Users className="w-3.5 h-3.5 text-slate-400" />
                            <span>Silen Yetkili: <strong className="text-slate-900 font-bold">{item.deletedBy || "Yönetici"}</strong></span>
                          </span>
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            <span>{dateStr}</span>
                          </span>
                          <span className="flex items-center gap-1 font-mono">
                            <span>Silindiğindeki Bakiye:</span>
                            <strong
                              className={`font-black ${
                                (item.balance || 0) > 0
                                  ? "text-emerald-700"
                                  : (item.balance || 0) < 0
                                  ? "text-rose-600"
                                  : "text-slate-700"
                              }`}
                            >
                              {(item.balance || 0) > 0 ? "+" : ""}
                              {(item.balance || 0).toLocaleString("tr-TR")} ₺
                            </strong>
                          </span>
                        </div>

                        {item.reason && (
                          <div className="text-[11px] text-slate-400">
                            Açıklama: {item.reason}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200">
                        <Button
                          type="button"
                          onClick={() => handleRestoreAccount(item)}
                          className="gap-1.5 h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-all"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Geri Al (Kurtar)</span>
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Modal Alt Kısım */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between flex-shrink-0">
              <span className="text-[11px] text-slate-400">
                Tüm silme işlemleri KVKK ve şirket denetim standartlarına uygun olarak kayıt altında tutulur.
              </span>
              <Button
                type="button"
                onClick={() => setIsHistoryModalOpen(false)}
                className="h-10 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
              >
                Kapat
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
