"use client";

import React, { useState, useEffect, useRef } from "react";
import type { Html5Qrcode } from "html5-qrcode";
import { processQRScan } from "@/app/actions/attendance";
import { Camera, CheckCircle2, ShieldAlert, Fingerprint, User, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function StaffAttendancePage() {
  const [status, setStatus] = useState<"IDLE" | "SCANNING_QR" | "SCANNING_FACE" | "PROCESSING" | "SUCCESS" | "ERROR">("IDLE");
  const [message, setMessage] = useState("");
  const [scannedQR, setScannedQR] = useState("");
  const [deviceId, setDeviceId] = useState("");
  const [countdown, setCountdown] = useState(2);
  
  const videoRef = useRef<HTMLVideoElement>(null);

  // CANLI GÜVENLİK VE DONDURMA KONTROLÜ
  useEffect(() => {
    const checkSuspension = () => {
      const rawUser = document.cookie.split("; ").find((c) => c.startsWith("hkn_user="))?.split("=").slice(1).join("=");
      if (rawUser) {
        const decodedUser = decodeURIComponent(rawUser);
        const systemUsers = JSON.parse(localStorage.getItem("hkn_system_users") || "[]");
        const activeUser = systemUsers.find((u: any) => u.fullName === decodedUser);
        
        if (activeUser && activeUser.is_suspended) {
          setStatus("ERROR");
          setMessage("Hesabınız yöneticiniz tarafından askıya alınmıştır. İşlem yapamazsınız.");
        }
      }
    };
    if (status === "SCANNING_QR") {
       checkSuspension();
    }
  }, [status]);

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

  // 1. QR Kodu Okuma (Arka Kamera) - Dinamik Yükleme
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
              { fps: 10, qrbox: { width: 250, height: 250 } },
              (decodedText) => {
                if (qrRef.current) {
                  const scanner = qrRef.current;
                  qrRef.current = null;
                  scanner.stop().then(() => {
                    setScannedQR(decodedText);
                    setStatus("SCANNING_FACE");
                  }).catch(() => {});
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
      }, 300);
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

  // 2. Yüz Tanıma (Ön Kamera)
  useEffect(() => {
    let stream: MediaStream | null = null;

    if (status === "SCANNING_FACE") {
      setCountdown(2);
      
      // Desteklenmeyen tarayıcılarda çökmemesi için kontrol
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
         setStatus("ERROR");
         setMessage("Tarayıcınız kamera kullanımını desteklemiyor.");
         return;
      }

      navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } })
        .then((s) => {
          stream = s;
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play().catch(() => {});
          }

          let timeLeft = 2;
          timerRef.current = setInterval(() => {
            timeLeft -= 1;
            setCountdown(timeLeft);
            if (timeLeft <= 0) {
              if (timerRef.current) clearInterval(timerRef.current);
              takePhotoAndSubmit();
            }
          }, 1000);
        })
        .catch((err) => {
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
      setStatus("PROCESSING");
      const canvas = document.createElement("canvas");
      if (videoRef.current) {
        canvas.width = videoRef.current.videoWidth || 480;
        canvas.height = videoRef.current.videoHeight || 640;
        const ctx = canvas.getContext("2d");
        
        ctx?.translate(canvas.width, 0);
        ctx?.scale(-1, 1);
        ctx?.drawImage(videoRef.current, 0, 0);
      }
      const photoBase64 = canvas.toDataURL("image/jpeg", 0.7);

      let lat = null; let lng = null; try { const pos = await new Promise<GeolocationPosition>((resolve, reject) => { navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 5000, maximumAge: 0 }); }); lat = pos.coords.latitude; lng = pos.coords.longitude; } catch(e) { console.warn("Konum alinamadi"); } const res = await processQRScan(deviceId, scannedQR, photoBase64, lat, lng);
      
      if (res.success) {
        setStatus("SUCCESS");
        setMessage(res.message || "İşlem başarılı.");
      } else {
        setStatus("ERROR");
        setMessage(res.error || "Bir hata oluştu.");
      }
    } catch(err) {
      setStatus("ERROR");
      setMessage("Beklenmeyen bir hata oluştu.");
    }
  };

  return (
    <div className="max-w-md mx-auto py-12 px-4 space-y-6 text-center">
      <div className="flex justify-center mb-6">
        <div className="w-16 h-16 bg-slate-900 rounded-2xl flex items-center justify-center text-white shadow-xl shadow-slate-900/20">
          <Fingerprint className="w-8 h-8" />
        </div>
      </div>
      
      <h1 className="text-2xl font-black text-slate-900">Personel Giriş / Çıkış</h1>
      
      {status === "IDLE" && (
        <div className="space-y-6 mt-4">
          <p className="text-sm text-slate-500 font-medium">
            Duvarınızdaki QR kodu okutarak giriş veya çıkış işleminizi yapın. Yüz doğrulama otomatik sağlanacaktır.
          </p>
          <Button onClick={() => setStatus("SCANNING_QR")} className="w-full h-16 text-lg font-bold bg-emerald-600 hover:bg-emerald-700 rounded-2xl shadow-lg shadow-emerald-600/30">
            <Camera className="mr-2" /> QR Okutmaya Başla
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
          <Button onClick={() => setStatus("IDLE")} className="bg-emerald-600 hover:bg-emerald-700 w-full mt-4 rounded-xl font-bold h-12">Tamam</Button>
        </div>
      )}

      {status === "ERROR" && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 p-8 rounded-3xl space-y-4 shadow-lg animate-in shake">
          <ShieldAlert className="w-20 h-20 mx-auto text-rose-500" />
          <p className="font-bold text-lg">{message}</p>
          <Button onClick={() => setStatus("IDLE")} className="bg-rose-600 hover:bg-rose-700 w-full mt-4 rounded-xl font-bold h-12">Tekrar Dene</Button>
        </div>
      )}
    </div>
  );
}
