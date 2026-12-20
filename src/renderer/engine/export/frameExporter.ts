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
import { evaluateCharacterPose, sampleElementAnimation } from '../animation/sampler';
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
      if (item.kind === 'character') {
        const ch = library.characters.find((c) => c.id === item.characterId);
        const variant = ch?.variants.find((v) => v.id === item.variantId);
        const rel = variant?.preview ?? ch?.fullSvg;
        if (rel) urls.add(rel);
      } else if (item.kind === 'element') {
        const el = library.elements.find((e) => e.id === item.elementId);
        if (el) urls.add(el.file);
      }
    }
  }

  const cache = new Map<string, HTMLImageElement>();
  await Promise.all(
    Array.from(urls).map(async (rel) => {
      const img = await loadImage(getAssetUrl(rel));
      if (img) cache.set(rel, img);
    })
  );
  return cache;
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

        // Outgoing transition transform
        if (state.inTransition) {
          const p = state.transitionProgress;
          if (state.transitionType === 'cross_dissolve') {
            ctx.globalAlpha = 1 - p;
          } else if (state.transitionType === 'slide' || state.transitionType === 'push') {
            ctx.translate(-p * width, 0);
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
            const { pose } = evaluateCharacterPose(
              chItem.animations,
              req.library.characterAnimations,
              localTime
            );
            charBobY = pose['torso']?.y ?? 0;
            charPoseRot = pose['torso']?.rotation ?? 0;
          }

          const displayX =
            item.kind === 'element' && (item as ElementStageItem).movesWithGround
              ? ((((item.x + extraX) % 1480) + 1480) % 1480) - 100
              : item.x + extraX;
          const displayY = item.y + extraY + charBobY;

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
            const variant = ch?.variants.find((v) => v.id === item.variantId);
            const rel = variant?.preview ?? ch?.fullSvg;
            const img = rel ? imageCache.get(rel) : undefined;
            if (img) {
              const drawW = 220 * scaleX;
              const drawH = 330 * scaleY;
              ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
            }
          } else if (item.kind === 'element') {
            const el = req.library.elements.find((x) => x.id === item.elementId);
            const img = el ? imageCache.get(el.file) : undefined;
            if (el && img) {
              const drawW = el.size.width * 0.65 * scaleX;
              const drawH = el.size.height * 0.65 * scaleY;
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
