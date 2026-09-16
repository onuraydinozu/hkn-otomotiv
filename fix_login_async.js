const fs = require('fs');
const path = 'src/app/(auth)/login/page.tsx';
let content = fs.readFileSync(path, 'utf8');

content = content.replace(
  /const handleLogin = \(e: React\.FormEvent\) => \{/,
  'const handleLogin = async (e: React.FormEvent) => {'
);
content = content.replace(
  /const authResult = authenticateUser\(email, password\);/,
  'const authResult = await authenticateUser(email, password);'
);

fs.writeFileSync(path, content);
