"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Wrench,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  Eye,
  EyeOff,
  Lock,
  User,
  ShieldCheck,
  Shield,
  Smartphone,
  KeyRound,
  AlertTriangle,
  Rotate3d,
  CheckCircle2,
  Bell,
  Layout,
  Sparkles,
  UserPlus,
  Camera,
  CameraOff,
  Scan,
  FileText,
  X,
  ExternalLink,
  ScanFace,
} from "lucide-react";
import { startAuthentication } from "@simplewebauthn/browser";
import { authenticateUser } from "@/lib/app-state";
import { get2FASettings, verifyTotpCode } from "@/lib/security-service";
import { recordAdminLogin } from "@/lib/admin-login-service";
import { getUiDesignMode, setUiDesignMode, UiDesignMode } from "@/lib/ui-design";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loginSuccess, setLoginSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedUiMode, setSelectedUiMode] = useState<UiDesignMode>("classic");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setSelectedUiMode(getUiDesignMode());
    }
  }, []);

  // Giriş Adımı Stateleri
  const [loginStep, setLoginStep] = useState<"credentials" | "2fa" | "admin_photo">("credentials");
  const [pendingUser, setPendingUser] = useState<any | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [verifying2fa, setVerifying2fa] = useState(false);
  const [legalModal, setLegalModal] = useState<"kvkk" | "privacy" | null>(null);

  useEffect(() => {
    if (!legalModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLegalModal(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [legalModal]);

  // Yönetici Girişi Kamera & Güvenlik Fotoğrafı Stateleri
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isCapturingPhoto, setIsCapturingPhoto] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const photoCanvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Sağ Üst HUD Bildirimi
  const [hud, setHud] = useState<{
    visible: boolean;
    title: string;
    body: string;
    type: "info" | "success" | "key";
  }>({
    visible: false,
    title: "",
    body: "",
    type: "info",
  });

  const lensRef = useRef<HTMLDivElement>(null);
  const crosshairRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hudTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const showHud = (title: string, body: string, type: "info" | "success" | "key" = "info") => {
    if (hudTimeoutRef.current) clearTimeout(hudTimeoutRef.current);
    setHud({ visible: true, title, body, type });
    hudTimeoutRef.current = setTimeout(() => {
      setHud((prev) => ({ ...prev, visible: false }));
    }, 4000);
  };

  // Hatırlanan kullanıcı adını yükle
  useEffect(() => {
    try {
      const savedUser = localStorage.getItem("hkn_remembered_user");
      if (savedUser) {
        setEmail(savedUser);
      }
    } catch {}
  }, []);

  // Fare takipli mercek ışıması ve nişangah + Three.js 3D tel kafes dişli/diferansiyel sahnesi
  useEffect(() => {
    let mouseX = typeof window !== "undefined" ? window.innerWidth / 2 : 500;
    let mouseY = typeof window !== "undefined" ? window.innerHeight / 2 : 400;

    const handleMouseMove = (e: MouseEvent) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      if (lensRef.current) {
        lensRef.current.style.left = `${mouseX}px`;
        lensRef.current.style.top = `${mouseY}px`;
      }
      if (crosshairRef.current) {
        crosshairRef.current.style.left = `${mouseX}px`;
        crosshairRef.current.style.top = `${mouseY}px`;
      }
    };

    window.addEventListener("mousemove", handleMouseMove);

    let animFrameId: number | null = null;
    let cleanupResize: (() => void) | null = null;
    let rendererInstance: any = null;

    const initThreeScene = () => {
      const THREE = (window as any).THREE;
      const canvas = canvasRef.current;
      if (!THREE || !canvas) return;

      try {
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(
          45,
          window.innerWidth / window.innerHeight,
          0.1,
          1000
        );
        camera.position.z = 24;

        const renderer = new THREE.WebGLRenderer({
          canvas,
          alpha: true,
          antialias: true,
        });
        rendererInstance = renderer;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(window.innerWidth, window.innerHeight);

        const mechanicalGroup = new THREE.Group();
        scene.add(mechanicalGroup);

        const wireframeMatOrange = new THREE.MeshBasicMaterial({
          color: 0xff5400,
          wireframe: true,
          transparent: true,
          opacity: 0.35,
        });

        const wireframeMatSlate = new THREE.MeshBasicMaterial({
          color: 0x475569,
          wireframe: true,
          transparent: true,
          opacity: 0.28,
        });

        // Dış Dişli Çemberi
        const outerGearGeo = new THREE.TorusGeometry(8, 1.2, 16, 48);
        const outerGear = new THREE.Mesh(outerGearGeo, wireframeMatSlate);
        mechanicalGroup.add(outerGear);

        // İç Diferansiyel Halkası
        const innerRingGeo = new THREE.CylinderGeometry(5, 5, 2.5, 32, 4, true);
        const innerRing = new THREE.Mesh(innerRingGeo, wireframeMatOrange);
        mechanicalGroup.add(innerRing);

        // Merkez Kamalı Göbek
        const hubGeo = new THREE.TorusKnotGeometry(3, 0.6, 64, 16, 2, 3);
        const hub = new THREE.Mesh(hubGeo, wireframeMatOrange);
        mechanicalGroup.add(hub);

        // Radyal Diş / Kol Simülasyonu
        for (let i = 0; i < 8; i++) {
          const angle = (i / 8) * Math.PI * 2;
          const spokeGeo = new THREE.BoxGeometry(0.4, 6, 0.4);
          const spoke = new THREE.Mesh(spokeGeo, wireframeMatSlate);
          spoke.position.x = Math.cos(angle) * 3.5;
          spoke.position.y = Math.sin(angle) * 3.5;
          spoke.rotation.z = angle;
          mechanicalGroup.add(spoke);
        }

        const onResize = () => {
          const width = window.innerWidth;
          const height = window.innerHeight;
          camera.aspect = width / height;
          camera.updateProjectionMatrix();
          renderer.setSize(width, height);

          if (width < 768) {
            mechanicalGroup.position.set(0, 3, -4);
            mechanicalGroup.scale.set(0.65, 0.65, 0.65);
          } else {
            mechanicalGroup.position.set(-4.5, 0, 0);
            mechanicalGroup.scale.set(1, 1, 1);
          }
        };

        window.addEventListener("resize", onResize);
        cleanupResize = () => window.removeEventListener("resize", onResize);
        onResize();

        mechanicalGroup.rotation.x = 0.5;
        mechanicalGroup.rotation.y = -0.4;

        let targetRotX = 0.4;
        let targetRotY = -0.3;

        const animate = () => {
          animFrameId = requestAnimationFrame(animate);

          hub.rotation.z += 0.006;
          outerGear.rotation.z -= 0.003;
          innerRing.rotation.y += 0.004;

          const normX = mouseX / Math.max(window.innerWidth, 1) - 0.5;
          const normY = mouseY / Math.max(window.innerHeight, 1) - 0.5;

          targetRotX = 0.35 + normY * 0.45;
          targetRotY = -0.35 + normX * 0.55;

          mechanicalGroup.rotation.x += (targetRotX - mechanicalGroup.rotation.x) * 0.04;
          mechanicalGroup.rotation.y += (targetRotY - mechanicalGroup.rotation.y) * 0.04;

          renderer.render(scene, camera);
        };

        animate();
      } catch {}
    };

    if ((window as any).THREE) {
      initThreeScene();
    } else {
      const existingScript = document.getElementById("three-cdn-script") as HTMLScriptElement | null;
      if (existingScript) {
        existingScript.addEventListener("load", initThreeScene);
      } else {
        const script = document.createElement("script");
        script.id = "three-cdn-script";
        script.src = "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js";
        script.async = true;
        script.onload = initThreeScene;
        document.head.appendChild(script);
      }
    }

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      if (cleanupResize) cleanupResize();
      if (animFrameId) cancelAnimationFrame(animFrameId);
      if (rendererInstance && typeof rendererInstance.dispose === "function") {
        try {
          rendererInstance.dispose();
        } catch {}
      }
    };
  }, []);

  const [passkeyLoading, setPasskeyLoading] = useState(false);

  const handlePasskeyLogin = async () => {
    setError(null);
    if (typeof window !== "undefined" && !window.PublicKeyCredential) {
      setError("Bu tarayıcı veya cihaz Face ID / biyometrik girişi desteklemiyor.");
      return;
    }
    setPasskeyLoading(true);
    try {
      const optRes = await fetch("/api/auth/passkey/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "options" }),
      });
      const optJson = await optRes.json();
      if (!optRes.ok || !optJson?.success || !optJson?.options) {
        throw new Error(optJson?.error || "Face ID başlatılamadı.");
      }

      const authResp = await startAuthentication({ optionsJSON: optJson.options });

      const verRes = await fetch("/api/auth/passkey/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", response: authResp }),
      });
      const verJson = await verRes.json();
      if (!verRes.ok || !verJson?.success || !verJson?.user) {
        throw new Error(verJson?.error || "Face ID doğrulaması başarısız oldu.");
      }

      if (verJson.next === "admin_verify") {
        setPendingUser(verJson.user);
        setLoginStep("admin_photo");
        setPasskeyLoading(false);
        return;
      }

      setPasskeyLoading(false);
      completeSession(verJson.user);
    } catch (err: any) {
      setPasskeyLoading(false);
      const msg = String(err?.message || "");
      if (err?.name === "NotAllowedError" || msg.includes("cancelled") || msg.includes("abort")) {
        setError("Face ID / biyometrik giriş iptal edildi.");
      } else {
        setError(msg || "Face ID ile giriş yapılamadı.");
      }
    }
  };

  const handleKeyEvent = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.getModifierState) {
      setCapsLockOn(e.getModifierState("CapsLock"));
    }
  };

  const completeSession = (authResult: any) => {
    try {
      if (rememberMe && email.trim()) {
        localStorage.setItem("hkn_remembered_user", email.trim());
      } else {
        localStorage.removeItem("hkn_remembered_user");
      }
    } catch {}

    const targetRole = authResult.role === "admin" ? "admin" : "staff";
    setUiDesignMode(getUiDesignMode() || selectedUiMode);

    setLoginSuccess(true);
    showHud(
      "OTURUM AÇILDI — HOŞ GELDİNİZ",
      `Yetkili: ${authResult.fullName} | HKN Otomotiv Yönetim Portalı yükleniyor...`,
      "success"
    );

    setTimeout(() => {
      let destination = "/staff/counter";
      if (targetRole === "admin") {
        destination = "/admin/inventory";
      } else if (!authResult.permissions?.counter && authResult.permissions?.scanner) {
        destination = "/staff/scanner";
      } else if (!authResult.permissions?.counter && !authResult.permissions?.scanner && authResult.permissions?.audit_staff) {
        destination = "/staff/audit";
      }
      window.location.href = destination;
    }, 350);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    showHud(
      "GİRİŞ KONTROL EDİLİYOR",
      "Kullanıcı kimliği ve yetki izinleri sunucuda doğrulanıyor...",
      "info"
    );

    const authResult = await authenticateUser(email, password);

    if (!authResult || !authResult.user) {
      setTimeout(() => {
        setLoading(false);
        setError(authResult?.error || "Geçersiz kullanıcı adı veya parola. Lütfen yöneticinizden yetki alınız.");
      }, 250);
      return;
    }

    if (authResult.user.is_suspended) {
      setTimeout(() => {
        setLoading(false);
        setError("Hesabınız yöneticiniz tarafından askıya alınmıştır!");
      }, 250);
      return;
    }

    if (authResult.next === "admin_verify") {
      setLoading(false);
      setPendingUser(authResult.user);
      if (authResult.requires2fa) {
        setLoginStep("2fa");
        setTotpCode("");
      } else {
        setLoginStep("admin_photo");
      }
      setError(null);
      return;
    }

    completeSession(authResult.user);
  };

  const handle2FASubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingUser) return;
    setError(null);

    const cleanCode = totpCode.trim().replace(/\D/g, "");
    if (cleanCode.length !== 6) {
      setError("Lütfen Microsoft Authenticator'daki 6 haneli kodu eksiksiz giriniz.");
      return;
    }

    setVerifying2fa(true);
    try {
      const res = await fetch("/api/auth/admin-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage: "totp", code: cleanCode }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setVerifying2fa(false);
        setError(json.error || "Geçersiz veya süresi dolmuş kod!");
        return;
      }
      setVerifying2fa(false);
      setLoginStep("admin_photo");
      setError(null);
    } catch {
      setVerifying2fa(false);
      setError("Bağlantı hatası oluştu. Lütfen tekrar deneyin.");
    }
  };

  // Kamera Başlatma / Durdurma Fonksiyonları
  const startCamera = async () => {
    setCameraError(null);
    setCameraActive(false);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError("Cihazınızda kamera desteği bulunamadı.");
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 480 },
          height: { ideal: 480 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        try {
          await videoRef.current.play();
        } catch {}
      }
      setCameraActive(true);
    } catch (err: any) {
      console.warn("Kamera erişimi sağlanamadı:", err);
      setCameraError(
        "Kamera erişim izni verilmedi veya kamera donanımı algılanamadı. Güvenlik kaydı için 'Fotoğrafsız Giriş' butonunu kullanabilirsiniz."
      );
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  // admin_photo adımı açıldığında kamerayı başlat, çıkıldığında kapat
  useEffect(() => {
    if (loginStep === "admin_photo") {
      startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [loginStep]);

  // Yönetici Giriş Fotoğrafını Çek ve Oturumu Aç
  const capturePhotoAndLogin = async (bypass = false) => {
    if (!pendingUser) return;
    setIsCapturingPhoto(true);

    let photoBase64: string | null = null;
    let status: "SUCCESS" | "PHOTO_BYPASSED" = "SUCCESS";

    if (!bypass && videoRef.current && photoCanvasRef.current) {
      try {
        const video = videoRef.current;
        const canvas = photoCanvasRef.current;
        const size = 320;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const vw = video.videoWidth || size;
          const vh = video.videoHeight || size;
          const minDim = Math.min(vw, vh);
          const sx = (vw - minDim) / 2;
          const sy = (vh - minDim) / 2;
          ctx.drawImage(video, sx, sy, minDim, minDim, 0, 0, size, size);
          photoBase64 = canvas.toDataURL("image/jpeg", 0.72);
        }
      } catch (err) {
        console.warn("Fotoğraf yakalama hatası:", err);
        status = "PHOTO_BYPASSED";
      }
    } else if (bypass) {
      status = "PHOTO_BYPASSED";
    }

    stopCamera();

    // Cihaz ve ortam bilgisi
    let deviceInfo = "Web Tarayıcı";
    if (typeof navigator !== "undefined") {
      const ua = navigator.userAgent;
      if (/iPhone|iPad|iPod/.test(ua)) deviceInfo = "Apple iOS Cihaz";
      else if (/Android/.test(ua)) deviceInfo = "Android Mobil Cihaz";
      else if (/Macintosh/.test(ua)) deviceInfo = "macOS Bilgisayar";
      else if (/Windows/.test(ua)) deviceInfo = "Windows PC";
    }

    try {
      const res = await fetch("/api/auth/admin-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage: "photo", photoBase64, deviceInfo }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setIsCapturingPhoto(false);
        setError(json.error || "Giriş doğrulaması başarısız oldu. Lütfen tekrar deneyin.");
        return;
      }
    } catch (e) {
      setIsCapturingPhoto(false);
      setError("Bağlantı hatası oluştu. Lütfen tekrar deneyin.");
      return;
    }

    completeSession(pendingUser);
  };

  const notifyReset = () => {
    showHud(
      "ŞİFRE YENİLEME BİLGİSİ",
      "Şifre sıfırlama işlemi için lütfen Sistem Yöneticiniz ile iletişime geçiniz.",
      "key"
    );
  };

  return (
    <div
      className="min-h-screen flex flex-col justify-between relative overflow-x-hidden text-[#12151b] selection:bg-[#FF5400]/15 selection:text-[#FF5400]"
      style={{
        backgroundColor: "#f7f6f2",
        backgroundImage:
          "linear-gradient(to right, rgba(0, 0, 0, 0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(0, 0, 0, 0.035) 1px, transparent 1px)",
        backgroundSize: "64px 64px",
      }}
    >
      <style jsx global>{`
        @keyframes hknTickerScroll {
          0% {
            transform: translateX(0);
          }
          100% {
            transform: translateX(-50%);
          }
        }
        .hkn-ticker-track {
          display: inline-flex;
          white-space: nowrap;
          animation: hknTickerScroll 30s linear infinite;
        }
        .hkn-ticker-track:hover {
          animation-play-state: paused;
        }
        .hkn-acrylic-card {
          background: rgba(255, 255, 255, 0.84);
          backdrop-filter: blur(24px) saturate(180%);
          -webkit-backdrop-filter: blur(24px) saturate(180%);
          box-shadow:
            0 30px 80px -20px rgba(18, 21, 27, 0.08),
            0 1px 2px rgba(18, 21, 27, 0.04),
            inset 0 0 0 1px rgba(255, 255, 255, 0.9),
            inset 0 1px 0 0 rgba(255, 255, 255, 1);
        }
        .hkn-editorial-input {
          border: none;
          border-bottom: 1.5px solid #d5d1c8;
          background: transparent;
          transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .hkn-editorial-input:focus {
          outline: none;
          border-bottom-color: #ff5400;
          background: rgba(255, 84, 0, 0.02);
        }
      `}</style>

      {/* Etkileşimli İmleç Işıması & Teknik Nişangah */}
      <div
        ref={lensRef}
        className="fixed w-[600px] h-[600px] rounded-full pointer-events-none -translate-x-1/2 -translate-y-1/2 z-[1]"
        style={{
          background:
            "radial-gradient(circle, rgba(255, 84, 0, 0.08) 0%, rgba(245, 158, 11, 0.04) 40%, transparent 70%)",
        }}
      />
      <div
        ref={crosshairRef}
        className="hidden lg:block fixed w-[18px] h-[18px] -translate-x-1/2 -translate-y-1/2 pointer-events-none z-[999] text-slate-400"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M12 2v6m0 8v6M2 12h6m8 0h6" />
          <circle cx="12" cy="12" r="3" strokeWidth="1" />
        </svg>
      </div>

      {/* Arka Plan 3D Otomotiv Dişli & Diferansiyel Bileşeni (Three.js Canvas) */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden opacity-35 sm:opacity-50">
        <canvas ref={canvasRef} className="w-full h-full block" />
      </div>

      {/* Üst Kurumsal Başlık & Canlı Telemetri Çubuğu */}
      <header className="relative z-10 w-full pt-6 px-6 lg:px-14 flex items-center justify-between border-b border-black/[0.06] pb-5">
        {/* Marka İmzası */}
        <div className="flex items-center gap-4">
          <div className="relative group cursor-pointer">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#0E1116] to-slate-900 border border-slate-700/60 flex items-center justify-center text-white shadow-lg transition-transform duration-300 group-hover:scale-105">
              <Wrench className="w-5 h-5 text-[#FF5400] transform -rotate-45" />
            </div>
            <div
              className="absolute -bottom-1 -right-1 w-3 h-3 rounded-full bg-emerald-500 border-2 border-[#F8F7F4]"
              title="Sistem Aktif"
            />
          </div>

          <div>
            <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
              <h2 className="text-base sm:text-xl font-black tracking-tight text-[#0E1116] uppercase font-sans whitespace-nowrap">
                HKN <span className="text-[#FF5400]">OTOMOTİV</span>
              </h2>
              <span className="text-[9px] font-mono tracking-widest bg-[#0E1116] text-amber-400 px-2 py-0.5 rounded uppercase font-semibold whitespace-nowrap shrink-0">
                PORTAL V4
              </span>
            </div>
            <p className="text-[11px] text-slate-500 font-medium tracking-wide">
              Yedek Parça & Depo Yönetim Portalı
            </p>
          </div>
        </div>

        {/* Orta / Sağ Teknik Durum Rozetleri */}
        <div className="hidden md:flex items-center gap-6 text-xs font-mono text-slate-600">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>
              ENVANTER & DEPO: <strong className="text-slate-900 font-semibold">SENKRONİZE</strong>
            </span>
          </div>
          <div className="h-4 w-px bg-slate-300" />
          <div className="flex items-center gap-1.5 text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>256-BIT SSL GÜVENLİ BAĞLANTI</span>
          </div>
        </div>

        {/* Güvenlik Rozeti */}
        <div className="flex items-center gap-2">
          <div className="text-right hidden sm:block">
            <span className="text-[10px] font-mono uppercase text-slate-400 block leading-tight">
              YETKİLENDİRME
            </span>
            <span className="text-xs font-semibold text-slate-800">Personel & Yönetici</span>
          </div>
          <div className="w-9 h-9 rounded-full border border-slate-300 flex items-center justify-center bg-white/80 text-slate-700 shadow-sm">
            <Lock className="w-4 h-4 text-[#FF5400]" />
          </div>
        </div>
      </header>

      {/* Sistemimize Uygun Canlı Operasyon Şeridi */}
      <div className="relative z-10 w-full overflow-hidden border-b border-black/[0.04] bg-white/50 backdrop-blur-sm py-2 text-[11px] font-mono text-slate-600">
        <div className="hkn-ticker-track flex items-center gap-8">
          <span className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[#FF5400]" />
            HIZLI SATIŞ & STOK SORGU: OEM VE EŞDEĞER YEDEK PARÇA ENVANTERİ AKTİF
          </span>
          <span className="text-slate-300">/</span>
          <span className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            BARKODLU STOK GİRİŞİ & KÖR SAYIM: DEPO KONTROL TERMİNALLERİ ÇEVRİMİÇİ
          </span>
          <span className="text-slate-300">/</span>
          <span className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
            CARİ HESAPLAR & KASA DEFTERİ: TAHSİLAT VE ÖDEME KAYITLARI GÜNCEL
          </span>
          <span className="text-slate-300">/</span>
          <span className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            PERSONEL YOKLAMA SİSTEMİ: QR KOD, KAMERA VE KONUM DOĞRULAMA AKTİF
          </span>
          <span className="text-slate-300">/</span>
          {/* Kesintisiz kayma için tekrar */}
          <span className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[#FF5400]" />
            HIZLI SATIŞ & STOK SORGU: OEM VE EŞDEĞER YEDEK PARÇA ENVANTERİ AKTİF
          </span>
          <span className="text-slate-300">/</span>
          <span className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            BARKODLU STOK GİRİŞİ & KÖR SAYIM: DEPO KONTROL TERMİNALLERİ ÇEVRİMİÇİ
          </span>
        </div>
      </div>

      {/* Ana Asimetrik Çalışma Alanı */}
      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-6 lg:px-12 py-8 lg:py-12 flex flex-col lg:flex-row items-center justify-between gap-12 lg:gap-16">
        {/* Sol Sütun: HKN Otomotiv Sistem Tanıtımı (Parça çeşidi vb. rakamlar olmadan) */}
        <div className="flex-1 w-full max-w-xl text-left select-none">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/90 border border-slate-300/80 text-xs font-mono text-slate-800 shadow-sm mb-6">
            <span className="w-2 h-2 rounded-full bg-[#FF5400] animate-ping" />
            <span className="font-semibold tracking-wide">
              HKN OTOMOTİV YEDEK PARÇA & DEPO OTOMASYONU
            </span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight text-[#0E1116] leading-[1.08] font-sans">
            GÜVENLİ TEDARİK, <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#FF5400] via-amber-500 to-[#0E1116]">
              KESİNTİSİZ DEPO.
            </span>
          </h1>

          <p className="mt-4 text-base sm:text-lg text-slate-600 font-normal leading-relaxed max-w-lg">
            HKN Otomotiv bünyesindeki hızlı satış ve stok sorgulama, barkodlu mal kabul, kör stok
            sayımı, cari hesap yönetimi ve QR personel yoklama operasyonlarına yetkili giriş
            ekranı.
          </p>

          <div className="mt-6 pt-5 border-t border-slate-300/80 flex items-center gap-3 text-xs font-mono text-slate-500">
            <Rotate3d className="w-4 h-4 text-[#FF5400] flex-shrink-0" />
            <span>3D Şanzıman / Diferansiyel Modeli: Fare hareketiyle etkileşimli</span>
          </div>
        </div>

        {/* Sağ Sütun: Giriş Kartı */}
        <div className="w-full max-w-[420px] relative">
          {/* Ana Yüzen Kart */}
          <div className="hkn-acrylic-card rounded-3xl p-7 sm:p-9 relative overflow-hidden border border-white/80 shadow-2xl">
            {loginStep === "credentials" ? (
              <>
                {/* Kart İçi Başlık */}
                <div className="mb-6">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-orange-500/10 border border-orange-500/20 text-[#FF5400] text-[11px] font-bold mb-3">
                    <Wrench className="w-3.5 h-3.5" />
                    <span>Yetkili Personel Portalı</span>
                  </div>
                  <h3 className="text-2xl font-black text-[#0E1116] tracking-tight">
                    Giriş Yap
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Yedek parça ve depo yönetim sistemine erişin
                  </p>
                </div>

                {error && (
                  <div className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200/80 text-rose-700 text-xs flex items-start gap-2.5 animate-in fade-in duration-200">
                    <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                    <span className="font-semibold leading-relaxed">{error}</span>
                  </div>
                )}

                <form onSubmit={handleLogin} className="space-y-4">
                  {/* Kullanıcı Adı / E-Posta */}
                  <div>
                    <label htmlFor="usernameInput" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Kullanıcı Adı veya E-posta
                    </label>
                    <div className="relative flex items-center">
                      <input
                        id="usernameInput"
                        type="text"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Kullanıcı adınızı girin"
                        autoComplete="username"
                        className="w-full px-3.5 py-2.5 pr-10 text-sm font-medium text-slate-900 bg-white/90 border border-slate-200/90 rounded-xl focus:outline-none focus:border-[#FF5400] focus:ring-2 focus:ring-orange-500/15 transition-all placeholder:text-slate-400 shadow-2xs"
                      />
                      <User className="w-4 h-4 text-slate-400 absolute right-3 pointer-events-none" />
                    </div>
                  </div>

                  {/* Parola */}
                  <div>
                    <div className="flex justify-between items-center mb-1.5">
                      <label htmlFor="passwordInput" className="text-xs font-semibold text-slate-700">
                        Şifre
                      </label>
                      <Link
                        href="/forgot-password"
                        className="text-xs text-[#FF5400] hover:text-orange-700 font-medium hover:underline transition-colors"
                      >
                        Şifremi Unuttum
                      </Link>
                    </div>
                    <div className="relative flex items-center">
                      <input
                        id="passwordInput"
                        type={showPassword ? "text" : "password"}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        onKeyUp={handleKeyEvent}
                        onKeyDown={handleKeyEvent}
                        placeholder="••••••••"
                        autoComplete="current-password"
                        className="w-full px-3.5 py-2.5 pr-10 text-sm font-medium text-slate-900 bg-white/90 border border-slate-200/90 rounded-xl focus:outline-none focus:border-[#FF5400] focus:ring-2 focus:ring-orange-500/15 transition-all placeholder:text-slate-400 shadow-2xs"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-2.5 text-slate-400 hover:text-slate-700 transition p-1 cursor-pointer"
                        title="Şifreyi Göster/Gizle"
                        tabIndex={-1}
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>

                    {capsLockOn && (
                      <div className="text-[11px] text-amber-600 font-mono mt-1.5 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Dikkat: Caps Lock (Büyük Harf) Açık!</span>
                      </div>
                    )}
                  </div>

                  {/* Beni Hatırla */}
                  <div className="flex items-center justify-between pt-1">
                    <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-slate-600 font-medium">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 text-[#FF5400] focus:ring-orange-500 focus:ring-offset-0 cursor-pointer accent-[#FF5400]"
                      />
                      <span>Beni Hatırla</span>
                    </label>
                  </div>



                  {/* Giriş Butonu */}
                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={loading || loginSuccess}
                      className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#0E1116] via-slate-900 to-[#0E1116] hover:from-black hover:to-slate-900 text-white font-bold text-sm tracking-wide transition-all duration-200 active:scale-[0.99] flex items-center justify-center gap-2 shadow-md hover:shadow-lg cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed"
                    >

                      {loading && (
                        <svg
                          className="animate-spin -ml-1 mr-1 h-4 w-4 text-[#FF5400]"
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                        >
                          <circle
                            className="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                          />
                          <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                          />
                        </svg>
                      )}

                      <span
                        className={`font-bold tracking-widest transition-colors ${
                          loginSuccess
                            ? "text-emerald-400"
                            : "text-white group-hover:text-amber-300"
                        }`}
                      >
                        {loginSuccess
                          ? "GİRİŞ BAŞARILI"
                          : loading
                          ? "DOĞRULANIYOR..."
                          : "SİSTEME GİRİŞ YAP"}
                      </span>

                      {!loading && (
                        <ArrowRight className="w-4 h-4 text-[#FF5400] group-hover:translate-x-1 transition-transform" />
                      )}
                    </button>

                    {/* Face ID / Biyometrik Şifresiz Giriş Butonu */}
                    <button
                      type="button"
                      onClick={handlePasskeyLogin}
                      disabled={passkeyLoading || loading}
                      className="w-full py-3 px-5 rounded-2xl bg-white/85 hover:bg-white border border-slate-300/90 hover:border-[#FF5400]/60 text-[#0E1116] font-mono text-xs font-bold tracking-wider uppercase flex items-center justify-center gap-2.5 shadow-sm hover:shadow-md transition-all active:scale-[0.99] disabled:opacity-60"
                    >
                      <ScanFace className="w-4 h-4 text-[#FF5400]" />
                      <span>
                        {passkeyLoading ? "FACE ID DOĞRULANIYOR..." : "FACE ID / BİYOMETRİK İLE GİRİŞ YAP"}
                      </span>
                    </button>
                  </div>

                  {/* KVKK & Gizlilik Bilgilendirmesi */}
                  <div className="pt-2 text-center">
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Sisteme giriş yaparak{" "}
                      <button
                        type="button"
                        onClick={() => setLegalModal("kvkk")}
                        className="text-[#FF5400] hover:text-orange-700 font-semibold underline underline-offset-2 transition-colors cursor-pointer"
                      >
                        KVKK Aydınlatma Metni
                      </button>
                      {" "}ve{" "}
                      <button
                        type="button"
                        onClick={() => setLegalModal("privacy")}
                        className="text-[#FF5400] hover:text-orange-700 font-semibold underline underline-offset-2 transition-colors cursor-pointer"
                      >
                        Gizlilik Politikası
                      </button>
                      'nı kabul etmiş sayılırsınız.
                    </p>
                  </div>

                  {/* Yeni Hesap Açma Talebi İlet & Müşteri İade Portalı Linkleri */}
                  <div className="pt-4 mt-2 border-t border-slate-200/80 text-center space-y-2.5">
                    <p className="text-xs text-slate-500 font-medium">
                      Hesabınız yok mu?{" "}
                      <Link
                        href="/request-account"
                        className="text-[#FF5400] hover:text-orange-700 font-bold hover:underline ml-1 inline-flex items-center gap-1"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Yeni Hesap Açma Talebi İlet</span>
                      </Link>
                    </p>
                    <div>
                      <Link
                        href="/musteri-iade"
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-orange-50 text-slate-700 hover:text-[#FF5400] border border-slate-200 hover:border-orange-200 text-xs font-bold transition"
                      >
                        <span>Müşteri İade &amp; Takip Portalı →</span>
                      </Link>
                    </div>
                  </div>
                </form>
              </>
            ) : loginStep === "2fa" ? (
              /* 2FA DOĞRULAMA ADIMI */
              <form onSubmit={handle2FASubmit} className="space-y-5 animate-in fade-in duration-200">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-amber-50 border border-amber-200/60 flex items-center justify-center text-[#FF5400] shadow-sm">
                      <Smartphone className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-[#0E1116]">2 Aşamalı Doğrulama</h3>
                      <p className="text-xs text-slate-500">Microsoft Authenticator Kodu</p>
                    </div>
                  </div>
                </div>

                {error && (
                  <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200/80 text-rose-700 text-xs flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                    <span className="font-semibold leading-relaxed">{error}</span>
                  </div>
                )}

                <div className="p-3.5 rounded-2xl bg-slate-100/80 border border-slate-200/80 text-xs text-slate-600 leading-relaxed">
                  Sayın <strong className="text-slate-900">{pendingUser?.fullName}</strong>, yönetici
                  oturumunuzu tamamlamak için telefonunuzdaki{" "}
                  <strong className="text-[#FF5400]">Microsoft Authenticator</strong> uygulamasında
                  görünen 6 haneli kodu giriniz.
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-mono font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-[#FF5400]" />
                    <span>6 Haneli Doğrulama Kodu</span>
                  </label>
                  <input
                    autoFocus
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="000 000"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    className="hkn-editorial-input w-full py-3 text-center text-2xl font-mono font-black tracking-[0.35em] text-[#0E1116]"
                    required
                  />
                </div>

                <div className="space-y-2.5 pt-2">
                  <button
                    type="submit"
                    disabled={verifying2fa || totpCode.length !== 6}
                    className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-[#0E1116] via-slate-900 to-[#0E1116] text-white font-mono text-sm font-bold tracking-wider uppercase flex items-center justify-center gap-2 shadow-lg hover:shadow-xl disabled:opacity-50"
                  >
                    {verifying2fa ? (
                      <span>KOD DOĞRULANIYOR...</span>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4 text-[#FF5400]" />
                        <span>DOĞRULA VE DEVAM ET</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setLoginStep("credentials");
                      setPendingUser(null);
                      setTotpCode("");
                      setError(null);
                    }}
                    className="w-full py-2.5 rounded-xl border border-slate-300 bg-white/70 hover:bg-white text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Giriş Ekranına Dön</span>
                  </button>
                </div>
              </form>
            ) : (
              /* YÖNETİCİ KAMERA GÜVENLİK FOTOĞRAFI ADIMI */
              <div className="space-y-4 animate-in fade-in duration-200">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-orange-50 border border-orange-200/80 flex items-center justify-center text-[#FF5400] shadow-sm">
                      <Camera className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-[#0E1116]">Güvenlik Doğrulaması</h3>
                      <p className="text-xs text-slate-500">Yönetici Giriş Fotoğrafı</p>
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-purple-100 text-purple-700 border border-purple-200">
                    YÖNETİCİ
                  </span>
                </div>

                <div className="p-3 rounded-2xl bg-slate-100/90 border border-slate-200 text-xs text-slate-600 leading-relaxed">
                  Sayın <strong className="text-slate-900">{pendingUser?.fullName}</strong>, tam yetkili
                  yönetici hesabınıza giriş için güvenlik politikası gereği anlık kamera görüntünüz
                  kayıt altına alınacaktır.
                </div>

                {/* Kamera Canlı Önizleme Alanı */}
                <div className="relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 shadow-inner aspect-4/3 flex items-center justify-center">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`w-full h-full object-cover transform -scale-x-100 ${
                      cameraActive ? "opacity-100" : "opacity-0"
                    } transition-opacity duration-300`}
                  />

                  {/* Gizli Çekim Kanvası */}
                  <canvas ref={photoCanvasRef} className="hidden" />

                  {/* Yüz Tarama Vizörü Overlay */}
                  {cameraActive && (
                    <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center p-6">
                      <div className="w-36 h-36 rounded-full border-2 border-dashed border-[#FF5400]/70 animate-pulse flex items-center justify-center">
                        <div className="w-32 h-32 rounded-full border border-orange-400/40" />
                      </div>
                      <span className="mt-3 px-2 py-0.5 rounded-md bg-black/60 backdrop-blur-md text-[10px] font-mono text-orange-200">
                        Lütfen kameraya bakın
                      </span>
                    </div>
                  )}

                  {/* Kamera Açılma veya Hata Durumu */}
                  {!cameraActive && (
                    <div className="absolute inset-0 p-5 flex flex-col items-center justify-center text-center">
                      {cameraError ? (
                        <>
                          <CameraOff className="w-8 h-8 text-amber-400 mb-2" />
                          <p className="text-xs text-amber-200 leading-snug max-w-[260px]">
                            {cameraError}
                          </p>
                        </>
                      ) : (
                        <>
                          <svg
                            className="animate-spin h-7 w-7 text-[#FF5400] mb-2"
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                          >
                            <circle
                              className="opacity-25"
                              cx="12"
                              cy="12"
                              r="10"
                              stroke="currentColor"
                              strokeWidth="4"
                            />
                            <path
                              className="opacity-75"
                              fill="currentColor"
                              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                            />
                          </svg>
                          <span className="text-xs text-slate-300 font-mono">
                            Kamera başlatılıyor...
                          </span>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* Aksiyon Butonları */}
                <div className="space-y-2 pt-1">
                  {cameraActive && (
                    <button
                      type="button"
                      disabled={isCapturingPhoto}
                      onClick={() => capturePhotoAndLogin(false)}
                      className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-[#0E1116] via-slate-900 to-[#0E1116] text-white font-mono text-sm font-bold tracking-wider uppercase flex items-center justify-center gap-2 shadow-lg hover:shadow-xl hover:from-black hover:to-slate-900 active:scale-[0.99] transition cursor-pointer disabled:opacity-50"
                    >
                      {isCapturingPhoto ? (
                        <span>FOTOĞRAF KAYDEDİLİYOR...</span>
                      ) : (
                        <>
                          <Camera className="w-4 h-4 text-[#FF5400]" />
                          <span>FOTOĞRAFI ÇEK VE GİRİŞ YAP</span>
                        </>
                      )}
                    </button>
                  )}

                  {/* Kamera Hatası veya Manuel Fotoğrafsız Giriş Alternatifi */}
                  {(!cameraActive || cameraError) && (
                    <button
                      type="button"
                      disabled={isCapturingPhoto}
                      onClick={() => capturePhotoAndLogin(true)}
                      className="w-full py-3 px-4 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-900 text-xs font-bold flex items-center justify-center gap-2 transition"
                    >
                      <ShieldCheck className="w-4 h-4 text-amber-600" />
                      <span>Fotoğrafsız Giriş Yap (Güvenlik Kaydına İşlenir)</span>
                    </button>
                  )}

                  {cameraActive && (
                    <button
                      type="button"
                      onClick={() => capturePhotoAndLogin(true)}
                      className="w-full py-1.5 text-center text-[11px] text-slate-500 hover:text-slate-800 transition"
                    >
                      Kamera kullanılamıyor mu? <span className="underline font-medium">Fotoğrafsız devam et</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      stopCamera();
                      setLoginStep("credentials");
                      setPendingUser(null);
                      setError(null);
                    }}
                    className="w-full py-2.5 rounded-xl border border-slate-300 bg-white/70 hover:bg-white text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Giriş Ekranına Dön</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Kart Altı Teknik Filigran & Hızlı Yasal Bağlantılar */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 px-2 text-[11px] font-mono text-slate-400">
            <div className="flex items-center gap-2">
              <span>HKN-PORTAL // DEPO-01</span>
              <span>•</span>
              <span>SSL: TLS 1.3 GÜVENLİ</span>
            </div>
            <div className="flex items-center gap-2 text-slate-500">
              <button
                type="button"
                onClick={() => setLegalModal("kvkk")}
                className="hover:text-[#FF5400] transition underline underline-offset-2 cursor-pointer"
              >
                KVKK
              </button>
              <span>•</span>
              <button
                type="button"
                onClick={() => setLegalModal("privacy")}
                className="hover:text-[#FF5400] transition underline underline-offset-2 cursor-pointer"
              >
                Gizlilik
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Alt Kurumsal Bilgi Çubuğu */}
      <footer className="relative z-10 w-full py-5 px-6 lg:px-14 border-t border-black/[0.06] bg-white/40 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-3 text-xs text-slate-500 font-mono">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-sm bg-[#0E1116]" />
            <span>MİMARİ: HKN OTOMOTİV YEDEK PARÇA BİLİŞİM VE DEPO OTOMASYONU</span>
          </div>
          
          <div className="flex flex-wrap items-center justify-center gap-3 text-slate-500">
            <button
              type="button"
              onClick={() => setLegalModal("kvkk")}
              className="hover:text-[#FF5400] transition cursor-pointer font-medium"
            >
              KVKK Aydınlatma Metni
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => setLegalModal("privacy")}
              className="hover:text-[#FF5400] transition cursor-pointer font-medium"
            >
              Gizlilik ve Çerez Politikası
            </button>
            <span>•</span>
            <span>
              Powered by{" "}
              <strong className="text-[#0E1116] hover:text-[#FF5400] transition cursor-pointer">
                Onur Aydın
              </strong>
            </span>
            <span>•</span>
            <span className="text-slate-600">© 2026 TÜM HAKLARI SAKLIDIR</span>
          </div>
        </div>
      </footer>

      {/* YASAL METİNLER AÇILIR MODALI */}
      {legalModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={legalModal === "kvkk" ? "KVKK Aydınlatma Metni" : "Gizlilik ve Çerez Politikası"}
          tabIndex={-1}
          onKeyDown={(e) => {
            if (e.key === "Escape") setLegalModal(null);
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setLegalModal(null);
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200"
        >
          <div className="relative w-full max-w-2xl rounded-3xl bg-white border border-slate-200 shadow-2xl p-6 sm:p-8 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-orange-50 border border-orange-200/80 flex items-center justify-center text-[#FF5400]">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    {legalModal === "kvkk"
                      ? "KVKK Aydınlatma Metni"
                      : "Gizlilik, Bilgi Güvenliği ve Çerez Politikası"}
                  </h3>
                  <p className="text-xs text-slate-500 font-mono">
                    HKN Otomotiv San. ve Tic. Ltd. Şti. Yasal Uyum
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* İçerik Gövdesi */}
            <div className="flex-1 overflow-y-auto py-5 pr-2 space-y-4 text-xs sm:text-sm text-slate-700 leading-relaxed">
              {legalModal === "kvkk" ? (
                <>
                  <div className="p-3.5 rounded-2xl bg-orange-50/80 border border-orange-200/80 text-xs text-slate-700 space-y-1">
                    <strong className="text-slate-900 font-bold block">
                      6698 Sayılı KVKK Kapsamında Aydınlatma Bildirimi
                    </strong>
                    <p>
                      HKN Otomotiv San. ve Tic. Ltd. Şti. olarak kurumsal portalımıza giriş yapan
                      personellerimiz, yetkililerimiz ve sistem yöneticilerimizin verilerini 6698
                      sayılı Kişisel Verilerin Korunması Kanunu'na tam uyumlu olarak işlemekteyiz.
                    </p>
                  </div>

                  <div>
                    <h4 className="font-bold text-slate-900 mb-1">1. İşlenen Veri Kategorileri</h4>
                    <p className="text-slate-600">
                      Ad-soyad, kullanıcı adı, iletişim bilgileri, sistem yetki rolleri, IP ve cihaz
                      tanımlayıcıları, oturum çerezleri, depo ve cari işlem hareketleri; ayrıca tam
                      yetkili yönetici (admin) hesapları için giriş esnasında çekilen anlık güvenlik
                      selfie fotoğrafları ve mobil mesai yoklama anlık doğrulama kayıtları.
                    </p>
                  </div>

                  <div>
                    <h4 className="font-bold text-slate-900 mb-1">
                      2. Yönetici Güvenlik Selfie Fotoğrafları ve Doğrulama
                    </h4>
                    <p className="text-slate-600">
                      Yönetici girişlerinde alınan fotoğraflar, şirket varlıklarını ve envanteri
                      korumak, yetkisiz oturum açma girişimlerini engellemek ve geriye dönük denetim
                      sağlamak amacıyla kurumsal veri tabanında erişim kısıtlamalı olarak saklanır. Hiçbir 3. şahıs, yapay zeka
                      eğitimi veya ticari amaçla kullanılmaz.
                    </p>
                  </div>

                  <div>
                    <h4 className="font-bold text-slate-900 mb-1">3. Veri Güvenliği ve Saklama</h4>
                    <p className="text-slate-600">
                      Verileriniz TLS 1.3 şifreli ağ bağlantısı üzerinden aktarılır ve güvenli sunucu altyapısında
                      korunur. Ticari veya reklam amacıyla kesinlikle satılmaz veya üçüncü kişilere
                      aktarılmaz.
                    </p>
                  </div>

                  <div>
                    <h4 className="font-bold text-slate-900 mb-1">
                      4. İlgili Kişi Hakları (KVKK Madde 11)
                    </h4>
                    <p className="text-slate-600">
                      KVKK m. 11 çerçevesinde verileriniz hakkında bilgi alma, düzeltme, silme ve itiraz
                      haklarınızı kullanmak için <strong>info@hknotomotiv.com</strong> adresine
                      başvurabilirsiniz.
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div className="p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-200/80 text-xs text-slate-700 space-y-1">
                    <strong className="text-slate-900 font-bold block">
                      Gizlilik ve Çerez Taahhüdü
                    </strong>
                    <p>
                      Portalımızda reklam, pazarlama veya üçüncü taraf kullanıcı izleme (tracking)
                      çerezi KESİNLİKLE bulunmaz. Sadece portalın güvenli çalışması için zorunlu teknik
                      oturum çerezleri kullanılır.
                    </p>
                  </div>

                  <div>
                    <h4 className="font-bold text-slate-900 mb-1">1. Teknik Oturum Çerezleri</h4>
                    <p className="text-slate-600">
                      <code>hkn_role</code>, <code>hkn_user</code> ve <code>hkn_permissions</code>{" "}
                      çerezleri kullanıcının oturum açtığı süre boyunca yetkili olduğu modüllere
                      erişmesini sağlar. Tüm çerezler <code>SameSite=Lax</code> kuralı ile korunur.
                    </p>
                  </div>

                  <div>
                    <h4 className="font-bold text-slate-900 mb-1">2. Şifreleme ve Ağ Güvenliği</h4>
                    <p className="text-slate-600">
                      Tüm portal trafiği 256-bit SSL (TLS 1.3) ile şifrelenir. Microsoft Authenticator
                      2FA kodları RFC 6238 TOTP standardında doğrulanır.
                    </p>
                  </div>

                  <div>
                    <h4 className="font-bold text-slate-900 mb-1">3. İletişim</h4>
                    <p className="text-slate-600">
                      Gizlilik ve veri güvenliği ile ilgili sorularınız için:{" "}
                      <strong>info@hknotomotiv.com</strong>
                    </p>
                  </div>
                </>
              )}
            </div>

            {/* Alt Butonlar */}
            <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
              <Link
                href={legalModal === "kvkk" ? "/kvkk" : "/privacy"}
                target="_blank"
                className="text-xs font-bold text-[#FF5400] hover:underline inline-flex items-center gap-1.5"
              >
                <span>Ayrıntılı Metnin Tamamını Yeni Sekmede Oku</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold transition cursor-pointer"
              >
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sağ Üst HUD Sistem Bildirimi */}
      <div
        className={`fixed top-6 right-6 max-w-sm w-full bg-[#0E1116] text-white rounded-2xl p-4 shadow-2xl border border-white/10 transition-all duration-300 pointer-events-none z-50 flex items-start gap-3 ${
          hud.visible ? "translate-x-0 opacity-100" : "translate-x-96 opacity-0"
        }`}
      >
        <div className="mt-0.5 text-[#FF5400]">
          {hud.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
          ) : hud.type === "key" ? (
            <KeyRound className="w-5 h-5 text-[#FF5400]" />
          ) : (
            <Bell className="w-5 h-5 text-[#FF5400]" />
          )}
        </div>
        <div className="flex-1">
          <div className="text-xs font-mono font-bold uppercase tracking-wider text-[#FF5400]">
            {hud.title}
          </div>
          <div className="text-xs text-slate-300 mt-0.5 font-sans">{hud.body}</div>
        </div>
      </div>
    </div>
  );
}
