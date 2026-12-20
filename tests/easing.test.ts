import { describe, expect, it } from 'vitest';
import { applyEasing } from '../src/renderer/engine/animation/easing';

describe('easing functions', () => {
  it('clamps endpoints cleanly for linear and cubic curves', () => {
    expect(applyEasing('linear', -0.5)).toBe(0);
    expect(applyEasing('linear', 0.5)).toBe(0.5);
    expect(applyEasing('linear', 1.5)).toBe(1);
    expect(applyEasing('easeInCubic', 0)).toBe(0);
    expect(applyEasing('easeInCubic', 1)).toBe(1);
    expect(applyEasing('easeOutCubic', 0)).toBe(0);
    expect(applyEasing('easeOutCubic', 1)).toBe(1);
  });

  it('produces symmetric easeInOutSine midpoint', () => {
    expect(applyEasing('easeInOutSine', 0.5)).toBeCloseTo(0.5, 5);
  });

  it('produces overshoot for easeOutBack', () => {
    expect(applyEasing('easeOutBack', 0.6)).toBeGreaterThan(1.0);
  });

  it('returns 1 at end for easeOutBounce', () => {
    expect(applyEasing('easeOutBounce', 1)).toBeCloseTo(1, 5);
  });
});
