import type { CharacterManifestEntry } from '../../types';
import type { ResolvedPartTransform } from '../../engine/animation/sampler';
import { IDENTITY_PART } from '../../engine/animation/sampler';
import { getAssetUrl } from '../../services/assetLoader';

interface ArticulatedCharacterProps {
  character: CharacterManifestEntry;
  pose: Record<string, ResolvedPartTransform>;
  activeAnimationId?: string;
  width?: number;
  height?: number;
}

const W = 512;
const H = 768;

function partTransformCss(
  t: ResolvedPartTransform,
  pivot: { x: number; y: number }
): React.CSSProperties {
  return {
    position: 'absolute',
    inset: 0,
    transformOrigin: `${(pivot.x / W) * 100}% ${(pivot.y / H) * 100}%`,
    transform: `translate(${(t.x / W) * 100}%, ${(t.y / H) * 100}%) rotate(${t.rotation}deg) scale(${t.scaleX}, ${t.scaleY})`,
    pointerEvents: 'none'
  };
}

function PartImg({
  character,
  partName
}: {
  character: CharacterManifestEntry;
  partName: string;
}) {
  const def = character.parts[partName];
  if (!def) return null;
  return (
    <img
      src={getAssetUrl(def.file)}
      alt=""
      draggable={false}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none'
      }}
    />
  );
}

/**
 * Renders a layered character using its 18 separate SVG parts and hierarchical pivot tree,
 * so walking, running, jumping, waving, talking, panic, and expressions visibly animate limbs and mouth.
 */
export function ArticulatedCharacter({
  character,
  pose,
  activeAnimationId,
  width = 220,
  height = 330
}: ArticulatedCharacterProps) {
  const p = (name: string) => pose[name] ?? IDENTITY_PART;
  const pivot = (name: string) => character.parts[name]?.pivot ?? { x: 256, y: 384 };

  const torsoT = p('torso');
  const headT = p('head');
  const mouthT = p('mouth');
  const hatT = p('hat');
  const hairT = p('hair');

  // Combine torso bobbing with head/hair so they never separate during walk/run/jump
  const headCombined: ResolvedPartTransform = {
    x: torsoT.x + headT.x,
    y: torsoT.y + headT.y,
    rotation: headT.rotation,
    scaleX: headT.scaleX,
    scaleY: headT.scaleY
  };

  const isPanicOrSurprised =
    activeAnimationId === 'panic' ||
    activeAnimationId === 'panic_run' ||
    activeAnimationId === 'surprised';

  return (
    <div style={{ position: 'relative', width, height, pointerEvents: 'none' }}>
      {/* Hair (behind head/torso) */}
      <div style={partTransformCss(headCombined, pivot('head'))}>
        <div style={partTransformCss(hairT, pivot('hair'))}>
          <PartImg character={character} partName="hair" />
        </div>
      </div>

      {/* Left Leg Chain */}
      <div style={partTransformCss(p('upperLegL'), pivot('upperLegL'))}>
        <PartImg character={character} partName="upperLegL" />
        <div style={partTransformCss(p('lowerLegL'), pivot('lowerLegL'))}>
          <PartImg character={character} partName="lowerLegL" />
          <div style={partTransformCss(p('footL'), pivot('footL'))}>
            <PartImg character={character} partName="footL" />
          </div>
        </div>
      </div>

      {/* Right Leg Chain */}
      <div style={partTransformCss(p('upperLegR'), pivot('upperLegR'))}>
        <PartImg character={character} partName="upperLegR" />
        <div style={partTransformCss(p('lowerLegR'), pivot('lowerLegR'))}>
          <PartImg character={character} partName="lowerLegR" />
          <div style={partTransformCss(p('footR'), pivot('footR'))}>
            <PartImg character={character} partName="footR" />
          </div>
        </div>
      </div>

      {/* Left Arm Chain (behind torso) */}
      <div
        style={{
          ...partTransformCss(
            { ...p('upperArmL'), y: p('upperArmL').y + torsoT.y },
            pivot('upperArmL')
          )
        }}
      >
        <PartImg character={character} partName="upperArmL" />
        <div style={partTransformCss(p('lowerArmL'), pivot('lowerArmL'))}>
          <PartImg character={character} partName="lowerArmL" />
          <div style={partTransformCss(p('handL'), pivot('handL'))}>
            <PartImg character={character} partName="handL" />
          </div>
        </div>
      </div>

      {/* Torso */}
      <div style={partTransformCss(torsoT, pivot('torso'))}>
        <PartImg character={character} partName="torso" />
      </div>

      {/* Head, Mouth, Hat */}
      <div style={partTransformCss(headCombined, pivot('head'))}>
        <PartImg character={character} partName="head" />
        <div style={partTransformCss(mouthT, pivot('mouth'))}>
          <PartImg character={character} partName="mouth" />
        </div>
        <div style={partTransformCss(hatT, pivot('hat'))}>
          <PartImg character={character} partName="hat" />
        </div>
      </div>

      {/* Right Arm + Prop Chain (in front of torso) */}
      <div
        style={partTransformCss(
          { ...p('upperArmR'), y: p('upperArmR').y + torsoT.y },
          pivot('upperArmR')
        )}
      >
        <PartImg character={character} partName="upperArmR" />
        <div style={partTransformCss(p('lowerArmR'), pivot('lowerArmR'))}>
          <PartImg character={character} partName="lowerArmR" />
          <div style={partTransformCss(p('handR'), pivot('handR'))}>
            <PartImg character={character} partName="handR" />
            <div style={partTransformCss(p('prop'), pivot('prop'))}>
              <PartImg character={character} partName="prop" />
            </div>
          </div>
        </div>
      </div>

      {/* Cartoon Expression Badge for Panic / Surprised */}
      {isPanicOrSurprised && (
        <div
          style={{
            position: 'absolute',
            top: -8,
            right: 26,
            background: '#ef4444',
            color: '#fff',
            fontWeight: 900,
            fontSize: 18,
            width: 28,
            height: 28,
            borderRadius: '50%',
            border: '2.5px solid #1e2430',
            display: 'grid',
            placeItems: 'center'
          }}
        >
          !
        </div>
      )}
    </div>
  );
}
