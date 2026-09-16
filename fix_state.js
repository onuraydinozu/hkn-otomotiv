const fs = require('fs');
const path = 'src/app/(dashboard)/layout.tsx';
let content = fs.readFileSync(path, 'utf8');

if (!content.includes('const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);')) {
  content = content.replace(
    /const \[userRole, setUserRole\] = useState<string>\("staff"\);/,
    'const [userRole, setUserRole] = useState<string>("staff");\n  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);'
  );
  fs.writeFileSync(path, content);
}
