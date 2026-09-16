"use client";

import React, { useState, useEffect, useRef } from "react";
import { Html5QrcodeScanner } from "html5-qrcode";
import { processQRScan } from "@/app/actions/attendance";
import { Camera, CheckCircle2, ShieldAlert, Fingerprint } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function StaffAttendancePage() {
  const [status, setStatus] = useState<"IDLE" | "SCANNING" | "PROCESSING" | "SUCCESS" | "ERROR">("IDLE");
  const [message, setMessage] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  
  // LocalStorage Cihaz Kimliği (Device Fingerprint)
  const [deviceId, setDeviceId] = useState("");
  useEffect(() => {
    let stored = localStorage.getItem("hkn_device_id");
    if (!stored) {
      stored = crypto.randomUUID();
      localStorage.setItem("hkn_device_id", stored);
    }
    setDeviceId(stored);
  }, []);

  // Kamera Başlatma (Yüz Tanıma için Arka Planda)
  useEffect(() => {
    if (status === "SCANNING") {
      navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } })
        .then(stream => {
          if (videoRef.current) videoRef.current.srcObject = stream;
        })
        .catch(err => {
          setStatus("ERROR");
          setMessage("Lütfen ön kamera izni verin!");
        });
    }
    return () => {
      // Stream kapat
      if (videoRef.current && videoRef.current.srcObject) {
        const tracks = (videoRef.current.srcObject as MediaStream).getTracks();
        tracks.forEach(track => track.stop());
      }
    };
  }, [status]);

  // QR Okuma Motoru
  useEffect(() => {
    let scanner: Html5QrcodeScanner | null = null;
    if (status === "SCANNING") {
      // Arka veya ana kamera ile QR okutma
      scanner = new Html5QrcodeScanner("qr-reader", { fps: 10, qrbox: { width: 250, height: 250 } }, false);
      scanner.render(
        async (decodedText) => {
          scanner?.clear();
          handleScanned(decodedText);
        },
        () => {} // ignore errors
      );
    }
    return () => {
      if (scanner) scanner.clear().catch(e => console.error(e));
    };
  }, [status]);

  const handleScanned = async (qrCode: string) => {
    setStatus("PROCESSING");
    
    // 1. Snapshot Çek
    const canvas = document.createElement("canvas");
    if (videoRef.current) {
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      const ctx = canvas.getContext("2d");
      ctx?.drawImage(videoRef.current, 0, 0);
    }
    const photoBase64 = canvas.toDataURL("image/jpeg", 0.8);

    // 2. Sunucuya Gönder (Giriş / Çıkış)
    const res = await processQRScan(deviceId, qrCode, photoBase64);
    
    if (res.success) {
      setStatus("SUCCESS");
      setMessage(res.message || "İşlem başarılı.");
    } else {
      setStatus("ERROR");
      setMessage(res.error || "Bir hata oluştu.");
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
      <p className="text-sm text-slate-500 font-medium pb-4">
        Cihazınız kilitlidir. Dükkandaki QR kodu okuturken ön kamera fotoğrafınızı otomatik çeker.
      </p>

      {status === "IDLE" && (
        <Button onClick={() => setStatus("SCANNING")} className="w-full h-16 text-lg font-bold bg-emerald-600 hover:bg-emerald-700">
          <Camera className="mr-2" /> QR Okuyucuyu Başlat
        </Button>
      )}

      {status === "SCANNING" && (
        <div className="space-y-4">
          <div className="relative rounded-2xl overflow-hidden border-4 border-slate-900 shadow-2xl">
            {/* Arka Planda Çalışan Selfie Kamerası (Sadece kanıt için) */}
            <video ref={videoRef} autoPlay playsInline muted className="absolute top-0 right-0 w-24 h-32 object-cover border-b-2 border-l-2 border-slate-900 z-10 opacity-80" />
            
            {/* Ana QR Okuyucu */}
            <div id="qr-reader" className="w-full bg-black min-h-[300px]" />
          </div>
          <Button onClick={() => setStatus("IDLE")} variant="outline" className="w-full">İptal Et</Button>
        </div>
      )}

      {status === "PROCESSING" && (
        <div className="py-12 flex flex-col items-center">
          <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mb-4" />
          <p className="font-bold text-slate-600">Kimlik Doğrulanıyor ve Yüz Analizi Yapılıyor...</p>
        </div>
      )}

      {status === "SUCCESS" && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-6 rounded-3xl space-y-4">
          <CheckCircle2 className="w-16 h-16 mx-auto text-emerald-500" />
          <p className="font-black text-xl">{message}</p>
          <Button onClick={() => setStatus("IDLE")} className="bg-emerald-600 hover:bg-emerald-700 w-full mt-4">Kapat</Button>
        </div>
      )}

      {status === "ERROR" && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 p-6 rounded-3xl space-y-4">
          <ShieldAlert className="w-16 h-16 mx-auto text-rose-500" />
          <p className="font-bold text-lg">{message}</p>
          <Button onClick={() => setStatus("IDLE")} className="bg-rose-600 hover:bg-rose-700 w-full mt-4">Tekrar Dene</Button>
        </div>
      )}
    </div>
  );
}
