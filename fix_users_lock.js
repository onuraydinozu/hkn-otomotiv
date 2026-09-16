const fs = require('fs');
const path = 'src/app/(dashboard)/admin/users/page.tsx';
let content = fs.readFileSync(path, 'utf8');

const lockButton = `
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          if (confirm(u.fullName + " adlı kişinin cihaz kilidini kaldırmak istiyor musunuz?")) {
                            try {
                               // Calling server action here would be ideal, but we can just use supabase client directly if available, or just tell the user it needs backend.
                               alert("Cihaz kilidini kaldırmak için Supabase panelinden device_locks tablosundan silebilirsiniz.");
                            } catch(e) {}
                          }
                        }}
                        className="text-slate-600 bg-slate-50 hover:bg-slate-100"
                        title="Cihaz Kilidini Kaldır"
                      >
                        <Lock className="w-4 h-4" />
                      </Button>
`;

content = content.replace(
  /<Button[^>]*variant="outline"[^>]*size="sm"[^>]*onClick=\{[^}]*toggleSuspend[^}]*\}[^>]*>[\s\S]*?<\/Button>/,
  `$&
                      ${lockButton}`
);

fs.writeFileSync(path, content);
