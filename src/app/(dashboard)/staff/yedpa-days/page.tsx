"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Store, Loader2 } from "lucide-react";

export default function YedpaDaysRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/staff/yedpa");
  }, [router]);

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] p-6 text-center">
      <div className="p-8 rounded-3xl bg-white border border-slate-200/80 shadow-xl max-w-md w-full flex flex-col items-center">
        <div className="w-14 h-14 rounded-2xl bg-orange-500/10 text-orange-600 flex items-center justify-center mb-4">
          <Store className="w-7 h-7" />
        </div>
        <h2 className="text-lg font-black text-slate-900 mb-2">Yedpa Şubesi Envanterine Aktarılıyorsunuz</h2>
        <p className="text-xs text-slate-500 mb-6 leading-relaxed">
          Salı - Cuma şube modülü birleştirilmiştir. Tüm şube stok ve transfer işlemleri artık tek çatı altında Yedpa Şubesi sayfasından yürütülmektedir.
        </p>
        <div className="flex items-center gap-2.5 text-xs font-bold text-orange-600">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Yönlendiriliyor...</span>
        </div>
      </div>
    </div>
  );
}
