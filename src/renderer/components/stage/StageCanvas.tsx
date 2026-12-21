import { useRef, useState } from 'react';
import { Play, Pause, SkipBack } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { getLogicalStageSize, type CharacterStageItem, type ElementStageItem } from '../../types';
import {
  formatTimecode,
  getTotalProjectDuration,
  isItemActiveAtTime,
  resolveTimelineAtTime
} from '../../engine/timeline/sequencer';
import { computeSegmentParallaxOffset, wrapTileOffset } from '../../engine/parallax/syncMath';
import {
  evaluateCharacterPose,
  evaluateMotionPath,
  sampleElementAnimation,
  type ResolvedPartTransform
} from '../../engine/animation/sampler';
import { ArticulatedCharacter } from './ArticulatedCharacter';
import { computeRenderOrder, computeTransitionStyle } from '../../engine/renderer/stageRenderer';
import { getAssetUrl } from '../../services/assetLoader';
import { createId } from '../../utils/id';

export function StageCanvas() {
  const {
    project,
    library,
    playheadTime,
    isPlaying,
    selectedItemId,
    setIsPlaying,
    setPlayheadTime,
    setSelectedItem,
    setSelectedSegment,
    updateItem,
    addItem
  } = useEditorStore();

  const frameRef = useRef<HTMLDivElement | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const logical = getLogicalStageSize(project.aspectRatio);
  const totalDuration = getTotalProjectDuration(project.segments);
  const timelineState = resolveTimelineAtTime(project.segments, playheadTime);
  const activeSegment = timelineState?.slice.segment ?? project.segments[0]!;
  const localTime = timelineState?.localTime ?? 0;

  const parallax = library
    ? computeSegmentParallaxOffset(activeSegment, library.characterAnimations, localTime)
    : { groundVelocityPxPerSec: 0, groundOffsetPx: 0, isSyncedToWalk: false, driverCharacterId: null };

  const bgEntry = library?.backgrounds.find((b) => b.id === activeSegment.backgroundId);
  const transStyle = computeTransitionStyle(
    timelineState?.transitionType ?? null,
    timelineState?.transitionProgress ?? 0
  );

  const stageAspect = `${logical.width} / ${logical.height}`;

  const toStageCoords = (clientX: number, clientY: number) => {
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect) return { x: 640, y: 360 };
    return {
      x: ((clientX - rect.left) / rect.width) * 1280,
      y: ((clientY - rect.top) / rect.height) * 720
    };
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (!library) return;
    const raw = e.dataTransfer.getData('application/vidcast-item');
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as { kind: string; id: string };
      const pos = toStageCoords(e.clientX, e.clientY);
      if (parsed.kind === 'character') {
        const ch = library.characters.find((c) => c.id === parsed.id);
        if (ch) {
          addItem({
            id: createId('char'),
            kind: 'character',
            name: ch.name,
            characterId: ch.id,
            variantId: ch.variants[0]?.id ?? 'classic',
            x: Math.round(pos.x),
            y: Math.round(pos.y),
            scale: 0.56,
            rotation: 0,
            opacity: 1,
            flipX: false,
            layer: 'ground',
            zIndex: 10,
            startTime: 0,
            duration: activeSegment.duration,
            animations: [
              {
                id: createId('anim'),
                animationId: 'idle',
                startTime: 0,
                duration: activeSegment.duration,
                speed: 1,
                loop: true,
                crossfadeDuration: 0.25
              }
            ]
          });
        }
      } else if (parsed.kind === 'element') {
        const el = library.elements.find((x) => x.id === parsed.id);
        if (el) {
          addItem({
            id: createId('el'),
            kind: 'element',
            name: el.name,
            elementId: el.id,
            x: Math.round(pos.x),
            y: Math.round(pos.y),
            scale: 0.85,
            rotation: 0,
            opacity: 1,
            flipX: false,
            layer: el.defaultLayer,
            zIndex: 5,
            startTime: 0,
            duration: activeSegment.duration,
            movesWithGround: el.movesWithGround,
            animationId: el.isVehicle ? 'drive_across' : null,
            animationSpeed: 1,
            animationLoop: el.isVehicle
          });
        }
      }
    } catch {
      // Ignore invalid drop payload
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingId) return;
    const pos = toStageCoords(e.clientX, e.clientY);
    updateItem(draggingId, {
      x: Math.round(pos.x - dragOffset.x),
      y: Math.round(pos.y - dragOffset.y)
    });
  };

  const sortedItems = [...activeSegment.items].sort(
    (a, b) => computeRenderOrder(a.layer, a.zIndex) - computeRenderOrder(b.layer, b.zIndex)
  );

  return (
    <section className="stage-area">
      <div className="stage-viewport">
        <div
          ref={frameRef}
          className="stage-frame"
          style={{
            aspectRatio: stageAspect,
            height: project.aspectRatio === '9:16' ? '100%' : 'auto',
            width: project.aspectRatio === '9:16' ? 'auto' : '100%',
            maxWidth: '100%',
            maxHeight: '100%'
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onPointerMove={handlePointerMove}
          onPointerUp={() => setDraggingId(null)}
          onPointerLeave={() => setDraggingId(null)}
          onClick={() => setSelectedItem(null)}
        >
          <div
            style={{
              position: 'absolute',
              inset: 0,
              opacity: transStyle.opacity,
              transform: transStyle.transform,
              clipPath: transStyle.clipPath
            }}
          >
            {/* Background & Parallax Layers */}
            {bgEntry?.type === 'animated' && bgEntry.layers.length > 0 ? (
              bgEntry.layers.map((layer) => {
                const shiftPx = wrapTileOffset(parallax.groundOffsetPx, layer.scrollRatio, 1280);
                const shiftPct = (shiftPx / 1280) * 100;
                return (
                  <div
                    key={layer.id}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      overflow: 'hidden',
                      pointerEvents: 'none'
                    }}
                  >
                    <img
                      src={getAssetUrl(layer.file)}
                      alt={layer.id}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: `${shiftPct - 100}%`,
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover'
                      }}
                    />
                    <img
                      src={getAssetUrl(layer.file)}
                      alt={layer.id}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: `${shiftPct}%`,
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover'
                      }}
                    />
                  </div>
                );
              })
            ) : bgEntry ? (
              <img
                src={getAssetUrl(bgEntry.file)}
                alt={bgEntry.name}
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }}
              />
            ) : null}

            {/* Night Time-of-Day Overlay */}
            {activeSegment.nightTint && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: 'rgba(10, 18, 45, 0.45)',
                  pointerEvents: 'none',
                  zIndex: 1
                }}
              />
            )}

            {/* Animated Weather Overlays */}
            {bgEntry?.weather === 'rain' && <div className="weather-rain" />}
            {bgEntry?.weather === 'snow' && <div className="weather-snow" />}

            {/* Stage Items */}
            {sortedItems.map((item) => {
              if (!isItemActiveAtTime(item, localTime)) return null;
              const isSelected = item.id === selectedItemId;

              let extraX = 0;
              let extraY = 0;
              let extraRot = 0;
              let extraScale = 1;
              let extraOpacity = 1;
              let charPoseRot = 0;
              let charBobY = 0;

              let charPose: Record<string, ResolvedPartTransform> = {};
              let charAnimId: string | undefined;

              if (item.kind === 'element') {
                const elItem = item as ElementStageItem;
                if (elItem.movesWithGround) {
                  extraX += parallax.groundOffsetPx;
                }
                if (elItem.animationId && library?.elementAnimations[elItem.animationId]) {
                  const sampled = sampleElementAnimation(
                    library.elementAnimations[elItem.animationId],
                    localTime - elItem.startTime,
                    elItem.animationSpeed,
                    elItem.animationLoop
                  );
                  extraX += sampled.offsetX;
                  extraY += sampled.offsetY;
                  extraRot += sampled.rotation;
                  extraScale *= sampled.scale;
                  extraOpacity *= sampled.opacity;
                }
              } else if (item.kind === 'character' && library) {
                const chItem = item as CharacterStageItem;
                const evaluated = evaluateCharacterPose(
                  chItem.animations,
                  library.characterAnimations,
                  localTime
                );
                charPose = evaluated.pose;
                charAnimId = evaluated.activeAssignment?.animationId;
                const chDef = library.characters.find((c) => c.id === chItem.characterId);
                const useStaticFallback =
                  Boolean(chItem.inlineSvg) ||
                  !chDef ||
                  Object.keys(chDef.parts).length === 0 ||
                  chItem.variantId !== 'classic';
                if (useStaticFallback) {
                  charBobY = charPose['torso']?.y ?? 0;
                  charPoseRot = charPose['torso']?.rotation ?? 0;
                }
              }

              // Apply custom motion path (e.g. ramp jump arc over helicopter)
              let baseItemX = item.x;
              let baseItemY = item.y;
              if (item.motion) {
                const mp = evaluateMotionPath(item.motion, localTime - item.startTime);
                baseItemX = mp.x;
                baseItemY = mp.y;
                extraRot += mp.tiltDeg;
              }

              // Wrap ground-synced elements so they continuously scroll back into view
              const displayX =
                item.kind === 'element' && (item as ElementStageItem).movesWithGround && !item.motion
                  ? ((((baseItemX + extraX) % 1480) + 1480) % 1480) - 100
                  : baseItemX + extraX;

              const leftPct = (displayX / 1280) * 100;
              const topPct = ((baseItemY + extraY + charBobY) / 720) * 100;
              const transform = `translate(-50%, -50%) scale(${(item.flipX ? -1 : 1) * item.scale * extraScale}, ${item.scale * extraScale}) rotate(${item.rotation + extraRot + charPoseRot}deg)`;

              return (
                <div
                  key={item.id}
                  className={`stage-item ${isSelected ? 'selected' : ''}`}
                  style={{
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                    opacity: item.opacity * extraOpacity,
                    transform,
                    zIndex: computeRenderOrder(item.layer, item.zIndex)
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedSegment(activeSegment.id);
                    setSelectedItem(item.id);
                  }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelectedSegment(activeSegment.id);
                    setSelectedItem(item.id);
                    const pos = toStageCoords(e.clientX, e.clientY);
                    setDraggingId(item.id);
                    setDragOffset({ x: pos.x - item.x, y: pos.y - item.y });
                  }}
                >
                  {item.kind === 'character' && library && (() => {
                    if (item.inlineSvg) {
                      return (
                        <img
                          src={item.inlineSvg}
                          alt={item.name}
                          draggable={false}
                          style={{ width: 220, height: 330, display: 'block', pointerEvents: 'none' }}
                        />
                      );
                    }
                    const ch = library.characters.find((c) => c.id === item.characterId);
                    if (ch && Object.keys(ch.parts).length > 0 && item.variantId === 'classic') {
                      return (
                        <ArticulatedCharacter
                          character={ch}
                          pose={charPose}
                          activeAnimationId={charAnimId}
                          width={220}
                          height={330}
                        />
                      );
                    }
                    const variant = ch?.variants.find((v) => v.id === item.variantId);
                    const src = variant?.preview ?? ch?.fullSvg ?? '';
                    return (
                      <img
                        src={getAssetUrl(src)}
                        alt={item.name}
                        draggable={false}
                        style={{ width: 220, height: 330, display: 'block', pointerEvents: 'none' }}
                      />
                    );
                  })()}

                  {item.kind === 'element' && library && (() => {
                    if (item.inlineSvg) {
                      return (
                        <img
                          src={item.inlineSvg}
                          alt={item.name}
                          draggable={false}
                          style={{ width: 200, height: 'auto', display: 'block', pointerEvents: 'none' }}
                        />
                      );
                    }
                    const el = library.elements.find((x) => x.id === item.elementId);
                    if (!el) return null;
                    return (
                      <img
                        src={getAssetUrl(el.file)}
                        alt={item.name}
                        draggable={false}
                        style={{ width: el.size.width * 0.65, height: el.size.height * 0.65, display: 'block', pointerEvents: 'none' }}
                      />
                    );
                  })()}

                  {item.kind === 'text' && (
                    <div
                      style={{
                        padding: item.isSpeechBubble ? '12px 18px' : '6px 14px',
                        borderRadius: item.isSpeechBubble ? 22 : 8,
                        border: item.isSpeechBubble ? '3px solid #1e2430' : 'none',
                        background: item.bgColor,
                        color: item.color,
                        fontFamily: item.fontFamily,
                        fontSize: item.fontSize,
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                        boxShadow: 'none'
                      }}
                    >
                      {item.text}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Transition fade overlay */}
          {transStyle.overlayOpacity > 0 && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: '#000',
                opacity: transStyle.overlayOpacity,
                pointerEvents: 'none',
                zIndex: 999
              }}
            />
          )}
        </div>
      </div>

      {/* Transport Bar */}
      <div className="stage-transport">
        <div className="topbar-group">
          <button
            className="btn btn-icon"
            onClick={() => {
              setIsPlaying(false);
              setPlayheadTime(0);
            }}
            title="Jump to Start"
          >
            <SkipBack size={14} />
          </button>
          <button
            className="btn btn-primary"
            onClick={() => setIsPlaying(!isPlaying)}
            title="Play / Pause (Space)"
          >
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <span style={{ fontVariantNumeric: 'tabular-nums', fontSize: 12 }}>
            {formatTimecode(playheadTime)} / {formatTimecode(totalDuration)}
          </span>
        </div>

        <input
          className="scrubber"
          type="range"
          min={0}
          max={Math.max(0.1, totalDuration)}
          step={0.02}
          value={playheadTime}
          onChange={(e) => setPlayheadTime(Number(e.target.value))}
        />

        <span className={`pill ${parallax.isSyncedToWalk ? 'synced' : ''}`}>
          {parallax.isSyncedToWalk
            ? `Walk Sync: ${Math.round(Math.abs(parallax.groundVelocityPxPerSec))} px/s`
            : 'Walk Sync: Idle'}
        </span>
      </div>
    </section>
  );
}
