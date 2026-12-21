import { contextBridge, ipcRenderer } from 'electron';

export interface ExportProgressPayload {
  percent: number;
  frame: number;
}

export interface ExportStartOptions {
  outputPath: string;
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  audioPath?: string;
}

const api = {
  getAssetsRoot: (): Promise<string> => ipcRenderer.invoke('assets:getRoot'),
  readAssetJson: <T = unknown>(relPath: string): Promise<T> =>
    ipcRenderer.invoke('assets:readJson', relPath),
  readAssetText: (relPath: string): Promise<string> =>
    ipcRenderer.invoke('assets:readText', relPath),
  openProject: (): Promise<{ filePath: string; content: string } | null> =>
    ipcRenderer.invoke('project:open'),
  saveProject: (filePath: string | null, content: string): Promise<string | null> =>
    ipcRenderer.invoke('project:save', filePath, content),
  getRecentProjects: (): Promise<string[]> => ipcRenderer.invoke('project:recent'),
  saveRecovery: (content: string): Promise<boolean> =>
    ipcRenderer.invoke('project:recoverySave', content),
  loadRecovery: (): Promise<string | null> => ipcRenderer.invoke('project:recoveryLoad'),
  clearRecovery: (): Promise<boolean> => ipcRenderer.invoke('project:recoveryClear'),
  pickAudioFile: (): Promise<string | null> => ipcRenderer.invoke('audio:pickFile'),
  chooseExportPath: (defaultName: string): Promise<string | null> =>
    ipcRenderer.invoke('export:choosePath', defaultName),
  startExport: (options: ExportStartOptions): Promise<boolean> =>
    ipcRenderer.invoke('export:start', options),
  writeExportFrame: (pngBase64: string): Promise<number> =>
    ipcRenderer.invoke('export:writeFrame', pngBase64),
  finishExport: (): Promise<boolean> => ipcRenderer.invoke('export:finish'),
  cancelExport: (): Promise<boolean> => ipcRenderer.invoke('export:cancel'),
  onExportProgress: (callback: (payload: ExportProgressPayload) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: ExportProgressPayload) => {
      callback(payload);
    };
    ipcRenderer.on('export:progress', handler);
    return () => {
      ipcRenderer.removeListener('export:progress', handler);
    };
  },
  ai: {
    getProviders: (): Promise<unknown> => ipcRenderer.invoke('ai:getProviders'),
    getStatus: (): Promise<unknown> => ipcRenderer.invoke('ai:getStatus'),
    setKey: (providerId: string, rawKey: string): Promise<{ id: string; hint: string }> =>
      ipcRenderer.invoke('ai:setKey', providerId, rawKey),
    removeKey: (providerId: string, keyId: string): Promise<boolean> =>
      ipcRenderer.invoke('ai:removeKey', providerId, keyId),
    setPriority: (priority: string[]): Promise<boolean> =>
      ipcRenderer.invoke('ai:setPriority', priority),
    setPrivateMode: (enabled: boolean): Promise<boolean> =>
      ipcRenderer.invoke('ai:setPrivateMode', enabled),
    setConsent: (consented: boolean): Promise<boolean> =>
      ipcRenderer.invoke('ai:setConsent', consented),
    setProviderEnabled: (providerId: string, enabled: boolean): Promise<boolean> =>
      ipcRenderer.invoke('ai:setProviderEnabled', providerId, enabled),
    setSelectedModel: (providerId: string, modelId: string): Promise<boolean> =>
      ipcRenderer.invoke('ai:setSelectedModel', providerId, modelId),
    setCustomBaseUrl: (baseUrl: string): Promise<boolean> =>
      ipcRenderer.invoke('ai:setCustomBaseUrl', baseUrl),
    setSpeedPreset: (preset: 'fast' | 'balanced' | 'quality'): Promise<boolean> =>
      ipcRenderer.invoke('ai:setSpeedPreset', preset),
    listModels: (providerId: string): Promise<Array<{ id: string; name: string; recommended: boolean }>> =>
      ipcRenderer.invoke('ai:listModels', providerId),
    testConnection: (providerId: string): Promise<{ ok: boolean; status: string; message: string }> =>
      ipcRenderer.invoke('ai:testConnection', providerId),
    planScript: (payload: unknown): Promise<unknown> =>
      ipcRenderer.invoke('ai:planScript', payload),
    cancel: (): Promise<boolean> => ipcRenderer.invoke('ai:cancel'),
    onProgress: (callback: (payload: { stage: string; detail: string }) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, payload: { stage: string; detail: string }) => {
        callback(payload);
      };
      ipcRenderer.on('ai:progress', handler);
      return () => {
        ipcRenderer.removeListener('ai:progress', handler);
      };
    }
  },
  tts: {
    listVoices: (): Promise<Array<{ id: string; name: string; locale: string }>> =>
      ipcRenderer.invoke('tts:listVoices'),
    synthesize: (text: string, voiceName?: string, rate?: number): Promise<{ filePath: string; durationSec: number }> =>
      ipcRenderer.invoke('tts:synthesize', text, voiceName, rate)
  }
};

contextBridge.exposeInMainWorld('vidcastAPI', api);

export type VidCastAPI = typeof api;
