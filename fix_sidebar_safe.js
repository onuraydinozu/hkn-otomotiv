const fs = require('fs');
const path = 'src/app/(dashboard)/layout.tsx';
let content = fs.readFileSync(path, 'utf8');

const match = content.match(/const handleLogout = \(\) => \{[\s\S]*?\};\n\n  return \(/);
if (!match) {
  console.log("Could not find handleLogout and return(");
  process.exit(1);
}

const beforeReturn = content.substring(0, match.index + match[0].length - 8);

const newJSX = `return (
    <div className="flex min-h-screen liquid-mesh text-slate-900 relative">
      <BarcodeListener onScan={handleGlobalScan} />

      {/* Sol Sidebar (Desktop) - DARK PREMIUM GLASS */}
      <aside className="hidden lg:flex flex-col w-[260px] bg-slate-950/95 backdrop-blur-3xl border-r border-white/10 z-20 text-slate-300 shadow-2xl">
        <div className="flex h-[76px] items-center gap-4 px-6 border-b border-white/5 bg-gradient-to-b from-white/5 to-transparent">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-orange-500 to-rose-500 text-white shadow-lg shadow-orange-500/30">
            <Wrench className="h-5 w-5 stroke-[2.2]" />
          </div>
          <div>
            <div className="text-base font-black tracking-widest text-white drop-shadow-md">
              HKN <span className="text-orange-500">PORTAL</span>
            </div>
            <div className="text-[10px] text-slate-400 font-semibold tracking-wider">PREMIUM SYSTEM</div>
          </div>
        </div>

        <div className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto custom-scrollbar">
          <div className="px-3 pb-3 text-[10px] font-black text-slate-500 uppercase tracking-widest">
            Operasyonel Modüller
          </div>
          {visibleNavItems.map((item) => {
            const isActive = pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={\`flex items-center gap-3.5 px-3 py-3 rounded-xl text-xs font-bold transition-all duration-200 \${
                  isActive
                    ? "bg-white/10 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] border border-white/10"
                    : "text-slate-400 hover:text-white hover:bg-white/5"
                }\`}
              >
                <div className={\`p-1.5 rounded-lg \${isActive ? 'bg-orange-500/20 text-orange-400 shadow-[inset_0_0_10px_rgba(249,115,22,0.2)]' : 'text-slate-500 bg-black/20 group-hover:text-slate-300'}\`}>
                  <Icon className="w-4 h-4 stroke-[2.2]" />
                </div>
                <span>{item.title}</span>
              </Link>
            );
          })}
        </div>

        <div className="p-4 border-t border-white/5 bg-black/20 space-y-3">
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-white/5 border border-white/10 text-xs">
            <div className="flex items-center gap-2 text-emerald-400 font-bold">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              <span className="text-[11px]">Terminal: Hazır</span>
            </div>
            <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center justify-center gap-2 w-full py-3 px-3 rounded-xl text-xs font-bold text-slate-300 hover:text-rose-400 hover:bg-rose-500/10 border border-white/5 bg-white/5 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Sistemden Çıkış Yap</span>
          </button>
        </div>
      </aside>

      {/* Sağ İçerik Alanı */}
      <div className="flex-1 flex flex-col min-w-0 h-screen">
        {/* Mobil Üst Bar - DARK PREMIUM GLASS */}
        <header className="lg:hidden flex items-center justify-between h-[72px] px-4 bg-slate-950/95 backdrop-blur-3xl border-b border-white/10 sticky top-0 z-30 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-orange-500 to-rose-500 text-white shadow-lg shadow-orange-500/30">
              <Wrench className="h-5 w-5 stroke-[2.2]" />
            </div>
            <div className="text-base font-black tracking-widest text-white drop-shadow-md">
              HKN <span className="text-orange-500">PORTAL</span>
            </div>
          </div>
          <button
            onClick={() => setIsMobileMenuOpen(true)}
            className="p-2 -mr-2 text-slate-300 hover:text-white transition-colors"
          >
            <Menu className="w-6 h-6" />
          </button>
        </header>

        {/* Mobil Menü Çekmecesi - DARK */}
        {isMobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-40">
            <div
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity"
              onClick={() => setIsMobileMenuOpen(false)}
            />
            <div className="fixed inset-y-0 right-0 w-[280px] bg-slate-950 shadow-[0_0_40px_rgba(0,0,0,0.5)] border-l border-white/10 transform transition-transform duration-300 ease-in-out z-50 flex flex-col">
              <div className="flex items-center justify-between h-[72px] px-6 border-b border-white/5 bg-slate-900/50">
                <span className="text-sm font-black text-white tracking-widest uppercase">Portal Menü</span>
                <button
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto custom-scrollbar">
                {visibleNavItems.map((item) => {
                  const isActive = pathname.startsWith(item.href);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className={\`flex items-center gap-3.5 px-3 py-3 rounded-xl text-sm font-bold transition-all duration-200 \${
                        isActive
                          ? "bg-white/10 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] border border-white/10"
                          : "text-slate-400 hover:text-white hover:bg-white/5"
                      }\`}
                    >
                      <div className={\`p-1.5 rounded-lg \${isActive ? 'bg-orange-500/20 text-orange-400 shadow-[inset_0_0_10px_rgba(249,115,22,0.2)]' : 'text-slate-500 bg-black/20'}\`}>
                        <Icon className="w-4 h-4 stroke-[2.2]" />
                      </div>
                      <span>{item.title}</span>
                    </Link>
                  );
                })}
              </div>

              <div className="p-4 border-t border-white/5 bg-black/20">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-bold text-slate-300 hover:text-rose-400 hover:bg-rose-500/10 border border-white/5 bg-white/5 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sistemden Çıkış Yap</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* İçerik */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto custom-scrollbar">{children}</main>
      </div>
    </div>
  );
}
`;

fs.writeFileSync(path, beforeReturn + newJSX);
