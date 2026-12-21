import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { AiKeyStore, type SafeStorageLike } from '../src/main/ai/keyStore';

const mockSafeStorage: SafeStorageLike = {
  isEncryptionAvailable: () => true,
  encryptString: (plain: string) => Buffer.from(plain.split('').reverse().join(''), 'utf-8'),
  decryptString: (enc: Buffer) => enc.toString('utf-8').split('').reverse().join('')
};

const unavailableSafeStorage: SafeStorageLike = {
  isEncryptionAvailable: () => false,
  encryptString: () => {
    throw new Error('unavailable');
  },
  decryptString: () => {
    throw new Error('unavailable');
  }
};

describe('AiKeyStore (safeStorage encrypted key management)', () => {
  it('refuses to store keys when safeStorage encryption is unavailable', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vidcast-ks-unavail-'));
    try {
      const store = new AiKeyStore(dir, unavailableSafeStorage);
      expect(store.isEncryptionAvailable()).toBe(false);
      expect(() => store.addKey('groq', 'gsk_1234567890abcdef')).toThrow(/safeStorage/i);
      expect(store.getHasAnyCloudKey()).toBe(false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('encrypts keys on disk and exposes only masked hints to renderer', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vidcast-ks-enc-'));
    try {
      const store = new AiKeyStore(dir, mockSafeStorage);
      const rawKey = 'gsk_super_secret_key_9876';
      const added = store.addKey('groq', rawKey);

      // Renderer-facing masked list never contains the raw key
      expect(added.hint).toBe('••••9876');
      const masked = store.getMaskedKeys('groq');
      expect(masked.length).toBe(1);
      expect(JSON.stringify(masked)).not.toContain(rawKey);

      // On-disk JSON never contains the raw key in plain text
      const onDisk = fs.readFileSync(path.join(dir, 'ai-settings.json'), 'utf-8');
      expect(onDisk).not.toContain(rawKey);

      // Main-process decryption still recovers the exact key
      expect(store.getDecryptedKeys('groq')).toEqual([rawKey]);

      // Private mode and consent persist cleanly
      store.setPrivateMode(true);
      store.setCloudConsent(true);
      const snap = store.getSettingsSnapshot();
      expect(snap.privateMode).toBe(true);
      expect(snap.cloudConsentGiven).toBe(true);
      expect(snap.hasAnyCloudKey).toBe(true);

      // Removing key clears it
      expect(store.removeKey('groq', added.id)).toBe(true);
      expect(store.getMaskedKeys('groq').length).toBe(0);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
