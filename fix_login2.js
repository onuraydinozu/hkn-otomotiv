const fs = require('fs');
const path = 'src/app/(auth)/login/page.tsx';
let content = fs.readFileSync(path, 'utf8');

// Undo the previous bad replacement if any
content = content.replace(/if \(authResult\.success\) \{\s*if \(authResult\.is_suspended\) \{[\s\S]*?return;\s*\}/g, 'if (authResult) {');
content = content.replace(/if \(authResult\.is_suspended\) \{[\s\S]*?return;\s*\}/g, '');

const loginCheck = `
    if (authResult) {
      if (authResult.is_suspended) {
        setLoading(false);
        alert("Hesabınız yöneticiniz tarafından askıya alınmıştır. Lütfen iletişime geçin.");
        return;
      }
`;

content = content.replace(
  /if \(authResult\) \{/,
  loginCheck
);

fs.writeFileSync(path, content);
