const fs = require('fs');
const path = 'src/app/(dashboard)/admin/users/page.tsx';
let content = fs.readFileSync(path, 'utf8');

const newTd = `
                    <td className="px-5 py-4 text-right flex items-center justify-end gap-2">
                      {u.email !== "admin@hknotomotiv.com" && u.email !== "onur" && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setFormData(u);
                              setIsModalOpen(true);
                            }}
                            className="h-8 px-2.5 text-xs text-blue-600 hover:bg-blue-50 border-blue-200"
                          >
                            Düzenle
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              const updatedUser = { ...u, is_suspended: !u.is_suspended };
                              await updateSystemUser(updatedUser);
                              loadUsers();
                            }}
                            className={\`h-8 px-2.5 text-xs \${u.is_suspended ? 'text-green-600 hover:bg-green-50 border-green-200' : 'text-amber-600 hover:bg-amber-50 border-amber-200'}\`}
                          >
                            {u.is_suspended ? 'Aktifleştir' : 'Dondur'}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              if(confirm(u.fullName + " adlı personelin cihaz kilidini kaldırmak istiyor musunuz?")) {
                                try {
                                  const { removeDeviceLock } = require("@/app/actions/deviceLocks");
                                  await removeDeviceLock(u.fullName);
                                  alert("Cihaz kilidi başarıyla kaldırıldı!");
                                } catch(e) {
                                  alert("Supabase cihaz kilidi modülü hazır değil veya bulunamadı.");
                                }
                              }
                            }}
                            className="h-8 px-2.5 text-xs text-slate-600 hover:bg-slate-50 border-slate-200"
                            title="Cihaz Kilidini Aç"
                          >
                            <Lock className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleDelete(u.id, u.fullName)}
                            className="h-8 px-2.5 text-xs text-rose-600 hover:bg-rose-50 border-rose-200"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </>
                      )}
                    </td>
`;
content = content.replace(/<td className="px-5 py-4 text-right">[\s\S]*?<\/td>/, newTd.trim());

content = content.replace(
  /<h2 className="text-xl font-black text-slate-900">Sisteme Yeni Personel Ekle<\/h2>/,
  '<h2 className="text-xl font-black text-slate-900">{formData.id ? "Kullanıcıyı Düzenle" : "Sisteme Yeni Personel Ekle"}</h2>'
);

content = content.replace(/const \[formData, setFormData\] = useState\(\{/g, 'const [formData, setFormData] = useState<any>({');

// Replace handleCreateUser safely using block extraction
const match = content.match(/const handleCreateUser = async \(e: React\.FormEvent\) => \{[\s\S]*?\}\s*;\s*const handleDelete/);
if (match) {
  const newLogic = `const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.fullName || !formData.email || !formData.password) return;
    
    if (formData.id) {
       await updateSystemUser(formData);
       showToast(\`"\${formData.fullName}" başarıyla güncellendi.\`);
    } else {
       await saveSystemUser(formData);
       showToast(\`"\${formData.fullName}" başarıyla eklendi. Artık hemen giriş yapabilir!\`);
    }
    
    setIsModalOpen(false);
    loadUsers();
    setFormData({
      fullName: "", email: "", password: "",
      role: "staff", roleName: "Depo & Sayım Sorumlusu",
      status: "ACTIVE", permissions: { ...STAFF_DEFAULT_PERMISSIONS },
    });
  };

  const handleDelete`;
  content = content.replace(match[0], newLogic);
}

if (!content.includes('Lock,')) {
  content = content.replace(/Trash2,/, 'Trash2, Lock,');
}

fs.writeFileSync(path, content);
