import type { AspectRatio, StageLayer } from '../../types';

export type VideoStyle = 'calm' | 'dramatic' | 'funny' | 'educational';
export type TimeOfDay = 'day' | 'night' | 'sunset' | 'dawn' | 'indoor';
export type WeatherType = 'none' | 'rain' | 'snow' | 'fog' | 'storm';
export type CameraEffect = 'none' | 'shake' | 'zoomIn' | 'zoomOut' | 'pan';
export type ActorPosition = 'left' | 'center' | 'right' | 'offscreenLeft' | 'offscreenRight';
export type ElementPosition = 'left' | 'center' | 'right' | 'background' | 'top';

export interface ScenePlanBackground {
  id: string;
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  animated: boolean;
}

export interface ScenePlanCharacter {
  id: string;
  count: number;
  role: string;
  position: ActorPosition;
  facing: 'left' | 'right';
  outfitVariant: string;
}

export interface ScenePlanElement {
  id: string;
  count: number;
  layer: StageLayer;
  position: ElementPosition;
  animation: string | null;
  motion?: {
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    arcHeight?: number;
    jumpStartT?: number;
    jumpEndT?: number;
    startSec?: number;
    durationSec?: number;
  };
}

export interface CustomAssetSpec {
  id: string;
  kind: 'element' | 'character';
  name: string;
  shape?: string; // helicopter | ramp | car | fire | smoke | ditch | box | circle | wedge
  primaryColor?: string;
  secondaryColor?: string;
  skinColor?: string;
  hairColor?: string;
  outfitColor?: string;
  hatStyle?: 'none' | 'helmet' | 'cap' | 'hardhat';
  width?: number;
  height?: number;
}

export interface ScenePlanAction {
  actorRef: string;
  animationId: string;
  startSec: number;
  durationSec: number;
  loop: boolean;
  moveTo?: 'left' | 'center' | 'right';
  interactWith?: string;
}

export interface ScenePlanSpeech {
  actorRef: string;
  text: string;
  startSec: number;
  durationSec: number;
}

export interface ScenePlanCaption {
  text: string;
  startSec: number;
  durationSec: number;
}

export interface ScenePlanSfx {
  id: string;
  startSec: number;
  volume: number;
}

export interface ScenePlanMusic {
  id?: string;
  volume: number;
}

export interface ScenePlanCamera {
  type: CameraEffect;
  intensity: number;
  startSec: number;
  durationSec: number;
}

export interface ScenePlanTransition {
  id: string;
  durationSec: number;
}

export interface ScenePlanSubstitution {
  kind: 'character' | 'element' | 'background' | 'animation' | 'sfx' | 'transition';
  requestedId: string;
  usedId: string;
  reason: string;
  sceneId: string;
}

export interface ScenePlanScene {
  id: string;
  summary: string;
  durationSec: number;
  background: ScenePlanBackground;
  characters: ScenePlanCharacter[];
  elements: ScenePlanElement[];
  actions: ScenePlanAction[];
  speech: ScenePlanSpeech[];
  caption: ScenePlanCaption;
  narration: { text: string };
  sfx: ScenePlanSfx[];
  music: ScenePlanMusic;
  camera: ScenePlanCamera;
  transitionToNext: ScenePlanTransition;
  substitutions?: ScenePlanSubstitution[];
}

export interface ScenePlan {
  title: string;
  language: string;
  aspectRatio: AspectRatio;
  totalDurationSec: number;
  providerUsed?: string;
  warnings?: string[];
  substitutions?: ScenePlanSubstitution[];
  customAssets?: CustomAssetSpec[];
  scenes: ScenePlanScene[];
}

export interface ScriptToVideoOptions {
  targetDurationSec: number;
  sceneCountMode: 'auto' | 'fixed';
  fixedSceneCount: number;
  aspectRatio: AspectRatio;
  style: VideoStyle;
  language: string; // 'auto' | 'en' | 'hi' | 'hinglish' | ...
  narrationEnabled: boolean;
  captionsEnabled: boolean;
  musicEnabled: boolean;
}

export type AiProviderId =
  | 'groq'
  | 'gemini'
  | 'cerebras'
  | 'openrouter'
  | 'openai-compat'
  | 'ollama'
  | 'offline';

export interface ProviderCapabilities {
  jsonMode: boolean;
  streaming: boolean;
  maxContext: number;
  requiresKey: boolean;
  isCloud: boolean;
}

export interface CatalogShortlist {
  characters: Array<{ id: string; name: string; tags: string[] }>;
  elements: Array<{ id: string; name: string; tags: string[] }>;
  backgrounds: Array<{ id: string; name: string; tags: string[] }>;
  animations: Array<{ id: string; name: string; tags: string[] }>;
  elementAnimations: Array<{ id: string; name: string; tags: string[] }>;
  sfx: Array<{ id: string; name: string; tags: string[] }>;
  music: Array<{ id: string; name: string; tags: string[] }>;
  transitions: Array<{ id: string; name: string; tags: string[] }>;
}

export interface PlanScriptRequest {
  script: string;
  options: ScriptToVideoOptions;
  shortlist: CatalogShortlist;
  validationErrorFeedback?: string;
  signal?: AbortSignal;
  onProgress?: (stage: string, detail?: string) => void;
}

export interface ProviderConfig {
  id: AiProviderId;
  enabled: boolean;
  apiKeys: string[];
  baseUrl?: string;
  model?: string;
  priority: number;
}

export interface DiscoveredModel {
  id: string;
  name: string;
  recommended: boolean;
  contextLength?: number;
}

export interface GapEntry {
  concept: string;
  kind: 'character' | 'element' | 'background' | 'animation' | 'sfx';
  substitutedWith: string;
  occurrences: number;
  firstSeenAt: string;
  lastSeenAt: string;
}

export const AI_ALLOWED_HOSTS = [
  'api.groq.com',
  'generativelanguage.googleapis.com',
  'api.cerebras.ai',
  'openrouter.ai',
  'localhost',
  '127.0.0.1'
] as const;

export const MAX_SCRIPT_WORDS = 5000;
