import type {
  AssetLibrary,
  AudioTrackItem,
  CharacterStageItem,
  ElementStageItem,
  Segment,
  StageItem,
  TextStageItem,
  TransitionDef,
  VidCastProject
} from '../../types';
import { createId } from '../../utils/id';
import type { ScenePlan, ScriptToVideoOptions } from './types';

function mapTransitionEffect(transitionId: string): TransitionDef['effect'] {
  const lower = transitionId.toLowerCase();
  if (lower.includes('dissolve')) return 'cross_dissolve';
  if (lower.includes('slide')) return 'slide';
  if (lower.includes('wipe')) return 'wipe';
  if (lower.includes('push')) return 'push';
  if (lower.includes('zoom')) return 'zoom';
  return 'fade';
}

function getCharacterXPositions(count: number, anchor: string): number[] {
  const base =
    anchor === 'left' ? 380 : anchor === 'right' ? 880 : anchor === 'offscreenLeft' ? -120 : anchor === 'offscreenRight' ? 1400 : 620;
  if (count === 1) return [base];
  const spacing = 190;
  const start = Math.max(220, Math.min(800, base - ((count - 1) * spacing) / 2));
  return Array.from({ length: count }, (_, idx) => Math.min(1080, start + idx * spacing));
}

function getElementX(position: string, index: number): number {
  const jitter = (index % 3) * 70 - 35;
  switch (position) {
    case 'left':
      return 240 + jitter;
    case 'center':
      return 640 + jitter;
    case 'top':
      return 640 + jitter;
    case 'background':
      return 920 + jitter;
    case 'right':
    default:
      return 980 + jitter;
  }
}

/**
 * Deterministic Plan-to-Project compiler.
 * Converts a validated ScenePlan into a full editable `.vidcast` VidCastProject.
 */
export function compileScenePlanToProject(
  plan: ScenePlan,
  library: AssetLibrary,
  options: ScriptToVideoOptions
): VidCastProject {
  const segments: Segment[] = plan.scenes.map((scene, sIdx) => {
    const items: StageItem[] = [];
    const audio: AudioTrackItem[] = [];
    let zCursor = 10;

    // 1. Place Characters (non-overlapping spacing on ground line y=445)
    let actorGlobalIndex = 0;
    let hasLocomotion = false;
    for (const chGroup of scene.characters) {
      const charDef = library.characters.find((c) => c.id === chGroup.id) ?? library.characters[0];
      if (!charDef) continue;
      const xs = getCharacterXPositions(chGroup.count, chGroup.position);
      const variants = charDef.variants;

      for (let i = 0; i < chGroup.count; i++) {
        const actorRef = `actor_${actorGlobalIndex}`;
        const matchingActions = scene.actions.filter((a) => a.actorRef === actorRef);
        const animations =
          matchingActions.length > 0
            ? matchingActions.map((act) => {
                const def = library.characterAnimations[act.animationId];
                if (def?.locomotion) hasLocomotion = true;
                return {
                  id: createId('anim'),
                  animationId: def ? def.id : 'idle',
                  startTime: act.startSec,
                  duration: Math.min(scene.durationSec, act.durationSec),
                  speed: 1,
                  loop: act.loop,
                  crossfadeDuration: 0.25
                };
              })
            : [
                {
                  id: createId('anim'),
                  animationId: 'idle',
                  startTime: 0,
                  duration: scene.durationSec,
                  speed: 1,
                  loop: true,
                  crossfadeDuration: 0.25
                }
              ];

        const variant =
          variants.find((v) => v.id === chGroup.outfitVariant) ??
          variants[actorGlobalIndex % Math.max(1, variants.length)];

        const charItem: CharacterStageItem = {
          id: createId('char'),
          kind: 'character',
          name: `${charDef.name}${chGroup.count > 1 ? ` ${i + 1}` : ''}`,
          characterId: charDef.id,
          variantId: variant?.id ?? 'classic',
          x: xs[i] ?? 640,
          y: 445,
          scale: 0.56,
          rotation: 0,
          opacity: 1,
          flipX: chGroup.facing === 'left',
          layer: 'ground',
          zIndex: zCursor++,
          startTime: 0,
          duration: scene.durationSec,
          animations
        };
        items.push(charItem);
        actorGlobalIndex += 1;
      }
    }

    // 2. Place Elements
    scene.elements.forEach((elSpec, eIdx) => {
      const elDef = library.elements.find((e) => e.id === elSpec.id);
      if (!elDef) return;
      for (let i = 0; i < elSpec.count; i++) {
        const elItem: ElementStageItem = {
          id: createId('el'),
          kind: 'element',
          name: elDef.name,
          elementId: elDef.id,
          x: getElementX(elSpec.position, eIdx + i),
          y: elSpec.layer === 'background' ? 200 : elSpec.position === 'top' ? 140 : 420,
          scale: elSpec.layer === 'midground' ? 0.95 : 0.85,
          rotation: 0,
          opacity: 1,
          flipX: false,
          layer: elSpec.layer,
          zIndex: elSpec.layer === 'midground' ? 4 : zCursor++,
          startTime: 0,
          duration: scene.durationSec,
          movesWithGround: elDef.movesWithGround && elSpec.layer === 'ground',
          animationId: elSpec.animation,
          animationSpeed: 1,
          animationLoop: true
        };
        items.push(elItem);
      }
    });

    // 3. Captions
    if (options.captionsEnabled && scene.caption.text.trim()) {
      const capItem: TextStageItem = {
        id: createId('cap'),
        kind: 'text',
        name: `Caption ${sIdx + 1}`,
        text: scene.caption.text.slice(0, 88),
        x: 640,
        y: 635,
        scale: 1,
        rotation: 0,
        opacity: 1,
        flipX: false,
        layer: 'foreground',
        zIndex: 90,
        startTime: scene.caption.startSec,
        duration: Math.min(scene.durationSec, scene.caption.durationSec),
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: 26,
        color: '#f8fafc',
        bgColor: 'rgba(15, 23, 42, 0.86)',
        effect: 'fade',
        isSpeechBubble: false,
        attachedToCharacterId: null
      };
      items.push(capItem);
    }

    // 4. SFX & Optional Music
    for (const sfx of scene.sfx) {
      audio.push({
        id: createId('sfx'),
        name: sfx.id,
        type: 'sfx',
        filePath: `assets/audio/sfx/${sfx.id}.wav`,
        startTime: sfx.startSec,
        duration: 1.0,
        volume: sfx.volume,
        fadeIn: 0,
        fadeOut: 0.1
      });
    }

    const bgEntry =
      library.backgrounds.find((b) => b.id === scene.background.id) ?? library.backgrounds[0];

    return {
      id: createId('seg'),
      name: `Scene ${sIdx + 1} — ${scene.summary.slice(0, 26)}`,
      duration: scene.durationSec,
      backgroundId: bgEntry?.id ?? 'scrolling_city',
      syncWalkToBackground: hasLocomotion && scene.background.animated,
      manualScrollSpeed: null,
      transitionOut: {
        type: mapTransitionEffect(scene.transitionToNext.id),
        duration: scene.transitionToNext.durationSec
      },
      items,
      audio
    };
  });

  return {
    format: 'vidcast',
    version: '1.0.0',
    name: plan.title || 'Script to Video Project',
    aspectRatio: plan.aspectRatio,
    fps: 30,
    segments
  };
}
