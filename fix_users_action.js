const fs = require('fs');
const path = 'src/app/(dashboard)/admin/users/page.tsx';
let content = fs.readFileSync(path, 'utf8');

if (!content.includes('removeDeviceLock')) {
  content = content.replace(
    /import React, \{ useState, useEffect \} from "react";/,
    'import React, { useState, useEffect } from "react";\nimport { removeDeviceLock } from "@/app/actions/deviceLocks";'
  );
}

content = content.replace(
  /alert\("Cihaz kilidini kaldırmak için Supabase panelinden device_locks tablosundan silebilirsiniz."\);/,
  `
                               const res = await removeDeviceLock(u.fullName);
                               if (res.success) alert("Cihaz kilidi başarıyla kaldırıldı. Personel yeni telefondan giriş yapabilir.");
                               else alert("Hata: " + res.error);
  `
);

fs.writeFileSync(path, content);
