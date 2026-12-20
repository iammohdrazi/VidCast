import type { VidCastProject } from '../types';
import { createId } from '../utils/id';

export function createDefaultProject(): VidCastProject {
  return {
    format: 'vidcast',
    version: '1.0.0',
    name: 'My First Explainer',
    aspectRatio: '16:9',
    fps: 30,
    segments: [
      {
        id: createId('seg'),
        name: 'Scene 1 — Welcome Walk',
        duration: 6,
        backgroundId: 'scrolling_city',
        syncWalkToBackground: true,
        manualScrollSpeed: null,
        transitionOut: {
          type: 'cross_dissolve',
          duration: 0.7
        },
        items: [
          {
            id: createId('char'),
            kind: 'character',
            name: 'Doctor',
            characterId: 'doctor',
            variantId: 'classic',
            x: 520,
            y: 440,
            scale: 0.56,
            rotation: 0,
            opacity: 1,
            flipX: false,
            layer: 'ground',
            zIndex: 10,
            startTime: 0,
            duration: 6,
            animations: [
              {
                id: createId('anim'),
                animationId: 'walk',
                startTime: 0,
                duration: 4,
                speed: 1,
                loop: true,
                crossfadeDuration: 0.25
              },
              {
                id: createId('anim'),
                animationId: 'wave',
                startTime: 4,
                duration: 2,
                speed: 1,
                loop: true,
                crossfadeDuration: 0.25
              }
            ]
          },
          {
            id: createId('el'),
            kind: 'element',
            name: 'Oak Tree',
            elementId: 'tree',
            x: 980,
            y: 430,
            scale: 0.9,
            rotation: 0,
            opacity: 1,
            flipX: false,
            layer: 'ground',
            zIndex: 2,
            startTime: 0,
            duration: 6,
            movesWithGround: true,
            animationId: null,
            animationSpeed: 1,
            animationLoop: false
          },
          {
            id: createId('txt'),
            kind: 'text',
            name: 'Welcome Bubble',
            text: 'Welcome to VidCast!',
            x: 700,
            y: 230,
            scale: 1,
            rotation: 0,
            opacity: 1,
            flipX: false,
            layer: 'foreground',
            zIndex: 30,
            startTime: 0.5,
            duration: 5,
            fontFamily: 'Segoe UI, sans-serif',
            fontSize: 28,
            color: '#1e293b',
            bgColor: '#ffffff',
            effect: 'pop',
            isSpeechBubble: true,
            attachedToCharacterId: null
          }
        ],
        audio: []
      }
    ]
  };
}

export function serializeProject(project: VidCastProject): string {
  return JSON.stringify(project, null, 2);
}

export function parseProject(jsonText: string): VidCastProject {
  const parsed = JSON.parse(jsonText) as Partial<VidCastProject>;
  if (parsed.format !== 'vidcast') {
    throw new Error('Invalid project file: expected format "vidcast".');
  }
  if (!Array.isArray(parsed.segments) || parsed.segments.length === 0) {
    throw new Error('Invalid project file: at least one segment is required.');
  }
  if (parsed.aspectRatio !== '16:9' && parsed.aspectRatio !== '9:16' && parsed.aspectRatio !== '1:1') {
    throw new Error(`Invalid aspectRatio: ${String(parsed.aspectRatio)}`);
  }
  return parsed as VidCastProject;
}
