const fs = require('fs');
const path = 'src/app/(dashboard)/layout.tsx';
let content = fs.readFileSync(path, 'utf8');

const syncUserFunc = `
  const syncUser = () => {
    const raw = document.cookie.split("; ").find((c) => c.startsWith("hkn_user="))?.split("=").slice(1).join("=");
    if (raw) {
      const decodedUser = decodeURIComponent(raw);
      setUsername(decodedUser);
      
      // CANLI YETKİ VE DURUM KONTROLÜ
      if (decodedUser !== "Onur Aydın") {
        try {
          const systemUsers = JSON.parse(localStorage.getItem("hkn_system_users") || "[]");
          const activeUser = systemUsers.find(u => u.fullName === decodedUser);
          
          if (!activeUser || activeUser.is_suspended) {
             // Kullanıcı silinmiş veya dondurulmuş -> Sistemden at
             document.cookie = "hkn_user=; path=/; max-age=0";
             window.location.href = "/login";
             return;
          }
          
          if (activeUser.permissions) {
             setPermissions(activeUser.permissions);
          }
        } catch(e) {}
      }
    }
  };
`;

content = content.replace(/const syncUser = \(\) => \{[\s\S]*?\};\s*$/, syncUserFunc);
fs.writeFileSync(path, content);
