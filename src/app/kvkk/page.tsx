import React from "react";
import Link from "next/link";
import { ArrowLeft, Shield, Lock, FileText, CheckCircle2, Building, Mail, Phone } from "lucide-react";

export const metadata = {
  title: "KVKK Aydınlatma Metni | HKN Otomotiv",
  description: "HKN Otomotiv Personel ve Yetkili Kullanıcı KVKK Aydınlatma Metni",
};

export default function KvkkPage() {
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
              <Shield className="w-4 h-4 text-[#FF5400]" />
            </div>
            <span className="text-sm font-black text-[#0E1116] tracking-tight">
              HKN OTOMOTİV YASAL UYUM
            </span>
          </div>
        </div>

        {/* Başlık Kartı */}
        <div className="bg-white rounded-3xl p-8 sm:p-10 border border-slate-200/90 shadow-sm space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-50 border border-orange-200 text-xs font-mono font-bold text-[#FF5400]">
            <FileText className="w-3.5 h-3.5" />
            <span>6698 SAYILI KVKK UYUM POLİTİKASI</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-[#0E1116] tracking-tight">
            Kişisel Verilerin Korunması ve İşlenmesi Aydınlatma Metni
          </h1>

          <p className="text-xs sm:text-sm text-slate-500 font-mono">
            Son Güncelleme: 13 Kasım 2026 • Versiyon: 2.4 (Güvenlik Selfie ve Biyometrik Doğrulama Eki)
          </p>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 leading-relaxed">
            Bu Aydınlatma Metni, 6698 sayılı Kişisel Verilerin Korunması Kanunu ("KVKK") m. 10 ile
            Aydınlatma Yükümlülüğünün Yerine Getirilmesinde Uyulacak Usul ve Esaslar Hakkında Tebliğ
            uyarınca, <strong>HKN Otomotiv San. ve Tic. Ltd. Şti.</strong> ("HKN Otomotiv" veya
            "Şirket") bünyesindeki kurumsal portal, depo otomasyonu, hızlı satış ve personel yoklama
            sistemlerini kullanan personeller, şube yetkilileri ve sistem yöneticilerini
            bilgilendirmek amacıyla hazırlanmıştır.
          </div>
        </div>

        {/* Metin İçerik Kartı */}
        <div className="bg-white rounded-3xl p-8 sm:p-10 border border-slate-200/90 shadow-sm space-y-8 text-sm leading-relaxed text-slate-700">
          {/* Madde 1 */}
          <section className="space-y-3">
            <h2 className="text-base sm:text-lg font-bold text-[#0E1116] flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-[#0E1116] text-white text-xs flex items-center justify-center font-mono">
                1
              </span>
              Veri Sorumlusunun Kimliği
            </h2>
            <p>
              Kişisel verileriniz, 6698 sayılı Kanun kapsamında veri sorumlusu sıfatıyla{" "}
              <strong>HKN Otomotiv San. ve Tic. Ltd. Şti.</strong> tarafından aşağıda belirtilen
              kapsam ve şartlarda işlenmektedir.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 font-mono text-xs text-slate-600">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2.5">
                <Building className="w-4 h-4 text-[#FF5400] flex-shrink-0 mt-0.5" />
                <div>
                  <span className="block font-bold text-slate-900">Merkez Ofis:</span>
                  Yedpa Ticaret Merkezi, Ataşehir / İstanbul
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-[#FF5400] flex-shrink-0 mt-0.5" />
                <div>
                  <span className="block font-bold text-slate-900">İletişim & Başvuru:</span>
                  info@hknotomotiv.com / kvkk@hknotomotiv.com
                </div>
              </div>
            </div>
          </section>

          {/* Madde 2 */}
          <section className="space-y-3 border-t border-slate-100 pt-6">
            <h2 className="text-base sm:text-lg font-bold text-[#0E1116] flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-[#0E1116] text-white text-xs flex items-center justify-center font-mono">
                2
              </span>
              İşlenen Kişisel Veri Kategorileri
            </h2>
            <p>
              Portalımız üzerinden yürütülen operasyonlar gereği işlenen kişisel verileriniz şunlardır:
            </p>
            <ul className="space-y-2.5 pl-2">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                <span>
                  <strong>Kimlik & Hesap Bilgileri:</strong> Ad, soyad, kullanıcı adı, personel
                  kodu, sistem erişim rolü ve yetki izin matrisi.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                <span>
                  <strong>İletişim Bilgileri:</strong> Kurumsal ve şahsi e-posta adresi, telefon
                  numarası.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#FF5400] flex-shrink-0 mt-0.5" />
                <span>
                  <strong>Görsel & Güvenlik Doğrulama Kayıtları:</strong> Tam yetkili yönetici
                  (Admin) hesapları ile oturum açma esnasında ön kamera aracılığıyla çekilen anlık
                  yüz güvenlik fotoğrafı; personel mesai QR kod yoklama giriş-çıkış fotoğraf
                  kayıtları.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                <span>
                  <strong>İşlem Güvenliği ve Cihaz Verileri:</strong> Giriş-çıkış zaman damgaları,
                  cihaz işletim sistemi (iOS, Android, macOS, Windows), tarayıcı bilgisi, oturum
                  çerezleri (session cookies), parola hashleri ve denetim (audit) logları.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                <span>
                  <strong>Konum Doğrulama Verileri:</strong> Mobil personel yoklama sisteminde,
                  yalnızca QR kod okutulduğu anda mağaza/şube coğrafi sınırları (geofence) içerisinde
                  bulunulduğunun doğrulanması amacıyla alınan anlık GPS koordinatı.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                <span>
                  <strong>Finansal & Depo Hareket Verileri:</strong> Kasa tahsilat ve ödeme
                  kayıtları, cari hesap hareketleri, depo kör sayım fişleri ve bu işlemleri
                  gerçekleştiren personel kimlik bilgisi.
                </span>
              </li>
            </ul>
          </section>

          {/* Madde 3 */}
          <section className="space-y-3 border-t border-slate-100 pt-6">
            <h2 className="text-base sm:text-lg font-bold text-[#0E1116] flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-[#0E1116] text-white text-xs flex items-center justify-center font-mono">
                3
              </span>
              Kişisel Verilerin İşlenme Amaçları
            </h2>
            <p>Toplanan kişisel verileriniz aşağıdaki amaçlarla sınırlı olarak işlenmektedir:</p>
            <ol className="list-decimal list-inside space-y-1.5 pl-1 text-slate-600">
              <li>
                Sistem ve portal bilgi güvenliğinin en üst düzeyde sağlanması, şifre hırsızlığı ve
                yetkisiz yönetici oturumu açılmasının engellenmesi.
              </li>
              <li>
                Yedek parça stok yönetimi, kör sayım, barkodlu mal kabul, tezgâh satışı ve cari hesap
                süreçlerinin hatasız yürütülmesi.
              </li>
              <li>
                Personel mesai takip ve yoklama süreçlerinin mevzuata uygun şekilde yürütülmesi ve
                cihaz kilidiyle suiistimallerin engellenmesi.
              </li>
              <li>
                Finansal ve ticari işlemlerin geriye dönük denetlenebilirliğinin sağlanması.
              </li>
              <li>
                Olası hukuki uyuşmazlıklarda yetkili resmi kurum ve kuruluşlara gerekli delillerin
                sunulması.
              </li>
            </ol>
          </section>

          {/* Madde 4 */}
          <section className="space-y-3 border-t border-slate-100 pt-6">
            <h2 className="text-base sm:text-lg font-bold text-[#0E1116] flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-[#0E1116] text-white text-xs flex items-center justify-center font-mono">
                4
              </span>
              İşlemenin Hukuki Sebepleri ve Toplama Yöntemi
            </h2>
            <p>
              Kişisel verileriniz, portala web tarayıcısı ve mobil cihazlar üzerinden erişim
              sağlandığında elektronik ortamda otomatik veya kısmen otomatik yöntemlerle
              toplanmaktadır.
            </p>
            <p>
              Bu veriler, KVKK Madde 5/2 uyarınca şu hukuki sebeplere dayanılarak işlenir:
            </p>
            <ul className="list-disc list-inside space-y-1 pl-1 text-slate-600">
              <li>
                <strong>Madde 5/2-c:</strong> Bir sözleşmenin kurulması veya ifasıyla doğrudan doğruya
                ilgili olması.
              </li>
              <li>
                <strong>Madde 5/2-ç:</strong> Veri sorumlusunun hukuki yükümlülüğünü yerine
                getirebilmesi için zorunlu olması.
              </li>
              <li>
                <strong>Madde 5/2-f:</strong> İlgili kişinin temel hak ve özgürlüklerine zarar vermemek
                kaydıyla, veri sorumlusunun meşru menfaatleri için veri işlenmesinin zorunlu olması
                (Bilgi ve şirket varlıklarının güvenliğinin temini).
              </li>
            </ul>
          </section>

          {/* Madde 5 */}
          <section className="space-y-3 border-t border-slate-100 pt-6">
            <h2 className="text-base sm:text-lg font-bold text-[#0E1116] flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-[#0E1116] text-white text-xs flex items-center justify-center font-mono">
                5
              </span>
              Kişisel Verilerin Aktarılması
            </h2>
            <p>
              İşlenen kişisel verileriniz; ticari veya reklam amacıyla üçüncü taraflarla kesinlikle
              paylaşılmaz, kiralanmaz ve satılmaz.
            </p>
            <p>
              Veriler yalnızca; yasal yükümlülükler gereği yetkili kamu kurum ve kuruluşlarına (adli
              makamlar, emniyet güçleri, denetleme kurumları) ve portal altyapısının kesintisiz
              çalışmasını sağlayan kurumsal bulut altyapı sağlayıcılarımıza (şifreli ve güvenli
              ortamlarda) aktarılabilmektedir.
            </p>
          </section>

          {/* Madde 6 */}
          <section className="space-y-3 border-t border-slate-100 pt-6">
            <h2 className="text-base sm:text-lg font-bold text-[#0E1116] flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-[#0E1116] text-white text-xs flex items-center justify-center font-mono">
                6
              </span>
              İlgili Kişinin Hakları (KVKK Madde 11)
            </h2>
            <p>KVKK'nın 11. maddesi uyarınca veri sahibi olarak aşağıdaki haklara sahipsiniz:</p>
            <ul className="list-disc list-inside space-y-1.5 pl-1 text-slate-600">
              <li>Kişisel verilerinizin işlenip işlenmediğini öğrenme,</li>
              <li>Kişisel verileriniz işlenmişse buna ilişkin bilgi talep etme,</li>
              <li>İşlenme amacını ve amacına uygun kullanılıp kullanılmadığını öğrenme,</li>
              <li>
                Yurt içinde veya yurt dışında kişisel verilerin aktarıldığı üçüncü kişileri bilme,
              </li>
              <li>Kişisel verilerin eksik veya yanlış işlenmiş olması hâlinde düzeltilmesini isteme,</li>
              <li>KVKK m. 7 çerçevesinde silinmesini veya yok edilmesini isteme,</li>
              <li>
                Kanuna aykırı olarak işlenmesi sebebiyle zarara uğramanız hâlinde zararın
                giderilmesini talep etme.
              </li>
            </ul>
            <p className="pt-2">
              Haklarınızı kullanmak için kimliğinizi tespit edici belgeler ile birlikte{" "}
              <strong>info@hknotomotiv.com</strong> e-posta adresine yazılı olarak başvurabilirsiniz.
            </p>
          </section>
        </div>

        {/* Alt Butonlar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 py-4">
          <Link
            href="/privacy"
            className="text-xs font-bold text-[#FF5400] hover:underline flex items-center gap-1.5"
          >
            <span>Gizlilik ve Çerez Politikasını İnceleyin</span>
            <span>→</span>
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
