const fs = require('fs');
const path = 'src/lib/app-state.ts';
let content = fs.readFileSync(path, 'utf8');

const updateFunc = `
export async function updateSystemUser(updatedUser: SystemUser): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from("hkn_mock_users").update({
    full_name: updatedUser.fullName,
    email: updatedUser.email,
    password: updatedUser.password,
    role: updatedUser.role,
    role_name: updatedUser.roleName,
    status: updatedUser.status,
    permissions: updatedUser.permissions,
    is_suspended: updatedUser.is_suspended
  }).eq("id", updatedUser.id);
  if (error && typeof window !== "undefined") alert("Güncelleme Hatası: " + error.message);
}
`;
content = content.replace(/export async function updateSystemUser[\s\S]*?^  \}\)\.eq\("id", updatedUser\.id\);\n\}/m, updateFunc.trim());

const deleteFunc = `
export async function deleteSystemUser(userId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from("hkn_mock_users").delete().eq("id", userId);
  if (error && typeof window !== "undefined") alert("Silme Hatası: " + error.message);
}
`;
content = content.replace(/export async function deleteSystemUser[\s\S]*?^  await supabase\.from\("hkn_mock_users"\)\.delete\(\)\.eq\("id", userId\);\n\}/m, deleteFunc.trim());

fs.writeFileSync(path, content);
