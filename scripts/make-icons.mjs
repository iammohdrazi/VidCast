import fs from 'node:fs';
import path from 'node:path';

/**
 * Verifies custom VidCast Windows app icons exist in build/icons/.
 * Both icon.png (256x256 RGBA) and icon.ico (multi-size 16..256) are pre-generated
 * in build/icons/ for electron-builder.
 */
const ROOT = process.cwd();
const iconPng = path.join(ROOT, 'build', 'icons', 'icon.png');
const iconIco = path.join(ROOT, 'build', 'icons', 'icon.ico');

if (!fs.existsSync(iconPng) || !fs.existsSync(iconIco)) {
  console.error('Missing build/icons/icon.png or build/icons/icon.ico.');
  process.exit(1);
}

const pngStat = fs.statSync(iconPng);
const icoStat = fs.statSync(iconIco);
console.log(`App icons verified: icon.png (${pngStat.size} B), icon.ico (${icoStat.size} B)`);
