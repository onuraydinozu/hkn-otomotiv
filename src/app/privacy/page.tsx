import React from "react";
import Link from "next/link";
import { ArrowLeft, Shield, Lock, Cookie, Eye, Server, CheckCircle2 } from "lucide-react";

export const metadata = {
  title: "Gizlilik ve Çerez Politikası | HKN Otomotiv",
  description: "HKN Otomotiv Yönetim Portalı Gizlilik, Bilgi Güvenliği ve Çerez Politikası",
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#f7f6f2] text-slate-800 selection:bg-[#FF5400]/20 selection:text-[#FF5400] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Üst Navigasyon & Logo */}
        <div className="flex items-center justify-between border-b border-slate-200/80 pb-6">
          <Link
            href="/login"
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-[#FF5400] transition group bg-white px-3.5 py-2 rounded-xl border border-slate-200 shadow-2xs"
          >
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
            <span>Giriş Ekranına Dön</span>
          </Link>

          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#0E1116] to-slate-800 flex items-center justify-center text-white shadow-sm">
              <Lock className="w-4 h-4 text-[#FF5400]" />
            </div>
            <span className="text-sm font-black text-[#0E1116] tracking-tight">
              HKN GÜVENLİK STANDARTLARI
            </span>
          </div>
        </div>

        {/* Başlık Kartı */}
        <div className="bg-white rounded-3xl p-8 sm:p-10 border border-slate-200/90 shadow-sm space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-mono font-bold text-emerald-800">
            <Shield className="w-3.5 h-3.5 text-emerald-600" />
            <span>BİLGİ GÜVENLİĞİ VE GİZLİLİK POLİTİKASI</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-[#0E1116] tracking-tight">
            Gizlilik, Bilgi Güvenliği ve Çerez (Cookie) Politikası
          </h1>

          <p className="text-xs sm:text-sm text-slate-500 font-mono">
            Son Güncelleme: 13 Kasım 2026 • SSL TLS 1.3 / End-to-End Güvenlik Protokolü
          </p>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 leading-relaxed">
            HKN Otomotiv olarak kurumsal yönetim ve depo portalımızda kullanıcılarımızın ve
            yöneticilerimizin verilerinin mahremiyetine, şifrelenmesine ve bütünlüğüne en üst düzeyde
            önem veriyoruz. Bu politika, portalımızdaki teknik veri işleme ve güvenlik pratiklerini
            açıklamaktadır.
          </div>
        </div>

        {/* Metin İçerik Kartı */}
        <div className="bg-white rounded-3xl p-8 sm:p-10 border border-slate-200/90 shadow-sm space-y-8 text-sm leading-relaxed text-slate-700">
          {/* Madde 1 */}
          <section className="space-y-3">
            <h2 className="text-base sm:text-lg font-bold text-[#0E1116] flex items-center gap-2">
              <Cookie className="w-5 h-5 text-[#FF5400]" />
              1. Çerez (Cookie) Kullanımı ve Türleri
            </h2>
            <p>
              HKN Otomotiv Portalı'nda <strong>reklam, pazarlama veya 3. taraf izleme (tracking) çerezleri KESİNLİKLE kullanılmaz.</strong>
            </p>
            <p>Sistemimizde yalnızca portalın güvenli çalışması için zorunlu olan teknik oturum çerezleri kullanılır:</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                <span className="font-mono text-xs font-bold text-slate-900 block">hkn_role</span>
                <p className="text-[11px] text-slate-500 mt-1">Kullanıcının sisteme erişim yetki grubunu (admin veya staff) güvenli oturumda saklar.</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                <span className="font-mono text-xs font-bold text-slate-900 block">hkn_user</span>
                <p className="text-[11px] text-slate-500 mt-1">Giriş yapan yetkilinin adını oturum başlığında göstermek için tutulur.</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                <span className="font-mono text-xs font-bold text-slate-900 block">hkn_permissions</span>
                <p className="text-[11px] text-slate-500 mt-1">Modül erişim izinlerini (Stok, Kasa, Cari vb.) yetkisiz erişimlere karşı doğrular.</p>
              </div>
            </div>
            <p className="text-xs text-slate-500 font-mono pt-1">
              Tüm oturum çerezleri <code>SameSite=Lax</code> güvenlik kuralı ve SSL/TLS şifreli bağlantı ile korunur.
            </p>
          </section>

          {/* Madde 2 */}
          <section className="space-y-3 border-t border-slate-100 pt-6">
            <h2 className="text-base sm:text-lg font-bold text-[#0E1116] flex items-center gap-2">
              <Eye className="w-5 h-5 text-[#FF5400]" />
              2. Kamera Güvenlik Fotoğrafları ve Biyometrik Koruma
            </h2>
            <p>
              Tam yetkili (Admin) hesaplara giriş yapıldığında, hesap ele geçirme saldırılarını ve
              yetkisiz müdahaleleri önlemek amacıyla güvenlik doğrulaması olarak anlık kamera
              fotoğrafı çekilmektedir.
            </p>
            <ul className="space-y-2 pl-2">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                <span>
                  Fotoğraflar hiçbir harici yapay zeka eğitiminde kullanılmaz veya ticari amaçla
                  işlenmez.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                <span>
                  Yalnızca sistem içi denetim günlüğünde (Audit Log) yönetici onaylı hesap geçmişi
                  olarak şifreli saklanır.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                <span>
                  Kamera izni bulunmayan cihazlar için fotoğrafsız giriş alternatifi sunulur ve bu
                  durum güvenlik kaydına özel durum olarak işlenir.
                </span>
              </li>
            </ul>
          </section>

          {/* Madde 3 */}
          <section className="space-y-3 border-t border-slate-100 pt-6">
            <h2 className="text-base sm:text-lg font-bold text-[#0E1116] flex items-center gap-2">
              <Server className="w-5 h-5 text-[#FF5400]" />
              3. Veri Güvenliği ve Şifreleme Standartları
            </h2>
            <p>
              Portalımızdaki tüm veri iletişimi en güncel TLS 1.3 protokolü üzerinden 256-bit SSL
              kriptolama ile gerçekleştirilir.
            </p>
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs text-slate-600">
              <div>
                <strong className="text-slate-900">İki Aşamalı Doğrulama (2FA):</strong> Microsoft
                Authenticator entegrasyonu ile TOTP (Time-based One-Time Password) standardında
                ekstra hesap kalkanı uygulanır.
              </div>
              <div>
                <strong className="text-slate-900">Cihaz Kilidi (Device Binding):</strong> Personel
                mesai QR kodları yetkisiz başka cihazlardan taranamaz; cihaz kimliği sisteme kilitlenir.
              </div>
              <div>
                <strong className="text-slate-900">Veri Yedekleme:</strong> Envanter ve cari bakiye
                verileri bulut üzerinde kesintisiz KV katmanında (Cloudflare R2) güvenle yedeklenir.
              </div>
            </div>
          </section>

          {/* Madde 4 */}
          <section className="space-y-3 border-t border-slate-100 pt-6">
            <h2 className="text-base sm:text-lg font-bold text-[#0E1116] flex items-center gap-2">
              <Lock className="w-5 h-5 text-[#FF5400]" />
              4. İletişim ve Güvenlik Bildirimi
            </h2>
            <p>
              Güvenlik açığı bildirimleri, gizlilik talepleri veya veri güvenliği ile ilgili tüm
              sorularınız için doğrudan sistem yöneticimiz ile iletişime geçebilirsiniz:
            </p>
            <div className="p-4 rounded-xl bg-orange-50/60 border border-orange-200/80 text-xs font-mono text-slate-800">
              E-Posta: <span className="font-bold text-[#FF5400]">info@hknotomotiv.com</span> | HKN
              Otomotiv Bilişim ve Veri Güvenliği Birimi
            </div>
          </section>
        </div>

        {/* Alt Butonlar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 py-4">
          <Link
            href="/kvkk"
            className="text-xs font-bold text-[#FF5400] hover:underline flex items-center gap-1.5"
          >
            <span>← KVKK Aydınlatma Metnini İnceleyin</span>
          </Link>

          <Link
            href="/login"
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold text-center transition"
          >
            Anladım, Giriş Ekranına Dön
          </Link>
        </div>
      </div>
    </div>
  );
}
