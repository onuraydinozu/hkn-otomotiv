"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  LayoutGrid,
  Wallet,
  Users,
  Flame,
  Package,
  RefreshCw,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  MessageSquare,
  ChevronRight,
  QrCode,
  Building2,
  ShieldCheck,
  TrendingUp,
  BarChart3,
  Trophy,
  Printer,
} from "lucide-react";
import {
  getPartsWithInventory,
  getAccounts,
  AccountRecord,
  getTransactionHistory,
  TransactionHistoryItem,
} from "@/lib/supabase/db-service";
import { PartWithInventory } from "@/types/inventory";
import { getCashMovements, syncCashMovementsFromCloud, CashMovement } from "@/lib/cash-service";
import { shareRedListOrderWhatsApp, shareDailySummaryWhatsApp, printExecutiveReportPDF } from "@/lib/export-utils";

interface AttendanceMini {
  id: string;
  staff_name: string;
  work_date: string;
  check_in: string;
  check_out?: string | null;
}

export default function AdminDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [parts, setParts] = useState<PartWithInventory[]>([]);
  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [cashMovements, setCashMovements] = useState<CashMovement[]>([]);
  const [attendance, setAttendance] = useState<AttendanceMini[]>([]);
  const [transactions, setTransactions] = useState<TransactionHistoryItem[]>([]);
  const [pendingCustomerReturns, setPendingCustomerReturns] = useState<number>(0);

  const loadAll = async (force = false) => {
    if (force) setRefreshing(true);
    try {
      const [pList, aList, cList, attRes, txList, retRes] = await Promise.all([
        getPartsWithInventory(force).catch(() => []),
        getAccounts(force).catch(() => []),
        syncCashMovementsFromCloud().catch(() => getCashMovements()),
        fetch("/api/cloud-sync?type=attendance", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        getTransactionHistory(500).catch(() => []),
        fetch("/api/cloud-sync?type=returns", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);
      setParts(Array.isArray(pList) ? pList : []);
      setAccounts(Array.isArray(aList) ? aList : []);
      setCashMovements(Array.isArray(cList) ? cList : []);
      setTransactions(Array.isArray(txList) ? txList : []);
      if (attRes?.success && Array.isArray(attRes.data)) {
        setAttendance(attRes.data);
      }
      if (retRes?.success && Array.isArray(retRes.data)) {
        const pending = retRes.data.filter(
          (r: any) =>
            r?.source === "CUSTOMER_PORTAL" &&
            (r.status === "TALEP_ALINDI" || r.status === "INCELENIYOR")
        ).length;
        setPendingCustomerReturns(pending);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadAll(false);
  }, []);

  const todayStr = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" });

  // Kasa Hesaplamaları (Bugün)
  const todayCash = cashMovements.filter((m) => {
    if (!m.createdAt) return false;
    return new Date(m.createdAt).toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" }) === todayStr;
  });
  const todayIncome = todayCash
    .filter((m) => m.type === "ODEME_EKLE" && m.paymentType !== "ODEME")
    .reduce((s, m) => s + (Number(m.amount) || 0), 0);
  const todayExpenses = todayCash
    .filter((m) => m.type === "DUKKAN_MASRAFI")
    .reduce((s, m) => s + (Number(m.amount) || 0), 0);
  const todaySupplierPayments = todayCash
    .filter((m) => m.type === "ODEME_EKLE" && m.paymentType === "ODEME")
    .reduce((s, m) => s + (Number(m.amount) || 0), 0);
  const todayOutflow = todayExpenses + todaySupplierPayments;
  const todayNet = todayIncome - todayOutflow;

  const todayCashTotal = todayCash
    .filter((m) => m.type === "ODEME_EKLE" && m.paymentType !== "ODEME" && (!m.paymentMethod || m.paymentMethod === "NAKIT"))
    .reduce((s, m) => s + (Number(m.amount) || 0), 0);
  const todayCardTotal = todayCash
    .filter((m) => m.type === "ODEME_EKLE" && m.paymentType !== "ODEME" && m.paymentMethod === "KART")
    .reduce((s, m) => s + (Number(m.amount) || 0), 0);
  const todayTransferTotal = todayCash
    .filter((m) => m.type === "ODEME_EKLE" && m.paymentType !== "ODEME" && m.paymentMethod === "HAVALE")
    .reduce((s, m) => s + (Number(m.amount) || 0), 0);

  // Son 7 Günlük Kasa Grafiği Verisi (İstanbul Saat Dilimi)
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const dateKey = d.toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" });
    const shortLabel = d.toLocaleDateString("tr-TR", {
      day: "2-digit",
      month: "short",
      timeZone: "Europe/Istanbul",
    });
    const dayName = d.toLocaleDateString("tr-TR", {
      weekday: "short",
      timeZone: "Europe/Istanbul",
    });
    const dayMoves = cashMovements.filter(
      (m) =>
        m.createdAt &&
        new Date(m.createdAt).toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" }) === dateKey
    );
    const income = dayMoves
      .filter((m) => m.type === "ODEME_EKLE" && m.paymentType !== "ODEME")
      .reduce((s, m) => s + (Number(m.amount) || 0), 0);
    const outflow = dayMoves
      .filter((m) => m.type === "DUKKAN_MASRAFI" || (m.type === "ODEME_EKLE" && m.paymentType === "ODEME"))
      .reduce((s, m) => s + (Number(m.amount) || 0), 0);
    return { dateKey, shortLabel, dayName, income, outflow, isToday: dateKey === todayStr };
  });

  const maxChartValue = Math.max(
    1,
    ...last7Days.map((d) => Math.max(d.income, d.outflow))
  );
  const weekIncome = last7Days.reduce((s, d) => s + d.income, 0);
  const weekOutflow = last7Days.reduce((s, d) => s + d.outflow, 0);
  const weekNet = weekIncome - weekOutflow;

  // En Çok Satan 5 Parça (Gerçek Satış Hareketlerinden)
  const topSellingParts = (() => {
    const map = new Map<string, { name: string; sku: string; qty: number; revenue: number }>();
    for (const tx of transactions) {
      const t = (tx.type || "").toUpperCase();
      if (t !== "SATIS" && t !== "OUT" && t !== "SALE") continue;
      const key = tx.part_sku || tx.part_id || tx.part_name;
      if (!key) continue;
      const prev = map.get(key) || {
        name: tx.part_name || "İsimsiz Parça",
        sku: tx.part_sku || "-",
        qty: 0,
        revenue: 0,
      };
      prev.qty += Math.abs(Number(tx.quantity) || 0);
      prev.revenue += Math.abs(Number(tx.total_price) || 0);
      map.set(key, prev);
    }
    return Array.from(map.values())
      .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
      .slice(0, 5);
  })();
  const maxTopPartQty = Math.max(1, ...topSellingParts.map((p) => p.qty));

  // En Yüksek Alacaklı 5 Cari
  const topDebtors = accounts
    .filter((a) => Number(a.balance) > 0)
    .sort((a, b) => Number(b.balance) - Number(a.balance))
    .slice(0, 5);
  const maxDebtorBalance = Math.max(1, ...topDebtors.map((a) => Number(a.balance) || 0));

  // Kritik Stoklar (Kırmızı Liste)
  const criticalParts = parts
    .filter(
      (p) =>
        Number(p.available_stock ?? p.stock_quantity ?? 0) <=
        Number((p as any).critical_stock_threshold ?? (p as any).min_stock ?? 3)
    )
    .sort((a, b) => Number(a.available_stock ?? 0) - Number(b.available_stock ?? 0));

  // Cari Özet
  const totalReceivables = accounts
    .filter((a) => Number(a.balance) > 0)
    .reduce((s, a) => s + Number(a.balance), 0);
  const totalPayables = accounts
    .filter((a) => Number(a.balance) < 0)
    .reduce((s, a) => s + Math.abs(Number(a.balance)), 0);

  // Şu An Dükkandaki Personeller
  const activeStaffToday = attendance.filter((r) => r.work_date === todayStr && !r.check_out);

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      {/* Üst Başlık */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-50 border border-orange-200 text-orange-700 text-xs font-bold mb-2">
            <LayoutGrid className="w-3.5 h-3.5 text-[#FF5400]" />
            <span>YÖNETİCİ CANLI ÖZET KOKPİTİ</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
            HKN Otomotiv Kontrol Merkezi
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Günlük kasa, cari alacak/borç, kritik stok ve dükkandaki personel durumunu tek ekrandan izleyin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() =>
              printExecutiveReportPDF({
                todayIncome,
                todayOutflow,
                todayNet,
                cashTotal: todayCashTotal,
                cardTotal: todayCardTotal,
                transferTotal: todayTransferTotal,
                totalReceivables,
                totalPayables,
                criticalPartsCount: criticalParts.length,
                totalPartsCount: parts.length,
                last7Days,
                topSellingParts,
                topDebtors: topDebtors.map((a) => ({
                  name: a.name,
                  phone: a.phone,
                  balance: Number(a.balance) || 0,
                })),
              })
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md transition active:scale-95"
            title="SVG Grafikli Yönetici Özet PDF Raporu Yazdır"
          >
            <Printer className="w-4 h-4" />
            <span>Yönetici Raporu (PDF)</span>
          </button>

          <button
            type="button"
            onClick={() =>
              shareDailySummaryWhatsApp({
                totalPayments: todayIncome,
                totalExpenses: todayExpenses,
                totalSupplierPayments: todaySupplierPayments,
                netCash: todayNet,
                transactionCount: todayCash.length,
                cashTotal: todayCashTotal,
                cardTotal: todayCardTotal,
                transferTotal: todayTransferTotal,
                criticalPartsCount: criticalParts.length,
                activeStaffNames: activeStaffToday.map((s) => s.staff_name),
              })
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md transition active:scale-95"
            title="Gün sonu özetini 0538 201 5058 WhatsApp numarasına gönder"
          >
            <MessageSquare className="w-4 h-4" />
            <span>WhatsApp Gün Sonu</span>
          </button>

          <button
            type="button"
            onClick={() => loadAll(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-md transition active:scale-95 disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin text-orange-400" : ""}`} />
            <span>{refreshing ? "Güncelleniyor..." : "Canlı Yenile"}</span>
          </button>
        </div>
      </div>

      {/* BEKLEYEN MÜŞTERİ İADE TALEBİ BİLDİRİMİ */}
      {pendingCustomerReturns > 0 && (
        <Link
          href="/admin/returns"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-gradient-to-r from-orange-500 to-rose-500 text-white shadow-md hover:brightness-105 transition"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center font-black text-lg">
              {pendingCustomerReturns}
            </div>
            <div>
              <div className="text-sm font-black">
                Müşteri İade Portalından {pendingCustomerReturns} Yeni İade Talebi Bekliyor!
              </div>
              <div className="text-xs text-white/90">
                Yüklenen görselleri incelemek, onaylamak veya müşteriye yanıt yazmak için tıklayın.
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-white text-orange-700 text-xs font-black self-start sm:self-auto">
            <span>Talepleri Yönet</span>
            <ChevronRight className="w-4 h-4" />
          </span>
        </Link>
      )}

      {/* 4 ANA KPI KARTI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* 1. Net Günlük Kasa */}
        <Link
          href="/staff/cash-desk"
          className="p-5 rounded-3xl bg-white border border-slate-200/80 shadow-sm hover:shadow-md hover:border-emerald-300 transition-all group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
              Bugün Net Kasa
            </span>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200">
              <Wallet className="w-5 h-5" />
            </div>
          </div>
          <div className={`text-2xl font-black font-mono ${todayNet >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
            {todayNet >= 0 ? "+" : ""}{todayNet.toLocaleString("tr-TR")} ₺
          </div>
          <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-500 font-medium">
            <span className="text-emerald-600 font-bold">+{todayIncome.toLocaleString("tr-TR")} ₺</span>
            <span>•</span>
            <span className="text-rose-600 font-bold">-{todayOutflow.toLocaleString("tr-TR")} ₺</span>
          </div>
        </Link>

        {/* 2. Cari Alacak / Borç */}
        <Link
          href="/admin/accounts"
          className="p-5 rounded-3xl bg-white border border-slate-200/80 shadow-sm hover:shadow-md hover:border-indigo-300 transition-all group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
              Toplam Cari Alacak
            </span>
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-black font-mono text-indigo-700">
            {totalReceivables.toLocaleString("tr-TR")} ₺
          </div>
          <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-500 font-medium">
            <span>Tedarikçi Borç:</span>
            <span className="text-rose-600 font-bold">{totalPayables.toLocaleString("tr-TR")} ₺</span>
          </div>
        </Link>

        {/* 3. Kritik Stok (Kırmızı Liste) */}
        <Link
          href="/admin/red-list"
          className="p-5 rounded-3xl bg-white border border-slate-200/80 shadow-sm hover:shadow-md hover:border-rose-300 transition-all group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
              Kritik Stok (Kırmızı Liste)
            </span>
            <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600 border border-rose-200">
              <Flame className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-black font-mono text-rose-600">
            {criticalParts.length} Kalem
          </div>
          <div className="mt-2 text-[11px] text-slate-500 font-medium">
            Toplam {parts.length.toLocaleString("tr-TR")} parça kartı içinde
          </div>
        </Link>

        {/* 4. Dükkandaki Personel */}
        <Link
          href="/admin/attendance"
          className="p-5 rounded-3xl bg-white border border-slate-200/80 shadow-sm hover:shadow-md hover:border-orange-300 transition-all group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
              Şu An Dükkanda
            </span>
            <div className="p-2.5 rounded-xl bg-orange-50 text-orange-600 border border-orange-200">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-black font-mono text-slate-900">
            {activeStaffToday.length} Personel
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            {activeStaffToday.length === 0 ? (
              <span className="text-[11px] text-slate-400">Aktif giriş yapan yok</span>
            ) : (
              activeStaffToday.slice(0, 3).map((s) => (
                <span
                  key={s.id}
                  className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold"
                >
                  {s.staff_name}
                </span>
              ))
            )}
          </div>
        </Link>
      </div>

      {/* HIZLI İŞLEM KISAYOLLARI */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {[
          { label: "Tezgah Satış", href: "/staff/counter", icon: QrCode, color: "text-orange-600 bg-orange-50 border-orange-200" },
          { label: "Stok & Envanter", href: "/admin/inventory", icon: Package, color: "text-blue-600 bg-blue-50 border-blue-200" },
          { label: "Kasa Yönetimi", href: "/staff/cash-desk", icon: Wallet, color: "text-emerald-600 bg-emerald-50 border-emerald-200" },
          { label: "Cari Hesaplar", href: "/admin/accounts", icon: Building2, color: "text-indigo-600 bg-indigo-50 border-indigo-200" },
          { label: "Personel Takip", href: "/admin/attendance", icon: Clock, color: "text-amber-600 bg-amber-50 border-amber-200" },
          { label: "Yetki & Güvenlik", href: "/admin/users", icon: ShieldCheck, color: "text-purple-600 bg-purple-50 border-purple-200" },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="p-3.5 rounded-2xl bg-white border border-slate-200/80 hover:border-slate-300 hover:shadow-sm transition flex items-center gap-3"
            >
              <div className={`p-2 rounded-xl border ${item.color}`}>
                <Icon className="w-4 h-4" />
              </div>
              <span className="text-xs font-extrabold text-slate-800 truncate">{item.label}</span>
            </Link>
          );
        })}
      </div>

      {/* SON 7 GÜNLÜK KASA PERFORMANSI GRAFİĞİ */}
      <div className="p-6 rounded-3xl bg-white border border-slate-200/80 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-orange-50 text-[#FF5400] border border-orange-200">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900">Son 7 Günlük Kasa Performansı</h2>
              <p className="text-xs text-slate-500">Günlük tahsilat (giriş) ve masraf/ödeme (çıkış) karşılaştırması</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 font-bold text-emerald-700 font-mono">
              7G Giriş: +{weekIncome.toLocaleString("tr-TR")} ₺
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 font-bold text-rose-700 font-mono">
              7G Çıkış: -{weekOutflow.toLocaleString("tr-TR")} ₺
            </div>
            <div
              className={`px-3 py-1.5 rounded-xl border font-black font-mono ${
                weekNet >= 0
                  ? "bg-slate-900 text-white border-slate-800"
                  : "bg-rose-600 text-white border-rose-700"
              }`}
            >
              Net: {weekNet >= 0 ? "+" : ""}{weekNet.toLocaleString("tr-TR")} ₺
            </div>
          </div>
        </div>

        {/* Grafik Çubukları */}
        <div className="grid grid-cols-7 gap-2 sm:gap-4 items-end h-52 pt-6 pb-2 px-1 sm:px-3 bg-slate-50/70 rounded-2xl border border-slate-100">
          {last7Days.map((day) => {
            const incomePct = day.income > 0 ? Math.max(8, Math.round((day.income / maxChartValue) * 100)) : 2;
            const outflowPct = day.outflow > 0 ? Math.max(8, Math.round((day.outflow / maxChartValue) * 100)) : 2;
            return (
              <div key={day.dateKey} className="flex flex-col items-center h-full justify-end gap-2 group">
                <div className="w-full flex-1 flex items-end justify-center gap-1 sm:gap-1.5">
                  {/* Tahsilat Çubuğu */}
                  <div
                    className="relative flex-1 max-w-[26px] rounded-t-lg bg-gradient-to-t from-emerald-600 to-emerald-400 transition-all duration-300 group-hover:brightness-110"
                    style={{ height: `${incomePct}%` }}
                    title={`${day.shortLabel} Tahsilat: +${day.income.toLocaleString("tr-TR")} ₺`}
                  >
                    {day.income > 0 && (
                      <span className="hidden sm:block absolute -top-5 left-1/2 -translate-x-1/2 text-[9px] font-black text-emerald-700 font-mono whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity bg-white px-1 rounded shadow-sm border border-emerald-100 z-10">
                        +{Math.round(day.income).toLocaleString("tr-TR")}
                      </span>
                    )}
                  </div>
                  {/* Gider Çubuğu */}
                  <div
                    className="relative flex-1 max-w-[26px] rounded-t-lg bg-gradient-to-t from-rose-600 to-rose-400 transition-all duration-300 group-hover:brightness-110"
                    style={{ height: `${outflowPct}%` }}
                    title={`${day.shortLabel} Çıkış: -${day.outflow.toLocaleString("tr-TR")} ₺`}
                  >
                    {day.outflow > 0 && (
                      <span className="hidden sm:block absolute -top-5 left-1/2 -translate-x-1/2 text-[9px] font-black text-rose-700 font-mono whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity bg-white px-1 rounded shadow-sm border border-rose-100 z-10">
                        -{Math.round(day.outflow).toLocaleString("tr-TR")}
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-center leading-tight">
                  <div
                    className={`text-[10px] sm:text-[11px] font-black ${
                      day.isToday ? "text-[#FF5400]" : "text-slate-700"
                    }`}
                  >
                    {day.isToday ? "Bugün" : day.dayName}
                  </div>
                  <div className="text-[9px] sm:text-[10px] text-slate-400 font-medium">{day.shortLabel}</div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-end gap-4 text-[11px] font-bold text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
            Tahsilat (Giriş)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
            Masraf & Ödeme (Çıkış)
          </span>
        </div>
      </div>

      {/* ANALİTİK PANEL: ÇOK SATANLAR & EN YÜKSEK ALACAKLI CARİLER */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. En Çok Satan 5 Parça */}
        <div className="p-6 rounded-3xl bg-white border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-amber-50 text-amber-600 border border-amber-200">
                <Trophy className="w-4 h-4" />
              </div>
              <h2 className="text-base font-black text-slate-900">En Çok Satan 5 Parça</h2>
            </div>
            <Link href="/admin/inventory" className="text-xs font-bold text-orange-600 hover:underline inline-flex items-center gap-1">
              <span>Stok Listesi</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="py-8 text-center text-xs text-slate-400">Yükleniyor...</div>
          ) : topSellingParts.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Henüz kayıtlı parça satış hareketi bulunmuyor.
            </div>
          ) : (
            <div className="space-y-3">
              {topSellingParts.map((item, idx) => {
                const pct = Math.max(10, Math.round((item.qty / maxTopPartQty) * 100));
                return (
                  <div key={`${item.sku}-${idx}`} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-lg bg-slate-900 text-white text-[10px] font-black flex items-center justify-center flex-shrink-0">
                          {idx + 1}
                        </span>
                        <span className="font-bold text-slate-800 truncate">{item.name}</span>
                        <span className="text-[10px] font-mono text-slate-400 flex-shrink-0">{item.sku}</span>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0 font-mono">
                        <span className="font-black text-orange-600">{item.qty} Adet</span>
                        {item.revenue > 0 && (
                          <span className="text-[11px] text-slate-500">
                            ({item.revenue.toLocaleString("tr-TR")} ₺)
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#FF5400] to-amber-400"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 2. En Yüksek Alacaklı 5 Cari */}
        <div className="p-6 rounded-3xl bg-white border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200">
                <Building2 className="w-4 h-4" />
              </div>
              <h2 className="text-base font-black text-slate-900">En Yüksek Alacaklı 5 Cari</h2>
            </div>
            <Link href="/admin/accounts" className="text-xs font-bold text-indigo-600 hover:underline inline-flex items-center gap-1">
              <span>Cari Hesaplar</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="py-8 text-center text-xs text-slate-400">Yükleniyor...</div>
          ) : topDebtors.length === 0 ? (
            <div className="py-8 text-center text-xs text-emerald-600 font-semibold">
              Şu an açık alacak bakiyesi olan cari bulunmuyor.
            </div>
          ) : (
            <div className="space-y-3">
              {topDebtors.map((acc, idx) => {
                const bal = Number(acc.balance) || 0;
                const pct = Math.max(10, Math.round((bal / maxDebtorBalance) * 100));
                return (
                  <div key={acc.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-lg bg-indigo-600 text-white text-[10px] font-black flex items-center justify-center flex-shrink-0">
                          {idx + 1}
                        </span>
                        <span className="font-bold text-slate-800 truncate">{acc.name}</span>
                        {acc.phone && (
                          <span className="hidden sm:inline text-[10px] font-mono text-slate-400 flex-shrink-0">
                            {acc.phone}
                          </span>
                        )}
                      </div>
                      <span className="font-black font-mono text-indigo-700 flex-shrink-0">
                        {bal.toLocaleString("tr-TR")} ₺
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-sky-400"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ALT 2 CANLI PANEL */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Son Kasa Hareketleri */}
        <div className="p-6 rounded-3xl bg-white border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-black text-slate-900">Son Kasa Hareketleri</h2>
            <Link href="/staff/cash-desk" className="text-xs font-bold text-orange-600 hover:underline inline-flex items-center gap-1">
              <span>Tümünü Gör</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="py-8 text-center text-xs text-slate-400">Yükleniyor...</div>
          ) : cashMovements.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">Henüz kasa hareketi bulunmuyor.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {cashMovements.slice(0, 7).map((m) => {
                const isOut = m.type === "DUKKAN_MASRAFI" || (m.type === "ODEME_EKLE" && m.paymentType === "ODEME");
                return (
                  <div key={m.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`p-2 rounded-xl flex-shrink-0 ${
                          isOut ? "bg-rose-50 text-rose-600" : "bg-emerald-50 text-emerald-600"
                        }`}
                      >
                        {isOut ? <ArrowDownRight className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-800 truncate">{m.title}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {m.time} • {m.paymentMethod || "Nakit"}
                        </div>
                      </div>
                    </div>
                    <div
                      className={`text-xs font-black font-mono flex-shrink-0 ${
                        isOut ? "text-rose-600" : "text-emerald-700"
                      }`}
                    >
                      {isOut ? "-" : "+"}{Number(m.amount || 0).toLocaleString("tr-TR")} ₺
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 2. Kritik Stok Uyarıları */}
        <div className="p-6 rounded-3xl bg-white border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-black text-slate-900">Acil Tedarik Gereken Parçalar</h2>
            <div className="flex items-center gap-2">
              {criticalParts.length > 0 && (
                <button
                  type="button"
                  onClick={() => shareRedListOrderWhatsApp(criticalParts)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition"
                  title="Tedarikçiye WhatsApp sipariş listesi gönder"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </button>
              )}
              <Link href="/admin/red-list" className="text-xs font-bold text-rose-600 hover:underline inline-flex items-center gap-1">
                <span>Kırmızı Liste</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {loading ? (
            <div className="py-8 text-center text-xs text-slate-400">Yükleniyor...</div>
          ) : criticalParts.length === 0 ? (
            <div className="py-8 text-center text-xs text-emerald-600 font-semibold">
              Harika! Şu an kritik seviyenin altında parça bulunmuyor.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {criticalParts.slice(0, 7).map((p) => {
                const qty = Number(p.available_stock ?? p.stock_quantity ?? 0);
                return (
                  <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800 truncate">{p.name}</div>
                      <div className="text-[11px] text-slate-400 font-mono truncate">
                        {p.sku || p.hkn_sku || "-"} • OEM: {p.oem_number || "-"}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-black font-mono flex-shrink-0 ${
                        qty === 0
                          ? "bg-rose-100 text-rose-700 border border-rose-200"
                          : "bg-amber-100 text-amber-800 border border-amber-200"
                      }`}
                    >
                      {qty} Adet
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
