const fs = require('fs');
const path = 'src/app/(auth)/login/page.tsx';
let content = fs.readFileSync(path, 'utf8');

const loginCheck = `
    if (!authResult) {
      setTimeout(() => {
        setLoading(false);
        setError("Geçersiz e-posta veya parola. Lütfen yöneticinizden yetki alınız.");
      }, 300);
      return;
    }
    
    if (authResult.is_suspended) {
      setTimeout(() => {
        setLoading(false);
        setError("Hesabınız yöneticiniz tarafından askıya alınmıştır!");
      }, 300);
      return;
    }
`;

content = content.replace(
  /if \(\!authResult\) \{[\s\S]*?return;\s*\}/,
  loginCheck
);

fs.writeFileSync(path, content);
