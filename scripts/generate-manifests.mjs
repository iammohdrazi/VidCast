import fs from 'node:fs';
import path from 'node:path';

/**
 * Regenerates animation index manifests from JSON files inside assets/animations/.
 * Safe to re-run after dropping in new animation JSON files.
 */
const ROOT = process.cwd();
const ANIM_ROOT = path.join(ROOT, 'assets', 'animations');

function indexFolder(subFolder, listKey) {
  const dir = path.join(ANIM_ROOT, subFolder);
  if (!fs.existsSync(dir)) return;
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json') && f !== 'manifest.json')
    .sort();

  const entries = files.map((file) => {
    const data = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf-8'));
    const base = {
      id: data.id,
      name: data.name,
      duration: data.duration,
      file: `animations/${subFolder}/${file}`
    };
    if (subFolder === 'character') {
      return {
        ...base,
        category: data.category ?? 'basic',
        loop: Boolean(data.loop),
        hasLocomotion: Boolean(data.locomotion)
      };
    }
    if (subFolder === 'element') {
      return { ...base, loop: Boolean(data.loop) };
    }
    return base;
  });

  const manifest = { schemaVersion: '1.0.0', [listKey]: entries };
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf-8');
  console.log(`Indexed ${entries.length} items -> assets/animations/${subFolder}/manifest.json`);
}

indexFolder('character', 'animations');
indexFolder('element', 'animations');
indexFolder('transitions', 'transitions');
