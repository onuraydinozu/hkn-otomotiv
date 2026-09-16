const fs = require('fs');
const path = 'src/app/(dashboard)/admin/users/page.tsx';
let content = fs.readFileSync(path, 'utf8');

content = content.replace(
  /const loadUsers = \(\) => setUsers\(getSystemUsers\(\)\);/g,
  'const loadUsers = async () => setUsers(await getSystemUsers());'
);

content = content.replace(
  /const handleSaveUser = \(e: React\.FormEvent\) => \{/g,
  'const handleSaveUser = async (e: React.FormEvent) => {'
);
content = content.replace(/const handleCreateUser = \(e: React\.FormEvent\) => \{/g, 'const handleCreateUser = async (e: React.FormEvent) => {');

content = content.replace(/updateSystemUser\(formData\)/g, 'await updateSystemUser(formData)');
content = content.replace(/saveSystemUser\(formData\)/g, 'await saveSystemUser(formData)');

content = content.replace(/const toggleSuspend = \(user: SystemUser\) => \{/g, 'const toggleSuspend = async (user: SystemUser) => {');
content = content.replace(/updateSystemUser\(updatedUser\);/g, 'await updateSystemUser(updatedUser);');

content = content.replace(/const handleDelete = \(userId: string, name: string\) => \{/g, 'const handleDelete = async (userId: string, name: string) => {');
content = content.replace(/deleteSystemUser\(userId\);/g, 'await deleteSystemUser(userId);');

fs.writeFileSync(path, content);
