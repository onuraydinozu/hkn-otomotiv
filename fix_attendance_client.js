const fs = require('fs');
const path = 'src/app/(dashboard)/staff/attendance/page.tsx';
let content = fs.readFileSync(path, 'utf8');

const securityCheck = `
  // CANLI GÜVENLİK VE DONDURMA KONTROLÜ
  useEffect(() => {
    const checkSuspension = () => {
      const rawUser = document.cookie.split("; ").find((c) => c.startsWith("hkn_user="))?.split("=").slice(1).join("=");
      if (rawUser) {
        const decodedUser = decodeURIComponent(rawUser);
        const systemUsers = JSON.parse(localStorage.getItem("hkn_system_users") || "[]");
        const activeUser = systemUsers.find(u => u.fullName === decodedUser);
        
        if (activeUser && activeUser.is_suspended) {
          setStatus("ERROR");
          setMessage("Hesabınız yöneticiniz tarafından askıya alınmıştır. İşlem yapamazsınız.");
        }
      }
    };
    if (status === "SCANNING_QR") {
       checkSuspension();
    }
  }, [status]);
`;

content = content.replace(/const videoRef = useRef<HTMLVideoElement>\(null\);/, 'const videoRef = useRef<HTMLVideoElement>(null);\n' + securityCheck);
fs.writeFileSync(path, content);
