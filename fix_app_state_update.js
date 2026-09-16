const fs = require('fs');
const path = 'src/lib/app-state.ts';
let content = fs.readFileSync(path, 'utf8');

const updateFunc = `
export function updateSystemUser(updatedUser: SystemUser): void {
  const users = getSystemUsers();
  const index = users.findIndex(u => u.id === updatedUser.id);
  if (index !== -1) {
    users[index] = updatedUser;
    if (typeof window !== "undefined") {
      localStorage.setItem("hkn_system_users", JSON.stringify(users));
      window.dispatchEvent(new Event("hkn_users_updated"));
    }
  }
}
`;

content = content.replace(/export function deleteSystemUser/, updateFunc + '\nexport function deleteSystemUser');

fs.writeFileSync(path, content);
