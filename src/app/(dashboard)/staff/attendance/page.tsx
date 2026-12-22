"use client";

import React, { useState, useEffect, useRef } from "react";
import type { Html5Qrcode } from "html5-qrcode";
import { processQRScan, getCurrentStaffStatus } from "@/app/actions/attendance";
import { forceRebindDevice } from "@/app/actions/deviceLocks";
import { 
  Camera, 
  CheckCircle2, 
  ShieldAlert, 
  Fingerprint, 
  User, 
  Loader2, 
  LogOut, 
  Smartphone, 
  RotateCcw,
  Clock,
  Check,
  MapPin
} from "lucide-react";
import { Button } from "@/components/ui/button";

const STORE_DEFAULT_LAT = 40.9912;
const STORE_DEFAULT_LNG = 29.1523;

export default function StaffAttendancePage() {
  const [status, setStatus] = useState<"IDLE" | "SCANNING_QR" | "SCANNING_FACE" | "PROCESSING" | "SUCCESS" | "ERROR">("IDLE");
  const [message, setMessage] = useState("");
  const [isDeviceMismatch, setIsDeviceMismatch] = useState(false);
  const [scannedQR, setScannedQR] = useState("");
  const [deviceId, setDeviceId] = useState("");
  const [countdown, setCountdown] = useState(1);

  const [currentUser, setCurrentUser] = useState<string>("");
  const [currentRole, setCurrentRole] = useState<string>("");
  const [staffStatus, setStaffStatus] = useState<{
    hasRecordToday: boolean;
    isCurrentlyInStore: boolean;
    lastCheckIn: string | null;
    lastCheckOut: string | null;
    latitude?: number | null;
    longitude?: number | null;
  } | null>(null);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const coordsRef = useRef<{ lat: number; lng: number } | null>(null);

  // Arka planda konumu önceden hazırla (selfie çekildiğinde 0ms bekleme)
  const prefetchLocation = () => {
    if (typeof window === "undefined" || !navigator.geolocation) return;
    // 1. Önce hızlı Wi-Fi/Hücresel önbellek konumu (100-300ms)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        coordsRef.current = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      },
      () => {},
      { enableHighAccuracy: false, timeout: 2500, maximumAge: 600000 }
    );
    // 2. Paralelde yüksek doğruluklu GPS güncellemesi
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        coordsRef.current = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      },
      () => {},
      { enableHighAccuracy: true, timeout: 3500, maximumAge: 60000 }
    );
  };

  // Aktif kullanıcıyı çerezden oku & yerel kayıtları buluta senkronize et
  useEffect(() => {
    prefetchLocation();
    const rawUser = document.cookie.split("; ").find((c) => c.startsWith("hkn_user="))?.split("=").slice(1).join("=");
    const rawRole = document.cookie.split("; ").find((c) => c.startsWith("hkn_role="))?.split("=").slice(1).join("=");
    if (rawUser) {
      const decodedUser = decodeURIComponent(rawUser);
      setCurrentUser(decodedUser);
      setCurrentRole(rawRole ? decodeURIComponent(rawRole) : "");

      // Varsa yerelde kalmış yoklama kayıtlarını buluta gönder
      try {
        const rawLocal = localStorage.getItem("hkn_attendance_records_v1");
        const localList = rawLocal ? JSON.parse(rawLocal) : [];
        if (Array.isArray(localList) && localList.length > 0) {
          fetch("/api/cloud-sync", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ type: "attendance", action: "syncAll", payload: localList }),
          }).catch(() => {});
        }
      } catch {}
      
      // Canlı yoklama durumunu çek
      fetch(`/api/cloud-sync?type=attendance&staff=${encodeURIComponent(decodedUser)}`, { cache: "no-store" })
        .then((r) => r.json())
        .then((json) => {
          if (json?.success && json.data) {
            setStaffStatus(json.data);
          } else {
            return getCurrentStaffStatus(decodedUser).then((st) => setStaffStatus(st));
          }
        })
        .catch(() => {
          getCurrentStaffStatus(decodedUser).then((st) => setStaffStatus(st));
        });
    }
  }, []);

  // CANLI GÜVENLİK VE DONDURMA KONTROLÜ
  useEffect(() => {
    const checkSuspension = () => {
      if (currentUser) {
        try {
          const systemUsers = JSON.parse(localStorage.getItem("hkn_system_users") || "[]");
          const activeUser = Array.isArray(systemUsers)
            ? systemUsers.find((u: any) => u.fullName === currentUser)
            : null;
          if (activeUser && activeUser.is_suspended) {
            setStatus("ERROR");
            setMessage("Hesabınız yöneticiniz tarafından askıya alınmıştır. İşlem yapamazsınız.");
          }
        } catch {}
      }
    };
    if (status === "SCANNING_QR") {
       checkSuspension();
       prefetchLocation();
    }
  }, [status, currentUser]);

  const qrRef = useRef<Html5Qrcode | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      let stored = localStorage.getItem("hkn_device_id");
      if (!stored) {
        stored = crypto.randomUUID();
        localStorage.setItem("hkn_device_id", stored);
      }
      setDeviceId(stored);
    }
  }, []);

  const handleSwitchAccount = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {}
    document.cookie = "hkn_role=; path=/; max-age=0; SameSite=Lax";
    document.cookie = "hkn_permissions=; path=/; max-age=0; SameSite=Lax";
    document.cookie = "hkn_user=; path=/; max-age=0; SameSite=Lax";
    document.cookie = "hkn_user_id=; path=/; max-age=0; SameSite=Lax";
    window.location.href = "/login";
  };

  const handleForceRebind = async () => {
    if (!currentUser || !deviceId) return;
    try {
      let res: any = null;
      try {
        const apiRes = await fetch("/api/cloud-sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "attendance",
            action: "rebindDevice",
            payload: { staffName: currentUser, deviceId },
          }),
        });
        if (apiRes.ok) res = await apiRes.json();
      } catch {}
      if (!res) {
        res = await forceRebindDevice(currentUser, deviceId);
      }
      if (res.success) {
        setIsDeviceMismatch(false);
        setStatus("IDLE");
        setMessage("");
        alert("Cihaz kilidi bu telefona başarıyla tanımlandı! Artık QR okutabilirsiniz.");
      } else {
        alert("Hata: " + res.error);
      }
    } catch {
      alert("İşlem gerçekleştirilemedi.");
    }
  };

  // 1. QR Kodu Okuma (Arka Kamera)
  useEffect(() => {
    let timeoutId: NodeJS.Timeout;

    if (status === "SCANNING_QR") {
      timeoutId = setTimeout(() => {
        import("html5-qrcode").then((module) => {
          try {
            const H5QR = module.Html5Qrcode;
            qrRef.current = new H5QR("qr-reader");
            qrRef.current.start(
              { facingMode: "environment" },
              { fps: 12, qrbox: { width: 250, height: 250 } },
              (decodedText) => {
                if (qrRef.current) {
                  const scanner = qrRef.current;
                  qrRef.current = null;
                  scanner.stop().then(() => {
                    setScannedQR(decodedText);
                    setStatus("SCANNING_FACE");
                  }).catch(() => {
                    setScannedQR(decodedText);
                    setStatus("SCANNING_FACE");
                  });
                }
              },
              () => {}
            ).catch(() => {
              setStatus("ERROR");
              setMessage("Kamera başlatılamadı veya izin verilmedi.");
            });
          } catch (e) {
            console.error("Başlatılamadı:", e);
          }
        }).catch(err => {
          console.error("html5-qrcode yüklenemedi", err);
        });
      }, 150);
    }

    return () => {
      clearTimeout(timeoutId);
      if (qrRef.current) {
        try {
          qrRef.current.stop().catch(() => {});
        } catch(e) {}
      }
    };
  }, [status]);

  // 2. Yüz Tanıma (Ön Kamera - Hızlı 1 Saniye Yakalama)
  useEffect(() => {
    let stream: MediaStream | null = null;

    if (status === "SCANNING_FACE") {
      setCountdown(1);
      
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
         setStatus("ERROR");
         setMessage("Tarayıcınız kamera kullanımını desteklemiyor.");
         return;
      }

      navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 360 }, height: { ideal: 480 } } })
        .then((s) => {
          stream = s;
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play().catch(() => {});
          }

          let timeLeft = 1;
          timerRef.current = setInterval(() => {
            timeLeft -= 1;
            setCountdown(timeLeft);
            if (timeLeft <= 0) {
              if (timerRef.current) clearInterval(timerRef.current);
              takePhotoAndSubmit();
            }
          }, 900);
        })
        .catch(() => {
          setStatus("ERROR");
          setMessage("Ön kamera (selfie) izni alınamadı!");
        });
    }

    return () => {
      if (stream) stream.getTracks().forEach((t) => t.stop());
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [status]);

  const takePhotoAndSubmit = async () => {
    try {
      // ÖNCE video aktifken fotoğrafı çek (setStatus("PROCESSING") video elementini kapatmadan önce!)
      const canvas = document.createElement("canvas");
      let photoBase64 = "";
      if (videoRef.current) {
        const video = videoRef.current;
        // iOS Safari'de video karesi henüz hazır değilse kısa süre bekle
        if (video.readyState < 2 || video.videoWidth === 0) {
          await new Promise((r) => setTimeout(r, 300));
        }
        const rawW = video.videoWidth || 360;
        const rawH = video.videoHeight || 480;
        const scale = Math.min(1, 280 / Math.max(rawW, 1));
        canvas.width = Math.round(rawW * scale);
        canvas.height = Math.round(rawH * scale);
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.translate(canvas.width, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          photoBase64 = canvas.toDataURL("image/jpeg", 0.62);
        }
      }

      setStatus("PROCESSING");

      // Önceden alınmış konumu anında kullan (0ms); yoksa en fazla 400ms bekle, bina içindeyse mağaza QR konumunu ata
      let lat = coordsRef.current?.lat ?? null;
      let lng = coordsRef.current?.lng ?? null;
      if (lat === null || lng === null) {
        try {
          const pos = await Promise.race([
            new Promise<GeolocationPosition>((resolve, reject) => {
              navigator.geolocation.getCurrentPosition(resolve, reject, {
                enableHighAccuracy: false,
                timeout: 400,
                maximumAge: 600000,
              });
            }),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 400)),
          ]);
          if (pos && "coords" in pos) {
            lat = pos.coords.latitude;
            lng = pos.coords.longitude;
            coordsRef.current = { lat, lng };
          }
        } catch {}
      }

      let res: any = null;
      // 1. Önce hızlı /api/cloud-sync REST uç noktası üzerinden kaydet (~150ms)
      try {
        const apiRes = await fetch("/api/cloud-sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "attendance",
            action: "scan",
            payload: {
              deviceId,
              qrCode: scannedQR,
              photoBase64,
              latitude: lat,
              longitude: lng,
              staffName: currentUser,
            },
          }),
        });
        if (apiRes.ok) {
          res = await apiRes.json();
        }
      } catch {}

      // 2. Yedek olarak Server Action dene
      if (!res) {
        try {
          res = await processQRScan(deviceId, scannedQR, photoBase64, lat, lng, currentUser);
        } catch {
          res = null;
        }
      }

      // 3. Çevrimdışıysa yerel yedekle tamamla ve arka planda buluta senkronize et
      if (!res || (!res.success && String(res.error || "").toLowerCase().includes("fetch failed"))) {
        if (scannedQR === "HKN-STORE-GATE-1" && currentUser) {
          const today = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().split("T")[0];
          const nowIso = new Date().toISOString();
          const rawLocal = localStorage.getItem("hkn_attendance_records_v1");
          const list: any[] = rawLocal ? JSON.parse(rawLocal) : [];
          const existingIdx = list.findIndex(
            (r) =>
              r &&
              (r.staff_name || "").trim().toLowerCase() === currentUser.trim().toLowerCase() &&
              r.work_date === today &&
              !r.check_out
          );
          if (existingIdx >= 0) {
            const updated = {
              ...list[existingIdx],
              check_out: nowIso,
              check_out_photo: photoBase64,
              latitude: list[existingIdx].latitude ?? lat,
              longitude: list[existingIdx].longitude ?? lng,
            };
            list[existingIdx] = updated;
            res = {
              success: true,
              type: "CHECK_OUT",
              message: "Çıkış Başarılı! İyi dinlenmeler.",
              record: updated,
            };
          } else {
            const created = {
              id: `att-${Date.now()}`,
              staff_name: currentUser.trim(),
              work_date: today,
              check_in: nowIso,
              check_out: null,
              check_in_photo: photoBase64,
              check_out_photo: null,
              latitude: lat,
              longitude: lng,
              created_at: nowIso,
            };
            res = {
              success: true,
              type: "CHECK_IN",
              message: "Giriş Başarılı! Mesainiz başlatıldı.",
              record: created,
            };
          }
        }
      }
      
      if (res && res.success) {
        if (res.record && typeof window !== "undefined") {
          try {
            const rawLocal = localStorage.getItem("hkn_attendance_records_v1");
            const list: any[] = rawLocal ? JSON.parse(rawLocal) : [];
            const filtered = list.filter((r) => r && r.id !== res.record.id);
            const updatedLocal = [res.record, ...filtered];
            localStorage.setItem("hkn_attendance_records_v1", JSON.stringify(updatedLocal));
            fetch("/api/cloud-sync", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ type: "attendance", action: "syncAll", payload: updatedLocal }),
            }).catch(() => {});
          } catch {}
        }
        setStatus("SUCCESS");
        setIsDeviceMismatch(false);
        setMessage(res.message || "İşlem başarılı.");
        if (currentUser) {
          setStaffStatus({
            hasRecordToday: true,
            isCurrentlyInStore: res.type === "CHECK_IN",
            lastCheckIn: res.record?.check_in || new Date().toISOString(),
            lastCheckOut: res.record?.check_out || null,
            latitude: res.record?.latitude ?? lat,
            longitude: res.record?.longitude ?? lng,
          });
        }
      } else {
        setStatus("ERROR");
        setIsDeviceMismatch(!!res?.isDeviceMismatch);
        setMessage(res?.error || "Bir hata oluştu.");
      }
    } catch(err) {
      setStatus("ERROR");
      setMessage("Beklenmeyen bir hata oluştu.");
    }
  };

  const formatClock = (isoStr?: string | null) => {
    if (!isoStr) return "";
    return new Date(isoStr).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
  };

  return (
    <div className="max-w-md mx-auto py-8 px-4 space-y-6 text-center">
      {/* Aktif Kullanıcı Kartı & Hesap Değiştirme */}
      {currentUser && (
        <div className="bg-white/80 backdrop-blur-md border border-slate-200/80 rounded-2xl p-4 shadow-sm flex items-center justify-between text-left">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-orange-500 to-rose-500 text-white font-black flex items-center justify-center text-sm shadow-md shadow-orange-500/20 flex-shrink-0">
              {currentUser.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Aktif Hesap</div>
              <div className="text-sm font-black text-slate-900 truncate">{currentUser}</div>
              <div className="text-[10px] text-slate-500 font-medium">
                {currentRole === "admin" ? "Sistem Yöneticisi" : "Personel"}
              </div>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleSwitchAccount}
            className="h-8 px-2.5 text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700 font-bold gap-1 flex-shrink-0 rounded-xl"
            title="Farklı bir hesapla giriş yap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Çıkış</span>
          </Button>
        </div>
      )}

      {/* Ana Başlık ve İkon */}
      <div className="flex justify-center pt-2">
        <div className="w-16 h-16 bg-slate-900 rounded-2xl flex items-center justify-center text-white shadow-xl shadow-slate-900/20">
          <Fingerprint className="w-8 h-8" />
        </div>
      </div>
      
      <div>
        <h1 className="text-2xl font-black text-slate-900">Personel Giriş / Çıkış</h1>
        <p className="text-xs text-slate-500 font-medium mt-1">
          HKN Otomotiv Kamera & QR Doğrulama Sistemi
        </p>
      </div>

      {/* Canlı Durum Kartı */}
      {status === "IDLE" && staffStatus && (
        <div className={`p-4 rounded-2xl border text-sm font-medium transition-all ${
          staffStatus.isCurrentlyInStore 
            ? "bg-emerald-50/80 border-emerald-200 text-emerald-900" 
            : "bg-slate-50/80 border-slate-200 text-slate-700"
        }`}>
          <div className="flex items-center justify-center gap-2 font-bold text-base">
            <span className={`w-3 h-3 rounded-full animate-pulse ${staffStatus.isCurrentlyInStore ? "bg-emerald-500" : "bg-slate-400"}`} />
            <span>{staffStatus.isCurrentlyInStore ? "Şu An Dükkandasınız" : "Şu An Dükkanda Değilsiniz"}</span>
          </div>

          <div className="text-xs mt-2 space-y-1 text-slate-600">
            {staffStatus.lastCheckIn && (
              <div>Giriş Saatiniz: <span className="font-bold text-slate-900">{formatClock(staffStatus.lastCheckIn)}</span></div>
            )}
            {staffStatus.lastCheckOut && (
              <div>Son Çıkış Saatiniz: <span className="font-bold text-slate-900">{formatClock(staffStatus.lastCheckOut)}</span></div>
            )}
            {staffStatus.hasRecordToday && (
              <div className="pt-1 flex justify-center">
                {typeof staffStatus.latitude === "number" && typeof staffStatus.longitude === "number" ? (
                  <a
                    href={`https://maps.google.com/?q=${staffStatus.latitude},${staffStatus.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] bg-emerald-50 text-emerald-800 px-2.5 py-1 rounded-lg border border-emerald-200 hover:bg-emerald-100 font-bold"
                  >
                    <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                    <span>GPS Doğrulandı • Haritada Gör ({staffStatus.latitude.toFixed(4)}, {staffStatus.longitude.toFixed(4)})</span>
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] bg-amber-50 text-amber-800 px-2.5 py-1 rounded-lg border border-amber-200 font-medium">
                    <MapPin className="w-3.5 h-3.5 text-amber-600" />
                    <span>GPS Alınamadı (Konum İzni Verilmedi)</span>
                  </span>
                )}
              </div>
            )}
            {!staffStatus.lastCheckIn && (
              <div className="text-slate-500">Bugün henüz giriş kaydı oluşturulmadı.</div>
            )}
          </div>
        </div>
      )}
      
      {status === "IDLE" && (
        <div className="space-y-4 mt-2">
          <p className="text-xs text-slate-500 font-medium leading-relaxed">
            {staffStatus?.isCurrentlyInStore 
              ? "Dükkandan ayrılırken duvarınızdaki QR kodu okutarak çıkış yapabilirsiniz." 
              : "Mesaiye başlarken veya geri dönerken duvarınızdaki QR kodu okutarak giriş yapabilirsiniz."}
          </p>

          <Button 
            onClick={() => setStatus("SCANNING_QR")} 
            className={`w-full h-16 text-lg font-bold rounded-2xl shadow-lg transition-all ${
              staffStatus?.isCurrentlyInStore
                ? "bg-rose-600 hover:bg-rose-700 shadow-rose-600/30"
                : "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/30"
            }`}
          >
            <Camera className="mr-2 w-5 h-5" /> 
            {staffStatus?.isCurrentlyInStore ? "Çıkış Yapmak İçin QR Okut" : "Giriş Yapmak İçin QR Okut"}
          </Button>
        </div>
      )}

      {status === "SCANNING_QR" && (
        <div className="space-y-4 animate-in fade-in zoom-in duration-300">
          <p className="font-bold text-slate-700">Adım 1: Dükkandaki QR'ı Okutun</p>
          <div className="relative rounded-3xl overflow-hidden border-4 border-slate-900 shadow-2xl bg-black">
            <div id="qr-reader" className="w-full min-h-[300px]" />
          </div>
          <Button onClick={() => setStatus("IDLE")} variant="outline" className="w-full rounded-2xl font-bold">İptal Et</Button>
        </div>
      )}

      {status === "SCANNING_FACE" && (
        <div className="space-y-4 animate-in slide-in-from-right duration-300">
          <p className="font-bold text-slate-700">Adım 2: Lütfen Kameraya Bakın</p>
          <div className="relative rounded-3xl overflow-hidden border-4 border-emerald-500 shadow-2xl bg-black aspect-[3/4] max-h-[400px]">
            <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover scale-x-[-1]" />
            <div className="absolute inset-0 flex items-center justify-center bg-black/20">
              <span className="text-7xl font-black text-white drop-shadow-lg animate-ping">{countdown}</span>
            </div>
            <div className="absolute bottom-4 left-0 right-0 text-center">
              <span className="bg-emerald-600 text-white px-4 py-1.5 rounded-full text-xs font-bold shadow-lg flex items-center justify-center w-max mx-auto">
                <User className="w-4 h-4 mr-1" /> Yüz Kaydediliyor
              </span>
            </div>
          </div>
        </div>
      )}

      {status === "PROCESSING" && (
        <div className="py-20 flex flex-col items-center space-y-6">
          <Loader2 className="w-12 h-12 text-emerald-600 animate-spin" />
          <p className="font-bold text-slate-600 text-lg">Konum ve Yüz Doğrulanıyor...</p>
        </div>
      )}

      {status === "SUCCESS" && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-8 rounded-3xl space-y-4 shadow-lg animate-in zoom-in">
          <CheckCircle2 className="w-20 h-20 mx-auto text-emerald-500" />
          <p className="font-black text-xl">{message}</p>
          <div className="flex justify-center">
            {typeof staffStatus?.latitude === "number" && typeof staffStatus?.longitude === "number" ? (
              <a
                href={`https://maps.google.com/?q=${staffStatus.latitude},${staffStatus.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs bg-white/90 text-blue-700 px-3 py-1.5 rounded-xl border border-blue-200 hover:bg-blue-50 font-bold shadow-xs"
              >
                <MapPin className="w-3.5 h-3.5 text-blue-600" />
                <span>Konum Kaydedildi • Haritada Gör</span>
              </a>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs bg-amber-50 text-amber-800 px-3 py-1.5 rounded-xl border border-amber-200 font-semibold">
                <MapPin className="w-3.5 h-3.5 text-amber-600" />
                <span>GPS Konumu Alınamadı (İzin Verilmedi)</span>
              </span>
            )}
          </div>
          <Button 
            onClick={() => setStatus("IDLE")} 
            className="bg-emerald-600 hover:bg-emerald-700 w-full mt-4 rounded-xl font-bold h-12"
          >
            Tamam
          </Button>
        </div>
      )}

      {status === "ERROR" && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 p-8 rounded-3xl space-y-4 shadow-lg animate-in shake">
          <ShieldAlert className="w-16 h-16 mx-auto text-rose-500" />
          <p className="font-bold text-base">{message}</p>
          
          {/* Cihaz uyuşmazlığı durumunda yöneticiye tek tıkla yeni cihaz tanımlama seçeneği */}
          {isDeviceMismatch && currentRole === "admin" && (
            <div className="p-3 bg-white/80 border border-rose-200 rounded-2xl space-y-2 text-xs text-left">
              <div className="font-bold text-slate-800 flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-orange-600" />
                Yönetici Cihaz Değişimi
              </div>
              <p className="text-slate-600 text-[11px]">
                Bu cihazı hesabınıza bağlamak istiyorsanız aşağıdaki butona tıklayarak eski cihaz kilidini geçersiz kılabilirsiniz:
              </p>
              <Button
                onClick={handleForceRebind}
                size="sm"
                className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold h-10 rounded-xl"
              >
                Bu Telefonu Hesabıma Kilitle
              </Button>
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <Button 
              onClick={() => { setStatus("IDLE"); setIsDeviceMismatch(false); }} 
              className="bg-rose-600 hover:bg-rose-700 flex-1 rounded-xl font-bold h-12"
            >
              Tekrar Dene
            </Button>
            <Button
              onClick={handleSwitchAccount}
              variant="outline"
              className="border-rose-300 text-rose-700 hover:bg-rose-100 flex-1 rounded-xl font-bold h-12"
            >
              Hesap Değiştir
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

