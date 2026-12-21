import {
  getExportPixelSize,
  type AssetLibrary,
  type CharacterStageItem,
  type ElementStageItem,
  type ExportFps,
  type ExportResolution,
  type VidCastProject
} from '../../types';
import {
  getTotalProjectDuration,
  isItemActiveAtTime,
  resolveTimelineAtTime
} from '../timeline/sequencer';
import { computeSegmentParallaxOffset, wrapTileOffset } from '../parallax/syncMath';
import {
  evaluateCharacterPose,
  evaluateMotionPath,
  IDENTITY_PART,
  sampleElementAnimation,
  type ResolvedPartTransform
} from '../animation/sampler';
import { computeRenderOrder } from '../renderer/stageRenderer';
import { getAssetUrl } from '../../services/assetLoader';

export interface ExportRequest {
  project: VidCastProject;
  library: AssetLibrary;
  resolution: ExportResolution;
  fps: ExportFps;
  outputPath: string;
  onProgress: (percent: number, frame: number, totalFrames: number) => void;
  signal: AbortSignal;
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

async function preloadProjectImages(
  project: VidCastProject,
  library: AssetLibrary
): Promise<Map<string, HTMLImageElement>> {
  const urls = new Set<string>();

  for (const seg of project.segments) {
    const bg = library.backgrounds.find((b) => b.id === seg.backgroundId);
    if (bg) {
      if (bg.type === 'animated' && bg.layers.length > 0) {
        for (const layer of bg.layers) urls.add(layer.file);
      } else {
        urls.add(bg.file);
      }
    }

    for (const item of seg.items) {
      if (item.inlineSvg) {
        urls.add(item.inlineSvg);
      } else if (item.kind === 'character') {
        const ch = library.characters.find((c) => c.id === item.characterId);
        if (ch) {
          for (const part of Object.values(ch.parts)) {
            urls.add(part.file);
          }
          const variant = ch.variants.find((v) => v.id === item.variantId);
          const rel = variant?.preview ?? ch.fullSvg;
          if (rel) urls.add(rel);
        }
      } else if (item.kind === 'element') {
        const el = library.elements.find((e) => e.id === item.elementId);
        if (el) urls.add(el.file);
      }
    }
  }

  const cache = new Map<string, HTMLImageElement>();
  await Promise.all(
    Array.from(urls).map(async (rel) => {
      const src = rel.startsWith('data:') ? rel : getAssetUrl(rel);
      const img = await loadImage(src);
      if (img) cache.set(rel, img);
    })
  );
  return cache;
}

function drawArticulatedPart(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | undefined,
  t: ResolvedPartTransform,
  pivot: { x: number; y: number },
  drawW: number,
  drawH: number,
  children?: () => void
) {
  const px = (pivot.x / 512) * drawW - drawW / 2;
  const py = (pivot.y / 768) * drawH - drawH / 2;
  ctx.save();
  ctx.translate((t.x / 512) * drawW, (t.y / 768) * drawH);
  ctx.translate(px, py);
  ctx.rotate((t.rotation * Math.PI) / 180);
  ctx.scale(t.scaleX, t.scaleY);
  ctx.translate(-px, -py);
  if (img) ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  children?.();
  ctx.restore();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Deterministic frame-by-frame exporter matching the live StageCanvas preview.
 * Preloads all background, parallax layer, character, and element SVGs, renders
 * each frame strictly at `frame / fps`, and streams PNG buffers to FFmpeg.
 */
export async function exportProjectToMp4(req: ExportRequest): Promise<void> {
  const api = window.vidcastAPI;
  if (!api) {
    throw new Error('MP4 export requires the VidCast Electron desktop environment.');
  }

  const { width, height } = getExportPixelSize(req.project.aspectRatio, req.resolution);
  const scaleX = width / 1280;
  const scaleY = height / 720;
  const totalDuration = Math.max(0.5, getTotalProjectDuration(req.project.segments));
  const totalFrames = Math.ceil(totalDuration * req.fps);

  const imageCache = await preloadProjectImages(req.project, req.library);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to initialize 2D export canvas.');

  const firstAudio = req.project.segments.find((s) => s.audio.length > 0)?.audio[0]?.filePath;

  await api.startExport({
    outputPath: req.outputPath,
    width,
    height,
    fps: req.fps,
    totalFrames,
    audioPath: firstAudio
  });

  try {
    for (let frame = 0; frame < totalFrames; frame++) {
      if (req.signal.aborted) {
        await api.cancelExport();
        throw new Error('Export cancelled.');
      }

      const globalTime = frame / req.fps;
      const state = resolveTimelineAtTime(req.project.segments, globalTime);

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, width, height);

      if (state) {
        const seg = state.slice.segment;
        const localTime = state.localTime;
        const parallax = computeSegmentParallaxOffset(
          seg,
          req.library.characterAnimations,
          localTime
        );
        const bg = req.library.backgrounds.find((b) => b.id === seg.backgroundId);

        ctx.save();

        // Outgoing transition transform (blend smoothly over background to avoid blank frames)
        if (state.inTransition) {
          const p = state.transitionProgress;
          if (state.transitionType === 'cross_dissolve' || state.transitionType === 'slide' || state.transitionType === 'push') {
            ctx.globalAlpha = 1 - p * 0.75;
          } else if (state.transitionType === 'wipe') {
            ctx.beginPath();
            ctx.rect(0, 0, width * (1 - p), height);
            ctx.clip();
          } else if (state.transitionType === 'zoom') {
            ctx.globalAlpha = 1 - p * 0.85;
            ctx.translate(width / 2, height / 2);
            const z = 1 + p * 0.45;
            ctx.scale(z, z);
            ctx.translate(-width / 2, -height / 2);
          }
        }

        // 1. Background / Multi-Layer Parallax
        if (bg?.type === 'animated' && bg.layers.length > 0) {
          for (const layer of bg.layers) {
            const img = imageCache.get(layer.file);
            if (!img) continue;
            const shiftPx = wrapTileOffset(parallax.groundOffsetPx, layer.scrollRatio, 1280) * scaleX;
            ctx.drawImage(img, shiftPx - width, 0, width, height);
            ctx.drawImage(img, shiftPx, 0, width, height);
          }
        } else if (bg) {
          const img = imageCache.get(bg.file);
          if (img) ctx.drawImage(img, 0, 0, width, height);
        }

        // 1.5 Night Tint Overlay
        if (seg.nightTint) {
          ctx.fillStyle = 'rgba(10, 18, 45, 0.45)';
          ctx.fillRect(0, 0, width, height);
        }

        // 2. Weather Overlays (rain / snow)
        if (bg?.weather === 'rain') {
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
          ctx.lineWidth = Math.max(1.5, 2 * scaleX);
          for (let i = 0; i < 65; i++) {
            const rx = ((i * 97 - globalTime * 220) % width + width) % width;
            const ry = ((i * 53 + globalTime * 620) % height + height) % height;
            ctx.beginPath();
            ctx.moveTo(rx, ry);
            ctx.lineTo(rx - 8 * scaleX, ry + 24 * scaleY);
            ctx.stroke();
          }
        } else if (bg?.weather === 'snow') {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
          for (let i = 0; i < 60; i++) {
            const sx = ((i * 113 + Math.sin(globalTime + i) * 20) % width + width) % width;
            const sy = ((i * 67 + globalTime * 110) % height + height) % height;
            ctx.beginPath();
            ctx.arc(sx, sy, Math.max(2, 3 * scaleX), 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // 3. Stage Items (sorted by layer + zIndex exactly like StageCanvas)
        const sortedItems = [...seg.items].sort(
          (a, b) => computeRenderOrder(a.layer, a.zIndex) - computeRenderOrder(b.layer, b.zIndex)
        );

        for (const item of sortedItems) {
          if (!isItemActiveAtTime(item, localTime)) continue;

          let extraX = 0;
          let extraY = 0;
          let extraRot = 0;
          let extraScale = 1;
          let extraOpacity = 1;
          let charPoseRot = 0;
          let charBobY = 0;

          let charPose: Record<string, ResolvedPartTransform> = {};

          if (item.kind === 'element') {
            const elItem = item as ElementStageItem;
            if (elItem.movesWithGround) {
              extraX += parallax.groundOffsetPx;
            }
            if (elItem.animationId && req.library.elementAnimations[elItem.animationId]) {
              const sampled = sampleElementAnimation(
                req.library.elementAnimations[elItem.animationId],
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
          } else if (item.kind === 'character') {
            const chItem = item as CharacterStageItem;
            const evaluated = evaluateCharacterPose(
              chItem.animations,
              req.library.characterAnimations,
              localTime
            );
            charPose = evaluated.pose;
            const chDef = req.library.characters.find((c) => c.id === chItem.characterId);
            if (
              chItem.inlineSvg ||
              !chDef ||
              Object.keys(chDef.parts).length === 0 ||
              chItem.variantId !== 'classic'
            ) {
              charBobY = charPose['torso']?.y ?? 0;
              charPoseRot = charPose['torso']?.rotation ?? 0;
            }
          }

          let baseItemX = item.x;
          let baseItemY = item.y;
          if (item.motion) {
            const mp = evaluateMotionPath(item.motion, localTime - item.startTime);
            baseItemX = mp.x;
            baseItemY = mp.y;
            extraRot += mp.tiltDeg;
          }

          const displayX =
            item.kind === 'element' && (item as ElementStageItem).movesWithGround && !item.motion
              ? ((((baseItemX + extraX) % 1480) + 1480) % 1480) - 100
              : baseItemX + extraX;
          const displayY = baseItemY + extraY + charBobY;

          ctx.save();
          ctx.globalAlpha *= item.opacity * extraOpacity;
          ctx.translate(displayX * scaleX, displayY * scaleY);
          ctx.rotate(((item.rotation + extraRot + charPoseRot) * Math.PI) / 180);
          ctx.scale(
            (item.flipX ? -1 : 1) * item.scale * extraScale,
            item.scale * extraScale
          );

          if (item.kind === 'character') {
            const ch = req.library.characters.find((c) => c.id === item.characterId);
            const drawW = 220 * scaleX;
            const drawH = 330 * scaleY;
            if (!item.inlineSvg && ch && Object.keys(ch.parts).length > 0 && item.variantId === 'classic') {
              const p = (n: string) => charPose[n] ?? IDENTITY_PART;
              const piv = (n: string) => ch.parts[n]?.pivot ?? { x: 256, y: 384 };
              const imgOf = (n: string) => {
                const f = ch.parts[n]?.file;
                return f ? imageCache.get(f) : undefined;
              };
              const torsoT = p('torso');
              const headCombined: ResolvedPartTransform = {
                ...p('head'),
                x: torsoT.x + p('head').x,
                y: torsoT.y + p('head').y
              };
              drawArticulatedPart(ctx, undefined, headCombined, piv('head'), drawW, drawH, () => {
                drawArticulatedPart(ctx, imgOf('hair'), p('hair'), piv('hair'), drawW, drawH);
              });
              drawArticulatedPart(ctx, imgOf('upperLegL'), p('upperLegL'), piv('upperLegL'), drawW, drawH, () => {
                drawArticulatedPart(ctx, imgOf('lowerLegL'), p('lowerLegL'), piv('lowerLegL'), drawW, drawH, () => {
                  drawArticulatedPart(ctx, imgOf('footL'), p('footL'), piv('footL'), drawW, drawH);
                });
              });
              drawArticulatedPart(ctx, imgOf('upperLegR'), p('upperLegR'), piv('upperLegR'), drawW, drawH, () => {
                drawArticulatedPart(ctx, imgOf('lowerLegR'), p('lowerLegR'), piv('lowerLegR'), drawW, drawH, () => {
                  drawArticulatedPart(ctx, imgOf('footR'), p('footR'), piv('footR'), drawW, drawH);
                });
              });
              drawArticulatedPart(ctx, imgOf('upperArmL'), { ...p('upperArmL'), y: p('upperArmL').y + torsoT.y }, piv('upperArmL'), drawW, drawH, () => {
                drawArticulatedPart(ctx, imgOf('lowerArmL'), p('lowerArmL'), piv('lowerArmL'), drawW, drawH, () => {
                  drawArticulatedPart(ctx, imgOf('handL'), p('handL'), piv('handL'), drawW, drawH);
                });
              });
              drawArticulatedPart(ctx, imgOf('torso'), torsoT, piv('torso'), drawW, drawH);
              drawArticulatedPart(ctx, imgOf('head'), headCombined, piv('head'), drawW, drawH, () => {
                drawArticulatedPart(ctx, imgOf('mouth'), p('mouth'), piv('mouth'), drawW, drawH);
                drawArticulatedPart(ctx, imgOf('hat'), p('hat'), piv('hat'), drawW, drawH);
              });
              drawArticulatedPart(ctx, imgOf('upperArmR'), { ...p('upperArmR'), y: p('upperArmR').y + torsoT.y }, piv('upperArmR'), drawW, drawH, () => {
                drawArticulatedPart(ctx, imgOf('lowerArmR'), p('lowerArmR'), piv('lowerArmR'), drawW, drawH, () => {
                  drawArticulatedPart(ctx, imgOf('handR'), p('handR'), piv('handR'), drawW, drawH, () => {
                    drawArticulatedPart(ctx, imgOf('prop'), p('prop'), piv('prop'), drawW, drawH);
                  });
                });
              });
            } else {
              const variant = ch?.variants.find((v) => v.id === item.variantId);
              const rel = item.inlineSvg ?? variant?.preview ?? ch?.fullSvg;
              const img = rel ? imageCache.get(rel) : undefined;
              if (img) ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
            }
          } else if (item.kind === 'element') {
            const el = req.library.elements.find((x) => x.id === item.elementId);
            const rel = item.inlineSvg ?? el?.file;
            const img = rel ? imageCache.get(rel) : undefined;
            if (img) {
              const aspect = img.naturalWidth > 0 ? img.naturalHeight / img.naturalWidth : 0.6;
              const wBase = el ? el.size.width * 0.65 : 200;
              const hBase = el ? el.size.height * 0.65 : Math.round(wBase * aspect);
              const drawW = wBase * scaleX;
              const drawH = hBase * scaleY;
              ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
            }
          } else if (item.kind === 'text') {
            const fontSize = Math.round(item.fontSize * scaleX);
            ctx.font = `700 ${fontSize}px ${item.fontFamily || 'Segoe UI, sans-serif'}`;
            const metrics = ctx.measureText(item.text);
            const padX = (item.isSpeechBubble ? 18 : 14) * scaleX;
            const padY = (item.isSpeechBubble ? 12 : 6) * scaleY;
            const boxW = metrics.width + padX * 2;
            const boxH = fontSize * 1.25 + padY * 2;
            const radius = (item.isSpeechBubble ? 22 : 8) * scaleX;

            drawRoundedRect(ctx, -boxW / 2, -boxH / 2, boxW, boxH, radius);
            ctx.fillStyle = item.bgColor || 'rgba(255,255,255,0.92)';
            ctx.fill();
            if (item.isSpeechBubble) {
              ctx.lineWidth = Math.max(2, 3 * scaleX);
              ctx.strokeStyle = '#1e2430';
              ctx.stroke();
            }

            ctx.fillStyle = item.color || '#1e293b';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(item.text, 0, 0);
          }

          ctx.restore();
        }

        ctx.restore();

        // Fade overlay during outgoing transition
        if (state.inTransition && state.transitionType === 'fade') {
          const alpha =
            state.transitionProgress < 0.5
              ? state.transitionProgress * 2
              : (1 - state.transitionProgress) * 2;
          ctx.fillStyle = `rgba(0,0,0,${alpha})`;
          ctx.fillRect(0, 0, width, height);
        }
      }

      const dataUrl = canvas.toDataURL('image/png');
      const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
      await api.writeExportFrame(base64);

      req.onProgress(
        Math.min(99, Math.round(((frame + 1) / totalFrames) * 100)),
        frame + 1,
        totalFrames
      );
    }

    await api.finishExport();
    req.onProgress(100, totalFrames, totalFrames);
  } catch (err) {
    await api.cancelExport();
    throw err;
  }
}
