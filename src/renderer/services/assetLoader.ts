import type {
  AnimationManifestEntry,
  AssetLibrary,
  BackgroundManifestEntry,
  CharacterAnimationDef,
  CharacterManifestEntry,
  ElementAnimationDef,
  ElementManifestEntry,
  TransitionDef
} from '../types';

async function loadJson<T>(relPath: string): Promise<T> {
  if (window.vidcastAPI) {
    return window.vidcastAPI.readAssetJson<T>(relPath);
  }
  const res = await fetch(`./assets/${relPath}`);
  if (!res.ok) throw new Error(`Failed to fetch asset JSON: ${relPath}`);
  return (await res.json()) as T;
}

export function getAssetUrl(relPath: string): string {
  return `./assets/${relPath}`;
}

/**
 * Load all manifests and JSON animation definitions dynamically so new assets
 * require zero code changes.
 */
export async function loadAssetLibrary(): Promise<AssetLibrary> {
  const [charManifest, elManifest, bgManifest, charAnimManifest, elAnimManifest, transManifest] =
    await Promise.all([
      loadJson<{ characters: CharacterManifestEntry[] }>('characters/manifest.json'),
      loadJson<{ elements: ElementManifestEntry[] }>('elements/manifest.json'),
      loadJson<{ backgrounds: BackgroundManifestEntry[] }>('backgrounds/manifest.json'),
      loadJson<{ animations: AnimationManifestEntry[] }>('animations/character/manifest.json'),
      loadJson<{ animations: AnimationManifestEntry[] }>('animations/element/manifest.json'),
      loadJson<{ transitions: AnimationManifestEntry[] }>('animations/transitions/manifest.json')
    ]);

  const characterAnimations: Record<string, CharacterAnimationDef> = {};
  await Promise.all(
    charAnimManifest.animations.map(async (entry) => {
      const def = await loadJson<CharacterAnimationDef>(entry.file);
      characterAnimations[def.id] = def;
    })
  );

  const elementAnimations: Record<string, ElementAnimationDef> = {};
  await Promise.all(
    elAnimManifest.animations.map(async (entry) => {
      const def = await loadJson<ElementAnimationDef>(entry.file);
      elementAnimations[def.id] = def;
    })
  );

  const transitions = await Promise.all(
    transManifest.transitions.map((entry) => loadJson<TransitionDef>(entry.file))
  );

  return {
    characters: charManifest.characters,
    elements: elManifest.elements,
    backgrounds: bgManifest.backgrounds,
    characterAnimations,
    elementAnimations,
    transitions
  };
}
