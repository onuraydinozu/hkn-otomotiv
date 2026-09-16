const fs = require('fs');
const path = 'src/app/(dashboard)/layout.tsx';
let content = fs.readFileSync(path, 'utf8');

// Sidebar Desktop
const oldDesktopSidebarStart = /<aside className="hidden lg:flex flex-col w-64 liquid-glass border-r border-slate-200\/70 z-20">/;
const newDesktopSidebarStart = `<aside className="hidden lg:flex flex-col w-[260px] bg-slate-950/95 backdrop-blur-3xl border-r border-white/10 z-20 text-slate-300 shadow-2xl">`;
content = content.replace(oldDesktopSidebarStart, newDesktopSidebarStart);

// Logo Desktop
content = content.replace(
  /<div className="flex h-16 items-center gap-3 px-6 border-b border-slate-200\/50">[\s\S]*?<\/div>\s*<\/div>/,
  `<div className="flex h-[76px] items-center gap-4 px-6 border-b border-white/5 bg-gradient-to-b from-white/5 to-transparent">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-orange-500 to-rose-500 text-white shadow-lg shadow-orange-500/30">
            <Wrench className="h-5 w-5 stroke-[2.2]" />
          </div>
          <div>
            <div className="text-base font-black tracking-widest text-white drop-shadow-md">
              HKN <span className="text-orange-500">PORTAL</span>
            </div>
            <div className="text-[10px] text-slate-400 font-semibold tracking-wider">PREMIUM SYSTEM</div>
          </div>
        </div>`
);

// Links Desktop
content = content.replace(
  /<div className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">/,
  `<div className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto">`
);
content = content.replace(
  /<div className="px-3 pb-2 text-\[10px\] font-bold text-slate-400 uppercase tracking-wider">/,
  `<div className="px-3 pb-3 text-[10px] font-black text-slate-500 uppercase tracking-widest">`
);

content = content.replace(
  /className=\{\`flex items-center gap-3 px-3\.5 py-2\.5 rounded-xl text-xs font-semibold transition-all duration-150 \$\{[\s\S]*?isActive[\s\S]*?\? "bg-slate-900 text-white shadow-md shadow-slate-900\/15"[\s\S]*?: "text-slate-600 hover:text-slate-900 hover:bg-white\/80"[\s\S]*?\}\`\}/,
  `className={\`flex items-center gap-3.5 px-3 py-3 rounded-xl text-xs font-bold transition-all duration-200 \${
                  isActive
                    ? "bg-white/10 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] border border-white/10"
                    : "text-slate-400 hover:text-white hover:bg-white/5"
                }\`}`
);
content = content.replace(
  /<Icon className=\{\`w-4 h-4 \$\{isActive \? "text-orange-400" : "text-slate-500"\}\`\} \/>/,
  `<div className={\`p-1.5 rounded-lg \${isActive ? 'bg-orange-500/20 text-orange-400 shadow-[inset_0_0_10px_rgba(249,115,22,0.2)]' : 'text-slate-500 bg-black/20'}\`}>
                  <Icon className="w-4 h-4 stroke-[2.2]" />
                </div>`
);

// Bottom Section Desktop
content = content.replace(
  /<div className="p-4 border-t border-slate-200\/50 space-y-3">/,
  `<div className="p-4 border-t border-white/5 bg-black/20 space-y-3">`
);
content = content.replace(
  /<div className="flex items-center justify-between p-2\.5 rounded-xl bg-white\/70 border border-slate-200\/70 text-xs shadow-sm">/,
  `<div className="flex items-center justify-between p-2.5 rounded-xl bg-white/5 border border-white/10 text-xs">`
);
content = content.replace(
  /text-emerald-700 font-medium/,
  `text-emerald-400 font-bold`
);
content = content.replace(
  /bg-emerald-500/,
  `bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]`
);
content = content.replace(
  /className="flex items-center justify-center gap-2 w-full py-2\.5 px-3 rounded-xl text-xs font-medium text-slate-600 hover:text-rose-600 hover:bg-rose-50\/80 border border-slate-200\/80 bg-white\/60 transition-colors shadow-sm"/,
  `className="flex items-center justify-center gap-2 w-full py-3 px-3 rounded-xl text-xs font-bold text-slate-300 hover:text-rose-400 hover:bg-rose-500/10 border border-white/5 bg-white/5 transition-colors"`
);

// ============================
// Mobile Navigation (Top bar)
// ============================
content = content.replace(
  /<header className="lg:hidden flex items-center justify-between h-16 px-4 bg-white\/70 backdrop-blur-md border-b border-slate-200\/70 sticky top-0 z-30">/,
  `<header className="lg:hidden flex items-center justify-between h-[72px] px-4 bg-slate-950/95 backdrop-blur-2xl border-b border-white/10 sticky top-0 z-30 shadow-2xl">`
);
content = content.replace(
  /<div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">/,
  `<div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-orange-500 to-rose-500 text-white shadow-lg shadow-orange-500/30">`
);
content = content.replace(
  /<div className="text-sm font-extrabold tracking-tight text-slate-900">/,
  `<div className="text-base font-black tracking-widest text-white drop-shadow-md">`
);
content = content.replace(
  /className="p-2 -mr-2 text-slate-600"/,
  `className="p-2 -mr-2 text-slate-300"`
);

// Mobile Sidebar Drawer
content = content.replace(
  /<div className="fixed inset-y-0 right-0 w-64 bg-white shadow-2xl transform transition-transform duration-300 ease-in-out z-50 flex flex-col"/,
  `<div className="fixed inset-y-0 right-0 w-[280px] bg-slate-950 shadow-[0_0_40px_rgba(0,0,0,0.5)] border-l border-white/10 transform transition-transform duration-300 ease-in-out z-50 flex flex-col"`
);
content = content.replace(
  /<div className="flex items-center justify-between h-16 px-4 border-b border-slate-200\/50">/,
  `<div className="flex items-center justify-between h-[72px] px-6 border-b border-white/5 bg-slate-900/50">`
);
content = content.replace(
  /<span className="text-sm font-bold text-slate-900">Menü<\/span>/,
  `<span className="text-sm font-black text-white tracking-widest uppercase">Portal Menü</span>`
);
content = content.replace(
  /<button onClick=\{\(\) => setIsMobileMenuOpen\(false\)\} className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg">/,
  `<button onClick={() => setIsMobileMenuOpen(false)} className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition-colors">`
);

// Mobile Links
content = content.replace(
  /<div className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">/,
  `<div className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto">` // this will replace the second match automatically if used carefully, wait, I'll use a better approach.
);

fs.writeFileSync(path, content);
