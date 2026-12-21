import fs from 'node:fs';
import path from 'node:path';
import type { AiProviderId } from '../../renderer/engine/ai/types';

export interface SafeStorageLike {
  isEncryptionAvailable(): boolean;
  encryptString(plainText: string): Buffer;
  decryptString(encrypted: Buffer): string;
}

interface StoredKeyRecord {
  id: string;
  hint: string; // Last 4 chars only, safe to display in UI
  encryptedBase64: string;
}

interface StoredAiSettings {
  privateMode: boolean;
  cloudConsentGiven: boolean;
  speedPreset: 'fast' | 'balanced' | 'quality';
  priority: AiProviderId[];
  enabled: Partial<Record<AiProviderId, boolean>>;
  selectedModels: Partial<Record<AiProviderId, string>>;
  customBaseUrl?: string;
  keys: Partial<Record<AiProviderId, StoredKeyRecord[]>>;
}

const DEFAULT_PRIORITY: AiProviderId[] = [
  'groq',
  'gemini',
  'cerebras',
  'openrouter',
  'openai-compat',
  'ollama',
  'offline'
];

function defaultSettings(): StoredAiSettings {
  return {
    privateMode: false,
    cloudConsentGiven: false,
    speedPreset: 'fast',
    priority: [...DEFAULT_PRIORITY],
    enabled: {
      groq: true,
      gemini: true,
      cerebras: true,
      openrouter: true,
      'openai-compat': false,
      ollama: false,
      offline: true
    },
    selectedModels: {},
    keys: {}
  };
}

/**
 * Encrypted multi-key storage backed by Electron safeStorage.
 * - Never stores plain-text API keys on disk.
 * - Refuses to store keys if safeStorage encryption is unavailable.
 * - Renderer receives ONLY masked hints (last 4 chars) and counts.
 */
export class AiKeyStore {
  private readonly filePath: string;
  private readonly safeStorage: SafeStorageLike;
  private state: StoredAiSettings;

  constructor(dataDir: string, safeStorage: SafeStorageLike) {
    this.filePath = path.join(dataDir, 'ai-settings.json');
    this.safeStorage = safeStorage;
    this.state = this.load();
  }

  private load(): StoredAiSettings {
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as Partial<StoredAiSettings>;
        return {
          ...defaultSettings(),
          ...parsed,
          priority: Array.isArray(parsed.priority) && parsed.priority.length > 0
            ? parsed.priority
            : [...DEFAULT_PRIORITY],
          enabled: { ...defaultSettings().enabled, ...(parsed.enabled ?? {}) },
          selectedModels: { ...(parsed.selectedModels ?? {}) },
          keys: { ...(parsed.keys ?? {}) }
        };
      }
    } catch {
      // Ignore corrupt file and reset to defaults
    }
    return defaultSettings();
  }

  private save(): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2), 'utf-8');
  }

  isEncryptionAvailable(): boolean {
    try {
      return this.safeStorage.isEncryptionAvailable();
    } catch {
      return false;
    }
  }

  addKey(providerId: AiProviderId, rawKey: string): { id: string; hint: string } {
    if (!this.isEncryptionAvailable()) {
      throw new Error(
        'Secure OS encryption (Electron safeStorage) is unavailable on this system. Refusing to store API key in plain text.'
      );
    }
    const trimmed = rawKey.trim();
    if (trimmed.length < 8) {
      throw new Error('API key looks too short.');
    }
    const encrypted = this.safeStorage.encryptString(trimmed);
    const id = `key_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const hint = `••••${trimmed.slice(-4)}`;
    const list = this.state.keys[providerId] ?? [];
    list.push({ id, hint, encryptedBase64: encrypted.toString('base64') });
    this.state.keys[providerId] = list;
    this.save();
    return { id, hint };
  }

  removeKey(providerId: AiProviderId, keyId: string): boolean {
    const list = this.state.keys[providerId] ?? [];
    const next = list.filter((k) => k.id !== keyId);
    if (next.length === list.length) return false;
    this.state.keys[providerId] = next;
    this.save();
    return true;
  }

  /**
   * Main-process only! Never expose the return value over IPC to the renderer.
   */
  getDecryptedKeys(providerId: AiProviderId): string[] {
    if (!this.isEncryptionAvailable()) return [];
    const list = this.state.keys[providerId] ?? [];
    const out: string[] = [];
    for (const rec of list) {
      try {
        const buf = Buffer.from(rec.encryptedBase64, 'base64');
        out.push(this.safeStorage.decryptString(buf));
      } catch {
        // Skip unreadable key records safely
      }
    }
    return out;
  }

  getMaskedKeys(providerId: AiProviderId): Array<{ id: string; hint: string }> {
    return (this.state.keys[providerId] ?? []).map((k) => ({ id: k.id, hint: k.hint }));
  }

  getHasAnyCloudKey(): boolean {
    const cloudIds: AiProviderId[] = ['groq', 'gemini', 'cerebras', 'openrouter', 'openai-compat'];
    return cloudIds.some((id) => (this.state.keys[id] ?? []).length > 0);
  }

  getSettingsSnapshot() {
    return {
      privateMode: this.state.privateMode,
      cloudConsentGiven: this.state.cloudConsentGiven,
      speedPreset: this.state.speedPreset,
      priority: [...this.state.priority],
      enabled: { ...this.state.enabled },
      selectedModels: { ...this.state.selectedModels },
      customBaseUrl: this.state.customBaseUrl ?? '',
      encryptionAvailable: this.isEncryptionAvailable(),
      hasAnyCloudKey: this.getHasAnyCloudKey()
    };
  }

  setPrivateMode(enabled: boolean): void {
    this.state.privateMode = enabled;
    this.save();
  }

  setCloudConsent(consented: boolean): void {
    this.state.cloudConsentGiven = consented;
    this.save();
  }

  setPriority(priority: AiProviderId[]): void {
    if (!Array.isArray(priority) || priority.length === 0) return;
    this.state.priority = priority;
    this.save();
  }

  setProviderEnabled(providerId: AiProviderId, enabled: boolean): void {
    this.state.enabled[providerId] = enabled;
    this.save();
  }

  setSelectedModel(providerId: AiProviderId, modelId: string): void {
    this.state.selectedModels[providerId] = modelId;
    this.save();
  }

  setCustomBaseUrl(baseUrl: string): void {
    this.state.customBaseUrl = baseUrl.trim();
    this.save();
  }

  setSpeedPreset(preset: 'fast' | 'balanced' | 'quality'): void {
    this.state.speedPreset = preset;
    this.save();
  }
}
