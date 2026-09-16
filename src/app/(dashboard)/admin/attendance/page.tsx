"use client";

import React, { useState, useEffect } from "react";
import { getTodayAttendance } from "@/app/actions/attendance";
import { Users, Clock, QrCode } from "lucide-react";
import Image from "next/image"; // Next.js QR Code could just be a static image or a generated one.
// We can use an external API for the QR code for simplicity.

export default function AdminAttendancePage() {
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchRecords = async () => {
    const res = await getTodayAttendance();
    if (res.success && res.data) {
      setRecords(res.data);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchRecords();
    const interval = setInterval(fetchRecords, 10000); // 10 saniyede bir güncelle
    return () => clearInterval(interval);
  }, []);

  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=HKN-STORE-GATE-1`;

  const formatTime = (isoString?: string) => {
    if (!isoString) return "--:--";
    return new Date(isoString).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  };

  const calculateHours = (checkIn: string, checkOut?: string) => {
    const start = new Date(checkIn);
    const end = checkOut ? new Date(checkOut) : new Date();
    const diffMs = end.getTime() - start.getTime();
    const hours = Math.floor(diffMs / (1000 * 60 * 60));
    const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    return `${hours}s ${mins}dk`;
  };

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-slate-900 flex items-center gap-3">
            <Users className="w-8 h-8 text-emerald-600" />
            Personel Yoklama (Canlı)
          </h1>
          <p className="text-sm text-slate-500 font-medium mt-1">
            Bugün dükkana giriş yapan personelleri ve yüz doğrulama kayıtlarını anlık takip edin.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* SABİT QR KOD ALANI */}
        <div className="bg-white rounded-3xl p-8 border border-slate-200 shadow-sm text-center flex flex-col items-center justify-center space-y-6">
          <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center">
            <QrCode className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-xl font-black text-slate-900">Sabit Dükkan Kodu</h2>
            <p className="text-xs text-slate-500 mt-2 max-w-[250px] mx-auto">
              Bu QR kodu yazdırıp duvara asın. Personeller sadece bu kodu okutarak sisteme giriş yapabilir.
            </p>
          </div>
          <div className="p-4 bg-white border-2 border-dashed border-slate-300 rounded-3xl">
            <img src={qrUrl} alt="Store QR" className="w-48 h-48 mx-auto" />
          </div>
          <p className="text-[10px] font-mono text-slate-400">ID: HKN-STORE-GATE-1</p>
        </div>

        {/* CANLI AKIŞ */}
        <div className="lg:col-span-2 space-y-4">
          <h3 className="font-bold text-lg text-slate-800 flex items-center gap-2">
            <Clock className="w-5 h-5 text-orange-500" /> Bugünkü Hareketler
          </h3>

          {loading ? (
             <div className="p-12 text-center text-slate-500 font-bold animate-pulse">Yükleniyor...</div>
          ) : records.length === 0 ? (
            <div className="p-12 bg-white rounded-3xl border border-slate-200 text-center text-slate-500 font-bold">
              Bugün henüz hiçbir personel giriş yapmadı.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {records.map((r) => (
                <div key={r.id} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex items-center gap-4">
                  {/* Selfie - Sadece demo amaçlı img */}
                  <div className="flex gap-2">
                    <div className="w-16 h-16 bg-slate-100 rounded-full overflow-hidden flex-shrink-0 border-2 border-emerald-200 shadow-sm relative group" title="Giriş Fotoğrafı">
                      {r.check_in_photo ? (
                        <img src={r.check_in_photo} alt="Giriş" className="w-full h-full object-cover" />
                      ) : (
                        <Users className="w-8 h-8 text-slate-300 m-auto mt-4" />
                      )}
                      <div className="absolute inset-0 bg-black/40 hidden group-hover:flex items-center justify-center text-white text-[10px] font-bold">Giriş</div>
                    </div>
                    
                    {r.check_out_photo && (
                      <div className="w-16 h-16 bg-slate-100 rounded-full overflow-hidden flex-shrink-0 border-2 border-orange-200 shadow-sm relative group" title="Çıkış Fotoğrafı">
                        <img src={r.check_out_photo} alt="Çıkış" className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/40 hidden group-hover:flex items-center justify-center text-white text-[10px] font-bold">Çıkış</div>
                      </div>
                    )}
                  </div>
                  
                  <div className="flex-1">
                    <h4 className="font-black text-slate-900 flex items-center">{r.staff_name} {r.latitude && <a href={`https://maps.google.com/?q=${r.latitude},${r.longitude}`} target="_blank" rel="noreferrer" className="ml-3 text-xs bg-blue-50 text-blue-600 px-2 py-1 rounded-md shadow-sm border border-blue-100 hover:bg-blue-100">📍 Haritada Gör</a>}</h4>
                    
                    <div className="flex gap-4 mt-2 text-sm">
                      <div className="text-emerald-700 font-bold bg-emerald-50 px-2 py-1 rounded-lg">
                        Giriş: {formatTime(r.check_in)}
                      </div>
                      <div className={`font-bold px-2 py-1 rounded-lg ${r.check_out ? 'text-slate-700 bg-slate-100' : 'text-orange-700 bg-orange-50 animate-pulse'}`}>
                        Çıkış: {r.check_out ? formatTime(r.check_out) : '--:-- (Dükkanda)'}
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="text-[10px] font-bold text-slate-400 uppercase">Çalışma Süresi</p>
                    <p className="text-lg font-black text-slate-700">{calculateHours(r.check_in, r.check_out)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
