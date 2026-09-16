const fs = require('fs');
const path = 'src/app/(dashboard)/layout.tsx';
let content = fs.readFileSync(path, 'utf8');

const syncUserNew = `
    const syncUser = () => {
      setPermissions(readPermissionsCookie());
      setUserRole(readRoleCookie());
      setUserInitials(readUserCookie());
      
      // CANLI YETKİ VE DURUM KONTROLÜ
      const rawUser = document.cookie.split("; ").find((c) => c.startsWith("hkn_user="))?.split("=").slice(1).join("=");
      if (rawUser) {
        const decodedUser = decodeURIComponent(rawUser);
        if (decodedUser !== "Onur Aydın") {
          try {
            const systemUsers = JSON.parse(localStorage.getItem("hkn_system_users") || "[]");
            const activeUser = systemUsers.find(u => u.fullName === decodedUser);
            
            if (!activeUser || activeUser.is_suspended) {
               document.cookie = "hkn_user=; path=/; max-age=0";
               window.location.href = "/login";
               return;
            }
            if (activeUser.permissions) {
               setPermissions(activeUser.permissions);
            }
            if (activeUser.role) {
               setUserRole(activeUser.role);
            }
          } catch(e) {}
        }
      }
    };
`;

content = content.replace(/const syncUser = \(\) => \{[\s\S]*?setUserInitials\(readUserCookie\(\)\);\s*\};/, syncUserNew);
fs.writeFileSync(path, content);
