import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { app, ipcMain } from 'electron';

export interface SapiVoiceInfo {
  id: string;
  name: string;
  locale: string;
}

/**
 * Offline Windows Speech Synthesis (System.Speech / SAPI) IPC layer.
 * Needs zero internet and zero API keys.
 */
export function registerTtsIpcHandlers(): void {
  ipcMain.handle('tts:listVoices', async (): Promise<SapiVoiceInfo[]> => {
    if (process.platform !== 'win32') return [];
    const script =
      'Add-Type -AssemblyName System.Speech; ' +
      '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; ' +
      '$s.GetInstalledVoices() | ForEach-Object { $_.VoiceInfo | Select-Object Name, Culture | ConvertTo-Json -Compress }';
    return new Promise((resolve) => {
      execFile('powershell.exe', ['-NoProfile', '-Command', script], { timeout: 8000 }, (err, stdout) => {
        if (err || !stdout.trim()) {
          resolve([]);
          return;
        }
        const voices: SapiVoiceInfo[] = [];
        for (const line of stdout.trim().split(/\r?\n/)) {
          try {
            const parsed = JSON.parse(line) as { Name?: string; Culture?: { Name?: string } };
            if (parsed.Name) {
              voices.push({
                id: parsed.Name,
                name: parsed.Name,
                locale: parsed.Culture?.Name ?? 'en-US'
              });
            }
          } catch {
            // Skip non-JSON lines
          }
        }
        resolve(voices);
      });
    });
  });

  ipcMain.handle(
    'tts:synthesize',
    async (_event, text: string, voiceName?: string, rate = 0): Promise<{ filePath: string; durationSec: number }> => {
      if (process.platform !== 'win32') {
        throw new Error('Windows SAPI TTS is only available on Windows.');
      }
      const outDir = path.join(app.getPath('userData'), 'data', 'temp', 'tts');
      fs.mkdirSync(outDir, { recursive: true });
      const filePath = path.join(outDir, `narration_${Date.now().toString(36)}.wav`);

      const safeText = text.replace(/'/g, "''").slice(0, 2000);
      const safeVoice = (voiceName ?? '').replace(/'/g, "''");
      const clampedRate = Math.max(-10, Math.min(10, Math.round(rate)));
      const selectVoiceCmd = safeVoice ? `$s.SelectVoice('${safeVoice}'); ` : '';

      const script =
        'Add-Type -AssemblyName System.Speech; ' +
        '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; ' +
        selectVoiceCmd +
        `$s.Rate = ${clampedRate}; ` +
        `$s.SetOutputToWaveFile('${filePath.replace(/'/g, "''")}'); ` +
        `$s.Speak('${safeText}'); ` +
        '$s.Dispose();';

      await new Promise<void>((resolve, reject) => {
        execFile('powershell.exe', ['-NoProfile', '-Command', script], { timeout: 30000 }, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });

      const words = text.trim().split(/\s+/).filter(Boolean).length;
      const estimatedSec = Math.max(1.0, (words / 145) * 60);
      return { filePath, durationSec: Number(estimatedSec.toFixed(2)) };
    }
  );
}
