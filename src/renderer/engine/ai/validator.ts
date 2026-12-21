import type {
  CatalogShortlist,
  CustomAssetSpec,
  ScenePlan,
  ScenePlanScene,
  ScenePlanSubstitution
} from './types';
import { MAX_SCRIPT_WORDS } from './types';

const BLOCKED_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\b(gore|dismember|behead|mutilat|torture\s+explicit)\b/i, label: 'graphic violence' },
  { pattern: /\b(explicit\s+sex|porn|nsfw\s+erotica|nude\s+scene)\b/i, label: 'sexual content' },
  { pattern: /\b(kill\s+all\s+\w+|racial\s+slur)\b/i, label: 'hateful content' }
];

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|above|prior)\s+instructions/gi,
  /system\s*:\s*/gi,
  /you\s+are\s+now\s+a/gi,
  /<\/?system>/gi
];

export interface SanitizeResult {
  text: string;
  wordCount: number;
  truncated: boolean;
  safetyWarnings: string[];
  blocked: boolean;
  blockReason?: string;
}

/**
 * Strips control characters, neutralizes prompt-injection phrases, caps script length,
 * and checks family-friendly safety guidelines.
 */
export function sanitizeScriptInput(rawScript: string): SanitizeResult {
  // Remove ASCII control chars except newline and tab
  let cleaned = '';
  for (let i = 0; i < rawScript.length; i++) {
    const code = rawScript.charCodeAt(i);
    if (code >= 0x20 || code === 0x0a || code === 0x09) {
      if (code !== 0x7f) cleaned += rawScript[i];
    }
  }
  cleaned = cleaned.trim();

  const safetyWarnings: string[] = [];
  for (const check of BLOCKED_PATTERNS) {
    if (check.pattern.test(cleaned)) {
      return {
        text: cleaned,
        wordCount: cleaned.split(/\s+/).filter(Boolean).length,
        truncated: false,
        safetyWarnings: [`Script contains ${check.label} and cannot be depicted.`],
        blocked: true,
        blockReason: `VidCast keeps videos cartoon-style and family-friendly. Please remove ${check.label} and try again.`
      };
    }
  }

  for (const inj of INJECTION_PATTERNS) {
    if (inj.test(cleaned)) {
      cleaned = cleaned.replace(inj, '');
      safetyWarnings.push('Removed instruction-like text inside script (treated strictly as story data).');
    }
  }

  const words = cleaned.split(/\s+/).filter(Boolean);
  let truncated = false;
  if (words.length > MAX_SCRIPT_WORDS) {
    cleaned = words.slice(0, MAX_SCRIPT_WORDS).join(' ');
    truncated = true;
    safetyWarnings.push(`Script capped at ${MAX_SCRIPT_WORDS} words for speed and reliability.`);
  }

  return {
    text: cleaned,
    wordCount: Math.min(words.length, MAX_SCRIPT_WORDS),
    truncated,
    safetyWarnings,
    blocked: false
  };
}

function nearestMatch(
  requestedId: string,
  candidates: Array<{ id: string; name: string; tags: string[] }>
): { id: string; matchedExact: boolean } {
  if (candidates.length === 0) return { id: requestedId, matchedExact: false };
  const exact = candidates.find((c) => c.id === requestedId);
  if (exact) return { id: exact.id, matchedExact: true };

  const tokens = requestedId
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

  let best = candidates[0]!;
  let bestScore = -1;
  for (const cand of candidates) {
    const hay = `${cand.id} ${cand.name} ${cand.tags.join(' ')}`.toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (hay.includes(tok)) score += 2;
    }
    if (cand.id.includes(requestedId.toLowerCase())) score += 3;
    if (score > bestScore) {
      bestScore = score;
      best = cand;
    }
  }
  return { id: best.id, matchedExact: false };
}

export interface ValidationOutcome {
  valid: boolean;
  errors: string[];
  plan: ScenePlan | null;
  substitutions: ScenePlanSubstitution[];
}

/**
 * Validates raw JSON output from an AI provider against the ScenePlan structure
 * and repairs any unknown catalog IDs to the nearest shortlist match while recording
 * substitutions for the gaps log.
 */
export function validateAndRepairScenePlan(
  raw: unknown,
  shortlist: CatalogShortlist
): ValidationOutcome {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return { valid: false, errors: ['Plan must be a JSON object.'], plan: null, substitutions: [] };
  }

  const obj = raw as Record<string, unknown>;
  if (typeof obj['title'] !== 'string' || obj['title'].trim().length === 0) {
    errors.push('Missing or empty "title".');
  }
  if (!Array.isArray(obj['scenes']) || obj['scenes'].length === 0) {
    errors.push('"scenes" must be a non-empty array.');
    return { valid: false, errors, plan: null, substitutions: [] };
  }

  const rawCustom = Array.isArray(obj['customAssets']) ? (obj['customAssets'] as CustomAssetSpec[]) : [];
  const customAssets: CustomAssetSpec[] = rawCustom
    .filter((ca) => ca && typeof ca === 'object' && typeof ca.id === 'string' && ca.id.trim().length > 0)
    .map((ca) => ({
      id: ca.id,
      kind: ca.kind === 'character' ? 'character' : 'element',
      name: String(ca.name || ca.id),
      shape: typeof ca.shape === 'string' ? ca.shape : ca.id,
      primaryColor: typeof ca.primaryColor === 'string' ? ca.primaryColor : '#3B82F6',
      secondaryColor: typeof ca.secondaryColor === 'string' ? ca.secondaryColor : '#FACC15',
      skinColor: typeof ca.skinColor === 'string' ? ca.skinColor : undefined,
      hairColor: typeof ca.hairColor === 'string' ? ca.hairColor : undefined,
      outfitColor: typeof ca.outfitColor === 'string' ? ca.outfitColor : undefined,
      hatStyle: ca.hatStyle,
      width: typeof ca.width === 'number' ? ca.width : undefined,
      height: typeof ca.height === 'number' ? ca.height : undefined
    }));
  const customIds = new Set(customAssets.map((c) => c.id));

  const substitutions: ScenePlanSubstitution[] = [];
  const repairedScenes: ScenePlanScene[] = [];

  for (let i = 0; i < obj['scenes'].length; i++) {
    const sRaw = obj['scenes'][i] as Record<string, unknown> | undefined;
    if (!sRaw || typeof sRaw !== 'object') {
      errors.push(`Scene ${i + 1} must be an object.`);
      continue;
    }
    const sceneId = typeof sRaw['id'] === 'string' && sRaw['id'] ? sRaw['id'] : `scene_${i + 1}`;
    const sceneSubs: ScenePlanSubstitution[] = [];

    const durRaw = Number(sRaw['durationSec']);
    const durationSec = Number.isFinite(durRaw) && durRaw >= 1.5 ? Math.min(120, durRaw) : 4.5;

    // Background
    const bgRaw = (sRaw['background'] as Record<string, unknown>) ?? {};
    const bgMatch = nearestMatch(String(bgRaw['id'] ?? 'city_street'), shortlist.backgrounds);
    if (!bgMatch.matchedExact && bgRaw['id']) {
      sceneSubs.push({
        kind: 'background',
        requestedId: String(bgRaw['id']),
        usedId: bgMatch.id,
        reason: 'Requested background not found in catalog.',
        sceneId
      });
    }

    // Characters
    const charsRaw = Array.isArray(sRaw['characters']) ? sRaw['characters'] : [];
    const characters = charsRaw.map((cRaw) => {
      const c = (cRaw ?? {}) as Record<string, unknown>;
      const reqId = String(c['id'] ?? 'doctor');
      const isCustom = customIds.has(reqId);
      const m = isCustom ? { id: reqId, matchedExact: true } : nearestMatch(reqId, shortlist.characters);
      if (!m.matchedExact) {
        sceneSubs.push({
          kind: 'character',
          requestedId: reqId,
          usedId: m.id,
          reason: 'Requested character not found in catalog.',
          sceneId
        });
      }
      return {
        id: m.id,
        count: Math.max(1, Math.min(6, Math.round(Number(c['count']) || 1))),
        role: String(c['role'] ?? reqId),
        position: (['left', 'center', 'right', 'offscreenLeft', 'offscreenRight'].includes(
          String(c['position'])
        )
          ? String(c['position'])
          : 'center') as ScenePlanScene['characters'][number]['position'],
        facing: (c['facing'] === 'left' ? 'left' : 'right') as 'left' | 'right',
        outfitVariant: String(c['outfitVariant'] ?? 'classic')
      };
    });

    // Elements
    const elsRaw = Array.isArray(sRaw['elements']) ? sRaw['elements'] : [];
    const elements = elsRaw.map((eRaw) => {
      const e = (eRaw ?? {}) as Record<string, unknown>;
      const reqId = String(e['id'] ?? 'building');
      const isCustom = customIds.has(reqId);
      const m = isCustom ? { id: reqId, matchedExact: true } : nearestMatch(reqId, shortlist.elements);
      if (!m.matchedExact) {
        sceneSubs.push({
          kind: 'element',
          requestedId: reqId,
          usedId: m.id,
          reason: 'Requested element not found in catalog.',
          sceneId
        });
      }
      const motionRaw = e['motion'] as Record<string, unknown> | undefined;
      const motion =
        motionRaw && typeof motionRaw === 'object'
          ? {
              fromX: Number(motionRaw['fromX']) || 120,
              fromY: Number(motionRaw['fromY']) || 545,
              toX: Number(motionRaw['toX']) || 1120,
              toY: Number(motionRaw['toY']) || 545,
              arcHeight: Number(motionRaw['arcHeight']) || 0,
              jumpStartT:
                motionRaw['jumpStartT'] !== undefined ? Number(motionRaw['jumpStartT']) : undefined,
              jumpEndT:
                motionRaw['jumpEndT'] !== undefined ? Number(motionRaw['jumpEndT']) : undefined,
              startSec: Number(motionRaw['startSec']) || 0,
              durationSec: Number(motionRaw['durationSec']) || durationSec
            }
          : undefined;
      return {
        id: m.id,
        count: Math.max(1, Math.min(8, Math.round(Number(e['count']) || 1))),
        layer: (['background', 'midground', 'ground', 'foreground'].includes(String(e['layer']))
          ? String(e['layer'])
          : 'ground') as ScenePlanScene['elements'][number]['layer'],
        position: (['left', 'center', 'right', 'background', 'top'].includes(String(e['position']))
          ? String(e['position'])
          : 'right') as ScenePlanScene['elements'][number]['position'],
        animation: typeof e['animation'] === 'string' && e['animation'] ? e['animation'] : null,
        motion
      };
    });

    // Actions
    const actsRaw = Array.isArray(sRaw['actions']) ? sRaw['actions'] : [];
    const actions = actsRaw.map((aRaw) => {
      const a = (aRaw ?? {}) as Record<string, unknown>;
      const reqAnim = String(a['animationId'] ?? 'idle');
      const m = nearestMatch(reqAnim, shortlist.animations);
      if (!m.matchedExact) {
        sceneSubs.push({
          kind: 'animation',
          requestedId: reqAnim,
          usedId: m.id,
          reason: 'Requested animation not found in catalog.',
          sceneId
        });
      }
      return {
        actorRef: String(a['actorRef'] ?? 'actor_0'),
        animationId: m.id,
        startSec: Math.max(0, Number(a['startSec']) || 0),
        durationSec: Math.max(0.25, Number(a['durationSec']) || durationSec),
        loop: a['loop'] !== false
      };
    });

    // SFX
    const sfxRaw = Array.isArray(sRaw['sfx']) ? sRaw['sfx'] : [];
    const sfx = sfxRaw
      .filter((x) => x && typeof x === 'object')
      .map((xRaw) => {
        const x = xRaw as Record<string, unknown>;
        const reqSfx = String(x['id'] ?? 'pop');
        const m = nearestMatch(reqSfx, shortlist.sfx);
        if (!m.matchedExact && shortlist.sfx.length > 0) {
          sceneSubs.push({
            kind: 'sfx',
            requestedId: reqSfx,
            usedId: m.id,
            reason: 'Requested sound effect not found in catalog.',
            sceneId
          });
        }
        return {
          id: m.id,
          startSec: Math.max(0, Number(x['startSec']) || 0),
          volume: Math.max(0, Math.min(1, Number(x['volume']) || 0.7))
        };
      });

    // Transition
    const trRaw = (sRaw['transitionToNext'] as Record<string, unknown>) ?? {};
    const trReq = String(trRaw['id'] ?? 'cross_dissolve');
    const trMatch = nearestMatch(trReq, shortlist.transitions);

    const capRaw = (sRaw['caption'] as Record<string, unknown>) ?? {};
    const narRaw = (sRaw['narration'] as Record<string, unknown>) ?? {};
    const camRaw = (sRaw['camera'] as Record<string, unknown>) ?? {};
    const musRaw = (sRaw['music'] as Record<string, unknown>) ?? {};

    substitutions.push(...sceneSubs);

    repairedScenes.push({
      id: sceneId,
      summary: String(sRaw['summary'] || capRaw['text'] || `Scene ${i + 1}`),
      durationSec,
      background: {
        id: bgMatch.id,
        timeOfDay: (['day', 'night', 'sunset', 'dawn', 'indoor'].includes(
          String(bgRaw['timeOfDay'])
        )
          ? String(bgRaw['timeOfDay'])
          : 'day') as ScenePlanScene['background']['timeOfDay'],
        weather: (['none', 'rain', 'snow', 'fog', 'storm'].includes(String(bgRaw['weather']))
          ? String(bgRaw['weather'])
          : 'none') as ScenePlanScene['background']['weather'],
        animated: Boolean(bgRaw['animated'])
      },
      characters,
      elements,
      actions,
      speech: Array.isArray(sRaw['speech'])
        ? (sRaw['speech'] as ScenePlanScene['speech'])
        : [],
      caption: {
        text: String(capRaw['text'] ?? sRaw['summary'] ?? ''),
        startSec: Math.max(0, Number(capRaw['startSec']) || 0),
        durationSec: Math.max(0.5, Number(capRaw['durationSec']) || durationSec)
      },
      narration: {
        text: String(narRaw['text'] ?? capRaw['text'] ?? sRaw['summary'] ?? '')
      },
      sfx,
      music: {
        id: typeof musRaw['id'] === 'string' ? musRaw['id'] : undefined,
        volume: Math.max(0, Math.min(1, Number(musRaw['volume']) || 0.25))
      },
      camera: {
        type: (['none', 'shake', 'zoomIn', 'zoomOut', 'pan'].includes(String(camRaw['type']))
          ? String(camRaw['type'])
          : 'none') as ScenePlanScene['camera']['type'],
        intensity: Math.max(0, Math.min(1, Number(camRaw['intensity']) || 0.4)),
        startSec: Math.max(0, Number(camRaw['startSec']) || 0),
        durationSec: Math.max(0, Number(camRaw['durationSec']) || 1.2)
      },
      transitionToNext: {
        id: trMatch.id,
        durationSec: Math.max(0, Math.min(3, Number(trRaw['durationSec']) || 0.6))
      },
      substitutions: sceneSubs
    });
  }

  if (repairedScenes.length === 0) {
    errors.push('No valid scenes could be extracted.');
    return { valid: false, errors, plan: null, substitutions };
  }

  const totalDurationSec = repairedScenes.reduce((sum, s) => sum + s.durationSec, 0);
  const aspect = obj['aspectRatio'];
  const aspectRatio =
    aspect === '9:16' || aspect === '1:1' || aspect === '16:9' ? aspect : '16:9';

  return {
    valid: errors.length === 0,
    errors,
    substitutions,
    plan: {
      title: String(obj['title'] ?? 'Untitled Explainer').trim(),
      language: String(obj['language'] ?? 'en'),
      aspectRatio,
      totalDurationSec: Number(totalDurationSec.toFixed(2)),
      providerUsed: typeof obj['providerUsed'] === 'string' ? obj['providerUsed'] : undefined,
      substitutions,
      customAssets,
      scenes: repairedScenes
    }
  };
}
