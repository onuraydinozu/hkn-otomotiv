const fs = require('fs');
const path = 'src/app/(dashboard)/admin/users/page.tsx';
let content = fs.readFileSync(path, 'utf8');

if (!content.includes('updateSystemUser')) {
  content = content.replace(
    /saveSystemUser,/,
    'saveSystemUser,\n  updateSystemUser,'
  );
}

content = content.replace(
  /saveSystemUser\(updatedUser\);/g,
  'updateSystemUser(updatedUser);'
);

fs.writeFileSync(path, content);
