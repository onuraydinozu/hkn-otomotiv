const fs = require('fs');
const path = 'src/lib/app-state.ts';
let content = fs.readFileSync(path, 'utf8');

const saveFunc = `
export async function saveSystemUser(user: Omit<SystemUser, "id" | "createdAt">): Promise<SystemUser> {
  const supabase = createClient();
  const newUser = {
    id: \`u-\${Date.now()}\`,
    full_name: user.fullName,
    email: user.email,
    password: user.password,
    role: user.role,
    role_name: user.roleName,
    status: user.status,
    permissions: user.permissions,
    is_suspended: user.is_suspended || false
  };
  const { error } = await supabase.from("hkn_mock_users").insert([newUser]);
  if (error) {
     console.error("Supabase Insert Error:", error);
     if (typeof window !== "undefined") alert("Kayıt Hatası: " + error.message);
  }
  return { ...user, id: newUser.id, createdAt: new Date().toISOString() };
}
`;
content = content.replace(/export async function saveSystemUser[\s\S]*?^  return \{ \.\.\.user, id: newUser\.id, createdAt: new Date\(\)\.toISOString\(\) \};\n\}/m, saveFunc.trim());

const getFunc = `
export async function getSystemUsers(): Promise<SystemUser[]> {
  const supabase = createClient();
  const { data, error } = await supabase.from("hkn_mock_users").select("*").order("created_at", { ascending: false });
  
  if (error) {
    console.error("Supabase Select Error:", error);
    if (typeof window !== "undefined") console.log("HATA DETAYI: ", error.message);
    return DEFAULT_USERS;
  }
  
  if (!data || data.length === 0) {
    // Eğer tablo boşsa, DEFAULT_USERS'ı veritabanına YAZALIM ki eskiler kaybolmasın!
    const defaultMock = DEFAULT_USERS.map(u => ({
       id: u.id,
       full_name: u.fullName,
       email: u.email,
       password: u.password,
       role: u.role,
       role_name: u.roleName,
       status: u.status,
       permissions: u.permissions,
       is_suspended: u.is_suspended || false
    }));
    await supabase.from("hkn_mock_users").insert(defaultMock);
    return DEFAULT_USERS;
  }
  
  return data.map(u => ({
    ...u,
    fullName: u.full_name,
    roleName: u.role_name
  }));
}
`;
content = content.replace(/export async function getSystemUsers[\s\S]*?^  \}\)\);\n\}/m, getFunc.trim());

fs.writeFileSync(path, content);
