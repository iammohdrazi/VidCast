import { describe, expect, it } from 'vitest';
import {
  blendPoses,
  evaluateCharacterPose,
  sampleCharacterAnimation,
  sampleElementAnimation
} from '../src/renderer/engine/animation/sampler';
import type { CharacterAnimationDef, ElementAnimationDef } from '../src/renderer/types';

const mockWalk: CharacterAnimationDef = {
  id: 'walk',
  name: 'Walk',
  category: 'locomotion',
  duration: 1.0,
  loop: true,
  easing: 'linear',
  locomotion: { strideLength: 140, cyclesPerSecond: 1.0 },
  keyframes: [
    { time: 0, parts: { upperLegL: { rotation: 0 }, torso: { y: 0 } } },
    { time: 0.5, parts: { upperLegL: { rotation: 30 }, torso: { y: -10 } } },
    { time: 1, parts: { upperLegL: { rotation: 0 }, torso: { y: 0 } } }
  ]
};

const mockWave: CharacterAnimationDef = {
  id: 'wave',
  name: 'Wave',
  category: 'gesture',
  duration: 1.0,
  loop: true,
  easing: 'linear',
  keyframes: [
    { time: 0, parts: { upperArmR: { rotation: -120 } } },
    { time: 1, parts: { upperArmR: { rotation: -120 } } }
  ]
};

describe('animation sampler and crossfade blending', () => {
  it('interpolates character keyframes accurately', () => {
    const pose = sampleCharacterAnimation(mockWalk, 0.25);
    expect(pose['upperLegL']?.rotation).toBeCloseTo(15, 3);
    expect(pose['torso']?.y).toBeCloseTo(-5, 3);
  });

  it('loops deterministically when loop=true', () => {
    const a = sampleCharacterAnimation(mockWalk, 0.25, 1, true);
    const b = sampleCharacterAnimation(mockWalk, 1.25, 1, true);
    expect(a['upperLegL']?.rotation).toBeCloseTo(b['upperLegL']?.rotation ?? -99, 5);
  });

  it('blends two poses smoothly', () => {
    const blended = blendPoses(
      { upperArmR: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 } },
      { upperArmR: { x: 0, y: 0, rotation: -100, scaleX: 1, scaleY: 1 } },
      0.5
    );
    expect(blended['upperArmR']?.rotation).toBeCloseTo(-50, 5);
  });

  it('crossfades consecutive assignments on the same character', () => {
    const result = evaluateCharacterPose(
      [
        {
          id: 'a1',
          animationId: 'walk',
          startTime: 0,
          duration: 2,
          speed: 1,
          loop: true,
          crossfadeDuration: 0.4
        },
        {
          id: 'a2',
          animationId: 'wave',
          startTime: 2,
          duration: 2,
          speed: 1,
          loop: true,
          crossfadeDuration: 0.4
        }
      ],
      { walk: mockWalk, wave: mockWave },
      2.2
    );
    expect(result.activeAssignment?.animationId).toBe('wave');
    expect(result.pose['upperArmR']?.rotation).toBeLessThan(0);
    expect(result.pose['upperArmR']?.rotation).toBeGreaterThan(-120);
  });

  it('samples element wheel spin animation', () => {
    const drive: ElementAnimationDef = {
      id: 'drive_across',
      name: 'Drive Across',
      duration: 2,
      loop: false,
      easing: 'linear',
      wheelSpin: true,
      keyframes: [
        { time: 0, offsetX: -100, wheelRotation: 0 },
        { time: 1, offsetX: 100, wheelRotation: 720 }
      ]
    };
    const mid = sampleElementAnimation(drive, 1);
    expect(mid.offsetX).toBeCloseTo(0, 4);
    expect(mid.wheelRotation).toBeCloseTo(360, 4);
  });
});
