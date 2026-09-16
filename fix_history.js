const fs = require('fs');
const path1 = 'src/app/actions/attendance.ts';
let c1 = fs.readFileSync(path1, 'utf8');

if (!c1.includes('export async function getAttendanceHistory')) {
  c1 += `\nexport async function getAttendanceHistory(days = 365) {
  const supabase = await createClient();
  const pastDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
  
  const { data, error } = await supabase
    .from("attendance")
    .select("*")
    .gte("work_date", pastDate)
    .order("work_date", { ascending: false })
    .order("check_in", { ascending: false });

  if (error) return { success: false, data: [] };
  return { success: true, data };
}\n`;
  fs.writeFileSync(path1, c1);
}

const path2 = 'src/app/(dashboard)/admin/attendance/page.tsx';
let c2 = fs.readFileSync(path2, 'utf8');

c2 = c2.replace(/import \{ getTodayAttendance \} from "@\/app\/actions\/attendance";/, 'import { getTodayAttendance, getAttendanceHistory } from "@/app/actions/attendance";');
c2 = c2.replace(/const \[loading, setLoading\] = useState\(true\);/, 'const [loading, setLoading] = useState(true);\n  const [activeTab, setActiveTab] = useState<"today" | "history">("today");\n  const [historyRecords, setHistoryRecords] = useState<any[]>([]);');

const fetchLogic = `const fetchRecords = async () => {
    if (activeTab === "today") {
      const res = await getTodayAttendance();
      if (res.success && res.data) setRecords(res.data);
    } else {
      const res = await getAttendanceHistory();
      if (res.success && res.data) setHistoryRecords(res.data);
    }
    setLoading(false);
  };

  useEffect(() => {
    setLoading(true);
    fetchRecords();
    const interval = setInterval(fetchRecords, activeTab === "today" ? 10000 : 60000); // history is cached longer
    return () => clearInterval(interval);
  }, [activeTab]);`;

c2 = c2.replace(/const fetchRecords = async \(\) => \{[\s\S]*?\}, \[\]\);/, fetchLogic);

const tabUI = `<div className="flex bg-slate-100 p-1 rounded-xl w-fit mb-4">
            <button onClick={() => setActiveTab("today")} className={\`px-4 py-2 rounded-lg text-sm font-bold transition-all \${activeTab === "today" ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500 hover:text-slate-700'}\`}>Bugünün Akışı</button>
            <button onClick={() => setActiveTab("history")} className={\`px-4 py-2 rounded-lg text-sm font-bold transition-all \${activeTab === "history" ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500 hover:text-slate-700'}\`}>Geçmiş (1 Yıl)</button>
          </div>`;

c2 = c2.replace(/<h3 className="font-bold text-lg text-slate-800 flex items-center gap-2">[\s\S]*?<\/h3>/, tabUI);

const renderList = `
              {(activeTab === "today" ? records : historyRecords).map((r) => (
                <div key={r.id} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex items-center gap-4">
                  {/* Selfie */}
                  <div className="flex gap-2">
                    <div className="w-16 h-16 bg-slate-100 rounded-full overflow-hidden flex-shrink-0 border-2 border-emerald-200 shadow-sm relative group">
                      {r.check_in_photo ? (
                        <img src={r.check_in_photo} alt="Giriş" className="w-full h-full object-cover" />
                      ) : (
                        <Users className="w-8 h-8 text-slate-300 m-auto mt-4" />
                      )}
                    </div>
                    {r.check_out_photo && (
                      <div className="w-16 h-16 bg-slate-100 rounded-full overflow-hidden flex-shrink-0 border-2 border-orange-200 shadow-sm relative group">
                        <img src={r.check_out_photo} alt="Çıkış" className="w-full h-full object-cover" />
                      </div>
                    )}
                  </div>
                  
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <h4 className="font-black text-slate-900">{r.staff_name}</h4>
                      {activeTab === "history" && <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded text-xs font-bold">{r.work_date}</span>}
                      {r.latitude && <a href={\`https://maps.google.com/?q=\${r.latitude},\${r.longitude}\`} target="_blank" rel="noreferrer" className="text-xs bg-blue-50 text-blue-600 px-2 py-1 rounded-md shadow-sm border border-blue-100 hover:bg-blue-100">📍 Harita</a>}
                    </div>
                    
                    <div className="flex gap-4 mt-2 text-sm">
                      <div className="text-emerald-700 font-bold bg-emerald-50 px-2 py-1 rounded-lg">Giriş: {formatTime(r.check_in)}</div>
                      <div className={\`font-bold px-2 py-1 rounded-lg \${r.check_out ? 'text-slate-700 bg-slate-100' : 'text-orange-700 bg-orange-50 animate-pulse'}\`}>
                        Çıkış: {r.check_out ? formatTime(r.check_out) : '--:-- (Dükkanda)'}
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="text-[10px] font-bold text-slate-400 uppercase">Çalışma Süresi</p>
                    <p className="text-lg font-black text-slate-700">{calculateHours(r.check_in, r.check_out)}</p>
                  </div>
                </div>
              ))}
`;

c2 = c2.replace(/\{records\.map\(\(r\) => \([\s\S]*?\)\)\}/, renderList.trim());

// fix "Bugün henüz" text
c2 = c2.replace(
  /Bugün henüz hiçbir personel giriş yapmadı\./,
  '{activeTab === "today" ? "Bugün henüz hiçbir personel giriş yapmadı." : "Geçmiş kayıt bulunamadı."}'
);
c2 = c2.replace(
  /records\.length === 0 \? \(/,
  '(activeTab === "today" ? records : historyRecords).length === 0 ? ('
);

fs.writeFileSync(path2, c2);
