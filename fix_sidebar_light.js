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

      {/* Sol Sidebar (Desktop) - LIGHT PREMIUM GLASS */}
      <aside className="hidden lg:flex flex-col w-[260px] bg-white/70 backdrop-blur-2xl border-r border-slate-200/60 z-20 shadow-[4px_0_24px_rgba(0,0,0,0.02)]">
        <div className="flex h-[76px] items-center gap-4 px-6 border-b border-slate-200/50 bg-white/40">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-orange-500 to-rose-500 text-white shadow-lg shadow-orange-500/20">
            <Wrench className="h-5 w-5 stroke-[2.2]" />
          </div>
          <div>
            <div className="text-base font-black tracking-widest text-slate-900 drop-shadow-sm">
              HKN <span className="text-orange-600">PORTAL</span>
            </div>
            <div className="text-[10px] text-slate-500 font-bold tracking-wider">PREMIUM SYSTEM</div>
          </div>
        </div>

        <div className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto custom-scrollbar">
          <div className="px-3 pb-3 text-[10px] font-black text-slate-400 uppercase tracking-widest">
            Operasyonel Modüller
          </div>
          {visibleNavItems.map((item) => {
            const isActive = pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={\`flex items-center gap-3.5 px-3 py-3 rounded-xl text-sm font-bold transition-all duration-200 \${
                  isActive
                    ? "bg-white shadow-sm shadow-slate-200/50 border border-slate-100 text-slate-900"
                    : "text-slate-500 hover:text-slate-800 hover:bg-white/60"
                }\`}
              >
                <div className={\`flex items-center justify-center w-8 h-8 rounded-lg \${isActive ? 'bg-gradient-to-br from-orange-100 to-rose-50 text-orange-600 border border-orange-200/50 shadow-inner' : 'bg-slate-100/80 text-slate-400 border border-slate-200/50 group-hover:bg-slate-200/50 group-hover:text-slate-600'}\`}>
                  <Icon className="w-4 h-4 stroke-[2.2]" />
                </div>
                <span>{item.title}</span>
              </Link>
            );
          })}
        </div>

        <div className="p-4 border-t border-slate-200/50 bg-white/40 space-y-3">
          <div className="flex items-center justify-between p-3 rounded-xl bg-white border border-slate-200/60 shadow-sm text-xs">
            <div className="flex items-center gap-2 text-emerald-600 font-bold">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              <span className="text-[11px]">Terminal: Hazır</span>
            </div>
            <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.4)]" />
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center justify-center gap-2 w-full py-3 px-3 rounded-xl text-xs font-bold text-slate-600 hover:text-rose-600 hover:bg-rose-50 border border-slate-200/80 bg-white hover:border-rose-200 transition-colors shadow-sm"
          >
            <LogOut className="w-4 h-4" />
            <span>Sistemden Çıkış Yap</span>
          </button>
        </div>
      </aside>

      {/* Sağ İçerik Alanı */}
      <div className="flex-1 flex flex-col min-w-0 h-screen">
        {/* Mobil Üst Bar - LIGHT PREMIUM GLASS */}
        <header className="lg:hidden flex items-center justify-between h-[72px] px-4 bg-white/80 backdrop-blur-2xl border-b border-slate-200/60 sticky top-0 z-30 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-orange-500 to-rose-500 text-white shadow-lg shadow-orange-500/20">
              <Wrench className="h-5 w-5 stroke-[2.2]" />
            </div>
            <div className="text-base font-black tracking-widest text-slate-900 drop-shadow-sm">
              HKN <span className="text-orange-600">PORTAL</span>
            </div>
          </div>
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="p-2 -mr-2 text-slate-500 hover:text-slate-800 transition-colors"
          >
            <Menu className="w-6 h-6" />
          </button>
        </header>

        {/* Mobil Menü Çekmecesi - LIGHT */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-40">
            <div
              className="absolute inset-0 bg-slate-900/20 backdrop-blur-sm transition-opacity"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="fixed inset-y-0 right-0 w-[280px] bg-white shadow-2xl border-l border-slate-200/60 transform transition-transform duration-300 ease-in-out z-50 flex flex-col">
              <div className="flex items-center justify-between h-[72px] px-6 border-b border-slate-100 bg-slate-50/50">
                <span className="text-sm font-black text-slate-800 tracking-widest uppercase">Portal Menü</span>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto custom-scrollbar bg-white">
                {visibleNavItems.map((item) => {
                  const isActive = pathname.startsWith(item.href);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={\`flex items-center gap-3.5 px-3 py-3 rounded-xl text-sm font-bold transition-all duration-200 \${
                        isActive
                          ? "bg-slate-50 shadow-sm border border-slate-100 text-slate-900"
                          : "text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                      }\`}
                    >
                      <div className={\`flex items-center justify-center w-8 h-8 rounded-lg \${isActive ? 'bg-gradient-to-br from-orange-100 to-rose-50 text-orange-600 border border-orange-200/50' : 'bg-slate-100/80 text-slate-400 border border-slate-200/50'}\`}>
                        <Icon className="w-4 h-4 stroke-[2.2]" />
                      </div>
                      <span>{item.title}</span>
                    </Link>
                  );
                })}
              </div>

              <div className="p-4 border-t border-slate-100 bg-slate-50/50">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-bold text-slate-600 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 bg-white transition-colors shadow-sm"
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
