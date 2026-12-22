"use client";

import React, { useState, useEffect, useMemo } from "react";
import { getTodayAttendance, getAttendanceHistory, deleteAttendanceRecord } from "@/app/actions/attendance";
import { resetAttendanceToday } from "@/app/actions/deviceLocks";
import { verifyDeleteSecurityPinServer } from "@/lib/security-service";
import {
  getDeletedAttendanceIds,
  getDeletedAttendanceLog,
  saveDeletedAttendance,
  saveDeletedAttendanceBatch,
  restoreDeletedAttendance,
  getActiveUserName,
  DeletedAttendanceLog,
} from "@/lib/audit-service";
import {
  Users,
  Clock,
  QrCode,
  Calendar,
  CalendarDays,
  TrendingUp,
  Award,
  Filter,
  Download,
  Search,
  CheckCircle2,
  ChevronRight,
  UserCheck,
  Building2,
  Flame,
  RotateCcw,
  Trash2,
  Lock,
  AlertTriangle,
  X,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { exportToExcel, printDocument } from "@/lib/export-utils";

const STORE_DEFAULT_LAT = 40.9912;
const STORE_DEFAULT_LNG = 29.1523;

interface StaffSummary {
  staffName: string;
  totalDays: number;
  totalMinutes: number;
  weekMinutes: number;
  monthMinutes: number;
  todayMinutes: number;
  lastRecordDate?: string;
  isCurrentlyInStore: boolean;
  lastCheckInPhoto?: string | null;
  lastCheckOutPhoto?: string | null;
  lastCheckInTime?: string;
  lastCheckOutTime?: string;
  lastLatitude?: number | null;
  lastLongitude?: number | null;
}

// 2 YUVARLAK GİRİŞ-ÇIKIŞ FOTOĞRAF TASARIMI
function TwoCirclePhotos({
  checkInPhoto,
  checkOutPhoto,
  staffName,
  checkInTime,
  checkOutTime,
  size = "md",
  onPhotoClick,
}: {
  checkInPhoto?: string | null;
  checkOutPhoto?: string | null;
  staffName: string;
  checkInTime?: string;
  checkOutTime?: string;
  size?: "sm" | "md" | "lg";
  onPhotoClick?: (url: string, title: string, subtitle?: string) => void;
}) {
  const sizeClasses = {
    sm: "w-9 h-9 text-[10px]",
    md: "w-12 h-12 text-xs",
    lg: "w-14 h-14 text-sm",
  }[size];

  const badgeClasses = {
    sm: "text-[8px] px-1 py-0",
    md: "text-[9px] px-1.5 py-0.2",
    lg: "text-[10px] px-1.5 py-0.5",
  }[size];

  return (
    <div className="flex items-center gap-2 flex-shrink-0">
      {/* 1. GİRİŞ FOTOĞRAFI (YEŞİL YUVARLAK) */}
      <div className="relative group flex flex-col items-center">
        <button
          type="button"
          onClick={() => {
            if (checkInPhoto && onPhotoClick) {
              onPhotoClick(checkInPhoto, `${staffName} - Giriş Fotoğrafı`, checkInTime ? `Giriş Saati: ${checkInTime}` : undefined);
            }
          }}
          disabled={!checkInPhoto}
          className={`${sizeClasses} rounded-full overflow-hidden ring-2 ring-emerald-500 bg-emerald-50 shadow-sm flex items-center justify-center flex-shrink-0 transition-all ${
            checkInPhoto ? "cursor-pointer hover:scale-105 hover:ring-emerald-600 active:scale-95" : "cursor-default"
          }`}
          title={checkInPhoto ? `Giriş Fotoğrafı (Büyütmek için tıkla) ${checkInTime ? `• ${checkInTime}` : ""}` : "Giriş fotoğrafı yok"}
        >
          {checkInPhoto ? (
            <img src={checkInPhoto} alt={`${staffName} Giriş`} className="w-full h-full object-cover" />
          ) : (
            <span className="font-black text-emerald-700">{staffName.slice(0, 2).toUpperCase()}</span>
          )}
        </button>
        <span
          className={`absolute -bottom-1 bg-emerald-700 text-white font-extrabold rounded-full shadow-xs ring-1 ring-white ${badgeClasses} pointer-events-none`}
        >
          Giriş
        </span>
      </div>

      {/* 2. ÇIKIŞ FOTOĞRAFI (TURUNCU YUVARLAK) */}
      <div className="relative group flex flex-col items-center">
        <button
          type="button"
          onClick={() => {
            if (checkOutPhoto && onPhotoClick) {
              onPhotoClick(checkOutPhoto, `${staffName} - Çıkış Fotoğrafı`, checkOutTime ? `Çıkış Saati: ${checkOutTime}` : undefined);
            }
          }}
          disabled={!checkOutPhoto}
          className={`${sizeClasses} rounded-full overflow-hidden ring-2 ${
            checkOutPhoto ? "ring-orange-500 bg-orange-50 cursor-pointer hover:scale-105 hover:ring-orange-600 active:scale-95" : "ring-slate-300 bg-slate-100 cursor-default"
          } shadow-sm flex items-center justify-center flex-shrink-0 transition-all`}
          title={checkOutPhoto ? `Çıkış Fotoğrafı (Büyütmek için tıkla) ${checkOutTime ? `• ${checkOutTime}` : ""}` : "Henüz çıkış yapılmadı"}
        >
          {checkOutPhoto ? (
            <img src={checkOutPhoto} alt={`${staffName} Çıkış`} className="w-full h-full object-cover" />
          ) : (
            <span className="font-bold text-slate-400 text-[10px]">Yok</span>
          )}
        </button>
        <span
          className={`absolute -bottom-1 ${
            checkOutPhoto ? "bg-orange-600 text-white" : "bg-slate-500 text-slate-100"
          } font-extrabold rounded-full shadow-xs ring-1 ring-white ${badgeClasses} pointer-events-none`}
        >
          Çıkış
        </span>
      </div>
    </div>
  );
}

const DEFAULT_HISTORICAL_ATTENDANCE = [
  {
    id: "att-hist-1",
    staff_name: "hakan",
    work_date: "2026-09-17",
    check_in: "2026-09-17T10:27:00.000Z",
    check_out: "2026-09-17T10:28:00.000Z",
    check_in_photo: null,
    check_out_photo: null,
    latitude: 40.9912,
    longitude: 29.1523,
    created_at: "2026-09-17T10:27:00.000Z",
  },
  {
    id: "att-hist-2",
    staff_name: "denemee",
    work_date: "2026-09-17",
    check_in: "2026-09-17T09:48:00.000Z",
    check_out: "2026-09-17T09:49:00.000Z",
    check_in_photo: null,
    check_out_photo: null,
    latitude: 40.9912,
    longitude: 29.1523,
    created_at: "2026-09-17T09:48:00.000Z",
  },
  {
    id: "att-hist-3",
    staff_name: "a",
    work_date: "2026-09-17",
    check_in: "2026-09-16T21:12:00.000Z",
    check_out: "2026-09-17T08:31:00.000Z",
    check_in_photo: null,
    check_out_photo: null,
    latitude: 40.9912,
    longitude: 29.1523,
    created_at: "2026-09-16T21:12:00.000Z",
  },
  {
    id: "att-hist-4",
    staff_name: "a",
    work_date: "2026-09-16",
    check_in: "2026-09-16T20:44:00.000Z",
    check_out: "2026-09-16T20:50:00.000Z",
    check_in_photo: null,
    check_out_photo: null,
    latitude: 40.9912,
    longitude: 29.1523,
    created_at: "2026-09-16T20:44:00.000Z",
  },
  {
    id: "att-hist-5",
    staff_name: "Nur banu",
    work_date: "2026-09-16",
    check_in: "2026-09-16T20:32:00.000Z",
    check_out: "2026-09-16T20:32:30.000Z",
    check_in_photo: null,
    check_out_photo: null,
    latitude: 40.9912,
    longitude: 29.1523,
    created_at: "2026-09-16T20:32:00.000Z",
  },
  {
    id: "att-hist-6",
    staff_name: "Onur Aydın",
    work_date: "2026-09-16",
    check_in: "2026-09-16T19:56:00.000Z",
    check_out: "2026-09-16T19:57:00.000Z",
    check_in_photo: null,
    check_out_photo: null,
    latitude: 40.9912,
    longitude: 29.1523,
    created_at: "2026-09-16T19:56:00.000Z",
  },
];

export default function AdminAttendancePage() {
  const [records, setRecords] = useState<any[]>([]);
  const [historyRecords, setHistoryRecords] = useState<any[]>(() => DEFAULT_HISTORICAL_ATTENDANCE);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<"summary" | "today" | "history">("summary");
  const [selectedStaffFilter, setSelectedStaffFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [previewPhoto, setPreviewPhoto] = useState<{
    url: string;
    title: string;
    subtitle?: string;
  } | null>(null);

  // Silme İşlemi Stateleri
  const [deleteTargetRecord, setDeleteTargetRecord] = useState<any | null>(null);
  const [deleteSecurityPinInput, setDeleteSecurityPinInput] = useState("");
  const [deletePinError, setDeletePinError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [deletedLogs, setDeletedLogs] = useState<DeletedAttendanceLog[]>([]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const handleDeleteAttendanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTargetRecord) return;
    if (!(await verifyDeleteSecurityPinServer(deleteSecurityPinInput))) {
      setDeletePinError("Hatalı Silme Güvenlik Şifresi! Lütfen geçerli silme şifresini giriniz (Varsayılan: 5858).");
      return;
    }

    setIsDeleting(true);
    setDeletePinError(null);
    
    const rawDateSource = deleteTargetRecord.work_date || deleteTargetRecord.check_in || deleteTargetRecord.created_at;
    const formattedDate = rawDateSource ? new Date(rawDateSource).toLocaleDateString("tr-TR") : new Date().toLocaleDateString("tr-TR");
    const checkInTimeStr = deleteTargetRecord.check_in
      ? new Date(deleteTargetRecord.check_in).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })
      : "-";
    const checkOutTimeStr = deleteTargetRecord.check_out
      ? new Date(deleteTargetRecord.check_out).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })
      : "Devam Ediyor";

    // Log deletion
    saveDeletedAttendance({
      id: deleteTargetRecord.id,
      staffName: deleteTargetRecord.staff_name || "Bilinmiyor",
      date: formattedDate,
      time: `${checkInTimeStr} - ${checkOutTimeStr}`,
      type: deleteTargetRecord.check_out ? "GİRİŞ & ÇIKIŞ" : "GİRİŞ",
      deletedAt: new Date().toISOString(),
      deletedBy: `${getActiveUserName()} (Yönetici)`
    });
    
    try {
      await fetch("/api/cloud-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "attendance",
          action: "delete",
          payload: { recordId: deleteTargetRecord.id },
        }),
      });
    } catch {
      await deleteAttendanceRecord(deleteTargetRecord.id);
    }
    setIsDeleting(false);

    // Her halükarda locali temizle (RLS başarısız olsa bile gizle)
    showToast(`"${deleteTargetRecord.staff_name}" adlı personelin mesai kaydı başarıyla silindi.`);
    setDeleteTargetRecord(null);
    setDeleteSecurityPinInput("");
    setDeletePinError(null);
    fetchRecords();
  };

  const handleRestoreAttendance = (log: DeletedAttendanceLog) => {
    restoreDeletedAttendance(log.id);
    showToast(`"${log.staffName}" adlı personelin mesai kaydı geri yüklendi.`);
    fetchRecords();
  };

  const fetchRecords = async () => {
    setDeletedLogs(getDeletedAttendanceLog());
    const deletedIds = getDeletedAttendanceIds();

    let localRecords: any[] = [];
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem("hkn_attendance_records_v1");
        if (raw) localRecords = JSON.parse(raw);
      } catch {}
    }

    let cloudData: any[] = [];
    let todayData: any[] = [];
    let historyData: any[] = [];
    try {
      const apiRes = await fetch("/api/cloud-sync?type=attendance", { cache: "no-store" });
      if (apiRes.ok) {
        const json = await apiRes.json();
        if (json?.success && Array.isArray(json.data)) {
          cloudData = json.data;
        }
      }
    } catch {}

    if (cloudData.length === 0) {
      try {
        const [todayRes, historyRes] = await Promise.all([
          getTodayAttendance(),
          getAttendanceHistory(365),
        ]);
        todayData = todayRes?.data || [];
        historyData = historyRes?.data || [];
      } catch {}
    }

    const todayStr = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().split("T")[0];
    const map = new Map<string, any>();

    for (const list of [DEFAULT_HISTORICAL_ATTENDANCE, historyData, todayData, localRecords, cloudData]) {
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        if (!item || !item.id || deletedIds.has(item.id)) continue;
        const prev = map.get(item.id);
        map.set(item.id, {
          ...(prev || {}),
          ...item,
          check_out: item.check_out ?? prev?.check_out ?? null,
          check_in_photo: item.check_in_photo ?? prev?.check_in_photo ?? null,
          check_out_photo: item.check_out_photo ?? prev?.check_out_photo ?? null,
          latitude: item.latitude !== undefined ? item.latitude : prev?.latitude ?? null,
          longitude: item.longitude !== undefined ? item.longitude : prev?.longitude ?? null,
        });
      }
    }

    const mergedAll = Array.from(map.values()).sort(
      (a, b) => new Date(b.check_in).getTime() - new Date(a.check_in).getTime()
    );

    if (typeof window !== "undefined") {
      try {
        // Tarayıcı localStorage 5MB kotasını aşmamak için Base64 fotoğrafları önbelleğe yazma
        const lightCache = mergedAll.map((r) => ({
          ...r,
          check_in_photo: null,
          check_out_photo: null,
        }));
        localStorage.setItem("hkn_attendance_records_v1", JSON.stringify(lightCache));
      } catch {}
    }

    setHistoryRecords(mergedAll);
    setRecords(mergedAll.filter((r) => r.work_date === todayStr));
    setLoading(false);
  };

  useEffect(() => {
    setLoading(true);
    fetchRecords();
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && !document.hidden) {
        fetchRecords();
      }
    }, 20000);
    const handleDeletedUpdate = () => {
      setDeletedLogs(getDeletedAttendanceLog());
      fetchRecords();
    };
    const handleFocus = () => fetchRecords();
    window.addEventListener("hkn_attendance_deleted_updated", handleDeletedUpdate);
    window.addEventListener("focus", handleFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener("hkn_attendance_deleted_updated", handleDeletedUpdate);
      window.removeEventListener("focus", handleFocus);
    };
  }, [activeTab]);

  const qrUrl = `https://quickchart.io/qr?size=300&text=HKN-STORE-GATE-1`;

  const formatTime = (isoString?: string) => {
    if (!isoString) return "--:--";
    return new Date(isoString).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
  };

  const calculateHoursMinutes = (checkIn: string, checkOut?: string) => {
    const start = new Date(checkIn);
    const end = checkOut ? new Date(checkOut) : new Date();
    const diffMs = Math.max(0, end.getTime() - start.getTime());
    return Math.floor(diffMs / (1000 * 60)); // dakika cinsinden
  };

  const formatMinutesToHours = (totalMins: number) => {
    const h = Math.floor(totalMins / 60);
    const m = Math.floor(totalMins % 60);
    if (h === 0) return `${m} dk`;
    return `${h}s ${m > 0 ? `${m}dk` : ""}`.trim();
  };

  // Hafta Başlangıcı (Pazartesi 00:00:00) ve Ay Başlangıcı (1. gün 00:00:00)
  const { startOfWeek, startOfMonth } = useMemo(() => {
    const now = new Date();
    
    // Pazartesi başlangıçlı hafta
    const dayOfWeek = (now.getDay() + 6) % 7; // Pazartesi = 0, Pazar = 6
    const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOfWeek);
    weekStart.setHours(0, 0, 0, 0);

    // Ay başı
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    monthStart.setHours(0, 0, 0, 0);

    return { startOfWeek: weekStart, startOfMonth: monthStart };
  }, []);

  // Tüm benzersiz personeller ve çalışma özeti (Haftalık & Aylık Toplam Saatler)
  const staffSummaries = useMemo<StaffSummary[]>(() => {
    const allRecords = [...historyRecords];
    // Bugünün kayıtlarını da dahil et (history'de henüz güncellenmediyse)
    records.forEach((tr) => {
      if (!allRecords.some((hr) => hr.id === tr.id)) {
        allRecords.push(tr);
      }
    });

    // En yeni kayıttan en eskiye doğru sırala
    allRecords.sort((a, b) => new Date(b.check_in).getTime() - new Date(a.check_in).getTime());

    const summaryMap: Record<string, StaffSummary> = {};
    const todayStr = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().split("T")[0];

    allRecords.forEach((r) => {
      const name = r.staff_name || "İsimsiz Personel";
      if (!summaryMap[name]) {
        summaryMap[name] = {
          staffName: name,
          totalDays: 0,
          totalMinutes: 0,
          weekMinutes: 0,
          monthMinutes: 0,
          todayMinutes: 0,
          lastRecordDate: r.work_date,
          isCurrentlyInStore: false,
          lastCheckInPhoto: r.check_in_photo || null,
          lastCheckOutPhoto: r.check_out_photo || null,
          lastCheckInTime: formatTime(r.check_in),
          lastCheckOutTime: r.check_out ? formatTime(r.check_out) : undefined,
          lastLatitude: r.latitude ?? null,
          lastLongitude: r.longitude ?? null,
        };
      } else {
        // En güncel fotoğrafları eksikse tamamla
        if (!summaryMap[name].lastCheckInPhoto && r.check_in_photo) {
          summaryMap[name].lastCheckInPhoto = r.check_in_photo;
          summaryMap[name].lastCheckInTime = formatTime(r.check_in);
        }
        if (!summaryMap[name].lastCheckOutPhoto && r.check_out_photo) {
          summaryMap[name].lastCheckOutPhoto = r.check_out_photo;
          summaryMap[name].lastCheckOutTime = formatTime(r.check_out);
        }
        if (!summaryMap[name].lastLatitude && r.latitude) {
          summaryMap[name].lastLatitude = r.latitude;
          summaryMap[name].lastLongitude = r.longitude;
        }
      }

      const checkInDate = new Date(r.check_in);
      const mins = calculateHoursMinutes(r.check_in, r.check_out);

      summaryMap[name].totalMinutes += mins;
      summaryMap[name].totalDays += 1;

      // Bu hafta mı?
      if (checkInDate >= startOfWeek) {
        summaryMap[name].weekMinutes += mins;
      }

      // Bu ay mı?
      if (checkInDate >= startOfMonth) {
        summaryMap[name].monthMinutes += mins;
      }

      // Bugün mü?
      if (r.work_date === todayStr) {
        summaryMap[name].todayMinutes += mins;
        if (!r.check_out) {
          summaryMap[name].isCurrentlyInStore = true;
        }
      }
    });

    return Object.values(summaryMap).sort((a, b) => b.monthMinutes - a.monthMinutes);
  }, [historyRecords, records, startOfWeek, startOfMonth]);

  // Filtrelenmiş Personel Listesi
  const filteredSummaries = useMemo(() => {
    return staffSummaries.filter((s) => {
      const matchSearch = s.staffName.toLowerCase().includes(searchQuery.toLowerCase());
      const matchFilter = selectedStaffFilter === "ALL" || s.staffName === selectedStaffFilter;
      return matchSearch && matchFilter;
    });
  }, [staffSummaries, searchQuery, selectedStaffFilter]);

  // Toplam İstatistikler
  const totalWeeklyMinutes = useMemo(() => {
    return staffSummaries.reduce((sum, s) => sum + s.weekMinutes, 0);
  }, [staffSummaries]);

  const totalMonthlyMinutes = useMemo(() => {
    return staffSummaries.reduce((sum, s) => sum + s.monthMinutes, 0);
  }, [staffSummaries]);

  const currentlyActiveStaffCount = useMemo(() => {
    return records.filter((r) => !r.check_out).length;
  }, [records]);

  // Geçmiş Listesi Filtresi
  const filteredHistory = useMemo(() => {
    return historyRecords.filter((r) => {
      const matchStaff = selectedStaffFilter === "ALL" || r.staff_name === selectedStaffFilter;
      const matchSearch =
        !searchQuery ||
        (r.staff_name && r.staff_name.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (r.work_date && r.work_date.includes(searchQuery));
      return matchStaff && matchSearch;
    });
  }, [historyRecords, selectedStaffFilter, searchQuery]);

  // Geçmiş Kayıtları Tarihe Göre Grupla (3. Görsel Karışıklığını Çözen Düzenli & Şık Görünüm)
  const groupedHistory = useMemo(() => {
    const groups: { [date: string]: any[] } = {};
    filteredHistory.forEach((r) => {
      const d = r.work_date || (r.check_in ? r.check_in.slice(0, 10) : "Bilinmeyen Tarih");
      if (!groups[d]) groups[d] = [];
      groups[d].push(r);
    });

    const sortedDates = Object.keys(groups).sort((a, b) => b.localeCompare(a));
    return sortedDates.map((date) => {
      const items = groups[date].sort(
        (a, b) => new Date(b.check_in).getTime() - new Date(a.check_in).getTime()
      );
      const totalMins = items.reduce(
        (sum, item) => sum + calculateHoursMinutes(item.check_in, item.check_out),
        0
      );
      return {
        date,
        items,
        totalMins,
      };
    });
  }, [filteredHistory]);

  const formatGroupDateTitle = (dateStr: string) => {
    try {
      const todayStr = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" });
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStr = yesterday.toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" });

      const d = new Date(dateStr);
      const formatted = d.toLocaleDateString("tr-TR", {
        day: "numeric",
        month: "long",
        year: "numeric",
        weekday: "long",
      });

      if (dateStr === todayStr) return `Bugün • ${formatted}`;
      if (dateStr === yesterdayStr) return `Dün • ${formatted}`;
      return formatted;
    } catch {
      return dateStr;
    }
  };

  // Excel Mesai Raporu (.xlsx) İndir
  const handleExportExcel = async () => {
    const headers = [
      "Personel Adı",
      "Bu Haftaki Süre",
      "Bu Ayki Süre",
      "Bugünkü Süre",
      "Toplam Çalışılan Gün",
      "Durum",
    ];
    const rows = filteredSummaries.map((s) => [
      s.staffName,
      formatMinutesToHours(s.weekMinutes),
      formatMinutesToHours(s.monthMinutes),
      formatMinutesToHours(s.todayMinutes),
      s.totalDays,
      s.isCurrentlyInStore ? "Dükkanda" : "Dışarıda",
    ]);

    await exportToExcel({
      filename: `HKN_Personel_Mesai_Raporu_${new Date().toISOString().slice(0, 10)}.xlsx`,
      sheetName: "Personel Mesai Özeti",
      headers,
      rows,
    });
  };

  // Temiz A4 / PDF Yazdırma Motoru
  const handlePrintReport = () => {
    const headers = ["Personel Adı", "Haftalık Mesai", "Aylık Mesai", "Bugünkü Süre", "Toplam Gün", "Durum"];
    const rows = filteredSummaries.map((s) => [
      s.staffName,
      formatMinutesToHours(s.weekMinutes),
      formatMinutesToHours(s.monthMinutes),
      formatMinutesToHours(s.todayMinutes),
      `${s.totalDays} Gün`,
      s.isCurrentlyInStore ? "● DÜKKANDA" : "○ Dışarıda",
    ]);

    printDocument({
      title: "Personel Mesai & Çalışma Süreleri Dökümü",
      subtitle: "HKN Otomotiv Personel Takip Sistemi Raporu",
      badge: "RESMİ MESAİ ÇİZELGESİ",
      summaryCards: [
        { label: "Şu An Dükkanda", value: `${currentlyActiveStaffCount} Kişi`, color: "#10b981" },
        { label: "Haftalık Mesai", value: formatMinutesToHours(totalWeeklyMinutes), color: "#3b82f6" },
        { label: "Aylık Mesai", value: formatMinutesToHours(totalMonthlyMinutes), color: "#8b5cf6" },
        { label: "Aktif Personel", value: `${staffSummaries.length} Kişi`, color: "#f59e0b" },
      ],
      headers,
      rows,
      footnote: "HKN Otomotiv Personel QR & Yüz Doğrulama Sistemi tarafından oluşturulmuştur.",
    });
  };

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-8 pb-16">
      {/* Üst Başlık & Butonlar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold mb-2">
            <Clock className="w-3.5 h-3.5 text-emerald-600" />
            <span>PERSONEL GİRİŞ-ÇIKIŞ & MESAİ TAKİBİ</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 flex items-center gap-3">
            <Users className="w-8 h-8 text-emerald-600" />
            Personel Yoklama & Mesai Saatleri
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            Personellerin dükkanda geçirdiği haftalık ve aylık toplam çalışma süreleri, canlı giriş-çıkışlar ve yüz doğrulama kayıtları.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Button
            type="button"
            variant="outline"
            onClick={handleExportExcel}
            className="gap-2 text-xs font-bold h-11 px-4 rounded-xl bg-white border-slate-200 text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>Excel Raporu (.xlsx)</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={handlePrintReport}
            className="gap-2 text-xs font-bold h-11 px-4 rounded-xl bg-white border-slate-200 text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <span>Yazdır / PDF</span>
          </Button>
        </div>
      </div>

      {/* ── KPI ÖZET KARTLARI ──────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-3xl bg-white border border-slate-200/80 shadow-sm space-y-1">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Şu An Dükkanda Olan</span>
          <div className="flex items-center justify-between">
            <span className="text-2xl sm:text-3xl font-black text-emerald-600 font-mono">
              {currentlyActiveStaffCount} Personel
            </span>
            <span className="w-3 h-3 rounded-full bg-emerald-500 animate-ping" />
          </div>
          <span className="text-[11px] text-slate-500">Bugün toplam {records.length} giriş yapıldı</span>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-slate-200/80 shadow-sm space-y-1">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Bu Haftaki Toplam Mesai</span>
          <div className="flex items-center justify-between">
            <span className="text-2xl sm:text-3xl font-black text-blue-700 font-mono">
              {formatMinutesToHours(totalWeeklyMinutes)}
            </span>
            <CalendarDays className="w-5 h-5 text-blue-500" />
          </div>
          <span className="text-[11px] text-slate-500">Pazartesi'den bugüne tüm ekip</span>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-slate-200/80 shadow-sm space-y-1">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Bu Ayki Toplam Mesai</span>
          <div className="flex items-center justify-between">
            <span className="text-2xl sm:text-3xl font-black text-indigo-700 font-mono">
              {formatMinutesToHours(totalMonthlyMinutes)}
            </span>
            <Calendar className="w-5 h-5 text-indigo-500" />
          </div>
          <span className="text-[11px] text-slate-500">Bu ay içindeki tüm çalışma saatleri</span>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-slate-200/80 shadow-sm space-y-1">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Kayıtlı Aktif Personel</span>
          <div className="flex items-center justify-between">
            <span className="text-2xl sm:text-3xl font-black text-slate-800 font-mono">
              {staffSummaries.length} Kişi
            </span>
            <Award className="w-5 h-5 text-amber-500" />
          </div>
          <span className="text-[11px] text-slate-500">Yoklama sistemini kullanan</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        
        {/* SABİT QR KOD ALANI */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm text-center flex flex-col items-center justify-start space-y-5 lg:sticky lg:top-6">
          <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center">
            <QrCode className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-xl font-black text-slate-900">Sabit Dükkan QR Kodu</h2>
            <p className="text-xs text-slate-500 mt-2 max-w-[260px] mx-auto">
              Bu QR kodu yazdırıp duvara asın. Personeller dükkana geldiklerinde kamerayla bu kodu okutarak ve selfie çekerek giriş/çıkış yapar.
            </p>
          </div>
          <div className="p-4 bg-white border-2 border-dashed border-slate-300 rounded-3xl shadow-inner">
            <img src={qrUrl} alt="Store QR" className="w-48 h-48 mx-auto" />
          </div>
          <div className="space-y-1">
            <p className="text-[11px] font-mono font-bold text-slate-600">KOD: HKN-STORE-GATE-1</p>
            <p className="text-[10px] text-slate-400">Tek Telefon Kilidi + Konum Doğrulaması Aktif</p>
          </div>
        </div>

        {/* SAĞ TARAF: TABLAR VE LİSTELER */}
        <div className="lg:col-span-2 space-y-5">
          {/* Sekme Butonları */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-100 p-1.5 rounded-2xl">
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setActiveTab("summary")}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                  activeTab === "summary"
                    ? "bg-white shadow-sm text-slate-900"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <Award className="w-3.5 h-3.5 text-blue-600" />
                <span>Haftalık & Aylık Toplam Saatler</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("today")}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                  activeTab === "today"
                    ? "bg-white shadow-sm text-slate-900"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <Clock className="w-3.5 h-3.5 text-emerald-600" />
                <span>Bugünün Akışı ({records.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("history")}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                  activeTab === "history"
                    ? "bg-white shadow-sm text-slate-900"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                <span>Geçmiş Kayıtlar</span>
              </button>
            </div>
          </div>

          {/* Filtre ve Arama Çubuğu */}
          <div className="flex flex-col sm:flex-row items-center gap-2.5">
            <div className="relative flex-1 w-full">
              <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
              <Input
                placeholder="Personel adı ile ara..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-10 text-xs rounded-xl bg-white border-slate-200"
              />
            </div>

            <select
              value={selectedStaffFilter}
              onChange={(e) => setSelectedStaffFilter(e.target.value)}
              className="h-10 px-3 py-0 leading-[38px] rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 w-full sm:w-56"
            >
              <option value="ALL">Tüm Personeller</option>
              {staffSummaries.map((s) => (
                <option key={s.staffName} value={s.staffName}>
                  {s.staffName}
                </option>
              ))}
            </select>
          </div>

          {/* 1. SEKME: HAFTALIK VE AYLIK ÇALIŞMA SAATLERİ ÖZETİ */}
          {activeTab === "summary" && (
            <div className="space-y-3">
              {loading ? (
                <div className="p-12 text-center text-slate-400 text-xs font-bold animate-pulse">
                  Çalışma saatleri hesaplanıyor...
                </div>
              ) : filteredSummaries.length === 0 ? (
                <div className="p-12 bg-white rounded-3xl border border-slate-200 text-center text-slate-400 text-xs font-bold">
                  Kayıtlı çalışma verisi bulunamadı.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3">
                  {filteredSummaries.map((s) => (
                    <div
                      key={s.staffName}
                      className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm hover:border-slate-300 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3.5">
                        {/* 2 YUVARLAK GİRİŞ-ÇIKIŞ FOTOĞRAFI TASARIMI */}
                        <TwoCirclePhotos
                          checkInPhoto={s.lastCheckInPhoto}
                          checkOutPhoto={s.lastCheckOutPhoto}
                          staffName={s.staffName}
                          checkInTime={s.lastCheckInTime}
                          checkOutTime={s.lastCheckOutTime}
                          size="md"
                          onPhotoClick={(url, title, sub) => setPreviewPhoto({ url, title, subtitle: sub })}
                        />

                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="font-extrabold text-slate-900 text-sm">{s.staffName}</h4>
                            {s.isCurrentlyInStore ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                                Dükkanda (Çalışıyor)
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-medium">
                                Çıkış Yapmış
                              </span>
                            )}
                            {s.lastLatitude && s.lastLongitude ? (
                              <a
                                href={`https://maps.google.com/?q=${s.lastLatitude},${s.lastLongitude}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[10px] bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-200 hover:bg-emerald-100 font-bold inline-flex items-center gap-1"
                                title="Doğrulanan son giriş konumunu Google Haritalar'da aç"
                              >
                                <span>📍 Konum ({s.lastLatitude.toFixed(4)}, {s.lastLongitude.toFixed(4)})</span>
                              </a>
                            ) : (
                              <span className="text-[10px] bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full border border-slate-200 font-medium inline-flex items-center gap-1">
                                <span>📍 Konum Alınamadı</span>
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            <p className="text-[11px] text-slate-500">
                              Bugün: <strong className="text-slate-800 font-mono">{formatMinutesToHours(s.todayMinutes)}</strong> • Toplam {s.totalDays} iş günü
                            </p>
                            {(s.todayMinutes > 0 || s.isCurrentlyInStore) && (
                              <button
                                type="button"
                                onClick={async () => {
                                  if (confirm(`"${s.staffName}" adlı personelin bugünkü tüm yoklama kayıtlarını silmek istiyor musunuz?\n\nBu işlem personelin bugün sıfırdan yeniden giriş yapabilmesini sağlar.`)) {
                                    const todayRecordsForStaff = records.filter(
                                      (r) => (r.staff_name || "").trim().toLowerCase() === s.staffName.trim().toLowerCase()
                                    );
                                    if (todayRecordsForStaff.length > 0) {
                                      const batchLogs: DeletedAttendanceLog[] = todayRecordsForStaff.map((r) => {
                                        const rawDate = r.work_date || r.check_in;
                                        return {
                                          id: r.id,
                                          staffName: r.staff_name || s.staffName,
                                          date: rawDate ? new Date(rawDate).toLocaleDateString("tr-TR") : new Date().toLocaleDateString("tr-TR"),
                                          time: `${formatTime(r.check_in)} - ${r.check_out ? formatTime(r.check_out) : "Devam Ediyor"}`,
                                          type: r.check_out ? "GİRİŞ & ÇIKIŞ" : "GİRİŞ",
                                          deletedAt: new Date().toISOString(),
                                          deletedBy: `${getActiveUserName()} (Bugünü Sıfırla)`,
                                        };
                                      });
                                      saveDeletedAttendanceBatch(batchLogs);
                                    }
                                    try {
                                      await fetch("/api/cloud-sync", {
                                        method: "POST",
                                        headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({
                                          type: "attendance",
                                          action: "resetToday",
                                          payload: { staffName: s.staffName },
                                        }),
                                      });
                                    } catch {
                                      await resetAttendanceToday(s.staffName);
                                    }
                                    showToast(`"${s.staffName}" için bugünkü yoklama sıfırlandı.`);
                                    fetchRecords();
                                  }
                                }}
                                className="text-[10px] text-rose-600 hover:text-rose-800 font-bold hover:underline inline-flex items-center gap-0.5 ml-1"
                                title="Bugünkü kaydı sıfırla"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Bugünü Sıfırla</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* HAFTA VE AY SÜRELERİ KUTULARI */}
                      <div className="flex items-center gap-2.5 sm:justify-end">
                        <div className="px-3.5 py-2 rounded-xl bg-blue-50/80 border border-blue-200/80 text-center min-w-[95px]">
                          <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wider block">
                            Bu Hafta
                          </span>
                          <span className="text-base font-black text-blue-900 font-mono">
                            {formatMinutesToHours(s.weekMinutes)}
                          </span>
                        </div>

                        <div className="px-3.5 py-2 rounded-xl bg-indigo-50/80 border border-indigo-200/80 text-center min-w-[95px]">
                          <span className="text-[10px] font-bold text-indigo-700 uppercase tracking-wider block">
                            Bu Ay
                          </span>
                          <span className="text-base font-black text-indigo-900 font-mono">
                            {formatMinutesToHours(s.monthMinutes)}
                          </span>
                        </div>

                        <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-center min-w-[85px] hidden sm:block">
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                            Tüm Zaman
                          </span>
                          <span className="text-sm font-bold text-slate-700 font-mono">
                            {formatMinutesToHours(s.totalMinutes)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 2. SEKME: BUGÜNÜN AKIŞI */}
          {activeTab === "today" && (
            <div className="space-y-3">
              {loading ? (
                <div className="p-12 text-center text-slate-400 text-xs font-bold animate-pulse">Yükleniyor...</div>
              ) : records.length === 0 ? (
                <div className="p-12 bg-white rounded-3xl border border-slate-200 text-center text-slate-400 text-xs font-bold">
                  Bugün henüz hiçbir personel giriş yapmadı.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3">
                  {records.map((r) => (
                    <div key={r.id} className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5 min-w-0">
                        {/* 2 YUVARLAK GİRİŞ-ÇIKIŞ FOTOĞRAFI TASARIMI */}
                        <TwoCirclePhotos
                          checkInPhoto={r.check_in_photo}
                          checkOutPhoto={r.check_out_photo}
                          staffName={r.staff_name}
                          checkInTime={formatTime(r.check_in)}
                          checkOutTime={r.check_out ? formatTime(r.check_out) : undefined}
                          size="md"
                          onPhotoClick={(url, title, sub) => setPreviewPhoto({ url, title, subtitle: sub })}
                        />

                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="font-extrabold text-slate-900 text-sm truncate">{r.staff_name}</h4>
                            {r.latitude && r.longitude ? (
                              <a
                                href={`https://maps.google.com/?q=${r.latitude},${r.longitude}`}
                                target="_blank"
                                rel="noreferrer"
                                className={`text-[10px] px-2 py-0.5 rounded-md border font-bold inline-flex items-center gap-1 ${
                                  r.is_in_bounds === false
                                    ? "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
                                    : "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                                }`}
                                title={r.is_in_bounds === false ? "İş yeri dışında okutuldu" : "İş yerinde okutuldu"}
                              >
                                <span>📍 Konum ({r.latitude.toFixed(4)}, {r.longitude.toFixed(4)})</span>
                              </a>
                            ) : (
                              <span className="text-[10px] bg-slate-100 text-slate-500 px-2 py-0.5 rounded-md border border-slate-200 font-medium inline-flex items-center gap-1">
                                <span>📍 Konum Alınamadı</span>
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 mt-1.5 text-xs font-semibold flex-wrap">
                            <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200 font-mono">
                              Giriş: {formatTime(r.check_in)}
                            </span>
                            <span className={`px-2 py-0.5 rounded-lg border font-mono ${
                              r.check_out
                                ? "text-slate-700 bg-slate-100 border-slate-200"
                                : "text-orange-700 bg-orange-50 border-orange-200 font-bold"
                            }`}>
                              Çıkış: {r.check_out ? formatTime(r.check_out) : "Devam Ediyor (Dükkanda)"}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 flex-shrink-0">
                        <div className="text-right">
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Bugünkü Süre</p>
                          <p className="text-base font-black text-slate-900 font-mono">
                            {formatMinutesToHours(calculateHoursMinutes(r.check_in, r.check_out))}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteTargetRecord(r);
                            setDeleteSecurityPinInput("");
                            setDeletePinError(null);
                          }}
                          className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors border border-transparent hover:border-rose-200"
                          title="Bu mesai kaydını şifre ile sil"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 3. SEKME: GEÇMİŞ TÜM KAYITLAR - TARİHE GÖRE TEMİZ & DÜZENLİ GRUPLANDI */}
          {activeTab === "history" && (
            <div className="space-y-6">
              {loading ? (
                <div className="p-12 text-center text-slate-400 text-xs font-bold animate-pulse">Yükleniyor...</div>
              ) : groupedHistory.length === 0 ? (
                <div className="p-12 bg-white rounded-3xl border border-slate-200 text-center text-slate-400 text-xs font-bold">
                  Arama kriterlerine uygun geçmiş kayıt bulunamadı.
                </div>
              ) : (
                groupedHistory.map((group) => (
                  <div key={group.date} className="space-y-2.5">
                    {/* Tarih Başlığı ve Günlük Özet Barı */}
                    <div className="flex items-center justify-between bg-slate-100/90 px-4 py-2 rounded-xl border border-slate-200/90 shadow-xs">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                        <span className="font-extrabold text-slate-800 text-xs">
                          {formatGroupDateTitle(group.date)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 font-bold">
                        <span>{group.items.length} Personel Girişi</span>
                        <span>•</span>
                        <span className="text-indigo-700 font-mono font-black">
                          Günlük Toplam: {formatMinutesToHours(group.totalMins)}
                        </span>
                      </div>
                    </div>

                    {/* Günün Kayıtları */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm divide-y divide-slate-100 overflow-hidden">
                      {group.items.map((r) => (
                        <div
                          key={r.id}
                          className="p-3.5 sm:p-4 hover:bg-slate-50/70 transition-colors flex items-center justify-between gap-4"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            {/* 2 YUVARLAK GİRİŞ-ÇIKIŞ FOTOĞRAFI */}
                            <TwoCirclePhotos
                              checkInPhoto={r.check_in_photo}
                              checkOutPhoto={r.check_out_photo}
                              staffName={r.staff_name}
                              checkInTime={formatTime(r.check_in)}
                              checkOutTime={r.check_out ? formatTime(r.check_out) : undefined}
                              size="md"
                              onPhotoClick={(url, title, sub) => setPreviewPhoto({ url, title, subtitle: sub })}
                            />

                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="font-extrabold text-slate-900 text-xs sm:text-sm truncate">
                                  {r.staff_name}
                                </h4>
                                {r.latitude && r.longitude ? (
                                  <a
                                    href={`https://maps.google.com/?q=${r.latitude},${r.longitude}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className={`text-[10px] px-1.5 py-0.5 rounded border font-bold inline-flex items-center gap-1 ${
                                      r.is_in_bounds === false
                                        ? "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
                                        : "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                                    }`}
                                    title={r.is_in_bounds === false ? "İş yeri dışında okutuldu" : "İş yerinde okutuldu"}
                                  >
                                    <span>📍 Konum ({r.latitude.toFixed(4)}, {r.longitude.toFixed(4)})</span>
                                  </a>
                                ) : (
                                  <span className="text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded border border-slate-200 font-medium inline-flex items-center gap-1">
                                    <span>📍 Konum Alınamadı</span>
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-2 mt-1 text-[11px] font-semibold text-slate-600 flex-wrap">
                                <span className="text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 font-mono">
                                  Giriş: {formatTime(r.check_in)}
                                </span>
                                <span className="text-slate-400">•</span>
                                <span className={`px-1.5 py-0.5 rounded border font-mono ${
                                  r.check_out
                                    ? "text-orange-700 bg-orange-50 border-orange-200"
                                    : "text-slate-500 bg-slate-100 border-slate-200"
                                }`}>
                                  Çıkış: {r.check_out ? formatTime(r.check_out) : "Belirtilmedi"}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5 flex-shrink-0">
                            <div className="text-right">
                              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                                Çalışma Süresi
                              </span>
                              <span className="text-xs sm:text-sm font-black text-slate-800 font-mono bg-slate-100 px-2.5 py-1 rounded-xl inline-block mt-0.5">
                                {formatMinutesToHours(calculateHoursMinutes(r.check_in, r.check_out))}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteTargetRecord(r);
                                setDeleteSecurityPinInput("");
                                setDeletePinError(null);
                              }}
                              className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors border border-transparent hover:border-rose-200"
                              title="Bu geçmiş kaydı şifre ile sil"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

      </div>

      {/* FOTOĞRAF BÜYÜTME (LIGHTBOX) MODALI */}
      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="bg-white rounded-3xl p-5 max-w-sm w-full shadow-2xl border border-slate-200 space-y-3 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div>
                <h3 className="text-sm font-black text-slate-900">{previewPhoto.title}</h3>
                {previewPhoto.subtitle && (
                  <p className="text-xs text-slate-500 font-mono font-medium">{previewPhoto.subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 font-bold"
              >
                ✕
              </button>
            </div>

            <div className="w-full aspect-square rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 shadow-inner">
              <img
                src={previewPhoto.url}
                alt={previewPhoto.title}
                className="w-full h-full object-cover"
              />
            </div>

            <Button
              type="button"
              onClick={() => setPreviewPhoto(null)}
              className="w-full h-10 rounded-xl bg-slate-900 text-white font-bold text-xs"
            >
              Kapat
            </Button>
          </div>
        </div>
      )}

      {/* MESAI / GİRİŞ-ÇIKIŞ KAYDI SİLME GÜVENLİK MODALI */}
      {deleteTargetRecord && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 w-full max-w-md shadow-2xl space-y-4 border border-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Giriş-Çıkış Kaydını Sil</h3>
                  <p className="text-xs text-slate-500">Kritik Silme Güvenlik Onayı</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDeleteTargetRecord(null);
                  setDeleteSecurityPinInput("");
                  setDeletePinError(null);
                }}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Personel:</span>
                <span className="font-bold text-slate-900">{deleteTargetRecord.staff_name}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Tarih:</span>
                <span className="font-semibold text-slate-800">{deleteTargetRecord.work_date || "-"}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Giriş / Çıkış:</span>
                <span className="font-mono font-bold text-slate-900">
                  {formatTime(deleteTargetRecord.check_in)} / {deleteTargetRecord.check_out ? formatTime(deleteTargetRecord.check_out) : "Devam Ediyor"}
                </span>
              </div>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl text-[11px] text-amber-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <span>Bu kayıt kalıcı olarak silinecektir. Devam etmek için yönetici silme güvenlik şifresini girmeniz gereklidir.</span>
            </div>

            <form onSubmit={handleDeleteAttendanceSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-800 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-slate-500" />
                    <span>Silme Güvenlik Şifresi *</span>
                  </span>
                  <span className="text-[10px] text-slate-400">Varsayılan: 5858</span>
                </label>
                <Input
                  autoFocus
                  required
                  type="password"
                  placeholder="Silme şifresini giriniz..."
                  value={deleteSecurityPinInput}
                  onChange={(e) => {
                    setDeleteSecurityPinInput(e.target.value);
                    if (deletePinError) setDeletePinError(null);
                  }}
                  className="h-11 rounded-xl text-xs font-mono font-bold border-slate-300 focus:border-rose-500 focus:ring-rose-500/20"
                />
              </div>

              {deletePinError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700">
                  {deletePinError}
                </div>
              )}

              <div className="flex gap-2 pt-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setDeleteTargetRecord(null);
                    setDeleteSecurityPinInput("");
                    setDeletePinError(null);
                  }}
                  className="w-1/2 h-11 rounded-xl bg-white border-slate-200 text-xs font-bold"
                >
                  Vazgeç
                </Button>
                <Button
                  type="submit"
                  disabled={isDeleting || !deleteSecurityPinInput.trim()}
                  className="w-1/2 h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
                >
                  {isDeleting ? "Siliniyor..." : "Onayla ve Sil"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SİLİNEN KAYITLAR GEÇMİŞİ */}
      {deletedLogs.length > 0 && (
        <div className="bg-white/70 dark:bg-slate-900/50 backdrop-blur-md border border-rose-200/50 dark:border-rose-900/30 rounded-3xl p-6 sm:p-8 mt-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex flex-col">
              <h2 className="text-xl font-black text-rose-900 dark:text-rose-100 flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-rose-500" />
                Silinen Giriş / Çıkış Kayıtları Geçmişi ({deletedLogs.length} Kayıt)
              </h2>
              <p className="text-sm text-slate-500">Sistemden silinen personel mesai hareketlerinin ve işlemi yapan yöneticinin kayıtları.</p>
            </div>
          </div>
          
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-slate-100 dark:border-slate-800">
                  <th className="py-3 px-4 font-bold text-slate-400 text-xs uppercase tracking-wider">Personel</th>
                  <th className="py-3 px-4 font-bold text-slate-400 text-xs uppercase tracking-wider">Kayıt Tarihi & Saati</th>
                  <th className="py-3 px-4 font-bold text-slate-400 text-xs uppercase tracking-wider">Hareket</th>
                  <th className="py-3 px-4 font-bold text-slate-400 text-xs uppercase tracking-wider">Silinme Tarihi</th>
                  <th className="py-3 px-4 font-bold text-slate-400 text-xs uppercase tracking-wider">Silen Yetkili</th>
                  <th className="py-3 px-4 font-bold text-slate-400 text-xs uppercase tracking-wider text-right">İşlem</th>
                </tr>
              </thead>
              <tbody>
                {deletedLogs.map((log) => (
                  <tr key={`${log.id}-${log.deletedAt}`} className="border-b border-slate-50 dark:border-slate-800/50 hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors">
                    <td className="py-4 px-4 font-bold text-slate-700 dark:text-slate-300">
                      {log.staffName}
                    </td>
                    <td className="py-4 px-4 text-sm text-slate-500 font-mono">
                      {log.date} • {log.time}
                    </td>
                    <td className="py-4 px-4">
                      <span className={`inline-flex items-center px-2 py-1 rounded-lg text-xs font-medium ${
                        log.type.toUpperCase().includes("GİRİŞ") || log.type.toUpperCase().includes("GIRIS")
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                          : "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400"
                      }`}>
                        {log.type}
                      </span>
                    </td>
                    <td className="py-4 px-4 text-sm text-slate-500 font-mono">
                      {new Date(log.deletedAt).toLocaleString("tr-TR")}
                    </td>
                    <td className="py-4 px-4 text-sm font-semibold text-rose-600 dark:text-rose-400">
                      {log.deletedBy}
                    </td>
                    <td className="py-4 px-4 text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleRestoreAttendance(log)}
                        className="h-8 px-3 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-emerald-200 gap-1.5 rounded-xl"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Geri Al</span>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TOAST BİLDİRİMİ */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-slate-900 text-white shadow-2xl animate-in slide-in-from-bottom-5 border border-slate-700">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
          <span className="text-xs font-semibold">{toastMsg}</span>
        </div>
      )}
    </div>
  );
}

