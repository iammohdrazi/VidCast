import fs from 'node:fs';
import path from 'node:path';

const required = [
  'build/icons/icon.png',
  'build/icons/icon.ico',
  'src/renderer/assets/logo.png'
];

let failed = false;
for (const rel of required) {
  const full = path.join(process.cwd(), rel);
  if (!fs.existsSync(full) || fs.statSync(full).size === 0) {
    console.error(`MISSING or empty logo file: ${rel}`);
    failed = true;
  }
}

if (failed) {
  process.exit(1);
}
console.log('Logo verification PASSED:', required.join(', '));
