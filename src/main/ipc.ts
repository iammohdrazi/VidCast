import { app, dialog, ipcMain, type BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { FfmpegExporter, type ExportJobOptions } from './exporter';
import { registerAiIpcHandlers } from './ai/ipc';
import { registerTtsIpcHandlers } from './tts/sapi';

const exporter = new FfmpegExporter();

function getAssetsRoot(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'assets');
  }
  return path.join(app.getAppPath(), 'assets');
}

function getRecoveryPath(): string {
  const dir = path.join(app.getPath('userData'), 'recovery');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, 'autosave.vidcast');
}

function getRecentPath(): string {
  const dir = app.getPath('userData');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, 'recent-projects.json');
}

function addRecentProject(filePath: string): void {
  const recentFile = getRecentPath();
  let list: string[] = [];
  if (fs.existsSync(recentFile)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(recentFile, 'utf-8'));
      if (Array.isArray(parsed)) list = parsed.filter((x) => typeof x === 'string');
    } catch {
      list = [];
    }
  }
  list = [filePath, ...list.filter((p) => p !== filePath)].slice(0, 10);
  fs.writeFileSync(recentFile, JSON.stringify(list, null, 2), 'utf-8');
}

export function registerIpcHandlers(getMainWindow: () => BrowserWindow | null): void {
  registerAiIpcHandlers(getMainWindow);
  registerTtsIpcHandlers();
  ipcMain.handle('assets:getRoot', () => getAssetsRoot());

  ipcMain.handle('assets:readJson', (_event, relPath: string) => {
    const safePath = path.normalize(path.join(getAssetsRoot(), relPath));
    if (!safePath.startsWith(getAssetsRoot())) {
      throw new Error('Invalid asset path.');
    }
    const content = fs.readFileSync(safePath, 'utf-8');
    return JSON.parse(content) as unknown;
  });

  ipcMain.handle('assets:readText', (_event, relPath: string) => {
    const safePath = path.normalize(path.join(getAssetsRoot(), relPath));
    if (!safePath.startsWith(getAssetsRoot())) {
      throw new Error('Invalid asset path.');
    }
    return fs.readFileSync(safePath, 'utf-8');
  });

  ipcMain.handle('project:open', async () => {
    const win = getMainWindow();
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: 'Open VidCast Project',
      filters: [{ name: 'VidCast Project', extensions: ['vidcast', 'json'] }],
      properties: ['openFile']
    });
    if (res.canceled || !res.filePaths[0]) return null;
    const filePath = res.filePaths[0];
    const content = fs.readFileSync(filePath, 'utf-8');
    addRecentProject(filePath);
    return { filePath, content };
  });

  ipcMain.handle('project:save', async (_event, filePath: string | null, content: string) => {
    let target = filePath;
    if (!target) {
      const win = getMainWindow();
      const res = await dialog.showSaveDialog(win ?? undefined!, {
        title: 'Save VidCast Project',
        defaultPath: 'untitled.vidcast',
        filters: [{ name: 'VidCast Project', extensions: ['vidcast'] }]
      });
      if (res.canceled || !res.filePath) return null;
      target = res.filePath;
    }
    fs.writeFileSync(target, content, 'utf-8');
    addRecentProject(target);
    return target;
  });

  ipcMain.handle('project:recent', () => {
    const recentFile = getRecentPath();
    if (!fs.existsSync(recentFile)) return [];
    try {
      const parsed = JSON.parse(fs.readFileSync(recentFile, 'utf-8'));
      return Array.isArray(parsed) ? parsed.filter((p) => typeof p === 'string') : [];
    } catch {
      return [];
    }
  });

  ipcMain.handle('project:recoverySave', (_event, content: string) => {
    fs.writeFileSync(getRecoveryPath(), content, 'utf-8');
    return true;
  });

  ipcMain.handle('project:recoveryLoad', () => {
    const p = getRecoveryPath();
    if (!fs.existsSync(p)) return null;
    return fs.readFileSync(p, 'utf-8');
  });

  ipcMain.handle('project:recoveryClear', () => {
    const p = getRecoveryPath();
    if (fs.existsSync(p)) fs.unlinkSync(p);
    return true;
  });

  ipcMain.handle('audio:pickFile', async () => {
    const win = getMainWindow();
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: 'Import Audio File',
      filters: [{ name: 'Audio', extensions: ['mp3', 'wav', 'ogg', 'm4a'] }],
      properties: ['openFile']
    });
    if (res.canceled || !res.filePaths[0]) return null;
    return res.filePaths[0];
  });

  ipcMain.handle('export:choosePath', async (_event, defaultName: string) => {
    const win = getMainWindow();
    const res = await dialog.showSaveDialog(win ?? undefined!, {
      title: 'Export MP4 Video',
      defaultPath: defaultName || 'vidcast-export.mp4',
      filters: [{ name: 'MP4 Video', extensions: ['mp4'] }]
    });
    return res.canceled ? null : res.filePath ?? null;
  });

  ipcMain.handle('export:start', async (_event, options: ExportJobOptions) => {
    const win = getMainWindow();
    await exporter.start(options, (pct, frame) => {
      win?.webContents.send('export:progress', { percent: pct, frame });
    });
    return true;
  });

  ipcMain.handle('export:writeFrame', async (_event, pngBase64: string) => {
    const buffer = Buffer.from(pngBase64, 'base64');
    await exporter.writeFrame(buffer);
    return exporter.getFramesWritten();
  });

  ipcMain.handle('export:finish', async () => {
    await exporter.finish();
    return true;
  });

  ipcMain.handle('export:cancel', () => {
    exporter.cancel();
    return true;
  });
}
