const fs = require('fs');
const path = 'src/app/globals.css';
let content = fs.readFileSync(path, 'utf8');

const newStyles = `
/* =========================================
   YENİ MODERN & KÖŞELİ (ANGULAR) GLASS THEME
   ========================================= */
@layer utilities {
  .liquid-mesh {
    background-color: #f1f5f9;
    background-image: 
      radial-gradient(at 0% 0%, rgba(15, 23, 42, 0.04) 0px, transparent 50%),
      radial-gradient(at 100% 100%, rgba(15, 23, 42, 0.06) 0px, transparent 50%),
      radial-gradient(at 50% 50%, rgba(226, 232, 240, 0.6) 0px, transparent 100%),
      linear-gradient(135deg, rgba(255,255,255,0.4) 0%, rgba(255,255,255,0) 100%);
  }

  .liquid-glass {
    background: rgba(255, 255, 255, 0.65);
    backdrop-filter: blur(24px) saturate(180%);
    -webkit-backdrop-filter: blur(24px) saturate(180%);
    border: 1px solid rgba(255, 255, 255, 0.8);
    border-bottom: 1px solid rgba(226, 232, 240, 0.6);
    border-right: 1px solid rgba(226, 232, 240, 0.6);
    box-shadow: 0 4px 6px -1px rgba(15, 23, 42, 0.05), 0 2px 4px -2px rgba(15, 23, 42, 0.03);
  }

  .liquid-glass-card {
    position: relative;
    background: rgba(255, 255, 255, 0.85);
    backdrop-filter: blur(20px) saturate(160%);
    -webkit-backdrop-filter: blur(20px) saturate(160%);
    border: 1px solid rgba(255, 255, 255, 1);
    border-bottom: 1px solid rgba(203, 213, 225, 0.4);
    box-shadow: 0 10px 15px -3px rgba(15, 23, 42, 0.05), 0 4px 6px -4px rgba(15, 23, 42, 0.02);
  }

  .liquid-glass-input {
    background: rgba(255, 255, 255, 0.7);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    border: 1px solid rgba(203, 213, 225, 0.8);
    border-radius: 0.15rem !important;
    transition: all 0.2s ease;
  }
  .liquid-glass-input:focus {
    background: rgba(255, 255, 255, 1);
    border-color: rgba(15, 23, 42, 0.6);
    box-shadow: 0 0 0 2px rgba(15, 23, 42, 0.1);
  }

  .liquid-glass-modal {
    background: rgba(255, 255, 255, 0.95);
    backdrop-filter: blur(30px) saturate(200%);
    -webkit-backdrop-filter: blur(30px) saturate(200%);
    border: 1px solid rgba(255, 255, 255, 1);
    box-shadow: 0 25px 50px -12px rgba(15, 23, 42, 0.25);
  }
  
  /* KÖŞELİ (ANGULAR) TASARIM ZORLAMASI */
  .rounded-xl, .rounded-2xl, .rounded-3xl, .rounded-lg, .rounded-md {
    border-radius: 0.25rem !important;
  }
}
`;

content = content.replace(/@layer utilities \{[\s\S]*?\}\s*@layer base \{/m, newStyles + '\n\n@layer base {');
fs.writeFileSync(path, content);
