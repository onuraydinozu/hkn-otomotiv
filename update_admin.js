const fs = require('fs');
const path = 'src/app/(dashboard)/admin/attendance/page.tsx';
let content = fs.readFileSync(path, 'utf8');

const target = `<div className="w-16 h-16 bg-slate-100 rounded-full overflow-hidden flex-shrink-0 border-2 border-slate-200">
                    {r.check_in_photo ? (
                      <img src={r.check_in_photo} alt="Selfie" className="w-full h-full object-cover" />
                    ) : (
                      <Users className="w-8 h-8 text-slate-300 m-auto mt-4" />
                    )}
                  </div>`;

const replacement = `<div className="flex gap-2">
                    <div className="w-16 h-16 bg-slate-100 rounded-full overflow-hidden flex-shrink-0 border-2 border-emerald-200 shadow-sm relative group" title="Giriş Fotoğrafı">
                      {r.check_in_photo ? (
                        <img src={r.check_in_photo} alt="Giriş" className="w-full h-full object-cover" />
                      ) : (
                        <Users className="w-8 h-8 text-slate-300 m-auto mt-4" />
                      )}
                      <div className="absolute inset-0 bg-black/40 hidden group-hover:flex items-center justify-center text-white text-[10px] font-bold">Giriş</div>
                    </div>
                    
                    {r.check_out_photo && (
                      <div className="w-16 h-16 bg-slate-100 rounded-full overflow-hidden flex-shrink-0 border-2 border-orange-200 shadow-sm relative group" title="Çıkış Fotoğrafı">
                        <img src={r.check_out_photo} alt="Çıkış" className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/40 hidden group-hover:flex items-center justify-center text-white text-[10px] font-bold">Çıkış</div>
                      </div>
                    )}
                  </div>`;

content = content.replace(target, replacement);
fs.writeFileSync(path, content);
