import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const ASSETS = path.join(ROOT, 'assets');
const errors = [];

function readJson(rel) {
  const full = path.join(ASSETS, rel);
  if (!fs.existsSync(full)) {
    errors.push(`Missing JSON file: assets/${rel}`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(full, 'utf-8'));
  } catch (err) {
    errors.push(`Invalid JSON in assets/${rel}: ${err.message}`);
    return null;
  }
}

function assertExists(rel, context) {
  const full = path.join(ASSETS, rel);
  if (!fs.existsSync(full)) {
    errors.push(`Missing asset (${context}): assets/${rel}`);
  }
}

// 1. Validate characters manifest
const chars = readJson('characters/manifest.json');
if (chars) {
  if (!Array.isArray(chars.characters)) errors.push('characters/manifest.json: missing array');
  for (const c of chars.characters ?? []) {
    if (!c.id || !c.name || !c.status) errors.push(`Character entry invalid: ${JSON.stringify(c)}`);
    if (c.status === 'ready') {
      assertExists(c.fullSvg, `character:${c.id}`);
      assertExists(c.preview, `character:${c.id}`);
      for (const [partName, def] of Object.entries(c.parts ?? {})) {
        assertExists(def.file, `character:${c.id}:part:${partName}`);
        if (typeof def.pivot?.x !== 'number' || typeof def.pivot?.y !== 'number') {
          errors.push(`Invalid pivot on ${c.id}.${partName}`);
        }
      }
      if (!Array.isArray(c.variants) || c.variants.length < 3) {
        errors.push(`Character ${c.id} should define at least 3 outfit variants.`);
      }
      for (const v of c.variants ?? []) {
        assertExists(v.preview, `character:${c.id}:variant:${v.id}`);
      }
    }
  }
}

// 2. Validate elements manifest
const els = readJson('elements/manifest.json');
if (els) {
  if (!Array.isArray(els.elements) || els.elements.length < 25) {
    errors.push('elements/manifest.json: expected at least 25 elements.');
  }
  for (const el of els.elements ?? []) {
    assertExists(el.file, `element:${el.id}`);
    if (!['background', 'midground', 'ground', 'foreground'].includes(el.defaultLayer)) {
      errors.push(`Invalid defaultLayer on element ${el.id}: ${el.defaultLayer}`);
    }
  }
}

// 3. Validate backgrounds manifest
const bgs = readJson('backgrounds/manifest.json');
if (bgs) {
  const animated = (bgs.backgrounds ?? []).filter((b) => b.type === 'animated');
  if (animated.length < 2) errors.push('backgrounds/manifest.json: expected at least 2 animated sets.');
  for (const bg of bgs.backgrounds ?? []) {
    assertExists(bg.file, `background:${bg.id}`);
    assertExists(bg.preview, `background:${bg.id}`);
    for (const layer of bg.layers ?? []) {
      assertExists(layer.file, `background:${bg.id}:layer:${layer.id}`);
      if (typeof layer.scrollRatio !== 'number') {
        errors.push(`Missing numeric scrollRatio on ${bg.id}.${layer.id}`);
      }
    }
  }
}

// 4. Validate character animations
const cAnims = readJson('animations/character/manifest.json');
if (cAnims) {
  for (const entry of cAnims.animations ?? []) {
    const def = readJson(entry.file);
    if (!def) continue;
    if (!Array.isArray(def.keyframes) || def.keyframes.length < 2) {
      errors.push(`Character animation ${entry.id} must have >= 2 keyframes.`);
    }
    if (typeof def.duration !== 'number' || def.duration <= 0) {
      errors.push(`Character animation ${entry.id} has invalid duration.`);
    }
  }
}

// 5. Validate element animations & transitions
const eAnims = readJson('animations/element/manifest.json');
for (const entry of eAnims?.animations ?? []) {
  readJson(entry.file);
}
const trans = readJson('animations/transitions/manifest.json');
for (const entry of trans?.transitions ?? []) {
  readJson(entry.file);
}

// 6. Validate sample project
const samplePath = path.join(ROOT, 'examples', 'sample-project.vidcast');
if (!fs.existsSync(samplePath)) {
  errors.push('Missing examples/sample-project.vidcast');
} else {
  const sample = JSON.parse(fs.readFileSync(samplePath, 'utf-8'));
  if (sample.format !== 'vidcast' || !Array.isArray(sample.segments) || sample.segments.length === 0) {
    errors.push('examples/sample-project.vidcast failed schema check.');
  }
}

if (errors.length > 0) {
  console.error(`Asset validation FAILED (${errors.length} error(s)):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log('Asset validation PASSED: all manifests, SVGs, animation JSONs, and sample project are valid.');
