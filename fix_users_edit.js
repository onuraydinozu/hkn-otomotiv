const fs = require('fs');
const path = 'src/app/(dashboard)/admin/users/page.tsx';
let content = fs.readFileSync(path, 'utf8');

// Update formData state to include id
content = content.replace(
  /const \[formData, setFormData\] = useState\(\{/,
  `const [formData, setFormData] = useState<any>({`
);

// Update handleCreateUser to handleSaveUser
const saveLogic = `
  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.fullName || !formData.email || !formData.password) return;
    
    if (formData.id) {
       updateSystemUser(formData);
       showToast(\`"\${formData.fullName}" başarıyla güncellendi.\`);
    } else {
       saveSystemUser(formData);
       showToast(\`"\${formData.fullName}" başarıyla eklendi.\`);
    }
    
    setIsModalOpen(false);
    loadUsers();
`;
content = content.replace(
  /const handleCreateUser = \(e: React\.FormEvent\) => \{[\s\S]*?showToast[^\n]*/,
  saveLogic
);

// Change modal title based on formData.id
content = content.replace(
  /<h2 className="text-xl font-black text-slate-900">Sisteme Yeni Personel Ekle<\/h2>/,
  '<h2 className="text-xl font-black text-slate-900">{formData.id ? "Kullanıcıyı Düzenle" : "Sisteme Yeni Personel Ekle"}</h2>'
);

content = content.replace(
  /<Button type="submit" className="w-full h-12 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold shadow-lg shadow-slate-900\/20">/,
  '<Button type="submit" className="w-full h-12 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold shadow-lg shadow-slate-900/20">{formData.id ? "Güncelle ve Kaydet" : "Ekle ve Yetkilendir"}'
);
content = content.replace(
  /Sisteme Kaydet ve Yetkilendir<\/Button>/,
  '</Button>'
);

// Add edit button next to Lock button
const editButton = `
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setFormData(u);
                          setIsModalOpen(true);
                        }}
                        className="text-blue-600 bg-blue-50 hover:bg-blue-100 font-bold"
                      >
                        Düzenle
                      </Button>
`;
content = content.replace(
  /<Button[^>]*onClick=\{[^}]*removeDeviceLock[^}]*\}[^>]*>[\s\S]*?<\/Button>/,
  `$&
                      ${editButton}`
);

// Make sure modal reset works
content = content.replace(
  /onClick=\{\(\) => setIsModalOpen\(true\)\}/,
  `onClick={() => {
    setFormData({
      fullName: "", email: "", password: "",
      role: "staff", roleName: "Depo & Sayım Sorumlusu",
      status: "ACTIVE", permissions: { ...STAFF_DEFAULT_PERMISSIONS },
    });
    setIsModalOpen(true);
  }}`
);

fs.writeFileSync(path, content);
