import Link from "next/link";
import { Wrench, PhoneCall, ShieldCheck, LogIn, Search } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PublicNavbar() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-industrial-steel/30 bg-background/90 backdrop-blur-md">
      <div className="container mx-auto flex h-16 items-center justify-between px-4">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2.5 font-bold tracking-tight">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-black shadow-md shadow-primary/30">
            <Wrench className="h-5 w-5 stroke-[2.5]" />
          </div>
          <div className="flex flex-col">
            <span className="text-lg font-extrabold tracking-wider text-foreground">
              HKN <span className="text-primary">OTOMOTİV</span>
            </span>
            <span className="text-[10px] tracking-widest text-muted-foreground uppercase font-mono">
              Yedek Parça & İthalat
            </span>
          </div>
        </Link>

        {/* Menü */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-muted-foreground">
          <Link href="/#search" className="hover:text-primary transition-colors flex items-center gap-1.5">
            <Search className="w-4 h-4" /> Parça Ara
          </Link>
          <Link href="/#categories" className="hover:text-primary transition-colors">
            Kategoriler
          </Link>
          <Link href="/#services" className="hover:text-primary transition-colors">
            Toptan Tedarik
          </Link>
          <Link href="/#contact" className="hover:text-primary transition-colors">
            İletişim
          </Link>
        </nav>

        {/* Butonlar */}
        <div className="flex items-center gap-3">
          <a
            href="tel:+902120000000"
            className="hidden sm:flex items-center gap-2 text-xs font-mono text-muted-foreground hover:text-foreground border border-input px-3 py-1.5 rounded-md"
          >
            <PhoneCall className="w-3.5 h-3.5 text-primary" />
            <span>0212 000 00 00</span>
          </a>

          <Link href="/login">
            <Button size="sm" variant="default" className="gap-2 font-medium">
              <LogIn className="w-4 h-4" />
              <span>Personel Girişi</span>
            </Button>
          </Link>
        </div>
      </div>
    </header>
  );
}
