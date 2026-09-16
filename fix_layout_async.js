const fs = require('fs');
const path = 'src/app/(dashboard)/layout.tsx';
let content = fs.readFileSync(path, 'utf8');

// replace the manual localStorage with getSystemUsers
content = content.replace(
  /const systemUsers = JSON\.parse\(localStorage\.getItem\("hkn_system_users"\) \|\| "\[\]"\);/g,
  'const systemUsers = await getSystemUsers();'
);

// We need to import getSystemUsers if it's not imported
if (!content.includes('getSystemUsers')) {
  content = content.replace(
    /import \{ usePathname, useRouter \} from "next\/navigation";/,
    'import { usePathname, useRouter } from "next/navigation";\nimport { getSystemUsers } from "@/lib/app-state";'
  );
}

// Since it's inside useEffect, we need to wrap in async function
content = content.replace(
  /const syncUser = \(\) => \{([\s\S]*?)\};/,
  'const syncUser = async () => {$1};'
);

fs.writeFileSync(path, content);
