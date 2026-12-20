import type { StageLayer } from '../../types';

export const LAYER_Z_ORDER: Record<StageLayer, number> = {
  background: 0,
  midground: 100,
  ground: 200,
  foreground: 300
};

/**
 * Compute deterministic render sort key for a stage item based on layer + zIndex.
 */
export function computeRenderOrder(layer: StageLayer, zIndex: number): number {
  return LAYER_Z_ORDER[layer] + zIndex;
}

/**
 * Build CSS/SVG transition overlay style for the current outgoing transition.
 */
export function computeTransitionStyle(
  type: 'fade' | 'cross_dissolve' | 'slide' | 'wipe' | 'push' | 'zoom' | null,
  progress: number
): { opacity: number; transform: string; overlayOpacity: number; clipPath?: string } {
  const p = Math.max(0, Math.min(1, progress));
  if (!type || p <= 0) {
    return { opacity: 1, transform: 'none', overlayOpacity: 0 };
  }
  switch (type) {
    case 'fade':
      return {
        opacity: 1,
        transform: 'none',
        overlayOpacity: p < 0.5 ? p * 2 : (1 - p) * 2
      };
    case 'cross_dissolve':
      return {
        opacity: 1 - p,
        transform: 'none',
        overlayOpacity: 0
      };
    case 'slide':
      return {
        opacity: 1,
        transform: `translateX(${-p * 100}%)`,
        overlayOpacity: 0
      };
    case 'push':
      return {
        opacity: 1,
        transform: `translateX(${-p * 100}%)`,
        overlayOpacity: 0
      };
    case 'wipe':
      return {
        opacity: 1,
        transform: 'none',
        overlayOpacity: 0,
        clipPath: `inset(0 ${p * 100}% 0 0)`
      };
    case 'zoom':
      return {
        opacity: 1 - p * 0.85,
        transform: `scale(${1 + p * 0.45})`,
        overlayOpacity: p * 0.25
      };
    default:
      return { opacity: 1, transform: 'none', overlayOpacity: 0 };
  }
}
