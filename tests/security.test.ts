import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  compareVersions,
  computeSha256Hex,
  isAllowedExtension,
  isAllowedHost,
  isSafeManifestPath,
  validateRemoteUrl,
  verifySha256
} from '../src/renderer/services/security';
import { DownloadRateLimiter } from '../src/renderer/services/rateLimiter';
import { resolveDataFolderChoice } from '../src/renderer/services/dataFolder';

describe('security allow-lists and path validation', () => {
  it('allows only approved HTTPS hosts', () => {
    expect(isAllowedHost('api.github.com')).toBe(true);
    expect(isAllowedHost('cdn.jsdelivr.net')).toBe(true);
    expect(isAllowedHost('raw.githubusercontent.com')).toBe(true);
    expect(isAllowedHost('evil.example.com')).toBe(false);
    expect(validateRemoteUrl('https://cdn.jsdelivr.net/gh/user/VidCast-assets@v1.0.0/manifest.json')).toBe(true);
    expect(validateRemoteUrl('http://cdn.jsdelivr.net/gh/user/VidCast-assets@v1.0.0/manifest.json')).toBe(false);
    expect(validateRemoteUrl('https://evil.example.com/a.svg')).toBe(false);
  });

  it('allows only approved file extensions', () => {
    expect(isAllowedExtension('characters/doctor/full.svg')).toBe(true);
    expect(isAllowedExtension('audio/sfx/pop.wav')).toBe(true);
    expect(isAllowedExtension('catalog/characters.json')).toBe(true);
    expect(isAllowedExtension('scripts/run.exe')).toBe(false);
    expect(isAllowedExtension('payload.js')).toBe(false);
  });

  it('rejects path traversal, backslashes, absolute paths, and drive letters', () => {
    expect(isSafeManifestPath('characters/doctor/full.svg')).toBe(true);
    expect(isSafeManifestPath('../secret.json')).toBe(false);
    expect(isSafeManifestPath('characters/../evil.svg')).toBe(false);
    expect(isSafeManifestPath('C:/Windows/System32/cmd.exe')).toBe(false);
    expect(isSafeManifestPath('/etc/passwd.json')).toBe(false);
    expect(isSafeManifestPath('characters\\doctor\\full.svg')).toBe(false);
  });

  it('verifies SHA-256 checksums accurately', async () => {
    const bytes = new TextEncoder().encode('vidcast');
    const hash = await computeSha256Hex(bytes);
    expect(await verifySha256(bytes, hash)).toBe(true);
    expect(await verifySha256(bytes, '0'.repeat(64))).toBe(false);
    expect(await verifySha256(bytes, 'short')).toBe(false);
  });

  it('compares semver versions accurately', () => {
    expect(compareVersions('1.0.0', '1.0.0')).toBe(0);
    expect(compareVersions('1.0.0', '1.1.0')).toBe(-1);
    expect(compareVersions('v2.0.0', '1.9.9')).toBe(1);
  });
});

describe('download rate limiter', () => {
  it('enforces max 2 concurrent downloads', () => {
    const limiter = new DownloadRateLimiter();
    expect(limiter.acquire(1000)).toBe(true);
    expect(limiter.acquire(1001)).toBe(true);
    expect(limiter.canStart(1002).allowed).toBe(false);
    limiter.release();
    expect(limiter.acquire(1003)).toBe(true);
  });

  it('enforces max 30 items per 10-minute sliding window', () => {
    const limiter = new DownloadRateLimiter();
    const t0 = 1_000_000;
    for (let i = 0; i < 30; i++) {
      expect(limiter.acquire(t0 + i * 100)).toBe(true);
      limiter.release();
    }
    expect(limiter.canStart(t0 + 5_000).allowed).toBe(false);
    expect(limiter.getRemainingInWindow(t0 + 5_000)).toBe(0);
    // After 10 minutes + 1s, window resets
    expect(limiter.canStart(t0 + 10 * 60 * 1000 + 1_000).allowed).toBe(true);
  });
});

describe('data folder resolution and logo presence', () => {
  it('uses <installDir>\\data when writable and falls back to userData otherwise', () => {
    const writable = resolveDataFolderChoice('C:\\Apps\\VidCast', 'C:\\Users\\u\\AppData\\Roaming\\VidCast', true);
    expect(writable.baseDir).toBe('C:\\Apps\\VidCast\\data');
    expect(writable.usedFallback).toBe(false);

    const fallback = resolveDataFolderChoice('C:\\Program Files\\VidCast', 'C:\\Users\\u\\AppData\\Roaming\\VidCast', false);
    expect(fallback.baseDir).toBe('C:\\Users\\u\\AppData\\Roaming\\VidCast\\data');
    expect(fallback.usedFallback).toBe(true);
  });

  it('verifies logo files are bundled in the app repo', () => {
    const root = process.cwd();
    expect(fs.existsSync(path.join(root, 'build', 'icons', 'icon.png'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'build', 'icons', 'icon.ico'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'src', 'renderer', 'assets', 'logo.png'))).toBe(true);
  });
});
