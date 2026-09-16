const fs = require('fs');
const path = 'src/lib/app-state.ts';
let content = fs.readFileSync(path, 'utf8');

// We need to replace everything from "// 1. KULLANICI YÖNETİMİ" down to "// 2. KÖR SAYIM AÇ/KAPA"
const startMarker = "// 1. KULLANICI YÖNETİMİ";
const endMarker = "// 2. KÖR SAYIM AÇ/KAPA";

const startIndex = content.indexOf(startMarker);
const endIndex = content.indexOf(endMarker);

if (startIndex !== -1 && endIndex !== -1) {
  const newSection = `// 1. KULLANICI YÖNETİMİ
import { createClient } from "./supabase/client";

export async function getSystemUsers(): Promise<SystemUser[]> {
  const supabase = createClient();
  const { data, error } = await supabase.from("hkn_mock_users").select("*").order("created_at", { ascending: false });
  if (error || !data || data.length === 0) {
    return DEFAULT_USERS;
  }
  return data.map(u => ({
    ...u,
    fullName: u.full_name,
    roleName: u.role_name
  }));
}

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
  return { ...user, id: newUser.id, createdAt: new Date().toISOString() };
}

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
}

export async function deleteSystemUser(userId: string): Promise<void> {
  const supabase = createClient();
  await supabase.from("hkn_mock_users").delete().eq("id", userId);
}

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
  
  content = content.substring(0, startIndex) + newSection + content.substring(endIndex);
  fs.writeFileSync(path, content);
}
