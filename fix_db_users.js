const fs = require('fs');
const path = 'src/lib/app-state.ts';
let content = fs.readFileSync(path, 'utf8');

// Replace synchronous getSystemUsers with async
const getFunc = `
import { createClient } from "./supabase/client";

export async function getSystemUsers(): Promise<SystemUser[]> {
  const supabase = createClient();
  const { data, error } = await supabase.from("hkn_mock_users").select("*");
  if (error || !data || data.length === 0) {
    return DEFAULT_USERS;
  }
  return data.map(u => ({
    ...u,
    fullName: u.full_name,
    roleName: u.role_name
  }));
}
`;
content = content.replace(/export function getSystemUsers\(\): SystemUser\[\] \{[\s\S]*?^  \}$/m, getFunc);

// Replace saveSystemUser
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
  await supabase.from("hkn_mock_users").insert([newUser]);
  if (typeof window !== "undefined") window.dispatchEvent(new Event("hkn_users_updated"));
  return { ...user, id: newUser.id, createdAt: new Date().toISOString() };
}
`;
content = content.replace(/export function saveSystemUser[\s\S]*?^  \}$/m, saveFunc);

// Replace updateSystemUser
const updateFunc = `
export async function updateSystemUser(updatedUser: SystemUser): Promise<void> {
  const supabase = createClient();
  await supabase.from("hkn_mock_users").update({
    full_name: updatedUser.fullName,
    email: updatedUser.email,
    password: updatedUser.password,
    role: updatedUser.role,
    role_name: updatedUser.roleName,
    status: updatedUser.status,
    permissions: updatedUser.permissions,
    is_suspended: updatedUser.is_suspended
  }).eq("id", updatedUser.id);
  if (typeof window !== "undefined") window.dispatchEvent(new Event("hkn_users_updated"));
}
`;
content = content.replace(/export function updateSystemUser[\s\S]*?^  \}$/m, updateFunc);

// Replace deleteSystemUser
const deleteFunc = `
export async function deleteSystemUser(userId: string): Promise<void> {
  const supabase = createClient();
  await supabase.from("hkn_mock_users").delete().eq("id", userId);
  if (typeof window !== "undefined") window.dispatchEvent(new Event("hkn_users_updated"));
}
`;
content = content.replace(/export function deleteSystemUser[\s\S]*?^  \}$/m, deleteFunc);

// Replace authenticateUser
const authFunc = `
export async function authenticateUser(email: string, pass: string): Promise<SystemUser | null> {
  const input = email.trim().toLowerCase();
  const cleanPass = pass.trim();

  if (input === "onur" && cleanPass === "58") {
    return {
      id: "u-1", fullName: "Onur Aydın", email: "onur", password: "58", role: "admin",
      roleName: "Sistem Yöneticisi", status: "ACTIVE", createdAt: "2026-01-01", permissions: ALL_PERMISSIONS,
    };
  }

  const users = await getSystemUsers();
  const found = users.find(u => 
    (u.email.toLowerCase() === input || u.email.toLowerCase().split("@")[0] === input) && u.password === cleanPass
  );
  return found || null;
}
`;
content = content.replace(/export function authenticateUser[\s\S]*?^  \}$/m, authFunc);

fs.writeFileSync(path, content);
