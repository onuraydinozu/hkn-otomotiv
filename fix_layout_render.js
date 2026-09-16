const fs = require('fs');
const path = 'src/app/(dashboard)/layout.tsx';
let content = fs.readFileSync(path, 'utf8');

// The initial state for user needs to be handled via effect now if we want DB sync
// Actually, layout.tsx has a `useEffect` for `syncUser`. We can rely on that to kick them out if suspended.
// During render, we can just skip the DB lookup and use the cookie's role/permissions!

const renderLogic = `
  let userAvatar = "OA";
  let userFullName = "Yükleniyor...";
  let userRoleDesc = "Personel";

  if (typeof window !== "undefined") {
    const userMatch = document.cookie.match(/hkn_user=([^;]+)/);
    if (userMatch) {
      userFullName = decodeURIComponent(userMatch[1]);
      userAvatar = userFullName.substring(0, 2).toUpperCase();
      const roleMatch = document.cookie.match(/hkn_role=([^;]+)/);
      if (roleMatch && roleMatch[1] === "admin") {
         userRoleDesc = "Sistem Yöneticisi";
      }
    }
  }
`;

content = content.replace(
  /let userAvatar = "OA";[\s\S]*?\} catch \(e\) \{\}\n    \}\n  \}/,
  renderLogic.trim()
);

fs.writeFileSync(path, content);
