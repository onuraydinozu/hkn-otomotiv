"use client";

import React, { useState, useEffect } from "react";
import {
  getCashMovements,
  syncCashMovementsFromCloud,
  recordPayment,
  recordDailyClosing,
  recordBalanceDeduction,
  recordExpense,
  deleteCashMovement,
  getDeletedCashMovementsLog,
  restoreDeletedCashMovement,
  CashMovement,
  DeletedCashMovementLog,
} from "@/lib/cash-service";
import { getAccounts, AccountRecord } from "@/lib/supabase/db-service";
import { verifyDeleteSecurityPinServer } from "@/lib/security-service";
import { getActiveUserName } from "@/lib/audit-service";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { exportToExcel, printDocument, shareDailySummaryWhatsApp } from "@/lib/export-utils";
import {
  Wallet,
  Plus,
  ArrowDownCircle,
  Receipt,
  CalendarCheck,
  CheckCircle2,
  AlertCircle,
  X,
  CreditCard,
  Building2,
  Clock,
  Banknote,
  Scissors,
  Trash2,
  Download,
  Printer,
  FileSpreadsheet,
  ShieldAlert,
  History,
  RotateCcw,
  MessageSquare,
} from "lucide-react";

export default function StaffCashDeskPage() {
  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [movements, setMovements] = useState<CashMovement[]>([]);
  const [deletedMovementsLog, setDeletedMovementsLog] = useState<DeletedCashMovementLog[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Silme Onay Modalı (Güvenlik PIN'li)
  const [deleteTargetMovement, setDeleteTargetMovement] = useState<CashMovement | null>(null);
  const [deletePinInput, setDeletePinInput] = useState("");
  const [deletePinError, setDeletePinError] = useState("");

  // Modal stateleri: "ODEME" | "GUN_SONU" | "BAKIYE_DUS" | "MASRAF" | null
  const [activeModal, setActiveModal] = useState<"ODEME" | "GUN_SONU" | "BAKIYE_DUS" | "MASRAF" | null>(null);

  // 1. Ödeme Ekle State
  const [paymentForm, setPaymentForm] = useState({
    accountId: "",
    accountName: "",
    amount: "" as number | "",
    paymentMethod: "NAKIT" as "NAKIT" | "KART" | "HAVALE",
    description: "",
  });

  // 2. Gün Sonu Ekle State
  const [closingForm, setClosingForm] = useState({
    date: new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" }),
    cashAmount: "" as number | "",
    posAmount: "" as number | "",
    description: "",
  });

  // 3. Bakiye Düş State
  const [deductionForm, setDeductionForm] = useState({
    accountId: "",
    accountName: "",
    amount: "" as number | "",
    reason: "",
  });

  // 4. Dükkan Masrafı State
  const [expenseForm, setExpenseForm] = useState({
    amount: "" as number | "",
    category: "Yemek",
    description: "",
    paymentMethod: "NAKIT" as "NAKIT" | "KART",
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const [isRefreshing, setIsRefreshing] = useState(false);

  const refreshMovements = () => {
    setMovements(getCashMovements());
    setDeletedMovementsLog(getDeletedCashMovementsLog());
  };

  const loadAccounts = (force = false) => {
    getAccounts(force).then((data) => {
      if (data) setAccounts(data);
    });
  };

  const handleManualCloudRefresh = async () => {
    setIsRefreshing(true);
    try {
      await syncCashMovementsFromCloud();
      await loadAccounts(true);
      showToast("Kasa hareketleri ve cariler buluttan güncellendi.");
    } catch {
      showToast("Bulut senkronizasyonunda hata oluştu.");
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    refreshMovements();
    loadAccounts();
    syncCashMovementsFromCloud();

    const cashHandler = () => refreshMovements();
    const accountsHandler = () => loadAccounts();

    window.addEventListener("hkn_cash_updated", cashHandler);
    window.addEventListener("hkn_accounts_updated", accountsHandler);

    // Canlı arka plan bulut senkronizasyonu (Kota tasarrufu için 15 saniyede bir)
    const pollTimer = setInterval(async () => {
      if (typeof document !== "undefined" && !document.hidden) {
        await syncCashMovementsFromCloud();
        await loadAccounts(true);
      }
    }, 15000);

    return () => {
      window.removeEventListener("hkn_cash_updated", cashHandler);
      window.removeEventListener("hkn_accounts_updated", accountsHandler);
      clearInterval(pollTimer);
    };
  }, []);

  // 1. Ödeme Ekle Gönder
  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentForm.amount || Number(paymentForm.amount) <= 0) return;

    let targetName = paymentForm.accountName;
    if (paymentForm.accountId) {
      const acc = accounts.find((a) => a.id === paymentForm.accountId);
      if (acc) targetName = acc.name;
    }

    if (!targetName) targetName = "Perakende Müşteri";

    await recordPayment({
      accountId: paymentForm.accountId || undefined,
      accountName: targetName,
      amount: Number(paymentForm.amount),
      paymentMethod: paymentForm.paymentMethod,
      description: paymentForm.description,
    });

    showToast(`${Number(paymentForm.amount).toLocaleString("tr-TR")} ₺ ödeme tahsilatı başarıyla eklendi.`);
    setActiveModal(null);
    setPaymentForm({
      accountId: "",
      accountName: "",
      amount: "",
      paymentMethod: "NAKIT",
      description: "",
    });
    refreshMovements();
    loadAccounts();
  };

  // 2. Gün Sonu Ekle Gönder
  const handleClosingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cash = Number(closingForm.cashAmount) || 0;
    const pos = Number(closingForm.posAmount) || 0;
    if (cash <= 0 && pos <= 0) {
      showToast("Lütfen nakit veya POS tutarından en az birini giriniz.");
      return;
    }

    await recordDailyClosing({
      cashAmount: cash,
      posAmount: pos,
      description: closingForm.description,
      dateStr: closingForm.date,
    });

    showToast(`Gün sonu kaydedildi: Nakit ${cash.toLocaleString("tr-TR")} ₺ + POS ${pos.toLocaleString("tr-TR")} ₺`);
    setActiveModal(null);
    setClosingForm({
      date: new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" }),
      cashAmount: "",
      posAmount: "",
      description: "",
    });
    refreshMovements();
  };

  // 3. Bakiye Düş Gönder (Müşteri seçmek zorunlu DEĞİL)
  const handleDeductionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deductionForm.amount || Number(deductionForm.amount) <= 0) {
      showToast("Lütfen geçerli bir düşülecek tutar giriniz.");
      return;
    }

    let targetName = "Genel Kasa / Müşterisiz Düşüm";
    if (deductionForm.accountId) {
      const acc = accounts.find((a) => a.id === deductionForm.accountId);
      if (acc) targetName = acc.name;
    } else if (deductionForm.accountName.trim()) {
      targetName = deductionForm.accountName.trim();
    }

    await recordBalanceDeduction({
      accountId: deductionForm.accountId || undefined,
      accountName: targetName,
      amount: Number(deductionForm.amount),
      reason: deductionForm.reason || "Bakiye düşümü yapıldı",
    });

    showToast(`${targetName} için ${Number(deductionForm.amount).toLocaleString("tr-TR")} ₺ bakiye düşümü yapıldı.`);
    setActiveModal(null);
    setDeductionForm({
      accountId: "",
      accountName: "",
      amount: "",
      reason: "",
    });
    refreshMovements();
    loadAccounts();
  };

  // 4. Dükkan Masrafı Düş Gönder
  const handleExpenseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expenseForm.amount || Number(expenseForm.amount) <= 0) return;
    if (!expenseForm.description.trim()) {
      showToast("Masraf açıklaması girmek zorunludur!");
      return;
    }

    await recordExpense({
      category: expenseForm.category,
      amount: Number(expenseForm.amount),
      description: expenseForm.description.trim(),
      paymentMethod: expenseForm.paymentMethod,
    });

    showToast(`${Number(expenseForm.amount).toLocaleString("tr-TR")} ₺ dükkan masrafı kaydedildi.`);
    setActiveModal(null);
    setExpenseForm({
      amount: "",
      category: "Yemek",
      description: "",
      paymentMethod: "NAKIT",
    });
    refreshMovements();
  };

  // 5. Hareket Silme İşlemi (Güvenlik PIN'li)
  const handleOpenDeleteMovement = (mov: CashMovement) => {
    setDeleteTargetMovement(mov);
    setDeletePinInput("");
    setDeletePinError("");
  };

  const handleDeleteMovementSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTargetMovement) return;

    const pinOk = await verifyDeleteSecurityPinServer(deletePinInput);
    if (!pinOk) {
      setDeletePinError("Hatalı Güvenlik PIN Kodu! Lütfen tekrar deneyin.");
      return;
    }

    const activeUser = getActiveUserName();
    const success = await deleteCashMovement(deleteTargetMovement.id, activeUser, deletePinInput);
    if (success) {
      showToast("Kasa hareketi başarıyla silindi ve bağlı cari bakiyesi güncellendi.");
      setDeleteTargetMovement(null);
      setDeletePinInput("");
      setDeletePinError("");
      refreshMovements();
      loadAccounts();
    } else {
      setDeletePinError("Kasa hareketi silinemedi. Lütfen PIN kodunu ve bağlantınızı kontrol edin.");
    }
  };

  const handleRestoreMovement = async (id: string, title: string) => {
    const restored = await restoreDeletedCashMovement(id);
    if (restored) {
      showToast(`"${title}" kasa hareketi başarıyla geri yüklendi.`);
      refreshMovements();
      loadAccounts();
    }
  };

  // 6. Excel (.xlsx) İndir
  const handleExportExcel = async () => {
    const headers = ["Saat", "İşlem Türü", "Başlık", "Ödeme Yöntemi", "Açıklama", "Tutar (TL)"];
    const rows = movements.map((m) => [
      m.time,
      m.type === "ODEME_EKLE" ? "Tahsilat / Ödeme" : m.type === "DUKKAN_MASRAFI" ? "Masraf" : m.type === "GUN_SONU" ? "Gün Sonu Devir" : "Bakiye Düşümü",
      m.title || "",
      m.paymentMethod || "-",
      m.description || "",
      m.amount,
    ]);

    await exportToExcel({
      filename: `HKN_Kasa_Raporu_${new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" })}.xlsx`,
      sheetName: "Kasa Hareketleri",
      headers,
      rows,
    });

    showToast("Kasa hareketleri Excel (.xlsx) olarak başarıyla indirildi.");
  };

  // Güncel Türkiye tarihini al (YYYY-MM-DD)
  const todayDateStr = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" });

  // Sadece bugünün hareketleri
  const todayMovements = movements.filter((m) => {
    if (!m.createdAt) return false;
    const itemDateStr = new Date(m.createdAt).toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" });
    return itemDateStr === todayDateStr;
  });

  // Bugün Alınan Tahsilatlar (Müşteri/Servis Ödemesi)
  const todayTotalPayments = todayMovements
    .filter((m) => m.type === "ODEME_EKLE" && m.paymentType !== "ODEME")
    .reduce((sum, m) => sum + (Number(m.amount) || 0), 0);

  // Bugün Yapılan Tedarikçi Çıkışları
  const todaySupplierPayments = todayMovements
    .filter((m) => m.type === "ODEME_EKLE" && m.paymentType === "ODEME")
    .reduce((sum, m) => sum + (Number(m.amount) || 0), 0);

  // Bugün Dükkan Masrafları
  const todayTotalExpenses = todayMovements
    .filter((m) => m.type === "DUKKAN_MASRAFI")
    .reduce((sum, m) => sum + (Number(m.amount) || 0), 0);

  // Toplam Çıkan Para (Masraf + Tedarikçi)
  const todayTotalOutflow = todayTotalExpenses + todaySupplierPayments;
  const todayNetCash = todayTotalPayments - todayTotalOutflow;

  // 7. İzole Temiz A4 PDF / Yazdır
  const handlePrintPDF = () => {
    const headers = ["Saat", "Tür", "İşlem / Başlık", "Ödeme Şekli", "Açıklama", "Tutar"];
    const rows = movements.map((m) => [
      m.time,
      m.type === "ODEME_EKLE"
        ? (m.paymentType === "ODEME" ? "Tedarikçi Ödemesi" : "Tahsilat")
        : m.type === "DUKKAN_MASRAFI" ? "Masraf" : "Kasa İşlemi",
      m.title || "-",
      m.paymentMethod || "Nakit",
      m.description || "-",
      `${m.amount.toLocaleString("tr-TR")} ₺`,
    ]);

    printDocument({
      title: "Günlük Kasa Hareketleri ve Tahsilat Raporu",
      subtitle: "HKN Otomotiv Kasa ve Finans Yönetimi",
      badge: "KASA RAPORU",
      summaryCards: [
        { label: "Bugünkü Tahsilat", value: `${todayTotalPayments.toLocaleString("tr-TR")} ₺`, color: "#10b981" },
        { label: "Bugünkü Masraf & Çıkış", value: `${todayTotalOutflow.toLocaleString("tr-TR")} ₺`, color: "#ef4444" },
        { label: "Net Günlük Kasa", value: `${todayNetCash.toLocaleString("tr-TR")} ₺`, color: "#3b82f6" },
        { label: "Bugünkü İşlem", value: `${todayMovements.length} İşlem`, color: "#f59e0b" },
      ],
      headers,
      rows,
      footnote: "HKN Otomotiv Ön Muhasebe & Kasa Birimi Resmi Günlük Raporudur.",
    });
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* Toast Bildirim */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-slate-900 text-white shadow-2xl animate-in slide-in-from-bottom-5">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Üst Başlık ve Export Butonları */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-200/80 border border-slate-300 text-slate-800 text-xs font-semibold mb-2">
            <Wallet className="w-3.5 h-3.5 text-orange-600" />
            <span>KASA & CARİ YÖNETİMİ</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 flex items-center gap-3">
            <CreditCard className="w-7 h-7 text-slate-900" />
            Kasa & Cari İşlemleri
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Hızlı ödeme alma, gün sonu kasa kapatma, müşteri bakiye düşümü ve dükkan masraflarını işleyin.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            type="button"
            variant="outline"
            disabled={isRefreshing}
            onClick={handleManualCloudRefresh}
            className="gap-2 text-xs font-bold h-11 px-4 rounded-xl bg-white hover:bg-slate-50 border-slate-200 text-slate-700 shadow-sm"
            title="Tüm telefonlardaki kasa hareketlerini ve cari hesapları buluttan anında yeniler"
          >
            <RotateCcw className={`w-4 h-4 text-sky-600 ${isRefreshing ? "animate-spin" : ""}`} />
            <span>{isRefreshing ? "Senkronize Ediliyor..." : "Buluttan Yenile"}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={handleExportExcel}
            className="gap-2 text-xs font-bold h-11 px-4 rounded-xl bg-white hover:bg-slate-50 border-slate-200 text-slate-700 shadow-sm"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>Excel İndir (.xlsx)</span>
          </Button>

          <Button
            type="button"
            onClick={() => {
              const incomeList = todayMovements.filter((m) => m.type === "ODEME_EKLE" && m.paymentType !== "ODEME");
              const cashTotal = incomeList.filter((m) => !m.paymentMethod || m.paymentMethod === "NAKIT").reduce((s, m) => s + (Number(m.amount) || 0), 0);
              const cardTotal = incomeList.filter((m) => m.paymentMethod === "KART").reduce((s, m) => s + (Number(m.amount) || 0), 0);
              const transferTotal = incomeList.filter((m) => m.paymentMethod === "HAVALE").reduce((s, m) => s + (Number(m.amount) || 0), 0);
              shareDailySummaryWhatsApp({
                totalPayments: todayTotalPayments,
                totalExpenses: todayTotalExpenses,
                totalSupplierPayments: todaySupplierPayments,
                netCash: todayNetCash,
                transactionCount: todayMovements.length,
                cashTotal,
                cardTotal,
                transferTotal,
              });
            }}
            className="gap-2 text-xs font-bold h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
            title="Bugünkü kasa özetini 0538 201 5058 WhatsApp numarasına gönder"
          >
            <MessageSquare className="w-4 h-4" />
            <span>WhatsApp Gün Sonu</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={handlePrintPDF}
            className="gap-2 text-xs font-bold h-11 px-4 rounded-xl bg-white hover:bg-slate-50 border-slate-200 text-slate-700 shadow-sm"
          >
            <Printer className="w-4 h-4 text-indigo-600" />
            <span>PDF / Yazdır</span>
          </Button>
        </div>
      </div>

      {/* ÖZET DURUM KARTLARI (3 KART: TAHSİLAT, MASRAF & ÖDEME, NET GÜNLÜK KASA) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-3xl liquid-glass-card flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Bugün Alınan Tahsilatlar</span>
            <span className="text-2xl sm:text-3xl font-black text-emerald-700 font-mono">
              +{todayTotalPayments.toLocaleString("tr-TR")} ₺
            </span>
            <span className="text-[11px] text-slate-400 block mt-0.5 font-medium">
              {todayMovements.filter((m) => m.type === "ODEME_EKLE" && m.paymentType !== "ODEME").length} Müşteri Tahsilatı
            </span>
          </div>
          <div className="p-3.5 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200">
            <Banknote className="w-6 h-6" />
          </div>
        </div>

        <div className="p-5 rounded-3xl liquid-glass-card flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Bugün Masraf & Çıkışlar</span>
            <span className="text-2xl sm:text-3xl font-black text-rose-600 font-mono">
              -{todayTotalOutflow.toLocaleString("tr-TR")} ₺
            </span>
            <span className="text-[11px] text-slate-400 block mt-0.5 font-medium">
              Masraf: {todayTotalExpenses.toLocaleString("tr-TR")} ₺ • Tedarikçi: {todaySupplierPayments.toLocaleString("tr-TR")} ₺
            </span>
          </div>
          <div className="p-3.5 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200">
            <Receipt className="w-6 h-6" />
          </div>
        </div>

        <div className="p-5 rounded-3xl liquid-glass-card flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Net Günlük Kasa</span>
            <span className={`text-2xl sm:text-3xl font-black font-mono ${todayNetCash >= 0 ? "text-blue-700" : "text-amber-700"}`}>
              {todayNetCash >= 0 ? "+" : ""}{todayNetCash.toLocaleString("tr-TR")} ₺
            </span>
            <span className="text-[11px] text-slate-400 block mt-0.5 font-medium">
              Giriş - Çıkış Farkı
            </span>
          </div>
          <div className={`p-3.5 rounded-2xl border ${todayNetCash >= 0 ? "bg-blue-50 text-blue-700 border-blue-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>
            <Wallet className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* 4 ANA İŞLEM BUTONU (KARTLAR) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 1. ÖDEME EKLE */}
        <button
          type="button"
          onClick={() => setActiveModal("ODEME")}
          className="p-6 rounded-3xl liquid-glass-card hover:border-emerald-400 hover:shadow-lg transition-all text-left flex flex-col justify-between group border-2 border-transparent hover:scale-[1.02]"
        >
          <div className="space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold group-hover:bg-emerald-600 group-hover:text-white transition-colors">
              <Plus className="w-6 h-6 stroke-[3]" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900 group-hover:text-emerald-700 transition-colors">
              Ödeme Ekle
            </h3>
            <p className="text-xs text-slate-500">
              Müşteri veya servisten nakit/kart/havale tahsilat alıp kaydet.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-emerald-700">
            <span>Tahsilat Başlat</span>
            <span>&rarr;</span>
          </div>
        </button>

        {/* 2. GÜN SONU EKLE */}
        <button
          type="button"
          onClick={() => setActiveModal("GUN_SONU")}
          className="p-6 rounded-3xl liquid-glass-card hover:border-blue-400 hover:shadow-lg transition-all text-left flex flex-col justify-between group border-2 border-transparent hover:scale-[1.02]"
        >
          <div className="space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold group-hover:bg-blue-600 group-hover:text-white transition-colors">
              <CalendarCheck className="w-6 h-6 stroke-[2.5]" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900 group-hover:text-blue-700 transition-colors">
              Gün Sonu Ekle
            </h3>
            <p className="text-xs text-slate-500">
              Günün nakit ve POS cirosunu girip kasa kapanış raporu kaydet.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-blue-700">
            <span>Kasa Kapat</span>
            <span>&rarr;</span>
          </div>
        </button>

        {/* 3. BAKİYE DÜŞ */}
        <button
          type="button"
          onClick={() => setActiveModal("BAKIYE_DUS")}
          className="p-6 rounded-3xl liquid-glass-card hover:border-amber-400 hover:shadow-lg transition-all text-left flex flex-col justify-between group border-2 border-transparent hover:scale-[1.02]"
        >
          <div className="space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold group-hover:bg-amber-600 group-hover:text-white transition-colors">
              <Scissors className="w-6 h-6 stroke-[2.5]" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900 group-hover:text-amber-700 transition-colors">
              Bakiye Düş
            </h3>
            <p className="text-xs text-slate-500">
              İskonto, mutabakat veya anlaşma gereği müşteri cari borcundan düş.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-amber-700">
            <span>Bakiye Azalt</span>
            <span>&rarr;</span>
          </div>
        </button>

        {/* 4. DÜKKAN MASRAFI DÜŞ */}
        <button
          type="button"
          onClick={() => setActiveModal("MASRAF")}
          className="p-6 rounded-3xl liquid-glass-card hover:border-rose-400 hover:shadow-lg transition-all text-left flex flex-col justify-between group border-2 border-transparent hover:scale-[1.02]"
        >
          <div className="space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center font-bold group-hover:bg-rose-600 group-hover:text-white transition-colors">
              <Receipt className="w-6 h-6 stroke-[2.5]" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900 group-hover:text-rose-700 transition-colors">
              Dükkan Masrafı Düş
            </h3>
            <p className="text-xs text-slate-500">
              Yemek, kargo, benzin vb. harcamaları açıklamasıyla kasadan düş.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-rose-700">
            <span>Masraf Kaydet</span>
            <span>&rarr;</span>
          </div>
        </button>
      </div>

      {/* SON İŞLEM HAREKETLERİ LİSTESİ */}
      <div className="rounded-3xl liquid-glass-card overflow-hidden">
        <div className="p-5 border-b border-slate-200/70 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-slate-700" />
            <h2 className="text-base font-bold text-slate-900">Bugünkü Kasa & Cari Hareketleri</h2>
          </div>
          <span className="text-xs font-mono text-slate-500 font-semibold">{movements.length} Kayıt</span>
        </div>

        <div className="divide-y divide-slate-100">
          {movements.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Bugün henüz bir kasa veya cari hareketi kaydedilmedi.
            </div>
          ) : (
            movements.map((mov) => {
              const isPayment = mov.type === "ODEME_EKLE";
              const isExpense = mov.type === "DUKKAN_MASRAFI";
              const isClosing = mov.type === "GUN_SONU";
              const isDeduction = mov.type === "BAKIYE_DUS";

              return (
                <div key={mov.id} className="p-4 sm:p-5 flex items-center justify-between hover:bg-white/90 transition-colors">
                  <div className="flex items-center gap-3.5">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold ${
                      isPayment ? "bg-emerald-100 text-emerald-700" :
                      isExpense ? "bg-rose-100 text-rose-700" :
                      isClosing ? "bg-blue-100 text-blue-700" :
                      "bg-amber-100 text-amber-800"
                    }`}>
                      {isPayment && <Plus className="w-5 h-5 stroke-[2.5]" />}
                      {isExpense && <Receipt className="w-5 h-5 stroke-[2.5]" />}
                      {isClosing && <CalendarCheck className="w-5 h-5 stroke-[2.5]" />}
                      {isDeduction && <Scissors className="w-5 h-5 stroke-[2.5]" />}
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-sm text-slate-900">{mov.title}</span>
                        {mov.paymentMethod && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600">
                            {mov.paymentMethod}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">{mov.description}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <span className={`text-base font-black font-mono block ${
                        isPayment ? "text-emerald-700" :
                        isExpense ? "text-rose-600" :
                        isClosing ? "text-blue-700" :
                        "text-amber-700"
                      }`}>
                        {isPayment && "+"}
                        {isExpense && "-"}
                        {mov.amount.toLocaleString("tr-TR")} ₺
                      </span>
                      <span className="text-[11px] font-mono text-slate-400 font-semibold">{mov.time}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenDeleteMovement(mov)}
                      className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                      title="Bu Hareketi Sil (PIN Korumalı)"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* SİLİNEN KASA HAREKETLERİ GEÇMİŞİ */}
      <div className="rounded-3xl border border-rose-200 bg-rose-50/40 backdrop-blur-xl shadow-sm overflow-hidden">
        <div className="p-5 border-b border-rose-200/60 bg-rose-100/40 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <History className="w-5 h-5 text-rose-600" />
            <div>
              <h2 className="text-base font-bold text-rose-950">Silinen Kasa & Cari Hareketleri Geçmişi</h2>
              <p className="text-[11px] text-rose-700">
                Silinen tüm kasa hareketleri, silen kişi ve saat bilgisiyle kayıt altında tutulur.
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-rose-200/70 text-rose-900 text-xs font-extrabold">
            {deletedMovementsLog.length} Silinen Kayıt
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-rose-200/60 bg-rose-100/20 text-[11px] font-bold text-rose-900 uppercase tracking-wider">
                <th className="py-3 px-4">Silinme Zamanı</th>
                <th className="py-3 px-4">Hareket Başlığı</th>
                <th className="py-3 px-4">Açıklama</th>
                <th className="py-3 px-4 text-right">Tutar</th>
                <th className="py-3 px-4">Silen Kişi</th>
                <th className="py-3 px-4 text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rose-200/40 text-xs">
              {deletedMovementsLog.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-rose-600/70 font-medium">
                    Henüz silinen bir kasa hareketi bulunmuyor.
                  </td>
                </tr>
              ) : (
                deletedMovementsLog.map((item) => (
                  <tr key={item.id + item.deletedAt} className="hover:bg-rose-100/30 transition-colors">
                    <td className="py-3 px-4 font-mono text-[11px] font-bold text-rose-900">
                      {new Date(item.deletedAt).toLocaleString("tr-TR")}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900">{item.movement.title}</td>
                    <td className="py-3 px-4 text-slate-600">{item.movement.description || "-"}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-rose-700">
                      {item.movement.amount.toLocaleString("tr-TR")} ₺
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-md bg-rose-200/60 text-rose-900 font-bold text-[11px]">
                        {item.deletedBy}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleRestoreMovement(item.id, item.movement.title)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] shadow-sm transition-colors"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Geri Al</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* 1. MODAL: ÖDEME EKLE                                          */}
      {/* ───────────────────────────────────────────────────────────── */}
      {activeModal === "ODEME" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl liquid-glass-modal p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Ödeme Ekle</h3>
                <p className="text-xs text-slate-500">Müşteri veya servisten tahsilat yapın</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handlePaymentSubmit} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Cari Seçin (İsteğe Bağlı)</label>
                <select
                  value={paymentForm.accountId}
                  onChange={(e) => {
                    const id = e.target.value;
                    const acc = accounts.find((a) => a.id === id);
                    setPaymentForm({
                      ...paymentForm,
                      accountId: id,
                      accountName: acc ? acc.name : "",
                    });
                  }}
                  className="w-full h-11 rounded-xl liquid-glass-input px-3 text-xs text-slate-800 outline-none"
                >
                  <option value="">-- Genel / Perakende Müşteri --</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.balance.toLocaleString("tr-TR")} ₺ Bakiye)
                    </option>
                  ))}
                </select>
              </div>

              {!paymentForm.accountId && (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Müşteri / Firma Adı</label>
                  <Input
                    placeholder="Müşteri adı veya araç plakası (Opsiyonel)"
                    value={paymentForm.accountName}
                    onChange={(e) => setPaymentForm({ ...paymentForm, accountName: e.target.value })}
                    className="h-10 liquid-glass-input text-xs"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Tahsilat Tutarı (TL) *</label>
                <Input
                  type="number"
                  required
                  min="1"
                  placeholder="0.00"
                  value={paymentForm.amount}
                  onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value === "" ? "" : Number(e.target.value) })}
                  className="h-11 liquid-glass-input text-xl font-black font-mono text-slate-900 rounded-xl"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Ödeme Yöntemi</label>
                <div className="grid grid-cols-3 gap-2">
                  {(["NAKIT", "KART", "HAVALE"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPaymentForm({ ...paymentForm, paymentMethod: m })}
                      className={`py-2 rounded-xl text-xs font-bold transition-all ${
                        paymentForm.paymentMethod === m
                          ? "bg-slate-900 text-white shadow-sm"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Açıklama / Not</label>
                <Input
                  placeholder="Örn: Parça satışı, fren balatası vb."
                  value={paymentForm.description}
                  onChange={(e) => setPaymentForm({ ...paymentForm, description: e.target.value })}
                  className="h-10 liquid-glass-input text-xs"
                />
              </div>

              <div className="flex gap-2 pt-3 border-t border-slate-200">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setActiveModal(null)}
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

      {/* ───────────────────────────────────────────────────────────── */}
      {/* 2. MODAL: GÜN SONU EKLE                                       */}
      {/* ───────────────────────────────────────────────────────────── */}
      {activeModal === "GUN_SONU" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl liquid-glass-modal p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Gün Sonu Ekle</h3>
                <p className="text-xs text-slate-500">Günlük kasa kapanış cirosunu girin</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleClosingSubmit} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Tarih</label>
                <Input
                  type="date"
                  value={closingForm.date}
                  onChange={(e) => setClosingForm({ ...closingForm, date: e.target.value })}
                  className="h-10 liquid-glass-input text-xs font-mono"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Nakit Kasa Toplamı (TL)</label>
                  <Input
                    type="number"
                    min="0"
                    placeholder="0.00"
                    value={closingForm.cashAmount}
                    onChange={(e) => setClosingForm({ ...closingForm, cashAmount: e.target.value === "" ? "" : Number(e.target.value) })}
                    className="h-11 liquid-glass-input text-base font-mono font-bold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">POS / Kart Toplamı (TL)</label>
                  <Input
                    type="number"
                    min="0"
                    placeholder="0.00"
                    value={closingForm.posAmount}
                    onChange={(e) => setClosingForm({ ...closingForm, posAmount: e.target.value === "" ? "" : Number(e.target.value) })}
                    className="h-11 liquid-glass-input text-base font-mono font-bold"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-100 flex items-center justify-between text-xs">
                <span className="font-bold text-slate-600">Toplam Gün Sonu:</span>
                <span className="font-black text-slate-900 font-mono text-base">
                  {((Number(closingForm.cashAmount) || 0) + (Number(closingForm.posAmount) || 0)).toLocaleString("tr-TR")} ₺
                </span>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Kapanış Notu / Açıklama</label>
                <Input
                  placeholder="Örn: Z raporu alındı, kasa mutabık"
                  value={closingForm.description}
                  onChange={(e) => setClosingForm({ ...closingForm, description: e.target.value })}
                  className="h-10 liquid-glass-input text-xs"
                />
              </div>

              <div className="flex gap-2 pt-3 border-t border-slate-200">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setActiveModal(null)}
                  className="w-1/2 h-11 rounded-xl bg-white border-slate-200"
                >
                  Vazgeç
                </Button>
                <Button
                  type="submit"
                  className="w-1/2 h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold"
                >
                  Gün Sonunu Kaydet
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* 3. MODAL: BAKİYE DÜŞ                                          */}
      {/* ───────────────────────────────────────────────────────────── */}
      {activeModal === "BAKIYE_DUS" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl liquid-glass-modal p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Bakiye Düş</h3>
                <p className="text-xs text-slate-500">Müşteri cari borcundan indirim / iskonto düşümü</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleDeductionSubmit} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Cari Seçin (İsteğe Bağlı)</label>
                <select
                  value={deductionForm.accountId}
                  onChange={(e) => {
                    const id = e.target.value;
                    const acc = accounts.find((a) => a.id === id);
                    setDeductionForm({
                      ...deductionForm,
                      accountId: id,
                      accountName: acc ? acc.name : "",
                    });
                  }}
                  className="w-full h-11 rounded-xl liquid-glass-input px-3 text-xs text-slate-800 outline-none"
                >
                  <option value="">-- Müşteri Seçmeden Genel Kasa Düşümü --</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.balance.toLocaleString("tr-TR")} ₺ Bakiye)
                    </option>
                  ))}
                </select>
              </div>

              {!deductionForm.accountId && (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Müşteri / Firma Adı (Opsiyonel)</label>
                  <Input
                    placeholder="İskonto başlığı veya müşteri"
                    value={deductionForm.accountName}
                    onChange={(e) => setDeductionForm({ ...deductionForm, accountName: e.target.value })}
                    className="h-10 liquid-glass-input text-xs"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Düşülecek Tutar (TL) *</label>
                <Input
                  type="number"
                  required
                  min="1"
                  placeholder="0.00"
                  value={deductionForm.amount}
                  onChange={(e) => setDeductionForm({ ...deductionForm, amount: e.target.value === "" ? "" : Number(e.target.value) })}
                  className="h-11 liquid-glass-input text-xl font-black font-mono text-slate-900 rounded-xl"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Düşüş Sebebi / İskonto Açıklaması *</label>
                <Input
                  required
                  placeholder="Örn: Nakit iskonto mutabakatı veya servis indirimi"
                  value={deductionForm.reason}
                  onChange={(e) => setDeductionForm({ ...deductionForm, reason: e.target.value })}
                  className="h-10 liquid-glass-input text-xs"
                />
              </div>

              <div className="flex gap-2 pt-3 border-t border-slate-200">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setActiveModal(null)}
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

      {/* ───────────────────────────────────────────────────────────── */}
      {/* 4. MODAL: DÜKKAN MASRAFI DÜŞ (+ AÇIKLAMASI İLE DÜŞ)          */}
      {/* ───────────────────────────────────────────────────────────── */}
      {activeModal === "MASRAF" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl liquid-glass-modal p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Dükkan Masrafı Düş</h3>
                <p className="text-xs text-slate-500">Kasadan yapılan harcamayı açıklamasıyla kaydedin</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleExpenseSubmit} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Masraf Tutarı (TL) *</label>
                <Input
                  type="number"
                  required
                  min="1"
                  placeholder="0.00"
                  value={expenseForm.amount}
                  onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value === "" ? "" : Number(e.target.value) })}
                  className="h-11 liquid-glass-input text-xl font-black font-mono text-slate-900 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Masraf Kategorisi</label>
                  <select
                    value={expenseForm.category}
                    onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                    className="w-full h-10 rounded-xl liquid-glass-input px-3 text-xs text-slate-800 outline-none"
                  >
                    <option value="Yemek">Öğle Yemeği / Döner</option>
                    <option value="Kargo">Kargo / Nakliye</option>
                    <option value="Yol/Benzin">Yakıt / Benzin / Yol</option>
                    <option value="Fatura">Fatura / Elektrik / Su</option>
                    <option value="Çay/Mutfak">Çay / Şeker / Mutfak</option>
                    <option value="Dükkan Gideri">Dükkan Bakım / Sarf Malzeme</option>
                    <option value="Diğer">Diğer Masraf</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Ödeme Kaynağı</label>
                  <select
                    value={expenseForm.paymentMethod}
                    onChange={(e) => setExpenseForm({ ...expenseForm, paymentMethod: e.target.value as "NAKIT" | "KART" })}
                    className="w-full h-10 rounded-xl liquid-glass-input px-3 text-xs text-slate-800 outline-none"
                  >
                    <option value="NAKIT">Nakit Kasadan</option>
                    <option value="KART">Şirket Kartından</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  Masraf Açıklaması * <span className="text-rose-500 font-normal">(Zorunlu)</span>
                </label>
                <Input
                  required
                  placeholder="Örn: 4 kişi usta öğle yemeği, kargo ücreti vb."
                  value={expenseForm.description}
                  onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
                  className="h-10 liquid-glass-input text-xs"
                />
              </div>

              <div className="flex gap-2 pt-3 border-t border-slate-200">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setActiveModal(null)}
                  className="w-1/2 h-11 rounded-xl bg-white border-slate-200"
                >
                  Vazgeç
                </Button>
                <Button
                  type="submit"
                  className="w-1/2 h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold"
                >
                  Masrafı Düş
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* 5. MODAL: SİLME GÜVENLİK PIN ONAYI                            */}
      {/* ───────────────────────────────────────────────────────────── */}
      {deleteTargetMovement && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-3xl liquid-glass-modal p-6 space-y-5 border border-rose-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-rose-100 text-rose-700">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Kasa Hareketi Silme Onayı</h3>
                  <p className="text-[11px] text-slate-500">Güvenlik PIN kodu gereklidir</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTargetMovement(null)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs space-y-1">
              <span className="font-bold text-rose-950 block">{deleteTargetMovement.title}</span>
              <span className="text-rose-700 block font-mono font-bold">
                {deleteTargetMovement.amount.toLocaleString("tr-TR")} ₺ ({deleteTargetMovement.time})
              </span>
            </div>

            <form onSubmit={handleDeleteMovementSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  Silme Güvenlik PIN Kodu
                </label>
                <Input
                  type="password"
                  inputMode="numeric"
                  autoFocus
                  required
                  placeholder="••••"
                  value={deletePinInput}
                  onChange={(e) => {
                    setDeletePinInput(e.target.value);
                    setDeletePinError("");
                  }}
                  className="h-11 text-center text-lg font-mono tracking-[0.4em] font-black liquid-glass-input rounded-xl"
                />
                {deletePinError && (
                  <p className="text-[11px] font-bold text-rose-600 flex items-center gap-1 mt-1">
                    <AlertCircle className="w-3.5 h-3.5" />
                    {deletePinError}
                  </p>
                )}
              </div>

              <div className="flex gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDeleteTargetMovement(null)}
                  className="w-1/2 h-10 rounded-xl text-xs font-bold"
                >
                  İptal
                </Button>
                <Button
                  type="submit"
                  className="w-1/2 h-10 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
                >
                  Onayla ve Sil
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
