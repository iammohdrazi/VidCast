/**
 * Security utilities for VidCast on-demand asset downloads.
 */
export const ALLOWED_HOSTS = [
  'api.github.com',
  'cdn.jsdelivr.net',
  'raw.githubusercontent.com'
] as const;

export const ALLOWED_EXTENSIONS = [
  '.svg',
  '.png',
  '.json',
  '.wav',
  '.mp3',
  '.woff2',
  '.ttf'
] as const;

export const MAX_FILE_BYTES = 20 * 1024 * 1024; // 20 MB

export function isAllowedHost(hostname: string): boolean {
  return (ALLOWED_HOSTS as readonly string[]).includes(hostname.toLowerCase());
}

export function isAllowedExtension(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  return ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function validateRemoteUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (!isAllowedHost(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Reject path traversal, absolute paths, backslashes, and Windows drive letters.
 */
export function isSafeManifestPath(manifestPath: string): boolean {
  if (!manifestPath || typeof manifestPath !== 'string') return false;
  if (manifestPath.includes('\\')) return false;
  if (manifestPath.startsWith('/')) return false;
  if (/^[a-zA-Z]:/.test(manifestPath)) return false;
  const parts = manifestPath.split('/');
  if (parts.some((p) => p === '' || p === '.' || p === '..')) return false;
  return isAllowedExtension(manifestPath);
}

/**
 * Compare two semver strings (e.g. "1.0.0" vs "1.1.0").
 * Returns -1 if a < b, 0 if equal, 1 if a > b.
 */
export function compareVersions(a: string, b: string): -1 | 0 | 1 {
  const pa = a.replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const na = pa[i] ?? 0;
    const nb = pb[i] ?? 0;
    if (na < nb) return -1;
    if (na > nb) return 1;
  }
  return 0;
}

/**
 * Verify SHA-256 hex digest using Web Crypto API (works in browser & Node 20+).
 */
export async function computeSha256Hex(data: ArrayBuffer | Uint8Array): Promise<string> {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function verifySha256(
  data: ArrayBuffer | Uint8Array,
  expectedHex: string
): Promise<boolean> {
  if (!expectedHex || expectedHex.length !== 64) return false;
  const actual = await computeSha256Hex(data);
  return actual.toLowerCase() === expectedHex.toLowerCase();
}
