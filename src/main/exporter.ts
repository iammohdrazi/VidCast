import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import ffmpegStatic from 'ffmpeg-static';

export interface ExportJobOptions {
  outputPath: string;
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  audioPath?: string;
}

export class FfmpegExporter {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private finished = false;
  private cancelled = false;
  private writtenFrames = 0;
  private totalFrames = 0;
  private outputPath = '';
  private lastError = '';

  start(options: ExportJobOptions, onProgress: (pct: number, frame: number) => void): Promise<void> {
    if (this.proc) {
      throw new Error('An export job is already running.');
    }
    const ffmpegPath = resolveFfmpegPath();
    if (!ffmpegPath) {
      throw new Error('FFmpeg binary not found via ffmpeg-static.');
    }

    const dir = path.dirname(options.outputPath);
    fs.mkdirSync(dir, { recursive: true });

    this.finished = false;
    this.cancelled = false;
    this.writtenFrames = 0;
    this.totalFrames = Math.max(1, options.totalFrames);
    this.outputPath = options.outputPath;
    this.lastError = '';

    const args: string[] = [
      '-y',
      '-f',
      'image2pipe',
      '-vcodec',
      'png',
      '-r',
      String(options.fps),
      '-i',
      '-'
    ];

    const hasAudio = Boolean(options.audioPath && fs.existsSync(options.audioPath));
    const durationSec = (this.totalFrames / Math.max(1, options.fps)).toFixed(3);

    if (hasAudio && options.audioPath) {
      args.push('-i', options.audioPath);
    }

    args.push(
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '20',
      '-pix_fmt',
      'yuv420p',
      '-vf',
      `scale=${options.width}:${options.height}`,
      '-movflags',
      '+faststart'
    );

    if (hasAudio) {
      // Pad short SFX/audio with silence so FFmpeg never stops before all video frames arrive
      args.push('-map', '0:v:0', '-map', '1:a:0', '-af', 'apad', '-c:a', 'aac', '-b:a', '192k', '-t', durationSec);
    }

    args.push(options.outputPath);

    return new Promise((resolve, reject) => {
      const child = spawn(ffmpegPath, args, { stdio: ['pipe', 'pipe', 'pipe'] });
      this.proc = child;
      let stderrBuf = '';

      child.stdin.on('error', (err) => {
        this.lastError = stderrBuf.slice(-400) || err.message;
      });

      child.stderr.on('data', (chunk: Buffer) => {
        stderrBuf += chunk.toString();
        const match = stderrBuf.match(/frame=\s*(\d+)/g);
        if (match && match.length > 0) {
          const last = match[match.length - 1];
          const num = parseInt((last ?? '').replace(/\D/g, ''), 10);
          if (!Number.isNaN(num)) {
            onProgress(Math.min(99, Math.round((num / this.totalFrames) * 100)), num);
          }
        }
      });

      child.on('error', (err) => {
        this.proc = null;
        reject(err);
      });

      child.on('close', (code) => {
        this.proc = null;
        if (this.cancelled) {
          if (fs.existsSync(this.outputPath)) {
            fs.unlinkSync(this.outputPath);
          }
          reject(new Error('Export cancelled by user.'));
          return;
        }
        if (code === 0) {
          onProgress(100, this.totalFrames);
          resolve();
        } else {
          this.lastError = stderrBuf.slice(-400);
          reject(new Error(`FFmpeg exited with code ${code}: ${this.lastError}`));
        }
      });

      // Resolve immediately once stdin is ready; callers await finish() for close.
      resolve();
    });
  }

  writeFrame(pngBuffer: Buffer): Promise<void> {
    if (!this.proc || this.cancelled || this.finished) {
      const detail = this.lastError ? ` FFmpeg error: ${this.lastError}` : '';
      return Promise.reject(new Error(`Export stream is not active.${detail}`));
    }
    const stdin = this.proc.stdin;
    this.writtenFrames += 1;
    if (stdin.write(pngBuffer)) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      stdin.once('drain', resolve);
    });
  }

  finish(): Promise<void> {
    if (!this.proc) {
      return Promise.resolve();
    }
    this.finished = true;
    const child = this.proc;
    return new Promise((resolve, reject) => {
      child.once('close', (code) => {
        this.proc = null;
        if (this.cancelled) {
          reject(new Error('Export cancelled.'));
        } else if (code === 0) {
          resolve();
        } else {
          reject(new Error(`FFmpeg finish failed with code ${code}`));
        }
      });
      child.stdin.end();
    });
  }

  cancel(): void {
    this.cancelled = true;
    if (this.proc) {
      try {
        this.proc.stdin.end();
        this.proc.kill('SIGKILL');
      } catch {
        // Ignore teardown errors
      }
      this.proc = null;
    }
  }

  getFramesWritten(): number {
    return this.writtenFrames;
  }
}

function resolveFfmpegPath(): string | null {
  if (typeof ffmpegStatic === 'string' && ffmpegStatic.length > 0) {
    const unpacked = ffmpegStatic.replace('app.asar', 'app.asar.unpacked');
    if (fs.existsSync(unpacked)) return unpacked;
    if (fs.existsSync(ffmpegStatic)) return ffmpegStatic;
  }
  return null;
}
