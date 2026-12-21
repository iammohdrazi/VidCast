export type AspectRatio = '16:9' | '9:16' | '1:1';
export type ExportResolution = '720p' | '1080p' | '4K';
export type ExportFps = 24 | 30 | 60;
export type StageLayer = 'background' | 'midground' | 'ground' | 'foreground';
export type SidebarTab = 'characters' | 'elements' | 'backgrounds' | 'animations' | 'audio' | 'text';
export type FacingDirection = 'left' | 'right';

export interface PivotPoint {
  x: number;
  y: number;
}

export interface CharacterPartDef {
  file: string;
  pivot: PivotPoint;
  zIndex: number;
}

export interface CharacterVariantDef {
  id: string;
  name: string;
  preview: string;
  colors: Record<string, string>;
}

export interface CharacterManifestEntry {
  id: string;
  name: string;
  profession: string;
  category: string;
  tags: string[];
  description: string;
  status: 'ready' | 'planned';
  canvas: { width: number; height: number; baselineY: number };
  defaultFacing: FacingDirection;
  signatureProp: string;
  preview: string;
  fullSvg: string;
  parts: Record<string, CharacterPartDef>;
  variants: CharacterVariantDef[];
}

export interface ElementManifestEntry {
  id: string;
  name: string;
  category: string;
  tags: string[];
  file: string;
  defaultLayer: StageLayer;
  movesWithGround: boolean;
  isVehicle: boolean;
  size: { width: number; height: number };
}

export interface ParallaxLayerDef {
  id: 'sky' | 'far' | 'mid' | 'near' | 'ground';
  file: string;
  scrollRatio: number;
  tileX: boolean;
}

export interface BackgroundManifestEntry {
  id: string;
  name: string;
  category: string;
  type: 'static' | 'animated';
  weather?: 'none' | 'rain' | 'snow' | 'day_night';
  tags: string[];
  file: string;
  preview: string;
  layers: ParallaxLayerDef[];
}

export interface PartTransform {
  x?: number;
  y?: number;
  rotation?: number;
  scaleX?: number;
  scaleY?: number;
}

export interface CharacterKeyframe {
  time: number; // normalized [0, 1]
  parts: Record<string, PartTransform>;
}

export interface LocomotionSpec {
  strideLength: number; // px per cycle
  cyclesPerSecond: number;
}

export interface CharacterAnimationDef {
  id: string;
  name: string;
  category: string;
  duration: number;
  loop: boolean;
  easing: string;
  locomotion?: LocomotionSpec;
  keyframes: CharacterKeyframe[];
}

export interface ElementKeyframe {
  time: number;
  opacity?: number;
  scale?: number;
  offsetX?: number;
  offsetY?: number;
  rotation?: number;
  wheelRotation?: number;
}

export interface ElementAnimationDef {
  id: string;
  name: string;
  duration: number;
  loop: boolean;
  easing: string;
  wheelSpin?: boolean;
  keyframes: ElementKeyframe[];
}

export interface TransitionDef {
  id: string;
  name: string;
  duration: number;
  easing: string;
  effect: 'fade' | 'cross_dissolve' | 'slide' | 'wipe' | 'push' | 'zoom';
}

export interface AnimationManifestEntry {
  id: string;
  name: string;
  category?: string;
  duration: number;
  loop?: boolean;
  file: string;
  hasLocomotion?: boolean;
}

export interface AnimationAssignment {
  id: string;
  animationId: string;
  startTime: number;
  duration: number;
  speed: number;
  loop: boolean;
  crossfadeDuration: number;
}

export interface ItemMotionPath {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  arcHeight?: number; // positive = jumps upward in Y
  jumpStartT?: number; // normalized [0..1] start of parabolic jump
  jumpEndT?: number;   // normalized [0..1] end of parabolic jump
  startSec?: number;
  durationSec?: number;
}

export interface BaseStageItem {
  id: string;
  name: string;
  x: number; // normalized center X in stage coordinates (1280x720 logical space)
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
  flipX: boolean;
  layer: StageLayer;
  zIndex: number;
  startTime: number;
  duration: number;
  inlineSvg?: string; // Optional data:image/svg+xml URL for locally synthesized assets
  motion?: ItemMotionPath;
}

export interface CharacterStageItem extends BaseStageItem {
  kind: 'character';
  characterId: string;
  variantId: string;
  animations: AnimationAssignment[];
}

export interface ElementStageItem extends BaseStageItem {
  kind: 'element';
  elementId: string;
  movesWithGround: boolean;
  animationId: string | null;
  animationSpeed: number;
  animationLoop: boolean;
}

export interface TextStageItem extends BaseStageItem {
  kind: 'text';
  text: string;
  fontFamily: string;
  fontSize: number;
  color: string;
  bgColor: string;
  effect: 'none' | 'fade' | 'pop' | 'typewriter' | 'slide_up';
  isSpeechBubble: boolean;
  attachedToCharacterId: string | null;
}

export type StageItem = CharacterStageItem | ElementStageItem | TextStageItem;

export interface AudioTrackItem {
  id: string;
  name: string;
  type: 'music' | 'sfx' | 'tts';
  filePath: string;
  startTime: number;
  duration: number;
  volume: number;
  fadeIn: number;
  fadeOut: number;
}

export interface Segment {
  id: string;
  name: string;
  duration: number;
  backgroundId: string;
  nightTint?: boolean;
  syncWalkToBackground: boolean;
  manualScrollSpeed: number | null; // null = auto-derive from walking character
  transitionOut: {
    type: TransitionDef['effect'];
    duration: number;
  };
  items: StageItem[];
  audio: AudioTrackItem[];
}

export interface VidCastProject {
  format: 'vidcast';
  version: string;
  name: string;
  aspectRatio: AspectRatio;
  fps: ExportFps;
  segments: Segment[];
}

export interface AssetLibrary {
  characters: CharacterManifestEntry[];
  elements: ElementManifestEntry[];
  backgrounds: BackgroundManifestEntry[];
  characterAnimations: Record<string, CharacterAnimationDef>;
  elementAnimations: Record<string, ElementAnimationDef>;
  transitions: TransitionDef[];
}

export interface StageDimensions {
  width: number;
  height: number;
}

export function getLogicalStageSize(ratio: AspectRatio): StageDimensions {
  switch (ratio) {
    case '9:16':
      return { width: 720, height: 1280 };
    case '1:1':
      return { width: 960, height: 960 };
    case '16:9':
    default:
      return { width: 1280, height: 720 };
  }
}

export function getExportPixelSize(
  ratio: AspectRatio,
  resolution: ExportResolution
): StageDimensions {
  const base = resolution === '4K' ? 2160 : resolution === '1080p' ? 1080 : 720;
  if (ratio === '16:9') return { width: Math.round((base * 16) / 9), height: base };
  if (ratio === '9:16') return { width: base, height: Math.round((base * 16) / 9) };
  return { width: base, height: base };
}

declare global {
  interface Window {
    vidcastAPI?: {
      getAssetsRoot: () => Promise<string>;
      readAssetJson: <T = unknown>(relPath: string) => Promise<T>;
      readAssetText: (relPath: string) => Promise<string>;
      openProject: () => Promise<{ filePath: string; content: string } | null>;
      saveProject: (filePath: string | null, content: string) => Promise<string | null>;
      getRecentProjects: () => Promise<string[]>;
      saveRecovery: (content: string) => Promise<boolean>;
      loadRecovery: () => Promise<string | null>;
      clearRecovery: () => Promise<boolean>;
      pickAudioFile: () => Promise<string | null>;
      chooseExportPath: (defaultName: string) => Promise<string | null>;
      startExport: (options: {
        outputPath: string;
        width: number;
        height: number;
        fps: number;
        totalFrames: number;
        audioPath?: string;
      }) => Promise<boolean>;
      writeExportFrame: (pngBase64: string) => Promise<number>;
      finishExport: () => Promise<boolean>;
      cancelExport: () => Promise<boolean>;
      onExportProgress: (
        callback: (payload: { percent: number; frame: number }) => void
      ) => () => void;
      ai?: {
        getProviders: () => Promise<{
          providers: Array<{
            id: string;
            label: string;
            signupUrl: string | null;
            requiresKey: boolean;
            isCloud: boolean;
            enabled: boolean;
            selectedModel: string;
            maskedKeys: Array<{ id: string; hint: string }>;
            priority: number;
          }>;
          settings: {
            privateMode: boolean;
            cloudConsentGiven: boolean;
            speedPreset: 'fast' | 'balanced' | 'quality';
            priority: string[];
            encryptionAvailable: boolean;
            hasAnyCloudKey: boolean;
            customBaseUrl: string;
          };
        }>;
        getStatus: () => Promise<{
          privateMode: boolean;
          cloudConsentGiven: boolean;
          speedPreset: 'fast' | 'balanced' | 'quality';
          encryptionAvailable: boolean;
          hasAnyCloudKey: boolean;
        }>;
        setKey: (providerId: string, rawKey: string) => Promise<{ id: string; hint: string }>;
        removeKey: (providerId: string, keyId: string) => Promise<boolean>;
        setPriority: (priority: string[]) => Promise<boolean>;
        setPrivateMode: (enabled: boolean) => Promise<boolean>;
        setConsent: (consented: boolean) => Promise<boolean>;
        setProviderEnabled: (providerId: string, enabled: boolean) => Promise<boolean>;
        setSelectedModel: (providerId: string, modelId: string) => Promise<boolean>;
        setCustomBaseUrl: (baseUrl: string) => Promise<boolean>;
        setSpeedPreset: (preset: 'fast' | 'balanced' | 'quality') => Promise<boolean>;
        listModels: (providerId: string) => Promise<Array<{ id: string; name: string; recommended: boolean }>>;
        testConnection: (providerId: string) => Promise<{ ok: boolean; status: string; message: string }>;
        planScript: (payload: unknown) => Promise<unknown>;
        cancel: () => Promise<boolean>;
        onProgress: (callback: (payload: { stage: string; detail: string }) => void) => () => void;
      };
      tts?: {
        listVoices: () => Promise<Array<{ id: string; name: string; locale: string }>>;
        synthesize: (text: string, voiceName?: string, rate?: number) => Promise<{ filePath: string; durationSec: number }>;
      };
    };
  }
}
