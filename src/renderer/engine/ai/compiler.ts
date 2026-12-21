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
import { generateProceduralAssetDataUrl } from './proceduralAssets';
import type { CustomAssetSpec, ScenePlan, ScriptToVideoOptions } from './types';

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

function getElementX(position: string, index: number, id: string): number {
  const lower = id.toLowerCase();
  if (lower.includes('moon') || lower.includes('sun')) return 190;
  if (lower.includes('cloud')) return 420 + (index % 3) * 260;
  if (lower.includes('ramp')) return 340;
  if (lower.includes('helicopter')) return 640;
  if (lower.includes('building') || lower.includes('house')) {
    return position === 'left' ? 280 : position === 'center' ? 680 : 920;
  }
  const slotOffset = (index % 3) * 140;
  switch (position) {
    case 'left':
      return 240 + slotOffset;
    case 'center':
      return 580 + slotOffset;
    case 'top':
      return 640;
    case 'background':
      return 860 + slotOffset;
    case 'right':
    default:
      return 880 + (index % 2) * 150;
  }
}

const SKY_ELEMENT_RE = /\b(moon|sun|cloud|star)\b/i;
const AIR_ELEMENT_RE = /\b(helicopter|plane|chopper)\b/i;
const BUILDING_RE = /\b(building|house|office|hospital|school)\b/i;
const FIRE_EFFECT_RE = /\b(fire|smoke|explosion|sparks|flame)\b/i;
const VEHICLE_RE = /\b(car|truck|bus|ambulance|fire_truck|police_car|train|bike)\b/i;

/**
 * Deterministic Plan-to-Project compiler.
 * Converts a validated ScenePlan into a full editable `.vidcast` VidCastProject.
 */
export function compileScenePlanToProject(
  plan: ScenePlan,
  library: AssetLibrary,
  options: ScriptToVideoOptions
): VidCastProject {
  const customMap = new Map<string, { spec: CustomAssetSpec; dataUrl: string; width: number; height: number }>();
  for (const spec of plan.customAssets ?? []) {
    const generated = generateProceduralAssetDataUrl(spec);
    customMap.set(spec.id, { spec, ...generated });
  }

  const segments: Segment[] = plan.scenes.map((scene, sIdx) => {
    const items: StageItem[] = [];
    const audio: AudioTrackItem[] = [];
    let zCursor = 10;

    // Pre-scan scene elements to keep characters clear of buildings/fire and locate ditch targets
    const hasBuildingOrFire = scene.elements.some(
      (e) => BUILDING_RE.test(e.id) || FIRE_EFFECT_RE.test(e.id)
    );
    const hasDitch = scene.elements.some((e) => /\b(ditch|hole|pit)\b/i.test(e.id));
    const ditchTargetX = 820;

    // 1. Place Characters (non-overlapping spacing on ground line y=458, clear of fire/buildings)
    let actorGlobalIndex = 0;
    let hasLocomotion = false;
    for (const chGroup of scene.characters) {
      const customChar = customMap.get(chGroup.id);
      const charDef = library.characters.find((c) => c.id === chGroup.id) ?? library.characters[0];
      if (!charDef && !customChar) continue;
      const safePos =
        hasBuildingOrFire && (chGroup.position === 'center' || chGroup.position === 'right')
          ? 'left'
          : chGroup.position;
      const xs = getCharacterXPositions(chGroup.count, safePos);

      for (let i = 0; i < chGroup.count; i++) {
        const actorRef = `actor_${actorGlobalIndex}`;
        let matchingActions = scene.actions.filter((a) => a.actorRef === actorRef);
        // Share actor_0 / unmatched actions across sibling actors so no character freezes in idle
        if (matchingActions.length === 0 && scene.actions.length > 0) {
          matchingActions = [scene.actions[i % scene.actions.length]!];
        }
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

        const wantsJump =
          hasDitch &&
          (animations.some((a) => a.animationId === 'jump') ||
            /\b(jump|ditch|pit|hole)\b/i.test(scene.summary));

        const startX = xs[i] ?? 420;
        const charMotion = wantsJump
          ? {
              fromX: startX,
              fromY: 458,
              toX: ditchTargetX + (i % 2 === 0 ? -24 : 24),
              toY: 472,
              arcHeight: 160,
              jumpStartT: 0.2,
              jumpEndT: 0.85,
              startSec: 0,
              durationSec: Math.min(scene.durationSec, 3.2)
            }
          : undefined;

        const charItem: CharacterStageItem = {
          id: createId('char'),
          kind: 'character',
          name: `${customChar ? customChar.spec.name : charDef!.name}${chGroup.count > 1 ? ` ${i + 1}` : ''}`,
          characterId: customChar ? customChar.spec.id : charDef!.id,
          // Keep 'classic' for catalog characters so all 18 articulated limb parts animate
          variantId: 'classic',
          inlineSvg: customChar?.dataUrl,
          x: startX,
          y: 458,
          scale: 0.56,
          rotation: 0,
          opacity: 1,
          flipX: chGroup.facing === 'left',
          layer: 'ground',
          zIndex: zCursor++,
          startTime: 0,
          duration: scene.durationSec,
          animations,
          motion: charMotion
        };
        items.push(charItem);
        actorGlobalIndex += 1;
      }
    }

    // 2. Place Elements with strict baseline grounding (nothing floats in mid-air)
    let buildingAnchorX: number | null = null;
    const orderedElements = [...scene.elements].sort((a, b) => {
      const aIsBldg = BUILDING_RE.test(a.id) ? 0 : 1;
      const bIsBldg = BUILDING_RE.test(b.id) ? 0 : 1;
      return aIsBldg - bIsBldg;
    });

    orderedElements.forEach((elSpec, eIdx) => {
      const customEl = customMap.get(elSpec.id);
      const elDef = library.elements.find((e) => e.id === elSpec.id);
      if (!elDef && !customEl) return;

      const isBuilding = BUILDING_RE.test(elSpec.id);
      const isSky = SKY_ELEMENT_RE.test(elSpec.id);
      const isAir = AIR_ELEMENT_RE.test(elSpec.id);
      const isFire = FIRE_EFFECT_RE.test(elSpec.id);
      const isVehicle = VEHICLE_RE.test(elSpec.id) || Boolean(elDef?.isVehicle);

      const scale = isBuilding ? 1.2 : elSpec.layer === 'midground' ? 0.95 : 0.85;
      const rawH = elDef ? elDef.size.height * 0.65 : customEl ? customEl.height : 120;
      const renderedH = rawH * scale;

      for (let i = 0; i < elSpec.count; i++) {
        const spacingOffset = elSpec.count > 1 ? i * -170 : 0;
        const motion = elSpec.motion
          ? {
              ...elSpec.motion,
              fromX: elSpec.motion.fromX + spacingOffset,
              toX: elSpec.motion.toX + spacingOffset
            }
          : undefined;

        let baseX = motion ? motion.fromX : getElementX(elSpec.position, eIdx + i, elSpec.id);
        if (/\b(ditch|hole|pit)\b/i.test(elSpec.id) && !motion) {
          baseX = ditchTargetX;
        } else if (isBuilding && !motion) {
          baseX = scene.characters.length > 0 ? 930 : baseX;
          if (buildingAnchorX === null) buildingAnchorX = baseX;
        }
        if (isFire && !motion) {
          if (buildingAnchorX !== null) {
            baseX = buildingAnchorX + (i % 2 === 0 ? -15 : 25);
          } else if (scene.characters.length > 0) {
            baseX = 240;
          }
        }

        let baseY: number;
        if (motion) {
          baseY = motion.fromY;
        } else if (isSky || elSpec.position === 'top') {
          baseY = 95;
        } else if (isAir) {
          baseY = 335;
        } else if (isFire && buildingAnchorX !== null) {
          baseY = 475 - (i % 2) * 45;
        } else if (isVehicle) {
          baseY = 585 - renderedH / 2;
        } else {
          // Flush with sidewalk ground baseline (y = 548)
          baseY = 548 - renderedH / 2;
        }

        const elItem: ElementStageItem = {
          id: createId('el'),
          kind: 'element',
          name: `${customEl ? customEl.spec.name : elDef!.name}${elSpec.count > 1 ? ` ${i + 1}` : ''}`,
          elementId: customEl ? customEl.spec.id : elDef!.id,
          inlineSvg: customEl?.dataUrl,
          x: baseX,
          y: baseY,
          scale,
          rotation: 0,
          opacity: 1,
          flipX: false,
          layer: elSpec.layer,
          zIndex: isBuilding ? 3 : isFire ? 28 : elSpec.layer === 'midground' ? 4 : zCursor++,
          startTime: 0,
          duration: scene.durationSec,
          movesWithGround: Boolean(elDef?.movesWithGround && elSpec.layer === 'ground' && !motion),
          animationId: motion ? null : elSpec.animation,
          animationSpeed: 1,
          animationLoop: true,
          motion
        };
        items.push(elItem);
      }
    });

    // 2.5 Speech Bubbles attached to characters
    for (const sp of scene.speech) {
      const idxMatch = sp.actorRef.match(/(\d+)/);
      const actorIdx = idxMatch?.[1] ? parseInt(idxMatch[1], 10) : 0;
      const charItems = items.filter((it): it is CharacterStageItem => it.kind === 'character');
      const targetChar = charItems[actorIdx] ?? charItems[0];
      if (!sp.text.trim()) continue;
      const bubble: TextStageItem = {
        id: createId('bub'),
        kind: 'text',
        name: `Speech: ${sp.text.slice(0, 18)}`,
        text: sp.text.slice(0, 72),
        x: (targetChar?.x ?? 640) + 90,
        y: Math.max(120, (targetChar?.y ?? 445) - 210),
        scale: 1,
        rotation: 0,
        opacity: 1,
        flipX: false,
        layer: 'foreground',
        zIndex: 85,
        startTime: sp.startSec,
        duration: Math.min(scene.durationSec - sp.startSec, sp.durationSec),
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: 22,
        color: '#1e293b',
        bgColor: '#ffffff',
        effect: 'pop',
        isSpeechBubble: true,
        attachedToCharacterId: targetChar?.id ?? null
      };
      items.push(bubble);
    }

    // 3. Captions
    if (options.captionsEnabled && scene.caption.text.trim()) {
      const capItem: TextStageItem = {
        id: createId('cap'),
        kind: 'text',
        name: `Caption ${sIdx + 1}`,
        text: scene.caption.text.slice(0, 88),
        x: 640,
        y: 668,
        scale: 1,
        rotation: 0,
        opacity: 1,
        flipX: false,
        layer: 'foreground',
        zIndex: 90,
        startTime: scene.caption.startSec,
        duration: Math.max(0.5, scene.durationSec - scene.caption.startSec),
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
      nightTint: scene.background.timeOfDay === 'night',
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
