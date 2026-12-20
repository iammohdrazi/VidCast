import { describe, expect, it } from 'vitest';
import {
  computeLocomotionVelocity,
  computeSegmentParallaxOffset,
  wrapTileOffset
} from '../src/renderer/engine/parallax/syncMath';
import type { CharacterAnimationDef, Segment } from '../src/renderer/types';

const walkDef: CharacterAnimationDef = {
  id: 'walk',
  name: 'Walk',
  category: 'locomotion',
  duration: 1,
  loop: true,
  easing: 'linear',
  locomotion: { strideLength: 140, cyclesPerSecond: 1 },
  keyframes: [{ time: 0, parts: {} }, { time: 1, parts: {} }]
};

const baseSegment: Segment = {
  id: 's1',
  name: 'Walk Scene',
  duration: 5,
  backgroundId: 'scrolling_city',
  syncWalkToBackground: true,
  manualScrollSpeed: null,
  transitionOut: { type: 'fade', duration: 0.5 },
  items: [
    {
      id: 'c1',
      kind: 'character',
      name: 'Doctor',
      characterId: 'doctor',
      variantId: 'classic',
      x: 500,
      y: 440,
      scale: 1,
      rotation: 0,
      opacity: 1,
      flipX: false,
      layer: 'ground',
      zIndex: 1,
      startTime: 0,
      duration: 5,
      animations: [
        {
          id: 'a1',
          animationId: 'walk',
          startTime: 0,
          duration: 3,
          speed: 1,
          loop: true,
          crossfadeDuration: 0.2
        }
      ]
    }
  ],
  audio: []
};

describe('walk/background parallax sync math', () => {
  it('scrolls opposite to facing direction', () => {
    expect(computeLocomotionVelocity(walkDef, 1, 1, false)).toBe(-140);
    expect(computeLocomotionVelocity(walkDef, 1, 1, true)).toBe(140);
  });

  it('scales velocity by speed and character scale', () => {
    expect(computeLocomotionVelocity(walkDef, 1.5, 0.5, false)).toBeCloseTo(-105, 5);
  });

  it('integrates deterministically and stops when walk ends', () => {
    const at2 = computeSegmentParallaxOffset(baseSegment, { walk: walkDef }, 2.0);
    const at4 = computeSegmentParallaxOffset(baseSegment, { walk: walkDef }, 4.0);
    expect(at2.isSyncedToWalk).toBe(true);
    expect(at2.groundOffsetPx).toBeCloseTo(-280, 0);
    expect(at4.groundOffsetPx).toBeCloseTo(-420, 0);
    expect(at4.isSyncedToWalk).toBe(false);
  });

  it('honors manual scroll speed override and disabled sync toggle', () => {
    const overridden = { ...baseSegment, manualScrollSpeed: -200 };
    expect(computeSegmentParallaxOffset(overridden, { walk: walkDef }, 2).groundOffsetPx).toBe(-400);

    const disabled = { ...baseSegment, syncWalkToBackground: false };
    expect(computeSegmentParallaxOffset(disabled, { walk: walkDef }, 2).groundOffsetPx).toBe(0);
  });

  it('wraps negative tile offsets into [0, tileWidth)', () => {
    expect(wrapTileOffset(-100, 1, 1280)).toBe(1180);
    expect(wrapTileOffset(-1280, 0.5, 1280)).toBe(640);
  });
});
