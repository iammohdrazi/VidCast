import { app, ipcMain, safeStorage, type BrowserWindow } from 'electron';
import path from 'node:path';
import { AiOrchestrator } from '../../renderer/engine/ai/orchestrator';
import {
  createCerebrasProvider,
  createGroqProvider,
  createOpenRouterFreeProvider,
  OpenAiCompatProvider
} from '../../renderer/engine/ai/providers/openaiCompat';
import { GeminiProvider } from '../../renderer/engine/ai/providers/gemini';
import { OllamaProvider } from '../../renderer/engine/ai/providers/ollama';
import { OfflineRuleBasedProvider } from '../../renderer/engine/ai/providers/offline';
import type { AiProvider } from '../../renderer/engine/ai/providers/base';
import type {
  AiProviderId,
  CatalogShortlist,
  ProviderConfig,
  ScriptToVideoOptions
} from '../../renderer/engine/ai/types';
import { sanitizeScriptInput } from '../../renderer/engine/ai/validator';
import { AiKeyStore } from './keyStore';

export interface PlanIpcPayload {
  script: string;
  options: ScriptToVideoOptions;
  shortlist: CatalogShortlist;
  forceOffline?: boolean;
}

const orchestrator = new AiOrchestrator();
let activeAbort: AbortController | null = null;
let keyStore: AiKeyStore | null = null;

function getStore(): AiKeyStore {
  if (!keyStore) {
    const dataDir = path.join(app.getPath('userData'), 'data');
    keyStore = new AiKeyStore(dataDir, safeStorage);
  }
  return keyStore;
}

function buildProviders(store: AiKeyStore): AiProvider[] {
  const snapshot = store.getSettingsSnapshot();
  const customUrl = snapshot.customBaseUrl;
  const list: AiProvider[] = [
    createGroqProvider(),
    new GeminiProvider(),
    createCerebrasProvider(),
    createOpenRouterFreeProvider(),
    new OllamaProvider(),
    new OfflineRuleBasedProvider()
  ];
  if (customUrl && customUrl.startsWith('https://')) {
    list.push(
      new OpenAiCompatProvider({
        id: 'openai-compat',
        label: 'Custom OpenAI-Compatible',
        baseUrl: customUrl
      })
    );
  }
  return list;
}

function buildConfigs(store: AiKeyStore): ProviderConfig[] {
  const snap = store.getSettingsSnapshot();
  return snap.priority.map((id, idx) => ({
    id,
    enabled: snap.enabled[id] !== false,
    apiKeys: store.getDecryptedKeys(id),
    model: snap.selectedModels[id],
    baseUrl: id === 'openai-compat' ? snap.customBaseUrl : undefined,
    priority: idx
  }));
}

export function registerAiIpcHandlers(getMainWindow: () => BrowserWindow | null): void {
  ipcMain.handle('ai:getProviders', () => {
    const store = getStore();
    const snap = store.getSettingsSnapshot();
    const providers = buildProviders(store).map((p) => ({
      id: p.id,
      label: p.label,
      signupUrl: p.signupUrl ?? null,
      requiresKey: p.capabilities.requiresKey,
      isCloud: p.capabilities.isCloud,
      enabled: snap.enabled[p.id] !== false,
      selectedModel: snap.selectedModels[p.id] ?? '',
      maskedKeys: store.getMaskedKeys(p.id),
      priority: snap.priority.indexOf(p.id)
    }));
    return {
      providers,
      settings: snap
    };
  });

  ipcMain.handle('ai:getStatus', () => {
    return getStore().getSettingsSnapshot();
  });

  ipcMain.handle('ai:setKey', (_event, providerId: AiProviderId, rawKey: string) => {
    return getStore().addKey(providerId, rawKey);
  });

  ipcMain.handle('ai:removeKey', (_event, providerId: AiProviderId, keyId: string) => {
    return getStore().removeKey(providerId, keyId);
  });

  ipcMain.handle('ai:setPriority', (_event, priority: AiProviderId[]) => {
    getStore().setPriority(priority);
    return true;
  });

  ipcMain.handle('ai:setPrivateMode', (_event, enabled: boolean) => {
    getStore().setPrivateMode(Boolean(enabled));
    return true;
  });

  ipcMain.handle('ai:setConsent', (_event, consented: boolean) => {
    getStore().setCloudConsent(Boolean(consented));
    return true;
  });

  ipcMain.handle('ai:setProviderEnabled', (_event, providerId: AiProviderId, enabled: boolean) => {
    getStore().setProviderEnabled(providerId, Boolean(enabled));
    return true;
  });

  ipcMain.handle('ai:setSelectedModel', (_event, providerId: AiProviderId, modelId: string) => {
    getStore().setSelectedModel(providerId, modelId);
    return true;
  });

  ipcMain.handle('ai:setCustomBaseUrl', (_event, baseUrl: string) => {
    getStore().setCustomBaseUrl(baseUrl);
    return true;
  });

  ipcMain.handle('ai:setSpeedPreset', (_event, preset: 'fast' | 'balanced' | 'quality') => {
    getStore().setSpeedPreset(preset);
    return true;
  });

  ipcMain.handle('ai:listModels', async (_event, providerId: AiProviderId) => {
    const store = getStore();
    const provider = buildProviders(store).find((p) => p.id === providerId);
    if (!provider || !provider.listModels) return [];
    const keys = store.getDecryptedKeys(providerId);
    return provider.listModels(keys[0]);
  });

  ipcMain.handle('ai:testConnection', async (_event, providerId: AiProviderId) => {
    const store = getStore();
    if (providerId === 'offline') {
      return { ok: true, status: 'OK', message: 'Offline rule-based planner is always ready.' };
    }
    const provider = buildProviders(store).find((p) => p.id === providerId);
    if (!provider) {
      return { ok: false, status: 'invalid', message: 'Provider not configured.' };
    }
    const keys = store.getDecryptedKeys(providerId);
    if (provider.capabilities.requiresKey && keys.length === 0) {
      return { ok: false, status: 'missing_key', message: 'Add an API key first.' };
    }
    try {
      const models = provider.listModels ? await provider.listModels(keys[0]) : [];
      return {
        ok: true,
        status: 'OK',
        message: `Connected (${models.length} models discovered).`
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const is429 = msg.includes('429');
      return {
        ok: false,
        status: is429 ? 'rate_limited' : 'invalid_key',
        message: msg
      };
    }
  });

  ipcMain.handle('ai:cancel', () => {
    activeAbort?.abort();
    activeAbort = null;
    return true;
  });

  ipcMain.handle('ai:planScript', async (_event, payload: PlanIpcPayload) => {
    const store = getStore();
    const sanitized = sanitizeScriptInput(payload.script);
    if (sanitized.blocked) {
      throw new Error(sanitized.blockReason ?? 'Script violates safety guidelines.');
    }

    const win = getMainWindow();
    const sendProgress = (stage: string, detail?: string) => {
      win?.webContents.send('ai:progress', { stage, detail: detail ?? '' });
    };

    const controller = new AbortController();
    activeAbort = controller;

    try {
      const providers = buildProviders(store);
      const configs = buildConfigs(store);
      const snap = store.getSettingsSnapshot();
      const privateMode = Boolean(payload.forceOffline) || snap.privateMode || !snap.cloudConsentGiven;

      const plan = await orchestrator.planWithFallback(
        {
          script: sanitized.text,
          options: payload.options,
          shortlist: payload.shortlist,
          signal: controller.signal,
          onProgress: sendProgress
        },
        {
          providers,
          configs,
          privateMode,
          raceTimeoutMs: snap.speedPreset === 'fast' ? 20000 : snap.speedPreset === 'balanced' ? 28000 : 38000,
          maxJsonRetries: 1
        }
      );

      return plan;
    } finally {
      activeAbort = null;
    }
  });
}
