import fs from 'fs';
import path from 'path';
import { globSync } from 'glob';

const files = globSync('{server,packages,pages}/**/*.{ts,vue,js}');

for (const file of files) {
  let content = fs.readFileSync(file, 'utf-8');
  let changed = false;
  
  content = content.replace(/(from\s+['"])(@nui\/[^'"]+)(['"])/g, (match, p1, p2, p3) => {
    if (!p2.endsWith('.vue') && !p2.endsWith('.ts') && !p2.endsWith('.js') && p2.split('/').length > 2) {
      changed = true;
      return `${p1}${p2}.ts${p3}`;
    }
    return match;
  });
  
  if (changed) {
    fs.writeFileSync(file, content);
    console.log(`Updated ${file}`);
  }
}
