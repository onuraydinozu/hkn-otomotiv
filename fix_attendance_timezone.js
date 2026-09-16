const fs = require('fs');
const path = 'src/app/actions/attendance.ts';
let content = fs.readFileSync(path, 'utf8');

// Replace today logic to use UTC+3 (Turkey Time)
content = content.replace(
  /const today = new Date\(\)\.toISOString\(\)\.split\("T"\)\[0\];/g,
  'const today = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().split("T")[0]; // Turkey Time (UTC+3)'
);

fs.writeFileSync(path, content);
