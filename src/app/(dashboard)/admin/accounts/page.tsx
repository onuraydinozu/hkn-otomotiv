"use client";

import React, { useState, useEffect } from "react";
import { getAccounts, createAccountInDb, processAccountPayment, updateAccountInDb } from "@/lib/supabase/db-service";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  Banknote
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
  const [accounts, setAccounts] = useState<AccountItem[]>([
    {
      id: "acc-1",
      code: "CAR-0101",
      name: "Öztürk Kardeşler Oto Servis San. Ltd.",
      type: "YETKILI_SERVIS",
      taxNo: "6540129381",
      phone: "0532 111 22 33",
      balance: 42500.0, // Alacağımız var
      lastMovement: "2026-03-15",
    },
    {
      id: "acc-2",
      code: "CAR-0102",
      name: "Bosch Fren Sistemleri Tedarik A.Ş.",
      type: "TEDARIKCI",
      taxNo: "1890348271",
      phone: "0216 444 00 00",
      balance: -118000.0, // Bizim borcumuz var
      lastMovement: "2026-03-12",
    },
    {
      id: "acc-3",
      code: "CAR-0103",
      name: "Marmara Filo Kiralama ve Bakım A.Ş.",
      type: "TOPTAN_MUSTERI",
      taxNo: "9021849201",
      phone: "0212 888 77 66",
      balance: 85200.0,
      lastMovement: "2026-03-14",
    },
    {
      id: "acc-4",
      code: "CAR-0104",
      name: "Continental ContiTech Türkiye Distribütörü",
      type: "TEDARIKCI",
      taxNo: "3310928374",
      phone: "0212 555 11 22",
      balance: -64000.0,
      lastMovement: "2026-03-10",
    },
  ]);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState<string>("ALL");

  // Supabase'den Canlı Carileri Çek
  useEffect(() => {
    async function loadLiveAccounts() {
      const live = await getAccounts();
      if (live && live.length > 0) {
        const formatted: AccountItem[] = live.map((a) => ({
          id: a.id,
          code: a.code,
          name: a.name,
          type: a.type === "SUPPLIER" ? "TEDARIKCI" : "YETKILI_SERVIS",
          taxNo: a.tax_number || "Belirtilmedi",
          phone: a.phone || "-",
          balance: Number(a.balance) || 0,
          lastMovement: a.last_movement_at ? a.last_movement_at.slice(0, 10) : "2026-03-15",
        }));
        setAccounts(formatted);
      }
    }
    loadLiveAccounts();
  }, []);

  // Modallar
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [paymentModalAccount, setPaymentModalAccount] = useState<AccountItem | null>(null);
  const [editModalAccount, setEditModalAccount] = useState<AccountItem | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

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
  const handleAddAccountSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAcc.name) return;

    const created: AccountItem = {
      id: `acc-${Date.now()}`,
      code: `CAR-${Math.floor(1000 + Math.random() * 9000)}`,
      name: newAcc.name,
      type: newAcc.type,
      taxNo: newAcc.taxNo || "1111111111",
      phone: newAcc.phone || "0500 000 00 00",
      balance: Number(newAcc.initialBalance),
      lastMovement: new Date().toISOString().slice(0, 10),
    };

    // Supabase'e kaydet
    createAccountInDb({
      code: created.code,
      name: created.name,
      type: created.type === "TEDARIKCI" ? "SUPPLIER" : "CUSTOMER",
      phone: created.phone,
      tax_number: created.taxNo,
      balance: created.balance,
    });

    setAccounts([created, ...accounts]);
    setIsAddModalOpen(false);
    setNewAcc({
      name: "",
      type: "YETKILI_SERVIS",
      taxNo: "",
      phone: "",
      initialBalance: 0,
    });
    showToast(`"${created.name}" cari kartı başarıyla açıldı (Supabase Senkronize Edildi).`);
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
                lastMovement: new Date().toISOString().slice(0, 10),
              }
            : item
        )
      );

      showToast(`"${editAcc.name}" cari bilgileri ve bakiyesi güncellendi.`);
      setEditModalAccount(null);
    } catch (err: any) {
      showToast("Cari güncellenirken hata oluştu.");
    }
  };

  // 2. Ödeme Ekleme (Tahsilat / Ödeme) İşleme
  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalAccount || paymentAmount === "" || paymentAmount <= 0) return;

    // Supabase üzerinde bakiyeyi güncelle
    processAccountPayment(paymentModalAccount.id, paymentAmount, paymentType);

    setAccounts((prev) =>
      prev.map((item) => {
        if (item.id === paymentModalAccount.id) {
          const change = paymentType === "TAHSILAT" ? -paymentAmount : paymentAmount;
          return {
            ...item,
            balance: item.balance + change,
            lastMovement: new Date().toISOString().slice(0, 10),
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

  // 3. Cari Ekstre İndir (Excel / CSV)
  const handleExportAccounts = () => {
    const headers = ["Cari Kodu", "Firma Unvani", "Cari Tipi", "Vergi No", "Telefon", "Bakiye (TL)", "Durum", "Son Islem"];
    const rows = filteredAccounts.map((a) => [
      a.code,
      `"${a.name.replace(/"/g, '""')}"`,
      a.type,
      a.taxNo,
      a.phone,
      a.balance,
      a.balance > 0 ? "Alacakliyiz" : a.balance < 0 ? "Borcluyuz" : "Bakiyesiz",
      a.lastMovement,
    ]);

    const csvContent = "\uFEFF" + [headers.join(";"), ...rows.map((r) => r.join(";"))].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `HKN_Cari_Hesap_Ekstresi_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast("Cari hesap listesi Excel formatında başarıyla indirildi.");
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

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      {/* Toast Bildirim */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-slate-900 text-white shadow-2xl animate-in slide-in-from-bottom-5">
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
            Yetkili oto servisleri, toptancı müşteriler ve yedek parça tedarikçileri bakiye ve hesap yönetimi.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={handleExportAccounts}
            className="gap-2 text-xs font-semibold h-11 px-4 rounded-xl bg-white/80 hover:bg-white border-slate-200 text-slate-700 shadow-sm"
          >
            <Download className="w-4 h-4 text-slate-500" />
            <span>Cari Ekstre İndir</span>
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
        <div className="p-5 rounded-3xl liquid-glass-card space-y-1">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Toplam Alacaklarımız</span>
          <div className="flex items-center justify-between">
            <span className="text-2xl sm:text-3xl font-black text-emerald-700 font-mono">
              +{totalReceivables.toLocaleString("tr-TR")} ₺
            </span>
            <span className="p-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
              <ArrowUpRight className="w-5 h-5" />
            </span>
          </div>
          <p className="text-[11px] text-slate-400">Servis ve müşterilerden tahsil edilecek bakiye</p>
        </div>

        <div className="p-5 rounded-3xl liquid-glass-card space-y-1">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Tedarikçi Borçlarımız</span>
          <div className="flex items-center justify-between">
            <span className="text-2xl sm:text-3xl font-black text-rose-600 font-mono">
              -{totalPayables.toLocaleString("tr-TR")} ₺
            </span>
            <span className="p-2 rounded-xl bg-rose-50 text-rose-600 border border-rose-200">
              <ArrowDownRight className="w-5 h-5" />
            </span>
          </div>
          <p className="text-[11px] text-slate-400">Parça üretici ve distribütörlerine ödenecek</p>
        </div>

        <div className="p-5 rounded-3xl liquid-glass-card space-y-1">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Net Cari Pozisyon</span>
          <div className="flex items-center justify-between">
            <span className="text-2xl sm:text-3xl font-black text-slate-900 font-mono">
              {(totalReceivables - totalPayables).toLocaleString("tr-TR")} ₺
            </span>
            <span className="p-2 rounded-xl bg-slate-100 text-slate-800 border border-slate-200">
              <CreditCard className="w-5 h-5" />
            </span>
          </div>
          <p className="text-[11px] text-slate-400">Aktif {accounts.length} kayıtlı ticari cari kart</p>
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
                <th className="px-5 py-3.5 text-right">İşlemler</th>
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
                      <div className="inline-flex items-center gap-2">
                        <Button
                          size="sm"
                          onClick={() => {
                            setPaymentType("TAHSILAT");
                            setPaymentModalAccount(acc);
                          }}
                          className="h-8 px-3 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-sm gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Ödeme Ekle</span>
                        </Button>

                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenEdit(acc)}
                          className="h-8 px-3 text-xs font-bold bg-white/80 hover:bg-slate-100 text-slate-700 border-slate-200 rounded-lg shadow-sm gap-1.5"
                        >
                          <Edit2 className="w-3.5 h-3.5 text-slate-500" />
                          <span>Düzenle</span>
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

      {/* ÖDEME EKLE MODALI */}
      {paymentModalAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-md rounded-3xl liquid-glass-modal p-6 sm:p-8 space-y-5">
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

      {/* CARİ DÜZENLE MODALI */}
      {editModalAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-lg rounded-3xl liquid-glass-modal p-6 sm:p-8 space-y-5">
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

              <div className="grid grid-cols-2 gap-3">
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

              <div className="grid grid-cols-2 gap-3">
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

      {/* YENİ CARİ KART EKLEME MODALI */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-lg rounded-3xl liquid-glass-modal p-6 sm:p-8 space-y-5">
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
                  placeholder="Örn: Anadolu Oto Servis Ltd. Şti."
                  value={newAcc.name}
                  onChange={(e) => setNewAcc({ ...newAcc, name: e.target.value })}
                  className="h-10 liquid-glass-input text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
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

              <div className="grid grid-cols-2 gap-3">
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
    </div>
  );
}
