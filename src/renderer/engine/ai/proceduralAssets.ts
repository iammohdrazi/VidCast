import type { CustomAssetSpec } from './types';

const OUTLINE = '#1E2430';

function toDataUrl(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function wrapSvg(w: number, h: number, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;
}

/**
 * Generates a crisp, flat-vector cartoon SVG data URL locally from AI-provided
 * or rule-inferred characteristics (zero gradients, clean #1E2430 outlines).
 */
export function generateProceduralAssetDataUrl(spec: CustomAssetSpec): {
  dataUrl: string;
  width: number;
  height: number;
} {
  const primary = spec.primaryColor || '#3B82F6';
  const secondary = spec.secondaryColor || '#FACC15';

  if (spec.kind === 'character') {
    const skin = spec.skinColor || '#F1C27D';
    const hair = spec.hairColor || '#1E293B';
    const outfit = spec.outfitColor || primary;
    const hat =
      spec.hatStyle === 'helmet' || spec.hatStyle === 'hardhat'
        ? `<path d="M162 152 C164 82 348 82 350 152 Z" fill="${secondary}" stroke="${OUTLINE}" stroke-width="6"/><rect x="142" y="146" width="228" height="22" rx="11" fill="${secondary}" stroke="${OUTLINE}" stroke-width="6"/>`
        : '';

    const body = `
      <circle cx="256" cy="186" r="102" fill="${hair}" stroke="${OUTLINE}" stroke-width="6"/>
      <rect x="196" y="486" width="52" height="220" rx="26" fill="#1E293B" stroke="${OUTLINE}" stroke-width="6"/>
      <rect x="264" y="486" width="52" height="220" rx="26" fill="#1E293B" stroke="${OUTLINE}" stroke-width="6"/>
      <ellipse cx="216" cy="718" rx="40" ry="22" fill="#0F172A" stroke="${OUTLINE}" stroke-width="6"/>
      <ellipse cx="296" cy="718" rx="40" ry="22" fill="#0F172A" stroke="${OUTLINE}" stroke-width="6"/>
      <rect x="128" y="318" width="52" height="164" rx="26" fill="${outfit}" stroke="${OUTLINE}" stroke-width="6"/>
      <rect x="332" y="318" width="52" height="164" rx="26" fill="${outfit}" stroke="${OUTLINE}" stroke-width="6"/>
      <circle cx="154" cy="492" r="24" fill="${skin}" stroke="${OUTLINE}" stroke-width="6"/>
      <circle cx="358" cy="492" r="24" fill="${skin}" stroke="${OUTLINE}" stroke-width="6"/>
      <rect x="180" y="302" width="152" height="202" rx="44" fill="${outfit}" stroke="${OUTLINE}" stroke-width="6"/>
      <rect x="226" y="316" width="60" height="164" rx="12" fill="${secondary}" stroke="${OUTLINE}" stroke-width="5"/>
      <circle cx="256" cy="200" r="92" fill="${skin}" stroke="${OUTLINE}" stroke-width="6"/>
      <circle cx="222" cy="204" r="8" fill="${OUTLINE}"/>
      <circle cx="290" cy="204" r="8" fill="${OUTLINE}"/>
      <path d="M232 238 Q256 262 280 238" fill="none" stroke="${OUTLINE}" stroke-width="6" stroke-linecap="round"/>
      ${hat}
    `;
    return { dataUrl: toDataUrl(wrapSvg(512, 768, body)), width: 512, height: 768 };
  }

  const shape = (spec.shape || spec.id || spec.name).toLowerCase();
  const w = spec.width ?? 220;
  const h = spec.height ?? 130;

  if (shape.includes('helicopter') || shape.includes('chopper')) {
    const svg = wrapSvg(
      260,
      140,
      `
      <rect x="30" y="18" width="180" height="10" rx="5" fill="#334155" stroke="${OUTLINE}" stroke-width="4"/>
      <rect x="114" y="26" width="12" height="22" fill="#475569" stroke="${OUTLINE}" stroke-width="4"/>
      <rect x="160" y="64" width="76" height="18" rx="8" fill="${primary}" stroke="${OUTLINE}" stroke-width="5"/>
      <circle cx="236" cy="64" r="14" fill="none" stroke="#334155" stroke-width="5"/>
      <ellipse cx="110" cy="76" rx="64" ry="34" fill="${primary}" stroke="${OUTLINE}" stroke-width="5"/>
      <path d="M64 74 Q64 50 108 50 L122 50 L122 82 L64 82 Z" fill="#BAE6FD" stroke="${OUTLINE}" stroke-width="4"/>
      <line x1="82" y1="108" x2="74" y2="126" stroke="${OUTLINE}" stroke-width="5"/>
      <line x1="138" y1="108" x2="146" y2="126" stroke="${OUTLINE}" stroke-width="5"/>
      <rect x="56" y="122" width="110" height="10" rx="5" fill="#334155" stroke="${OUTLINE}" stroke-width="4"/>
      `
    );
    return { dataUrl: toDataUrl(svg), width: 260, height: 140 };
  }

  if (shape.includes('ramp') || shape.includes('wedge') || shape.includes('slope')) {
    const svg = wrapSvg(
      220,
      110,
      `
      <polygon points="16,96 204,96 204,22" fill="${primary}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
      <polygon points="160,96 204,96 204,50 160,72" fill="${secondary}" stroke="${OUTLINE}" stroke-width="4" stroke-linejoin="round"/>
      <line x1="16" y1="96" x2="204" y2="22" stroke="${secondary}" stroke-width="6" stroke-linecap="round"/>
      `
    );
    return { dataUrl: toDataUrl(svg), width: 220, height: 110 };
  }

  if (shape.includes('ditch') || shape.includes('hole') || shape.includes('pit')) {
    const svg = wrapSvg(
      220,
      110,
      `
      <ellipse cx="110" cy="64" rx="94" ry="30" fill="#78350F" stroke="${OUTLINE}" stroke-width="5"/>
      <ellipse cx="110" cy="68" rx="76" ry="20" fill="#1E1B18"/>
      `
    );
    return { dataUrl: toDataUrl(svg), width: 220, height: 110 };
  }

  if (shape.includes('fire') || shape.includes('flame')) {
    const svg = wrapSvg(
      140,
      160,
      `
      <path d="M70 14 Q124 72 108 122 Q70 152 32 122 Q16 72 70 14 Z" fill="#F97316" stroke="${OUTLINE}" stroke-width="5"/>
      <path d="M70 54 Q96 88 86 120 Q70 136 54 120 Q44 88 70 54 Z" fill="#FACC15"/>
      `
    );
    return { dataUrl: toDataUrl(svg), width: 140, height: 160 };
  }

  if (shape.includes('car') || shape.includes('race')) {
    const svg = wrapSvg(
      260,
      130,
      `
      <path d="M24 88 L44 52 Q62 28 98 28 L168 28 Q196 28 214 52 L236 88 Z" fill="${primary}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
      <rect x="16" y="72" width="228" height="36" rx="14" fill="${primary}" stroke="${OUTLINE}" stroke-width="5"/>
      <rect x="68" y="38" width="52" height="30" rx="6" fill="#BAE6FD" stroke="${OUTLINE}" stroke-width="4"/>
      <rect x="130" y="38" width="58" height="30" rx="6" fill="#BAE6FD" stroke="${OUTLINE}" stroke-width="4"/>
      <circle cx="68" cy="108" r="20" fill="#1E293B" stroke="${OUTLINE}" stroke-width="4"/><circle cx="68" cy="108" r="8" fill="#CBD5E1"/>
      <circle cx="192" cy="108" r="20" fill="#1E293B" stroke="${OUTLINE}" stroke-width="4"/><circle cx="192" cy="108" r="8" fill="#CBD5E1"/>
      `
    );
    return { dataUrl: toDataUrl(svg), width: 260, height: 130 };
  }

  // Generic rounded comic prop fallback
  const svg = wrapSvg(
    w,
    h,
    `
    <rect x="14" y="14" width="${w - 28}" height="${h - 28}" rx="20" fill="${primary}" stroke="${OUTLINE}" stroke-width="5"/>
    <circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) * 0.2}" fill="${secondary}" stroke="${OUTLINE}" stroke-width="4"/>
    `
  );
  return { dataUrl: toDataUrl(svg), width: w, height: h };
}
