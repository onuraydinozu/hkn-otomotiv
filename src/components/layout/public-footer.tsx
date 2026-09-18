import Link from "next/link";
import { Wrench, MapPin, Mail, Phone, Clock } from "lucide-react";

export function PublicFooter() {
  return (
    <footer className="border-t border-border bg-card/60 text-muted-foreground mt-20">
      <div className="container mx-auto px-4 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Şirket Bilgisi */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-black">
                <Wrench className="h-4 w-4 stroke-[2.5]" />
              </div>
              <span className="font-extrabold text-foreground tracking-wider">
                HKN <span className="text-primary">OTOMOTİV</span>
              </span>
            </div>
            <p className="text-xs leading-relaxed">
              Otomotiv yedek parça pazarında orijinal (OEM) ve yüksek kaliteli muadil
              parça tedariği. Servis ve toptancılara hızlı lojistik ve doğru parça garantisi.
            </p>
          </div>

          {/* Hızlı Linkler */}
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-foreground tracking-wide">Hızlı Erişim</h4>
            <ul className="text-xs space-y-2">
              <li><Link href="/#search" className="hover:text-primary">OEM No ile Parça Sorgula</Link></li>
              <li><Link href="/#categories" className="hover:text-primary">Fren Sistemleri</Link></li>
              <li><Link href="/#categories" className="hover:text-primary">Motor & Triger Grupları</Link></li>
              <li><Link href="/#categories" className="hover:text-primary">Süspansiyon & Direksiyon</Link></li>
            </ul>
          </div>

          {/* Çalışma Saatleri */}
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-foreground tracking-wide">Çalışma Saatleri</h4>
            <div className="text-xs space-y-1.5 font-mono">
              <div className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-primary" />
                <span>Pzt - Cuma: 08:30 - 18:30</span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-primary" />
                <span>Cumartesi: 09:00 - 14:00</span>
              </div>
              <div className="text-muted-foreground/70">Pazar: Kapalı</div>
            </div>
          </div>

          {/* İletişim & Lokasyon */}
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-foreground tracking-wide">Merkez & Depo</h4>
            <div className="text-xs space-y-2">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" />
                <span>İkitelli Organize Sanayi Bölgesi, Otomotivciler Sanayi Sitesi No: 42, Başakşehir / İstanbul</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-primary flex-shrink-0" />
                <span className="font-mono">0212 000 00 00</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-primary flex-shrink-0" />
                <span>siparis@hknotomotiv.com</span>
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-border/50 mt-10 pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-muted-foreground">
          <p>© {new Date().getFullYear()} HKN Otomotiv San. ve Tic. Ltd. Şti. Tüm hakları saklıdır.</p>
          <div className="flex items-center gap-3 mt-4 sm:mt-0 text-[11px]">
            <span>Powered by <strong className="font-bold text-foreground">Onur Aydın</strong></span>
            <span>•</span>
            <span className="font-mono text-muted-foreground/80">v2.4.0-prod</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
