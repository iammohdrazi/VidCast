import { useCallback, useEffect, useState } from 'react';
import { Trash2, Plus, ArrowUp, ArrowDown, CheckCircle2, AlertCircle } from 'lucide-react';

interface MaskedKey {
  id: string;
  hint: string;
}

interface ProviderRow {
  id: string;
  label: string;
  signupUrl: string | null;
  requiresKey: boolean;
  isCloud: boolean;
  enabled: boolean;
  selectedModel: string;
  maskedKeys: MaskedKey[];
  priority: number;
}

interface AiSettingsSnap {
  privateMode: boolean;
  cloudConsentGiven: boolean;
  speedPreset: 'fast' | 'balanced' | 'quality';
  priority: string[];
  encryptionAvailable: boolean;
  hasAnyCloudKey: boolean;
  customBaseUrl: string;
}

export function SettingsAiTab() {
  const [providers, setProviders] = useState<ProviderRow[]>([]);
  const [settings, setSettings] = useState<AiSettingsSnap | null>(null);
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({});
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; msg: string }>>({});
  const [modelsByProvider, setModelsByProvider] = useState<
    Record<string, Array<{ id: string; name: string; recommended: boolean }>>
  >({});
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const ai = window.vidcastAPI?.ai;
    if (!ai) {
      setError('AI key management requires the VidCast Electron desktop app.');
      return;
    }
    try {
      const res = await ai.getProviders();
      setProviders(res.providers.sort((a, b) => a.priority - b.priority));
      setSettings(res.settings);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load AI settings.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAddKey = async (providerId: string) => {
    const ai = window.vidcastAPI?.ai;
    const raw = (keyDrafts[providerId] ?? '').trim();
    if (!ai || !raw) return;
    try {
      await ai.setKey(providerId, raw);
      setKeyDrafts((prev) => ({ ...prev, [providerId]: '' }));
      setError(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to store key securely.');
    }
  };

  const handleRemoveKey = async (providerId: string, keyId: string) => {
    const ai = window.vidcastAPI?.ai;
    if (!ai) return;
    await ai.removeKey(providerId, keyId);
    await load();
  };

  const handleTest = async (providerId: string) => {
    const ai = window.vidcastAPI?.ai;
    if (!ai) return;
    const res = await ai.testConnection(providerId);
    setTestResults((prev) => ({ ...prev, [providerId]: { ok: res.ok, msg: res.message } }));
    if (res.ok) {
      const models = await ai.listModels(providerId);
      setModelsByProvider((prev) => ({ ...prev, [providerId]: models }));
    }
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    const ai = window.vidcastAPI?.ai;
    if (!ai || !settings) return;
    const next = [...providers.map((p) => p.id)];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    const [moved] = next.splice(index, 1);
    if (moved) next.splice(target, 0, moved);
    await ai.setPriority(next);
    await load();
  };

  if (!window.vidcastAPI?.ai) {
    return (
      <div className="prop-section" style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
        AI settings and encrypted API key storage run in the Electron desktop app (`npm run dev`).
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 420, overflowY: 'auto' }}>
      <div className="prop-section">
        <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
          <strong>Privacy note:</strong> Your script is sent to the selected provider. Free tiers
          of some providers may use submitted text to improve their products. Choose{' '}
          <strong>Offline planner</strong> or <strong>Ollama</strong> if your script is private.
        </div>

        <div className="prop-grid-2" style={{ marginTop: 6 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <input
              type="checkbox"
              checked={settings?.privateMode ?? false}
              onChange={(e) => {
                void window.vidcastAPI?.ai?.setPrivateMode(e.target.checked).then(load);
              }}
            />
            Private Mode (block all cloud AI)
          </label>

          <label className="prop-label">
            Speed vs Quality
            <select
              className="select"
              value={settings?.speedPreset ?? 'fast'}
              onChange={(e) => {
                void window.vidcastAPI?.ai
                  ?.setSpeedPreset(e.target.value as 'fast' | 'balanced' | 'quality')
                  .then(load);
              }}
            >
              <option value="fast">Fast (6s timeout)</option>
              <option value="balanced">Balanced (9s timeout)</option>
              <option value="quality">Quality (14s timeout)</option>
            </select>
          </label>
        </div>

        {settings && !settings.encryptionAvailable && (
          <div style={{ color: '#fca5a5', fontSize: 11 }}>
            OS encryption (Electron safeStorage) is unavailable — storing API keys is disabled for
            safety.
          </div>
        )}
      </div>

      {error && (
        <div style={{ color: '#fca5a5', fontSize: 12, background: 'rgba(239,68,68,0.14)', padding: 8, borderRadius: 6 }}>
          {error}
        </div>
      )}

      {providers.map((p, idx) => {
        const test = testResults[p.id];
        const models = modelsByProvider[p.id] ?? [];
        return (
          <div key={p.id} className="prop-section" style={{ gap: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={p.enabled}
                  onChange={(e) => {
                    void window.vidcastAPI?.ai?.setProviderEnabled(p.id, e.target.checked).then(load);
                  }}
                />
                {p.label}
              </label>
              <div style={{ display: 'flex', gap: 4 }}>
                <button className="btn btn-icon" disabled={idx === 0} onClick={() => void handleMove(idx, -1)} title="Move up">
                  <ArrowUp size={12} />
                </button>
                <button className="btn btn-icon" disabled={idx === providers.length - 1} onClick={() => void handleMove(idx, 1)} title="Move down">
                  <ArrowDown size={12} />
                </button>
                <button className="btn" onClick={() => void handleTest(p.id)}>
                  Test
                </button>
              </div>
            </div>

            {p.signupUrl && (
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                Get a free key: <code>{p.signupUrl}</code>
              </div>
            )}

            {p.requiresKey && (
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  className="input"
                  type="password"
                  placeholder="Paste API key (stored encrypted)"
                  value={keyDrafts[p.id] ?? ''}
                  onChange={(e) => setKeyDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))}
                />
                <button className="btn btn-primary" onClick={() => void handleAddKey(p.id)}>
                  <Plus size={12} /> Add
                </button>
              </div>
            )}

            {p.maskedKeys.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {p.maskedKeys.map((k) => (
                  <span
                    key={k.id}
                    className="pill"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    <code>{k.hint}</code>
                    <button
                      style={{ background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer' }}
                      title="Remove key"
                      onClick={() => void handleRemoveKey(p.id, k.id)}
                    >
                      <Trash2 size={11} />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {models.length > 0 && (
              <label className="prop-label">
                Model
                <select
                  className="select"
                  value={p.selectedModel}
                  onChange={(e) => {
                    void window.vidcastAPI?.ai?.setSelectedModel(p.id, e.target.value).then(load);
                  }}
                >
                  <option value="">Auto (Recommended)</option>
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} {m.recommended ? '★ Recommended' : ''}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {test && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 11,
                  color: test.ok ? '#86efac' : '#fca5a5'
                }}
              >
                {test.ok ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
                {test.msg}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
