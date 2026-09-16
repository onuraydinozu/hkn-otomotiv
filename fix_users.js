const fs = require('fs');
const path = 'src/app/(dashboard)/admin/users/page.tsx';
let content = fs.readFileSync(path, 'utf8');

// Add "Hesabı Askıya Al" button
const suspendButton = `<Button
                        variant="outline"
                        size="sm"
                        onClick={() => toggleSuspend(u)}
                        className={u.is_suspended ? "text-orange-600 bg-orange-50 hover:bg-orange-100" : "text-emerald-600 bg-emerald-50 hover:bg-emerald-100"}
                      >
                        {u.is_suspended ? <ToggleLeft className="w-4 h-4 mr-2" /> : <ToggleRight className="w-4 h-4 mr-2" />}
                        {u.is_suspended ? "Askıda (Aktif Et)" : "Aktif (Dondur)"}
                      </Button>`;

// Replace where the edit button is to include the suspend button
content = content.replace(
  /<Button[^>]*onClick=\{\(\) => handleEditUser\(u\)\}[^>]*>[\s\S]*?<\/Button>/,
  `$&
                      ${suspendButton}`
);

// Add the toggleSuspend function
const toggleSuspendFunc = `
  const toggleSuspend = (user: SystemUser) => {
    if (user.fullName === "onur") {
      alert("Bu ana yönetici hesabı dondurulamaz!");
      return;
    }
    const updatedUser = { ...user, is_suspended: !user.is_suspended };
    saveSystemUser(updatedUser);
    alert(\`Kullanıcı \${updatedUser.is_suspended ? 'askıya alındı' : 'aktif edildi'}.\`);
    loadUsers();
  };
`;

content = content.replace('const handleDelete = (fullName: string) => {', toggleSuspendFunc + '\n  const handleDelete = (fullName: string) => {');

// Add visual indicator for suspended users
content = content.replace(
  /<h3 className="font-bold text-slate-900">\{u\.fullName\}<\/h3>/,
  `<h3 className="font-bold text-slate-900 flex items-center gap-2">
                          {u.fullName}
                          {u.is_suspended && <span className="bg-orange-100 text-orange-700 text-xs px-2 py-0.5 rounded-full font-bold uppercase">Dondurulmuş</span>}
                        </h3>`
);

fs.writeFileSync(path, content);
