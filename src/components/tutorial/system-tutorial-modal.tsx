"use client";

import React, { useState, useEffect } from "react";
import {
  Sparkles,
  ChevronLeft,
  ChevronRight,
  X,
  Store,
  Fingerprint,
  Clock,
  Wallet,
  CalendarDays,
  QrCode,
  Flame,
  Package,
  EyeOff,
  FileSpreadsheet,
  Building2,
  Users,
  Settings,
  CheckCircle2,
  Lightbulb,
  ArrowRight,
  ExternalLink,
} from "lucide-react";
import Link from "next/link";

export interface TutorialStep {
  id: string;
  title: string;
  category: string;
  badge: string;
  badgeColor: string;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  summary: string;
  whatIsIt: string;
  howToUse: string[];
  tips: string[];
  linkHref?: string;
  linkText?: string;
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: "overview",
    title: "HKN Portal Sistemine Hoş Geldiniz",
    category: "Genel Bakış",
    badge: "Başlangıç",
    badgeColor: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20",
    icon: Sparkles,
    iconBg: "bg-gradient-to-tr from-indigo-500 to-purple-600 shadow-indigo-500/25",
    summary: "HKN Portal; Hakan Oto Yedek Parça stok, tezgâh satışı, şube transferleri ve personel yönetimini anlık olarak birbirine bağlayan akıllı işletim sistemidir.",
    whatIsIt: "Bu interaktif rehber ile sistemdeki tüm modülleri sırayla keşfedebilir, hangi işlemin nereden ve nasıl yapıldığını adım adım öğrenebilirsiniz.",
    howToUse: [
      "Sol yan bar üzerindeki modüllere tıklayarak istediğiniz bölüme anında geçiş yapabilirsiniz.",
      "İleri ve Geri butonlarını kullanarak modülleri sırasıyla tanıyabilirsiniz.",
      "İstediğiniz an sağ üstteki Kapat (Çıkış) tuşuna basarak rehberden çıkabilirsiniz.",
      "Doğrudan ilgili modüle gitmek isterseniz 'Sayfayı Aç' butonuna basabilirsiniz.",
    ],
    tips: [
      "Barkod okuyucunuz her zaman aktiftir; sayfa fark etmeksizin barkod okutulduğunda sesli geri bildirim alırsınız.",
      "Sistem çok şubeli çalışır; Merkez (HKN), Yedpa Şubesi ve Salı-Cuma şubelerinin stokları bağımsız takip edilir.",
    ],
  },
  {
    id: "counter",
    title: "Hızlı Satış & Stok Sorgu",
    category: "Satış & Kasa",
    badge: "Hızlı Satış",
    badgeColor: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
    icon: Store,
    iconBg: "bg-gradient-to-tr from-emerald-500 to-teal-600 shadow-emerald-500/25",
    summary: "Hızlı tezgâh satışı, müşteri sepeti oluşturma, parça sorgulama ve fiş yazdırma modülüdür.",
    whatIsIt: "Müşterinin dükkanda talep ettiği yedek parçaları barkodla veya ürün adıyla anında sepete ekleyip nakit, kart veya veresiye (cari) satış gerçekleştirdiğiniz alandır.",
    howToUse: [
      "Ürün arama kutusuna parça kodu, adı veya barkodu girin ya da fiziksel barkod okutun.",
      "Müşteriye satılacak adet miktarını ve birim fiyatını belirleyerek sepete ekleyin.",
      "Ödeme türünü (Nakit, Kredi Kartı veya Açık Hesap/Cari) seçerek satışı tamamlayın.",
      "Satış tamamlandığında termal fiş veya A4 çıktı alabilirsiniz.",
    ],
    tips: [
      "Ürün ararken çoklu kelime yazabilirsiniz (Örn: 'fren balatası clio'). Sistem anında filtreler.",
      "Stokta tükenmiş parçalar için sistem sizi kırmızı uyarıyla anında ikaz eder.",
    ],
    linkHref: "/staff/counter",
    linkText: "Hızlı Satış Sayfasına Git",
  },
  {
    id: "attendance-staff",
    title: "Personel QR & Selfie Yoklama",
    category: "Personel Takibi",
    badge: "Mesai Giriş / Çıkış",
    badgeColor: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
    icon: Fingerprint,
    iconBg: "bg-gradient-to-tr from-amber-500 to-orange-600 shadow-amber-500/25",
    summary: "Personelin işe giriş ve çıkış saatlerini konum ve selfie doğrulamasıyla kaydetme modülüdür.",
    whatIsIt: "Personelin sadece iş yerinde olduğunu doğrulamak amacıyla cihaz kilidi, QR kod ve canlı kamera selfie çekimi ile mesai başlangıç ve bitişini güvence altına alan sistemdir.",
    howToUse: [
      "İş yerine ulaştığınızda kendi telefonunuzdan veya terminalden bu sayfayı açın.",
      "İş yeri girişinde yer alan dinamik QR kodu kameranızla okutun.",
      "Kameraya gülümseyerek anlık selfie fotoğrafınızı çekin ve gönderin.",
      "Giriş veya çıkış saatiniz saniyesi saniyesine kaydedilir ve yöneticiye anlık iletilir.",
    ],
    tips: [
      "Cihaz eşleştirme güvenliği sayesinde bir personel başka bir personelin yerine telefonundan okutma yapamaz.",
      "Konum doğrulaması iş yeri dışından yapılan girişleri engeller.",
    ],
    linkHref: "/staff/attendance",
    linkText: "Personel Yoklama Sayfasına Git",
  },
  {
    id: "attendance-admin",
    title: "Canlı Yoklama & Personel Takibi",
    category: "Yönetici Denetimi",
    badge: "Yönetici",
    badgeColor: "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20",
    icon: Clock,
    iconBg: "bg-gradient-to-tr from-purple-500 to-pink-600 shadow-purple-500/25",
    summary: "İşletmedeki personelin o günkü mesaiye giriş, çıkış ve gecikme durumlarının canlı tablosudur.",
    whatIsIt: "Yöneticinin anlık olarak hangi personelin dükkanda olduğunu, kaçta geldiğini, çekilen doğrulama selfielerini ve mazeretleri tek ekrandan izlediği kontrol merkezidir.",
    howToUse: [
      "Günlük gelen personel listesini ve geliş saatlerini yeşil/sarı rozetlerle takip edin.",
      "Personelin giriş anında çektiği selfie fotoğrafını incelemek için fotoğrafa tıklayın.",
      "Gerektiğinde personelin cihaz kilidini sıfırlayın veya o günkü kaydını yenileyin.",
      "Haftalık veya aylık mesai raporlarını Excel formatında indirin.",
    ],
    tips: [
      "Sayfa her 10 saniyede bir otomatik yenilenir veya personel okuttuğu an WebSocket/Broadcast ile tetiklenir.",
    ],
    linkHref: "/admin/attendance",
    linkText: "Canlı Yoklama Sayfasına Git",
  },
  {
    id: "cash-desk",
    title: "Kasa & Cari İşlemleri",
    category: "Finans & Muhasebe",
    badge: "Kasa Takibi",
    badgeColor: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
    icon: Wallet,
    iconBg: "bg-gradient-to-tr from-emerald-600 to-green-700 shadow-emerald-500/25",
    summary: "Günlük nakit ve POS kasa hareketlerini, cari hesap tahsilat ve ödemelerini yönettiğiniz ekrandır.",
    whatIsIt: "Dükkandaki nakit kasasının anlık bakiyesini, yapılan masrafları, müşteri tahsilatlarını ve tedarikçi ödemelerini kayda geçiren muhasebe modülüdür.",
    howToUse: [
      "Kasaya Para Girişi: Müşteriden nakit tahsilat veya elden avans alındığında 'Tahsilat Ekle' butonuna basın.",
      "Kasadan Para Çıkışı: Fatura ödemesi, yemek gideri veya parça alımı için 'Ödeme Ekle' ile açıklama ve tutar girin.",
      "Gün sonu geldiğinde 'Gün Sonu Kasa Raporu' ile fiili nakit ile sistem nakdini karşılaştırın.",
    ],
    tips: [
      "Tüm kasa hareketleri personelin kullanıcı adı ve işlem tarihiyle loglanır.",
      "Açık hesap çalışan müşterilerin borç bakiyesini doğrudan buradan güncelleyebilirsiniz.",
    ],
    linkHref: "/staff/cash-desk",
    linkText: "Kasa Sayfasına Git",
  },
  {
    id: "yedpa-sube",
    title: "Yedpa Şubesi & Salı-Cuma Şubeleri",
    category: "Çoklu Şube & Transfer",
    badge: "Şube Yönetimi",
    badgeColor: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20",
    icon: CalendarDays,
    iconBg: "bg-gradient-to-tr from-sky-500 to-blue-600 shadow-sky-500/25",
    summary: "Merkez harici şubelerin (Yedpa ve Salı-Cuma pazar günleri) bağımsız stok ve transfer yönetimidir.",
    whatIsIt: "HKN Merkez depodan Yedpa Şubesine veya Salı-Cuma günleri açılan ek satış noktasına giden parçaların ayrı stok havuzunda tutulmasını sağlayan sistemdir.",
    howToUse: [
      "Haftanın gününü sistem otomatik algılar (Salı ve Cuma günleri sistem hazır statüsüne geçer).",
      "Şube Stoğu Arama: Arama kutusuna parça yazarak yalnızca o şubede bulunan stok miktarını görün.",
      "Transfer Ekleme: Merkezden şubeye parça gönderildiğinde 'Stok Ekle / Transfer' butonunu kullanın.",
      "Şube Satışı / Eksiltme: Şubeden yapılan satış veya çıkışları 'Stok Düşür' ile işleyin.",
      "PDF ve Excel butonlarıyla şubenin güncel envanter listesini tek tıkla indirin.",
    ],
    tips: [
      "Merkez stok ile şube stokları kesinlikle birbirine karışmaz, her şube kendi bağımsız adedine sahiptir.",
      "Filtre menüsünden 'Yalnızca Stokta Olanlar' veya 'Tükenenler' filtresi uygulayabilirsiniz.",
    ],
    linkHref: "/staff/yedpa-days",
    linkText: "Salı-Cuma Şube Sayfasına Git",
  },
  {
    id: "barcode-scanner",
    title: "Barkodlu Stok Girişi",
    category: "Depo & Sevkiyat",
    badge: "Hızlı Giriş",
    badgeColor: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
    icon: QrCode,
    iconBg: "bg-gradient-to-tr from-rose-500 to-pink-600 shadow-rose-500/25",
    summary: "Tedarikçilerden yeni gelen yedek parçaları barkod okutarak depoya hızlıca kabul etme modülüdür.",
    whatIsIt: "Koli veya kutulardan çıkan ürünlerin barkodlarını seri şekilde okutup adet ve raf lokasyonu belirterek stoğa ekleme sürecidir.",
    howToUse: [
      "Barkod okuyucunuzu bağlayın veya cihaz kamerasını açın.",
      "Gelen ürünün kutu üzerindeki barkodunu okutun.",
      "Ürün sistemde kayıtlıysa bilgileri otomatik gelir, kaç adet geldiğini yazıp 'Stok Girişi Yap' butonuna basın.",
      "Yeni bir ürünse parça adı, marka, alış ve satış fiyatını tanımlayarak sisteme ilk kaydını oluşturun.",
    ],
    tips: [
      "Toplu giriş modunda her barkod okutma stoğu otomatik +1 arttırır, klavyeye dokunmadan 100 parçayı saniyeler içinde girebilirsiniz.",
    ],
    linkHref: "/staff/scanner",
    linkText: "Barkodlu Giriş Sayfasına Git",
  },
  {
    id: "inventory",
    title: "Stok Listesi & Envanter Yönetimi",
    category: "Stok & Depo",
    badge: "Ana Envanter",
    badgeColor: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20",
    icon: Package,
    iconBg: "bg-gradient-to-tr from-blue-600 to-cyan-600 shadow-blue-500/25",
    summary: "Dükkandaki on binlerce yedek parçanın raf, adet, marka ve fiyat bazlı genel listesidir.",
    whatIsIt: "İşletmenin tüm yedek parça kataloğunun bulunduğu, arama yapıldığında tekilleştirilmiş ve hatasız sonuç veren ana veri tabanıdır.",
    howToUse: [
      "Arama Çubuğu: Oem kodu, marka veya parça adı yazarak saniyeler içinde arama yapın.",
      "Stok Düzenleme: Kalem ikonuna tıklayarak raf yeri (Örn: A-12), alış fiyatı veya kritik stok limitini güncelleyin.",
      "Excel İndir / Yükle: Toplu fiyat güncellemesi veya liste dökümü için Excel dışa aktarımı kullanın.",
    ],
    tips: [
      "Arama motoru akıllı eşleştirme yapar; küçük/büyük harf ve Türkçe karakter duyarlıdır.",
    ],
    linkHref: "/admin/inventory",
    linkText: "Stok Listesine Git",
  },
  {
    id: "audit",
    title: "Depo Sayımı & Sayım Farkları",
    category: "Denetim & Sayım",
    badge: "Kayıp / Kaçak",
    badgeColor: "bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20",
    icon: EyeOff,
    iconBg: "bg-gradient-to-tr from-orange-500 to-amber-600 shadow-orange-500/25",
    summary: "Raftaki gerçek adetler ile bilgisayardaki adetleri karşılaştırıp sayım fazlası ve eksiğini tespit etme modülüdür.",
    whatIsIt: "Personelin kör sayım (bilgisayardaki adedi görmeden) yaparak rafları saydığı ve yöneticinin sayım farklarını raporladığı sistemdir.",
    howToUse: [
      "Personel 'Depo Stok Sayımı' sayfasına girer, raf raf ürünleri barkodla okutur ve elindeki fiili adedi girer.",
      "Yönetici 'Sayım Farkları' sayfasına girerek sistem stoğu ile personelin saydığı adet arasındaki eksik veya fazla parçaları listeler.",
      "Farklar onaylandığında sistem stoğu otomatik olarak fiili sayım sonucuna eşitlenir.",
    ],
    tips: [
      "Kör sayım özelliği sayesinde personel önceki rakama aldanmadan dürüst ve hatasız sayım yapar.",
    ],
    linkHref: "/staff/audit",
    linkText: "Depo Sayım Sayfasına Git",
  },
  {
    id: "settings-profile",
    title: "Profil & Ayarlar ve Onay Mekanizması",
    category: "Hesap & Güvenlik",
    badge: "Onaylı Profil",
    badgeColor: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20",
    icon: Settings,
    iconBg: "bg-gradient-to-tr from-slate-800 to-indigo-900 shadow-slate-900/25",
    summary: "İsim, soyisim, e-posta ve telefon bilgilerini güncelleme ve yönetici onay mekanizmasıdır.",
    whatIsIt: "Hem personelin hem de yöneticinin iletişim bilgilerini güvenli ve denetimli şekilde yönetebileceği ayarlar alanıdır.",
    howToUse: [
      "Yönetici Akışı: Yönetici kendi adını, e-postasını veya telefonunu değiştirdiğinde değişiklikler anında kaydedilir.",
      "Personel Akışı: Personel değişiklik yaptığında 'Yönetici Onayına Gönder' butonuna tıklar.",
      "Yönetici Onayı: Yöneticiye bekleyen talep rozeti gider; yönetici önce/sonra karşılaştırmasını görüp 'Onayla & Uygula' butonuna basarak işlemi onaylar.",
      "Kullanıcı Öğretici: Web sitesini sıfırdan öğrenmek için 'Kullanıcı Öğreticiyi Başlat' butonuna dilediğiniz an tıklayabilirsiniz.",
    ],
    tips: [
      "Personelin talep durumu onaylanana kadar beklemede kalır ve personel istediği zaman talebini geri çekebilir.",
    ],
    linkHref: "/settings",
    linkText: "Ayarlar Sayfasında Kal",
  },
];

interface SystemTutorialModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialStepIndex?: number;
}

export function SystemTutorialModal({
  isOpen,
  onClose,
  initialStepIndex = 0,
}: SystemTutorialModalProps) {
  const [currentStep, setCurrentStep] = useState(initialStepIndex);

  useEffect(() => {
    if (isOpen) {
      setCurrentStep(initialStepIndex);
    }
  }, [isOpen, initialStepIndex]);

  // Handle escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") handleNext();
      if (e.key === "ArrowLeft") handlePrev();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, currentStep]);

  if (!isOpen) return null;

  const step = TUTORIAL_STEPS[currentStep];
  const Icon = step.icon;
  const isFirst = currentStep === 0;
  const isLast = currentStep === TUTORIAL_STEPS.length - 1;

  const handleNext = () => {
    if (!isLast) {
      setCurrentStep((prev) => prev + 1);
    } else {
      onClose();
    }
  };

  const handlePrev = () => {
    if (!isFirst) {
      setCurrentStep((prev) => prev - 1);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/60 backdrop-blur-md animate-in fade-in-50 duration-200">
      <div className="relative w-full max-w-3xl bg-white dark:bg-slate-900 rounded-[32px] shadow-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header Bar */}
        <div className="flex items-center justify-between px-6 sm:px-8 py-5 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-orange-500 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-orange-500/20">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  Kullanıcı Öğretici Rehberi
                </span>
                <span className="text-xs text-slate-400">•</span>
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  Adım {currentStep + 1} / {TUTORIAL_STEPS.length}
                </span>
              </div>
              <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">
                {step.category}
              </h2>
            </div>
          </div>

          {/* Close Button */}
          <button
            onClick={onClose}
            className="p-2.5 rounded-2xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="Rehberden Çıkış (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Progress Dots */}
        <div className="px-6 sm:px-8 pt-4 pb-2 bg-white dark:bg-slate-900 flex items-center justify-between gap-1.5 overflow-x-auto custom-scrollbar">
          {TUTORIAL_STEPS.map((s, idx) => (
            <button
              key={s.id}
              onClick={() => setCurrentStep(idx)}
              className={`h-2 rounded-full transition-all duration-300 ${
                idx === currentStep
                  ? "w-8 bg-indigo-600"
                  : idx < currentStep
                  ? "w-4 bg-emerald-500"
                  : "w-3 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300"
              }`}
              title={`${idx + 1}. ${s.title}`}
            />
          ))}
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-6 space-y-6 custom-scrollbar">
          {/* Main Title & Icon Banner */}
          <div className="flex items-start gap-4 p-5 rounded-[24px] bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/60">
            <div
              className={`w-14 h-14 rounded-2xl ${step.iconBg} text-white flex items-center justify-center shrink-0 shadow-lg`}
            >
              <Icon className="w-7 h-7" />
            </div>
            <div className="space-y-1.5 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-xl font-bold text-slate-900 dark:text-slate-50">
                  {step.title}
                </h3>
                <span
                  className={`px-3 py-0.5 rounded-full text-[11px] font-bold border ${step.badgeColor}`}
                >
                  {step.badge}
                </span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
                {step.summary}
              </p>
            </div>
          </div>

          {/* Section: Bu Modül Ne İşe Yarar? */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-400">
              <Lightbulb className="w-4 h-4 text-amber-500" />
              <span>Bu Modül Ne İşe Yarar?</span>
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed bg-amber-500/5 border border-amber-500/10 p-4 rounded-2xl">
              {step.whatIsIt}
            </p>
          </div>

          {/* Section: Sırayla Nerede, Ne, Nasıl Yapılır? */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-400">
              <ArrowRight className="w-4 h-4 text-indigo-500" />
              <span>Sırayla Nerede, Ne, Nasıl Yapılır?</span>
            </div>
            <div className="grid grid-cols-1 gap-2.5">
              {step.howToUse.map((instruction, i) => (
                <div
                  key={i}
                  className="flex items-start gap-3 p-3.5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 shadow-sm"
                >
                  <div className="w-6 h-6 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                    {i + 1}
                  </div>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {instruction}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Section: Önemli İpuçları & Püf Noktaları */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-400">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              <span>Önemli İpuçları & Püf Noktaları</span>
            </div>
            <ul className="space-y-2">
              {step.tips.map((tip, idx) => (
                <li
                  key={idx}
                  className="text-xs sm:text-sm text-emerald-800 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 p-3 rounded-2xl flex items-center gap-2.5"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Quick Direct Link to Module */}
          {step.linkHref && (
            <div className="pt-2 flex justify-end">
              <Link
                href={step.linkHref}
                onClick={onClose}
                className="inline-flex items-center gap-2 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 hover:underline"
              >
                <span>{step.linkText || "Bu Sayfaya Doğrudan Git"}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}
        </div>

        {/* Footer Navigation Controls (Geri, İleri, Çıkış) */}
        <div className="px-6 sm:px-8 py-4 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/70 flex items-center justify-between gap-3">
          {/* Çıkış Tuşu */}
          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-2xl text-xs font-bold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-all flex items-center gap-1.5"
          >
            <X className="w-4 h-4" />
            <span>Öğreticiden Çıkış Yap</span>
          </button>

          {/* Geri ve İleri Tuşları */}
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrev}
              disabled={isFirst}
              className="px-4 py-2.5 rounded-2xl text-xs font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center gap-1.5 shadow-sm"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Geri</span>
            </button>

            <button
              onClick={handleNext}
              className="px-5 py-2.5 rounded-2xl text-xs font-bold bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 text-white shadow-md hover:shadow-lg transition-all flex items-center gap-1.5"
            >
              <span>{isLast ? "Tamamla ve Kapat" : "Sonraki Adım"}</span>
              {!isLast && <ChevronRight className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
