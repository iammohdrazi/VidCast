import type { CharacterAnimationDef, CharacterStageItem, Segment } from '../../types';

export interface ParallaxScrollState {
  /** Signed ground scroll speed in px/sec (negative scrolls left when character faces right). */
  groundVelocityPxPerSec: number;
  /** Deterministic cumulative ground offset in px at time t. */
  groundOffsetPx: number;
  /** Whether a walking/running character is actively driving sync. */
  isSyncedToWalk: boolean;
  /** Active locomotion character ID if any. */
  driverCharacterId: string | null;
}

/**
 * Derive ground scroll speed from a locomotion animation definition:
 * speed = strideLength * cyclesPerSecond * assignmentSpeed * characterScale
 * Opposite to character facing direction (right-facing walks -> ground moves left, i.e. negative).
 */
export function computeLocomotionVelocity(
  anim: CharacterAnimationDef,
  assignmentSpeed: number,
  characterScale: number,
  flipX: boolean
): number {
  if (!anim.locomotion) return 0;
  const magnitude =
    anim.locomotion.strideLength *
    anim.locomotion.cyclesPerSecond *
    Math.max(0.01, assignmentSpeed) *
    Math.max(0.1, characterScale);
  // Facing right (flipX=false) -> background scrolls left (negative)
  // Facing left (flipX=true) -> background scrolls right (positive)
  return flipX ? magnitude : -magnitude;
}

/**
 * Compute deterministic parallax scroll offset for a segment at exact time `segmentTime`.
 * Uses fixed-timestep integration so live preview and frame-by-frame export produce
 * byte-for-byte identical offsets regardless of frame rate.
 */
export function computeSegmentParallaxOffset(
  segment: Segment,
  charAnimations: Record<string, CharacterAnimationDef>,
  segmentTime: number,
  stepSec = 1 / 60
): ParallaxScrollState {
  const clampedTime = Math.max(0, Math.min(segment.duration, segmentTime));

  // Manual speed override always wins when provided
  if (segment.manualScrollSpeed !== null && segment.manualScrollSpeed !== 0) {
    return {
      groundVelocityPxPerSec: segment.manualScrollSpeed,
      groundOffsetPx: segment.manualScrollSpeed * clampedTime,
      isSyncedToWalk: false,
      driverCharacterId: null
    };
  }

  if (!segment.syncWalkToBackground) {
    return {
      groundVelocityPxPerSec: 0,
      groundOffsetPx: 0,
      isSyncedToWalk: false,
      driverCharacterId: null
    };
  }

  const characters = segment.items.filter(
    (item): item is CharacterStageItem => item.kind === 'character'
  );

  let offset = 0;
  let lastVel = 0;
  let lastDriver: string | null = null;

  const getVelocityAt = (t: number): { vel: number; driver: string | null } => {
    for (const ch of characters) {
      if (t < ch.startTime || t > ch.startTime + ch.duration) continue;
      for (const assign of ch.animations) {
        if (t < assign.startTime || t > assign.startTime + assign.duration) continue;
        const def = charAnimations[assign.animationId];
        if (def?.locomotion) {
          return {
            vel: computeLocomotionVelocity(def, assign.speed, ch.scale, ch.flipX),
            driver: ch.id
          };
        }
      }
    }
    return { vel: 0, driver: null };
  };

  let t = 0;
  while (t < clampedTime) {
    const dt = Math.min(stepSec, clampedTime - t);
    const { vel, driver } = getVelocityAt(t + dt * 0.5);
    offset += vel * dt;
    lastVel = vel;
    lastDriver = driver;
    t += dt;
  }

  const instant = getVelocityAt(clampedTime);
  if (instant.driver) {
    lastVel = instant.vel;
    lastDriver = instant.driver;
  }

  return {
    groundVelocityPxPerSec: lastVel,
    groundOffsetPx: offset,
    isSyncedToWalk: lastDriver !== null,
    driverCharacterId: lastDriver
  };
}

/**
 * Wrap a scrolled horizontal offset smoothly into [0, tileWidth) for seamless tiling.
 */
export function wrapTileOffset(offsetPx: number, scrollRatio: number, tileWidth: number): number {
  if (tileWidth <= 0) return 0;
  const scaled = offsetPx * scrollRatio;
  return ((scaled % tileWidth) + tileWidth) % tileWidth;
}
