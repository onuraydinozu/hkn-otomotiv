const fs = require('fs');
const path = 'src/app/(auth)/login/page.tsx';
let content = fs.readFileSync(path, 'utf8');

const loginCheck = `if (authResult.is_suspended) {
        setError("Hesabınız yöneticiniz tarafından askıya alınmıştır. Lütfen iletişime geçin.");
        setIsLoading(false);
        return;
      }`;

content = content.replace(
  /if \(authResult\.success\) \{/,
  `if (authResult.success) {
      ${loginCheck}`
);

fs.writeFileSync(path, content);
