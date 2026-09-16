const fs = require('fs');
const path = 'src/app/(dashboard)/staff/counter/page.tsx';
let content = fs.readFileSync(path, 'utf8');

// The problematic replacement was:
// hkn_sku: sku,
// turned into:
// (activePart.sku || activePart.hkn_sku || ""): sku,

content = content.replace(/\(activePart\.sku \|\| activePart\.hkn_sku \|\| ""\): sku/g, 'hkn_sku: sku');
content = content.replace(/\(p\.sku \|\| p\.hkn_sku \|\| ""\): sku/g, 'hkn_sku: sku');
content = content.replace(/\(activePart\.sku \|\| activePart\.hkn_sku \|\| ""\): activePart\.hkn_sku/g, 'hkn_sku: activePart.hkn_sku');

fs.writeFileSync(path, content);
