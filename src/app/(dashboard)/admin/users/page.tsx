"use client";

import React, { useState, useEffect } from "react";
import {
  getSystemUsers,
  saveSystemUser,
  deleteSystemUser,
  SystemUser
} from "@/lib/app-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  UserPlus,
  Users,
  Shield,
  Trash2,
  CheckCircle2,
  X,
  Sparkles,
  Lock
} from "lucide-react";

export default function AdminUsersPage() {
  const [users, setUsers] = useState<SystemUser[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    password: "",
    role: "staff" as SystemUser["role"],
    roleName: "Depo & Sayım Sorumlusu",
    status: "ACTIVE" as SystemUser["status"],
  });

  const loadUsers = () => {
    setUsers(getSystemUsers());
  };

  useEffect(() => {
    loadUsers();
    window.addEventListener("hkn_users_updated", loadUsers);
    return () => window.removeEventListener("hkn_users_updated", loadUsers);
  }, []);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const handleRoleChange = (role: SystemUser["role"]) => {
    const roleNames: Record<SystemUser["role"], string> = {
      admin: "Sistem Yöneticisi",
      staff: "Depo & Sayım Sorumlusu",
      counter: "Tezgâh Satış Görevlisi",
    };
    setFormData({
      ...formData,
      role,
      roleName: roleNames[role],
    });
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.fullName || !formData.email || !formData.password) return;

    saveSystemUser(formData);
    setIsModalOpen(false);
    showToast(`"${formData.fullName}" başarıyla eklendi. Artık hemen giriş yapabilir!`);
    setFormData({
      fullName: "",
      email: "",
      password: "",
      role: "staff",
      roleName: "Depo & Sayım Sorumlusu",
      status: "ACTIVE",
    });
  };

  const handleDelete = (userId: string, name: string) => {
    if (confirm(`"${name}" adlı personeli silmek istediğinize emin misiniz?`)) {
      deleteSystemUser(userId);
      showToast(`"${name}" sistemden silindi.`);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* Toast */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-slate-900 text-white shadow-2xl animate-in slide-in-from-bottom-5">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
          <span className="text-xs font-semibold">{toastMsg}</span>
        </div>
      )}

      {/* Üst Başlık & Buton */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-200/80 border border-slate-300 text-slate-800 text-xs font-semibold mb-2">
            <Shield className="w-3.5 h-3.5 text-orange-600" />
            <span>KULLANICI & ROL YÖNETİMİ</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 flex items-center gap-3">
            <Users className="w-7 h-7 text-slate-900" />
            Personel ve Yetki Yönetimi
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Yeni personel hesabı oluşturun, şifre ve yetki belirleyin. Eklenen kullanıcılar anında giriş yapabilir.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="gap-2 text-xs font-bold h-11 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white shadow-md shadow-slate-900/10"
        >
          <UserPlus className="w-4 h-4 stroke-[2.5]" />
          <span>Yeni Personel Ekle</span>
        </Button>
      </div>

      {/* Personel Tablosu (Liquid Glass) */}
      <div className="rounded-3xl liquid-glass-card overflow-hidden">
        <div className="p-5 border-b border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-slate-500 shrink-0" />
            <h3 className="text-base font-extrabold text-slate-900">Mevcut Personeller</h3>
          </div>
          <span className="text-xs font-mono font-bold text-slate-500 bg-slate-100 px-3 py-1 rounded-full w-max">
            {users.length} Kayıt
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/80 border-b border-slate-200 text-xs font-bold text-slate-600">
              <tr>
                <th className="px-5 py-3.5">Ad Soyad</th>
                <th className="px-5 py-3.5">E-Posta / Kullanıcı Adı</th>
                <th className="px-5 py-3.5">Güvenlik</th>
                <th className="px-5 py-3.5">Yetki / Rol</th>
                <th className="px-5 py-3.5">Kayıt Tarihi</th>
                <th className="px-5 py-3.5 text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                return (
                  <tr key={u.id} className="hover:bg-white/90 transition-colors">
                    <td className="px-5 py-4">
                      <span className="font-bold text-slate-900 block">{u.fullName}</span>
                    </td>
                    <td className="px-5 py-4 font-mono text-xs text-slate-700">
                      {u.email}
                    </td>
                    <td className="px-5 py-4 text-xs">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 font-mono text-[11px] font-bold border border-slate-200">
                        <Lock className="w-3 h-3 text-slate-500" />
                        •••••••• (Korumalı)
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <span className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${
                        u.role === "admin" ? "bg-purple-50 text-purple-800 border border-purple-200" :
                        u.role === "counter" ? "bg-blue-50 text-blue-800 border border-blue-200" :
                        "bg-orange-50 text-orange-800 border border-orange-200"
                      }`}>
                        {u.roleName}
                      </span>
                    </td>
                    <td className="px-5 py-4 font-mono text-xs text-slate-500">
                      {u.createdAt}
                    </td>
                    <td className="px-5 py-4 text-right">
                      {u.email !== "admin@hknotomotiv.com" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleDelete(u.id, u.fullName)}
                          className="h-8 px-2.5 text-xs text-rose-600 hover:bg-rose-50 border-rose-200 hover:border-rose-300"
                        >
                          <Trash2 className="w-3.5 h-3.5 mr-1" />
                          <span>Sil</span>
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* YENİ PERSONEL EKLEME MODALI */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm animate-in fade-in-50">
          <div className="relative w-full max-w-md rounded-3xl liquid-glass-modal p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Yeni Personel Hesabı Oluştur</h3>
                <p className="text-xs text-slate-500">Kullanıcı anında sisteme giriş yapabilecektir</p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Personel Adı Soyadı *</label>
                <Input
                  required
                  placeholder="Örn: Caner Yılmaz"
                  value={formData.fullName}
                  onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                  className="h-10 liquid-glass-input text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Kullanıcı Adı / E-Posta *</label>
                <Input
                  type="email"
                  required
                  placeholder="caner@hknotomotiv.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="h-10 liquid-glass-input text-xs font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Giriş Parolası *</label>
                <Input
                  type="text"
                  required
                  placeholder="••••••••"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  className="h-10 liquid-glass-input text-xs font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Yetki / Rol *</label>
                <select
                  value={formData.role}
                  onChange={(e) => handleRoleChange(e.target.value as SystemUser["role"])}
                  className="w-full h-10 rounded-xl liquid-glass-input px-3 text-xs text-slate-900 font-bold outline-none"
                >
                  <option value="staff">Depo & Sayım Sorumlusu (Kör Sayım + Depo)</option>
                  <option value="counter">Tezgâh Satış Görevlisi (Hızlı POS + Satış)</option>
                  <option value="admin">Sistem Yöneticisi (Tam Yetkili)</option>
                </select>
              </div>

              <div className="flex gap-2 pt-3 border-t border-slate-200">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsModalOpen(false)}
                  className="w-1/2 h-11 rounded-xl bg-white border-slate-200"
                >
                  Vazgeç
                </Button>
                <Button
                  type="submit"
                  className="w-1/2 h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold"
                >
                  Hesabı Aç
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
