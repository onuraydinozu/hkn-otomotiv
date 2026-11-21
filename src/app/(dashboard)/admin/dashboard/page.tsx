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
} from "lucide-react";
import { getPartsWithInventory, getAccounts, AccountRecord } from "@/lib/supabase/db-service";
import { PartWithInventory } from "@/types/inventory";
import { getCashMovements, syncCashMovementsFromCloud, CashMovement } from "@/lib/cash-service";
import { shareRedListOrderWhatsApp } from "@/lib/export-utils";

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

  const loadAll = async (force = false) => {
    if (force) setRefreshing(true);
    try {
      const [pList, aList, cList, attRes] = await Promise.all([
        getPartsWithInventory(force).catch(() => []),
        getAccounts(force).catch(() => []),
        syncCashMovementsFromCloud().catch(() => getCashMovements()),
        fetch("/api/cloud-sync?type=attendance", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);
      setParts(Array.isArray(pList) ? pList : []);
      setAccounts(Array.isArray(aList) ? aList : []);
      setCashMovements(Array.isArray(cList) ? cList : []);
      if (attRes?.success && Array.isArray(attRes.data)) {
        setAttendance(attRes.data);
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
  const todayOutflow = todayCash
    .filter((m) => m.type === "DUKKAN_MASRAFI" || (m.type === "ODEME_EKLE" && m.paymentType === "ODEME"))
    .reduce((s, m) => s + (Number(m.amount) || 0), 0);
  const todayNet = todayIncome - todayOutflow;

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

        <button
          type="button"
          onClick={() => loadAll(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-md transition active:scale-95 disabled:opacity-60 self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin text-orange-400" : ""}`} />
          <span>{refreshing ? "Güncelleniyor..." : "Canlı Yenile"}</span>
        </button>
      </div>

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
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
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
