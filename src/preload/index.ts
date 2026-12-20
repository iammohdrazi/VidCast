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
  }
};

contextBridge.exposeInMainWorld('vidcastAPI', api);

export type VidCastAPI = typeof api;
