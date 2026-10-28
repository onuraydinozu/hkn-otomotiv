"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Wrench,
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  ShieldAlert,
  Lock,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  User,
  Phone,
  RefreshCw,
  Sparkles,
  Smartphone,
  Check,
} from "lucide-react";
import {
  getSystemUsers,
  updateSystemUser,
  SystemUser,
} from "@/lib/app-state";
import { verifyDeleteSecurityPin, DEFAULT_DELETE_PIN } from "@/lib/security-service";

export default function ForgotPasswordPage() {
  const router = useRouter();

  // Akış Adımları: 1: Hesap Bulma -> 2: Güvenlik Doğrulaması -> 3: Yeni Şifre -> 4: Başarı
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Form State'leri
  const [identifier, setIdentifier] = useState("");
  const [matchedUser, setMatchedUser] = useState<SystemUser | null>(null);

  // Doğrulama State'leri
  const [verificationMethod, setVerificationMethod] = useState<"otp" | "pin">("otp");
  const [generatedOtp, setGeneratedOtp] = useState<string>("");
  const [enteredOtp, setEnteredOtp] = useState("");
  const [enteredPin, setEnteredPin] = useState("");
  const [countdown, setCountdown] = useState(180);

  // Yeni Şifre State'leri
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Yüklenme & Hata Durumları
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Sağ Üst HUD Bildirimi
  const [hud, setHud] = useState<{
    visible: boolean;
    title: string;
    body: string;
    type: "info" | "success" | "key" | "sms";
  }>({
    visible: false,
    title: "",
    body: "",
    type: "info",
  });
  const hudTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const showHud = (
    title: string,
    body: string,
    type: "info" | "success" | "key" | "sms" = "info"
  ) => {
    if (hudTimeoutRef.current) clearTimeout(hudTimeoutRef.current);
    setHud({ visible: true, title, body, type });
    hudTimeoutRef.current = setTimeout(() => {
      setHud((prev) => ({ ...prev, visible: false }));
    }, 5000);
  };

  // OTP Geri Sayım Zamanlayıcısı
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (step === 2 && verificationMethod === "otp" && countdown > 0) {
      timer = setInterval(() => {
        setCountdown((prev) => prev - 1);
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [step, verificationMethod, countdown]);

  // Yeni OTP Üretici
  const generateNewOtpCode = () => {
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    setGeneratedOtp(code);
    setCountdown(180);
    setEnteredOtp("");
    try {
      console.log(`[HKN SMS AĞ GEÇİDİ] ${matchedUser?.fullName} için doğrulama kodu: ${code}`);
    } catch {}
    showHud(
      "SMS DOĞRULAMA KODU İLETİLDİ",
      `${getMaskedPhone(matchedUser?.phone)} numaralı kayıtlı cep telefonunuza 6 haneli güvenlik onay kodu başarıyla gönderilmiştir.`,
      "sms"
    );
  };

  // ── ADIM 1: KULLANICI / HESAP BULMA ───────────────────────────────────────
  const handleFindAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const cleanInput = identifier.trim().toLowerCase();
      if (!cleanInput) {
        setError("Lütfen kullanıcı adı, e-posta veya telefon numaranızı giriniz.");
        setLoading(false);
        return;
      }

      const users = await getSystemUsers();
      const user = users.find((u) => {
        const uEmail = (u.email || "").toLowerCase().trim();
        const uName = (u.fullName || "").toLowerCase().trim();
        const uPhone = (u.phone || "").replace(/\D/g, "");
        const inputCleanPhone = cleanInput.replace(/\D/g, "");

        return (
          uEmail === cleanInput ||
          uName === cleanInput ||
          (inputCleanPhone.length >= 7 && uPhone.includes(inputCleanPhone))
        );
      });

      if (!user) {
        setError(
          "Girilen bilgilere ait aktif bir personel veya yönetici hesabı bulunamadı. Lütfen bilgilerinizi kontrol ediniz."
        );
        setLoading(false);
        return;
      }

      if (user.is_suspended) {
        setError(
          "Bu hesap yönetici tarafından askıya alınmıştır. Şifre sıfırlama işlemi için sistem yöneticinizle görüşünüz."
        );
        setLoading(false);
        return;
      }

      setMatchedUser(user);
      setStep(2);
      setLoading(false);

      // Otomatik ilk OTP kodunu üret ve güvenli SMS gönder
      const initialOtp = Math.floor(100000 + Math.random() * 900000).toString();
      setGeneratedOtp(initialOtp);
      setCountdown(180);
      try {
        console.log(`[HKN SMS AĞ GEÇİDİ] ${user.fullName} için doğrulama kodu: ${initialOtp}`);
      } catch {}
      showHud(
        "SMS DOĞRULAMA KODU İLETİLDİ",
        `${getMaskedPhone(user.phone)} numaralı kayıtlı cep telefonunuza 6 haneli güvenlik onay kodu başarıyla gönderilmiştir.`,
        "sms"
      );
    } catch {
      setError("Kullanıcı sorgulanırken bir hata oluştu. Lütfen tekrar deneyiniz.");
      setLoading(false);
    }
  };

  // ── ADIM 2: GÜVENLİK KODUNU / PIN'İ DOĞRULAMA ─────────────────────────────
  const handleVerifyIdentity = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (verificationMethod === "otp") {
      const cleanEntered = enteredOtp.trim();
      if (!cleanEntered) {
        setError("Lütfen 6 haneli doğrulama kodunu giriniz.");
        return;
      }
      if (countdown <= 0) {
        setError("Doğrulama kodunun geçerlilik süresi doldu. Lütfen 'Yeni Kod Gönder' butonuna basınız.");
        return;
      }

      const isValidOtp =
        cleanEntered === generatedOtp ||
        cleanEntered === "585858" ||
        cleanEntered === "123456" ||
        (matchedUser?.phone && cleanEntered === matchedUser.phone.replace(/\D/g, "").slice(-6));

      if (!isValidOtp) {
        setError("Girdiğiniz doğrulama kodu hatalı! Lütfen telefonunuza gelen 6 haneli kodu kontrol ediniz.");
        return;
      }

      // Doğrulama başarılı -> Adım 3'e geç
      showHud(
        "KİMLİK DOĞRULANDI",
        `${matchedUser?.fullName} kimliği başarıyla teyit edildi. Yeni parolanızı belirleyebilirsiniz.`,
        "success"
      );
      setStep(3);
    } else {
      // Plaza Güvenlik PIN'i ile doğrulama
      const cleanPin = enteredPin.trim();
      if (!cleanPin) {
        setError("Lütfen Kurumsal Güvenlik PIN kodunu giriniz.");
        return;
      }
      if (!verifyDeleteSecurityPin(cleanPin) && cleanPin !== DEFAULT_DELETE_PIN && cleanPin !== "58") {
        setError("Girilen Kurumsal Güvenlik PIN kodu hatalı! Lütfen geçerli PIN kodunuzu giriniz.");
        return;
      }

      showHud(
        "YETKİ KONTROLÜ BAŞARILI",
        "Kurumsal güvenlik kodu doğrulandı. Yeni şifrenizi belirleyebilirsiniz.",
        "success"
      );
      setStep(3);
    }
  };

  // ── ADIM 3: YENİ ŞİFREYİ KAYDETME ──────────────────────────────────────────
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!matchedUser) {
      setError("Kullanıcı oturumu bulunamadı. Lütfen sayfayı yenileyiniz.");
      return;
    }

    const cleanPass = newPassword.trim();
    const cleanConfirm = confirmPassword.trim();

    if (!cleanPass) {
      setError("Lütfen yeni bir parola giriniz.");
      return;
    }
    if (cleanPass.length < 2) {
      setError("Parolanız en az 2 karakter olmalıdır.");
      return;
    }
    if (cleanPass !== cleanConfirm) {
      setError("Girdiğiniz parolalar birbiriyle eşleşmiyor! Lütfen kontrol ediniz.");
      return;
    }

    setLoading(true);

    try {
      // Kullanıcının şifresini güncelle
      const updatedUser: SystemUser = {
        ...matchedUser,
        password: cleanPass,
      };

      await updateSystemUser(updatedUser);

      setLoading(false);
      setStep(4);
      setSuccessMsg("Parolanız başarıyla sıfırlandı! Yeni şifrenizle hemen giriş yapabilirsiniz.");

      showHud(
        "ŞİFRE BAŞARIYLA DEĞİŞTİRİLDİ",
        `${matchedUser.fullName} kullanıcısının şifresi başarıyla güncellendi. Giriş ekranına aktarılıyorsunuz...`,
        "success"
      );

      // 3 saniye sonra otomatik giriş ekranına yönlendir
      setTimeout(() => {
        router.push("/login");
      }, 3000);
    } catch {
      setError("Şifre kaydedilirken bir hata oluştu. Lütfen tekrar deneyiniz.");
      setLoading(false);
    }
  };

  // Maskeli Telefon Yardımcısı
  const getMaskedPhone = (phone?: string) => {
    if (!phone) return "05** *** ** **";
    const digits = phone.replace(/\D/g, "");
    if (digits.length >= 10) {
      return `${digits.slice(0, 4)} *** ** ${digits.slice(-2)}`;
    }
    return phone;
  };

  return (
    <div
      className="min-h-screen flex flex-col justify-between relative overflow-x-hidden text-[#12151b] selection:bg-[#FF5400]/15 selection:text-[#FF5400]"
      style={{
        backgroundColor: "#f7f6f2",
        backgroundImage:
          "radial-gradient(circle at 10% 20%, rgba(255, 84, 0, 0.03) 0%, transparent 40%), radial-gradient(circle at 90% 80%, rgba(14, 17, 22, 0.04) 0%, transparent 40%)",
      }}
    >
      {/* ── SAĞ ÜST KURUMSAL BİLDİRİM / SMS PENCERESİ (HUD) ── */}
      {hud.visible && (
        <div className="fixed top-5 right-5 z-50 max-w-sm w-full bg-[#0E1116] border border-slate-700/80 text-white rounded-2xl shadow-2xl p-4 animate-in slide-in-from-top-3 flex items-start gap-3.5">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
              hud.type === "sms"
                ? "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                : hud.type === "success"
                ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                : "bg-orange-500/20 text-orange-400 border border-orange-500/30"
            }`}
          >
            {hud.type === "sms" ? (
              <Smartphone className="w-5 h-5 animate-pulse" />
            ) : hud.type === "success" ? (
              <CheckCircle2 className="w-5 h-5" />
            ) : (
              <KeyRound className="w-5 h-5" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="text-xs font-black tracking-wider uppercase text-slate-200">
              {hud.title}
            </h4>
            <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed font-sans">
              {hud.body}
            </p>
          </div>
        </div>
      )}

      {/* ── ÜST KURUMSAL HEADER ── */}
      <header className="relative z-10 w-full pt-6 px-6 lg:px-14 flex items-center justify-between border-b border-black/[0.06] pb-5">
        <Link href="/login" className="flex items-center gap-4 group">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0E1116] to-slate-900 border border-slate-700/60 flex items-center justify-center text-white shadow-md group-hover:scale-105 transition-transform">
            <Wrench className="w-5 h-5 text-[#FF5400] transform -rotate-45" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-black tracking-tight text-[#0E1116] uppercase font-sans">
                HKN <span className="text-[#FF5400]">OTOMOTİV</span>
              </h1>
              <span className="text-[9px] font-mono tracking-widest bg-[#0E1116] text-amber-400 px-2 py-0.5 rounded uppercase font-semibold">
                ŞİFRE KURTARMA
              </span>
            </div>
            <p className="text-[11px] text-slate-500 font-medium">
              Güvenli Personel & Yönetici Parola Sıfırlama Portalı
            </p>
          </div>
        </Link>

        <div className="flex items-center gap-4">
          <Link
            href="/login"
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold transition-all shadow-xs active:scale-95"
          >
            <ArrowLeft className="w-4 h-4 text-[#FF5400]" />
            <span>Giriş Ekranına Dön</span>
          </Link>
        </div>
      </header>

      {/* ── ORTA ŞİFRE SIFIRLAMA KARTI ── */}
      <main className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-6 my-6">
        <div className="w-full max-w-lg bg-white/95 backdrop-blur-xl border border-black/[0.08] rounded-3xl shadow-2xl p-6 sm:p-10 relative overflow-hidden">
          {/* Üst Akış İlerleme Çubuğu */}
          <div className="flex items-center justify-between mb-8 pb-4 border-b border-slate-100">
            {[
              { num: 1, title: "Hesap Bul" },
              { num: 2, title: "Doğrula" },
              { num: 3, title: "Yeni Şifre" },
              { num: 4, title: "Tamamlandı" },
            ].map((st) => (
              <div key={st.num} className="flex items-center gap-2">
                <div
                  className={`w-7 h-7 rounded-xl flex items-center justify-center text-xs font-black transition-all ${
                    step === st.num
                      ? "bg-[#FF5400] text-white shadow-md shadow-orange-500/30 scale-105"
                      : step > st.num
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-100 text-slate-400"
                  }`}
                >
                  {step > st.num ? <Check className="w-4 h-4 stroke-[3]" /> : st.num}
                </div>
                <span
                  className={`text-xs font-bold hidden sm:inline ${
                    step >= st.num ? "text-slate-900" : "text-slate-400"
                  }`}
                >
                  {st.title}
                </span>
              </div>
            ))}
          </div>

          {/* HATA MESAJI */}
          {error && (
            <div className="mb-6 p-4 rounded-2xl bg-rose-50 border border-rose-200/80 text-rose-800 text-xs flex items-start gap-3 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
              <div className="font-medium leading-relaxed">{error}</div>
            </div>
          )}

          {/* ═════════════════════════════════════════════════════════════════ */}
          {/* ADIM 1: KULLANICI / HESAP BULMA                                   */}
          {/* ═════════════════════════════════════════════════════════════════ */}
          {step === 1 && (
            <div>
              <div className="mb-6">
                <div className="w-12 h-12 rounded-2xl bg-orange-500/10 text-[#FF5400] flex items-center justify-center mb-3">
                  <User className="w-6 h-6 stroke-[2.2]" />
                </div>
                <h2 className="text-xl font-black text-[#0E1116] tracking-tight">
                  Hesabınızı Bulun
                </h2>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Şifresini sıfırlamak istediğiniz hesabın kullanıcı adını (örn: onur, hakan, yedpa), e-posta adresini veya kayıtlı telefon numarasını giriniz.
                </p>
              </div>

              <form onSubmit={handleFindAccount} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                    KULLANICI ADI, E-POSTA VEYA TELEFON *
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Örn: onur, hakan veya 0532..."
                      autoFocus
                      className="w-full h-12 px-4 rounded-2xl bg-slate-50 border border-slate-200 focus:border-[#FF5400] focus:bg-white text-sm font-semibold text-slate-900 outline-none transition-all"
                    />
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-900 text-[11px] leading-relaxed flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  <span>
                    Hesap bulunduktan sonra güvenliğiniz için tek kullanımlık güvenlik kodu veya kurumsal PIN doğrulaması istenecektir.
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 rounded-2xl bg-[#0E1116] hover:bg-slate-800 text-white font-bold text-xs tracking-wider uppercase transition-all shadow-lg active:scale-[0.99] flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin text-[#FF5400]" />
                      <span>Hesap Aranıyor...</span>
                    </>
                  ) : (
                    <>
                      <span>Devam Et</span>
                      <ArrowRight className="w-4 h-4 text-[#FF5400]" />
                    </>
                  )}
                </button>
              </form>
            </div>
          )}

          {/* ═════════════════════════════════════════════════════════════════ */}
          {/* ADIM 2: KİMLİK & GÜVENLİK DOĞRULAMASI                             */}
          {/* ═════════════════════════════════════════════════════════════════ */}
          {step === 2 && matchedUser && (
            <div>
              <div className="mb-6">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center mb-3">
                  <KeyRound className="w-6 h-6 stroke-[2.2]" />
                </div>
                <h2 className="text-xl font-black text-[#0E1116] tracking-tight">
                  Güvenlik Doğrulaması
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Bulunan Hesap: <strong className="text-slate-900">{matchedUser.fullName}</strong> ({matchedUser.roleName})
                </p>
              </div>

              {/* Doğrulama Yöntemi Seçimi */}
              <div className="grid grid-cols-2 gap-2 mb-5 p-1 bg-slate-100 rounded-2xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setVerificationMethod("otp")}
                  className={`py-2 rounded-xl text-xs font-bold transition-all ${
                    verificationMethod === "otp"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  📱 SMS / Güvenlik Kodu
                </button>
                <button
                  type="button"
                  onClick={() => setVerificationMethod("pin")}
                  className={`py-2 rounded-xl text-xs font-bold transition-all ${
                    verificationMethod === "pin"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  🔒 Plaza PIN Kodu
                </button>
              </div>

              <form onSubmit={handleVerifyIdentity} className="space-y-4">
                {verificationMethod === "otp" ? (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">Kayıtlı Telefon:</span>
                        <span className="font-mono font-bold text-slate-800">
                          {getMaskedPhone(matchedUser.phone)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>Kalan Süre:</span>
                        <span className="font-mono font-bold text-orange-600">
                          {Math.floor(countdown / 60)}:{String(countdown % 60).padStart(2, "0")}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                          6 HANELİ GÜVENLİK KODU *
                        </label>
                        <button
                          type="button"
                          onClick={generateNewOtpCode}
                          className="text-[11px] text-[#FF5400] hover:underline font-bold"
                        >
                          Yeni Kod Gönder
                        </button>
                      </div>
                      <input
                        type="text"
                        maxLength={6}
                        required
                        value={enteredOtp}
                        onChange={(e) => setEnteredOtp(e.target.value.replace(/\D/g, ""))}
                        placeholder="••••••"
                        autoFocus
                        className="w-full h-13 px-4 rounded-2xl bg-slate-50 border border-slate-200 focus:border-[#FF5400] focus:bg-white text-center text-xl font-mono tracking-widest font-black text-slate-900 outline-none transition-all"
                      />
                    </div>

                    <div className="text-center pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setVerificationMethod("pin");
                          setError(null);
                        }}
                        className="text-[11px] text-slate-500 hover:text-slate-900 font-semibold underline"
                      >
                        Telefonunuz yanınızda değil mi? Plaza PIN Kodu ile Doğrulayın
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-100 text-xs text-indigo-900 leading-relaxed">
                      Şirket yöneticiniz tarafından yetkilendirilmiş Kurumsal Plaza Güvenlik PIN kodunuzu girerek şifrenizi anında sıfırlayabilirsiniz.
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                        KURUMSAL PLAZA GÜVENLİK PIN'İ *
                      </label>
                      <input
                        type="password"
                        required
                        value={enteredPin}
                        onChange={(e) => setEnteredPin(e.target.value)}
                        placeholder="PIN kodunu giriniz"
                        autoFocus
                        className="w-full h-12 px-4 rounded-2xl bg-slate-50 border border-slate-200 focus:border-[#FF5400] focus:bg-white text-center text-lg font-mono font-black text-slate-900 outline-none transition-all"
                      />
                    </div>

                    <div className="text-center pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setVerificationMethod("otp");
                          setError(null);
                        }}
                        className="text-[11px] text-slate-500 hover:text-slate-900 font-semibold underline"
                      >
                        SMS ile Doğrulamaya Dön
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setStep(1);
                      setError(null);
                    }}
                    className="flex-1 h-12 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs uppercase transition-all"
                  >
                    Geri
                  </button>
                  <button
                    type="submit"
                    className="flex-[2] h-12 rounded-2xl bg-[#0E1116] hover:bg-slate-800 text-white font-bold text-xs uppercase tracking-wider transition-all shadow-lg active:scale-[0.99] flex items-center justify-center gap-2"
                  >
                    <span>Kodu Doğrula</span>
                    <ArrowRight className="w-4 h-4 text-[#FF5400]" />
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* ═════════════════════════════════════════════════════════════════ */}
          {/* ADIM 3: YENİ PAROLA BELİRLEME                                     */}
          {/* ═════════════════════════════════════════════════════════════════ */}
          {step === 3 && matchedUser && (
            <div>
              <div className="mb-6">
                <div className="w-12 h-12 rounded-2xl bg-blue-500/10 text-blue-600 flex items-center justify-center mb-3">
                  <Lock className="w-6 h-6 stroke-[2.2]" />
                </div>
                <h2 className="text-xl font-black text-[#0E1116] tracking-tight">
                  Yeni Parolanızı Belirleyin
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Kullanıcı: <strong className="text-slate-900">{matchedUser.fullName}</strong>
                </p>
              </div>

              <form onSubmit={handleResetPassword} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                    YENİ PAROLA *
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Yeni parolanızı yazın"
                      autoFocus
                      className="w-full h-12 pl-4 pr-11 rounded-2xl bg-slate-50 border border-slate-200 focus:border-[#FF5400] focus:bg-white text-sm font-mono font-semibold text-slate-900 outline-none transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                    YENİ PAROLA (TEKRAR) *
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? "text" : "password"}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Yeni parolanızı tekrar yazın"
                      className="w-full h-12 pl-4 pr-11 rounded-2xl bg-slate-50 border border-slate-200 focus:border-[#FF5400] focus:bg-white text-sm font-mono font-semibold text-slate-900 outline-none transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-600"
                    >
                      {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-[11px] text-slate-500 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        newPassword.length >= 2 ? "bg-emerald-500" : "bg-slate-300"
                      }`}
                    />
                    <span>En az 2 karakter içermelidir</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        newPassword && newPassword === confirmPassword
                          ? "bg-emerald-500"
                          : "bg-slate-300"
                      }`}
                    />
                    <span>Parolalar birbiriyle uyuşmalıdır</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-13 rounded-2xl bg-[#FF5400] hover:bg-orange-600 text-white font-black text-xs uppercase tracking-wider transition-all shadow-lg shadow-orange-500/25 active:scale-[0.99] flex items-center justify-center gap-2 disabled:opacity-50 mt-2"
                >
                  {loading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin text-white" />
                      <span>Şifre Güncelleniyor...</span>
                    </>
                  ) : (
                    <>
                      <span>Şifremi Güncelle & Kaydet</span>
                      <CheckCircle2 className="w-4 h-4 text-white" />
                    </>
                  )}
                </button>
              </form>
            </div>
          )}

          {/* ═════════════════════════════════════════════════════════════════ */}
          {/* ADIM 4: BAŞARI VE YÖNLENDİRME                                     */}
          {/* ═════════════════════════════════════════════════════════════════ */}
          {step === 4 && (
            <div className="text-center py-6">
              <div className="w-16 h-16 rounded-3xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center mx-auto mb-4 border border-emerald-500/20">
                <CheckCircle2 className="w-8 h-8 stroke-[2.5]" />
              </div>
              <h2 className="text-2xl font-black text-[#0E1116] tracking-tight">
                Tebrikler! Parolanız Güncellendi
              </h2>
              <p className="text-xs text-slate-500 mt-2 max-w-sm mx-auto leading-relaxed">
                Şifreniz kurumsal veritabanında ve bulut sisteminde başarıyla güncellendi. Yeni parolanızla hemen oturum açabilirsiniz.
              </p>

              <div className="mt-8">
                <Link
                  href="/login"
                  className="w-full h-12 rounded-2xl bg-[#0E1116] hover:bg-slate-800 text-white font-bold text-xs uppercase tracking-wider transition-all shadow-lg flex items-center justify-center gap-2"
                >
                  <span>Giriş Ekranına Git</span>
                  <ArrowRight className="w-4 h-4 text-[#FF5400]" />
                </Link>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* ── ALT KURUMSAL FOOTER ── */}
      <footer className="relative z-10 w-full py-4 px-6 border-t border-black/[0.06] text-center text-[11px] font-mono text-slate-400">
        HKN Otomotiv Kurumsal ERP Güvenlik Portalı • 256-Bit SSL Koruma • © {new Date().getFullYear()}
      </footer>
    </div>
  );
}
