import type {
  AnimationAssignment,
  CharacterAnimationDef,
  ElementAnimationDef,
  PartTransform
} from '../../types';
import { applyEasing } from './easing';

export interface ResolvedPartTransform {
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
}

export const IDENTITY_PART: ResolvedPartTransform = {
  x: 0,
  y: 0,
  rotation: 0,
  scaleX: 1,
  scaleY: 1
};

export interface SampledElementState {
  opacity: number;
  scale: number;
  offsetX: number;
  offsetY: number;
  rotation: number;
  wheelRotation: number;
}

export const IDENTITY_ELEMENT: SampledElementState = {
  opacity: 1,
  scale: 1,
  offsetX: 0,
  offsetY: 0,
  rotation: 0,
  wheelRotation: 0
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function normalizeTransform(raw?: PartTransform): ResolvedPartTransform {
  return {
    x: raw?.x ?? 0,
    y: raw?.y ?? 0,
    rotation: raw?.rotation ?? 0,
    scaleX: raw?.scaleX ?? 1,
    scaleY: raw?.scaleY ?? 1
  };
}

function blendPart(
  a: ResolvedPartTransform,
  b: ResolvedPartTransform,
  t: number
): ResolvedPartTransform {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    rotation: lerp(a.rotation, b.rotation, t),
    scaleX: lerp(a.scaleX, b.scaleX, t),
    scaleY: lerp(a.scaleY, b.scaleY, t)
  };
}

/**
 * Sample a single character animation JSON definition at localTime (in seconds).
 */
export function sampleCharacterAnimation(
  anim: CharacterAnimationDef,
  localTime: number,
  speed = 1,
  loopOverride?: boolean
): Record<string, ResolvedPartTransform> {
  const frames = anim.keyframes;
  if (frames.length === 0) return {};
  const duration = Math.max(0.001, anim.duration);
  const shouldLoop = loopOverride ?? anim.loop;
  const scaled = Math.max(0, localTime * Math.max(0.01, speed));

  let normalizedT: number;
  if (shouldLoop) {
    normalizedT = (scaled % duration) / duration;
  } else {
    normalizedT = Math.min(1, scaled / duration);
  }

  let prev = frames[0]!;
  let next = frames[frames.length - 1]!;
  for (let i = 0; i < frames.length - 1; i++) {
    const a = frames[i]!;
    const b = frames[i + 1]!;
    if (normalizedT >= a.time && normalizedT <= b.time) {
      prev = a;
      next = b;
      break;
    }
  }

  const span = Math.max(0.0001, next.time - prev.time);
  const localAlpha = applyEasing(anim.easing, (normalizedT - prev.time) / span);

  const partNames = new Set<string>([
    ...Object.keys(prev.parts),
    ...Object.keys(next.parts)
  ]);

  const result: Record<string, ResolvedPartTransform> = {};
  partNames.forEach((name) => {
    const pa = normalizeTransform(prev.parts[name]);
    const pb = normalizeTransform(next.parts[name]);
    result[name] = blendPart(pa, pb, localAlpha);
  });
  return result;
}

/**
 * Smoothly crossfade-blend two sampled poses together with weight in [0, 1].
 */
export function blendPoses(
  poseA: Record<string, ResolvedPartTransform>,
  poseB: Record<string, ResolvedPartTransform>,
  weight: number
): Record<string, ResolvedPartTransform> {
  const w = Math.max(0, Math.min(1, weight));
  const keys = new Set<string>([...Object.keys(poseA), ...Object.keys(poseB)]);
  const out: Record<string, ResolvedPartTransform> = {};
  keys.forEach((k) => {
    const a = poseA[k] ?? IDENTITY_PART;
    const b = poseB[k] ?? IDENTITY_PART;
    out[k] = blendPart(a, b, w);
  });
  return out;
}

/**
 * Evaluate a character's animation track list at segment time `segmentTime`,
 * including smooth crossfade blending between consecutive assignments.
 */
export function evaluateCharacterPose(
  assignments: AnimationAssignment[],
  definitions: Record<string, CharacterAnimationDef>,
  segmentTime: number
): {
  pose: Record<string, ResolvedPartTransform>;
  activeAssignment: AnimationAssignment | null;
} {
  if (assignments.length === 0) {
    return { pose: {}, activeAssignment: null };
  }

  const sorted = [...assignments].sort((a, b) => a.startTime - b.startTime);
  let activeIndex = -1;
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i]!;
    if (segmentTime >= a.startTime && segmentTime <= a.startTime + a.duration) {
      activeIndex = i;
    }
  }

  if (activeIndex === -1) {
    // Fallback to nearest previous assignment if past start, else first
    const first = sorted[0]!;
    const def = definitions[first.animationId];
    if (!def) return { pose: {}, activeAssignment: null };
    return {
      pose: sampleCharacterAnimation(def, 0, first.speed, first.loop),
      activeAssignment: null
    };
  }

  const current = sorted[activeIndex]!;
  const currentDef = definitions[current.animationId];
  if (!currentDef) return { pose: {}, activeAssignment: current };

  const localT = segmentTime - current.startTime;
  const currentPose = sampleCharacterAnimation(
    currentDef,
    localT,
    current.speed,
    current.loop
  );

  // Smooth crossfade from previous assignment if within crossfadeDuration
  const prev = activeIndex > 0 ? sorted[activeIndex - 1] : undefined;
  const cf = Math.max(0, current.crossfadeDuration);
  if (prev && cf > 0 && localT < cf) {
    const prevDef = definitions[prev.animationId];
    if (prevDef) {
      const prevLocal = segmentTime - prev.startTime;
      const prevPose = sampleCharacterAnimation(
        prevDef,
        prevLocal,
        prev.speed,
        prev.loop
      );
      const blendWeight = applyEasing('easeInOutSine', localT / cf);
      return {
        pose: blendPoses(prevPose, currentPose, blendWeight),
        activeAssignment: current
      };
    }
  }

  return { pose: currentPose, activeAssignment: current };
}

/**
 * Sample an element animation definition at localTime (in seconds).
 */
export function sampleElementAnimation(
  anim: ElementAnimationDef | undefined,
  localTime: number,
  speed = 1,
  loopOverride?: boolean
): SampledElementState {
  if (!anim || anim.keyframes.length === 0) return { ...IDENTITY_ELEMENT };

  const duration = Math.max(0.001, anim.duration);
  const shouldLoop = loopOverride ?? anim.loop;
  const scaled = Math.max(0, localTime * Math.max(0.01, speed));
  const normalizedT = shouldLoop
    ? (scaled % duration) / duration
    : Math.min(1, scaled / duration);

  const frames = anim.keyframes;
  let prev = frames[0]!;
  let next = frames[frames.length - 1]!;
  for (let i = 0; i < frames.length - 1; i++) {
    const a = frames[i]!;
    const b = frames[i + 1]!;
    if (normalizedT >= a.time && normalizedT <= b.time) {
      prev = a;
      next = b;
      break;
    }
  }

  const span = Math.max(0.0001, next.time - prev.time);
  const alpha = applyEasing(anim.easing, (normalizedT - prev.time) / span);

  return {
    opacity: lerp(prev.opacity ?? 1, next.opacity ?? 1, alpha),
    scale: lerp(prev.scale ?? 1, next.scale ?? 1, alpha),
    offsetX: lerp(prev.offsetX ?? 0, next.offsetX ?? 0, alpha),
    offsetY: lerp(prev.offsetY ?? 0, next.offsetY ?? 0, alpha),
    rotation: lerp(prev.rotation ?? 0, next.rotation ?? 0, alpha),
    wheelRotation: lerp(prev.wheelRotation ?? 0, next.wheelRotation ?? 0, alpha)
  };
}

/**
 * Evaluate a linear + parabolic jump motion path at `localTime`.
 */
export function evaluateMotionPath(
  motion: {
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    arcHeight?: number;
    jumpStartT?: number;
    jumpEndT?: number;
    startSec?: number;
    durationSec?: number;
  },
  localTime: number
): { x: number; y: number; tiltDeg: number } {
  const start = motion.startSec ?? 0;
  const dur = Math.max(0.1, motion.durationSec ?? 4);
  const t = Math.max(0, Math.min(1, (localTime - start) / dur));
  const arc = motion.arcHeight ?? 0;
  const x = lerp(motion.fromX, motion.toX, t);

  let y = lerp(motion.fromY, motion.toY, t);
  let tiltDeg = 0;

  if (arc > 0) {
    const jStart = Math.max(0, Math.min(0.9, motion.jumpStartT ?? 0));
    const jEnd = Math.max(jStart + 0.05, Math.min(1, motion.jumpEndT ?? 1));
    if (t >= jStart && t <= jEnd) {
      const jt = (t - jStart) / (jEnd - jStart);
      y -= 4 * arc * jt * (1 - jt);
      const slope = -4 * arc * (1 - 2 * jt);
      tiltDeg = Math.max(-28, Math.min(28, slope * 0.045));
    }
  }
  return { x, y, tiltDeg };
}
