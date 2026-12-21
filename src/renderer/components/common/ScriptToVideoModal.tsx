import { useEffect, useState } from 'react';
import { Sparkles, X, ArrowRight, RotateCcw, ClipboardCopy, CheckCircle2 } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { CatalogSearchIndex } from '../../engine/ai/searchIndex';
import { sanitizeScriptInput } from '../../engine/ai/validator';
import { runRuleBasedPlanner } from '../../engine/ai/ruleBasedPlanner';
import { compileScenePlanToProject } from '../../engine/ai/compiler';
import { GapsLog } from '../../engine/ai/gapsLog';
import type { ScenePlan, ScriptToVideoOptions, VideoStyle } from '../../engine/ai/types';
import type { AspectRatio } from '../../types';

const SAMPLE_SCRIPTS = [
  {
    label: 'Night Fire Rescue (EN)',
    text: 'In the middle of the night, two workers jumped into a ditch because a fire broke out in the building.'
  },
  {
    label: 'Car Ramp Jump (EN)',
    text: 'Two cars speeding and jumps through a ramp above a helicopter and then lands.'
  },
  {
    label: 'Raat ki Aag (Hinglish)',
    text: 'Raat ke samay imarat mein aag lag gayi. Do majdoor bhaag kar gaddhe mein kood gaye.'
  },
  {
    label: 'Doctor Morning (EN)',
    text: 'A friendly doctor walked into the hospital in the morning. She waved to the nurse and talked to the patient.'
  }
];

interface ScriptToVideoModalProps {
  onClose: () => void;
  onOpenAiSettings?: () => void;
}

export function ScriptToVideoModal({ onClose, onOpenAiSettings }: ScriptToVideoModalProps) {
  const { library, project, loadProject, setStatusMessage } = useEditorStore();
  const [step, setStep] = useState<'input' | 'planning' | 'review'>('input');
  const [script, setScript] = useState(SAMPLE_SCRIPTS[0]!.text);
  const [options, setOptions] = useState<ScriptToVideoOptions>({
    targetDurationSec: 15,
    sceneCountMode: 'auto',
    fixedSceneCount: 3,
    aspectRatio: project.aspectRatio,
    style: 'dramatic',
    language: 'auto',
    narrationEnabled: false,
    captionsEnabled: true,
    musicEnabled: true
  });
  const [plan, setPlan] = useState<ScenePlan | null>(null);
  const [gapsMarkdown, setGapsMarkdown] = useState<string | null>(null);
  const [progressText, setProgressText] = useState('Analyzing script...');
  const [hasCloudKey, setHasCloudKey] = useState(false);
  const [needsConsent, setNeedsConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wordCount = script.trim().split(/\s+/).filter(Boolean).length;

  useEffect(() => {
    const ai = window.vidcastAPI?.ai;
    if (!ai) return;
    ai.getStatus()
      .then((snap) => {
        setHasCloudKey(snap.hasAnyCloudKey);
        setNeedsConsent(snap.hasAnyCloudKey && !snap.privateMode && !snap.cloudConsentGiven);
      })
      .catch(() => {});

    return ai.onProgress((p) => {
      setProgressText(`${p.stage}: ${p.detail}`);
    });
  }, []);

  const finalizePlan = (generated: ScenePlan) => {
    const gaps = new GapsLog();
    if (generated.substitutions && generated.substitutions.length > 0) {
      gaps.recordSubstitutions(generated.substitutions);
      setGapsMarkdown(gaps.exportToWishlistMarkdown());
    } else {
      setGapsMarkdown(null);
    }
    setPlan(generated);
    setStep('review');
  };

  const handleGenerate = async (forceOffline = false) => {
    setError(null);
    if (!library) {
      setError('Asset catalog is still loading.');
      return;
    }
    const sanitized = sanitizeScriptInput(script);
    if (sanitized.blocked) {
      setError(sanitized.blockReason ?? 'Script violates safety guidelines.');
      return;
    }
    if (!sanitized.text) {
      setError('Please enter a script or pick one of the sample scripts.');
      return;
    }

    const index = new CatalogSearchIndex(library);
    const shortlist = index.buildShortlist(sanitized.text, 15);

    if (forceOffline || !window.vidcastAPI?.ai) {
      finalizePlan(runRuleBasedPlanner(sanitized.text, options, shortlist));
      return;
    }

    setStep('planning');
    setProgressText('Finding best catalog assets...');
    try {
      const result = (await window.vidcastAPI.ai.planScript({
        script: sanitized.text,
        options,
        shortlist,
        forceOffline
      })) as ScenePlan;
      finalizePlan(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI planning failed.');
      setStep('input');
    }
  };

  const handleGrantConsent = async () => {
    await window.vidcastAPI?.ai?.setConsent(true);
    setNeedsConsent(false);
    void handleGenerate(false);
  };

  const handleCancelPlanning = () => {
    void window.vidcastAPI?.ai?.cancel();
    setStep('input');
  };

  const handleOpenInEditor = () => {
    if (!plan || !library) return;
    const compiled = compileScenePlanToProject(plan, library, options);
    loadProject(compiled, null);
    setStatusMessage(
      `Created "${compiled.name}" (${compiled.segments.length} scenes) via ${plan.providerUsed ?? 'planner'}`
    );
    onClose();
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ width: 720, maxWidth: '94vw', maxHeight: '88vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={18} color="#60a5fa" />
            <h3 style={{ fontSize: 17 }}>Script to Video</h3>
            <span className="pill">
              {step === 'input'
                ? '1. Script & Options'
                : step === 'planning'
                ? '2. Planning...'
                : '3. Storyboard Review'}
            </span>
          </div>
          <button className="btn btn-icon" onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        {step === 'input' && (
          <>
            {!hasCloudKey && (
              <div
                className="prop-section"
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderColor: 'rgba(96,165,250,0.4)'
                }}
              >
                <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Add a free AI key (Groq / Gemini) for smarter scenes — or continue with the
                  built-in offline planner.
                </span>
                {onOpenAiSettings && (
                  <button className="btn" onClick={onOpenAiSettings}>
                    Settings &gt; AI
                  </button>
                )}
              </div>
            )}

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {SAMPLE_SCRIPTS.map((s) => (
                <button key={s.label} className="btn" onClick={() => setScript(s.text)}>
                  {s.label}
                </button>
              ))}
            </div>

            <label className="prop-label">
              Paste your script or story (English, Hindi, or Hinglish) — {wordCount} words
              <textarea
                className="input"
                rows={5}
                value={script}
                onChange={(e) => setScript(e.target.value)}
                placeholder="Write your scene story here..."
                style={{ resize: 'vertical', lineHeight: 1.5 }}
              />
            </label>

            <div className="prop-grid-2">
              <label className="prop-label">
                Style
                <select
                  className="select"
                  value={options.style}
                  onChange={(e) => setOptions({ ...options, style: e.target.value as VideoStyle })}
                >
                  <option value="dramatic">Dramatic</option>
                  <option value="calm">Calm</option>
                  <option value="funny">Funny</option>
                  <option value="educational">Educational</option>
                </select>
              </label>
              <label className="prop-label">
                Aspect Ratio
                <select
                  className="select"
                  value={options.aspectRatio}
                  onChange={(e) =>
                    setOptions({ ...options, aspectRatio: e.target.value as AspectRatio })
                  }
                >
                  <option value="16:9">16:9 Landscape</option>
                  <option value="9:16">9:16 Vertical (Shorts)</option>
                  <option value="1:1">1:1 Square</option>
                </select>
              </label>
              <label className="prop-label">
                Target Duration (sec)
                <input
                  className="input"
                  type="number"
                  min={5}
                  max={180}
                  value={options.targetDurationSec}
                  onChange={(e) =>
                    setOptions({ ...options, targetDurationSec: Math.max(5, Number(e.target.value)) })
                  }
                />
              </label>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, paddingBottom: 4 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                  <input
                    type="checkbox"
                    checked={options.captionsEnabled}
                    onChange={(e) => setOptions({ ...options, captionsEnabled: e.target.checked })}
                  />
                  Captions
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                  <input
                    type="checkbox"
                    checked={options.musicEnabled}
                    onChange={(e) => setOptions({ ...options, musicEnabled: e.target.checked })}
                  />
                  Music
                </label>
              </div>
            </div>

            {needsConsent && (
              <div className="prop-section" style={{ borderColor: 'rgba(250,204,21,0.45)' }}>
                <div style={{ fontSize: 12 }}>
                  <strong>First-use cloud AI consent:</strong> Your script will be sent to your
                  selected AI provider to plan scenes. Free tiers may use submitted text to improve
                  their products.
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-primary" onClick={() => void handleGrantConsent()}>
                    Allow Cloud AI &amp; Continue
                  </button>
                  <button className="btn" onClick={() => void handleGenerate(true)}>
                    Use Offline Planner
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div style={{ color: '#fca5a5', fontSize: 12, background: 'rgba(239,68,68,0.14)', padding: 8, borderRadius: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span>{error}</span>
                <button className="btn" onClick={() => void handleGenerate(true)}>
                  Use Offline Planner
                </button>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button className="btn" onClick={onClose}>
                Cancel
              </button>
              <button className="btn" onClick={() => void handleGenerate(true)}>
                Offline Plan
              </button>
              <button className="btn btn-primary" onClick={() => void handleGenerate(false)}>
                Generate Storyboard <ArrowRight size={14} />
              </button>
            </div>
          </>
        )}

        {step === 'planning' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '20px 0', alignItems: 'center' }}>
            <div style={{ fontSize: 14, fontWeight: 600 }}>{progressText}</div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: '65%' }} />
            </div>
            <button className="btn" onClick={handleCancelPlanning}>
              Cancel
            </button>
          </div>
        )}

        {step === 'review' && plan && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
              <span>
                <strong>{plan.scenes.length} scenes</strong> · {plan.totalDurationSec}s · Language:{' '}
                <code>{plan.language}</code>
              </span>
              <span className="pill synced">Planner: {plan.providerUsed ?? 'offline'}</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 320, overflowY: 'auto' }}>
              {plan.scenes.map((sc, idx) => (
                <div key={sc.id} className="prop-section" style={{ gap: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                    <span>
                      Scene {idx + 1} · {sc.durationSec}s
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                      BG: {sc.background.id} ({sc.background.timeOfDay}) · Cam: {sc.camera.type}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-primary)' }}>{sc.summary}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                    Characters: {sc.characters.map((c) => `${c.count}× ${c.id}`).join(', ') || 'none'} ·
                    Elements: {sc.elements.map((e) => e.id).join(', ') || 'none'}
                  </div>
                  {sc.substitutions && sc.substitutions.length > 0 && (
                    <div style={{ fontSize: 11, color: '#fde047' }}>
                      Used substitute: {sc.substitutions.map((s) => `${s.requestedId} → ${s.usedId}`).join(', ')}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {plan.customAssets && plan.customAssets.length > 0 && (
              <div className="prop-section" style={{ borderColor: 'rgba(34,197,94,0.4)' }}>
                <span style={{ fontSize: 11, color: '#86efac' }}>
                  <strong>Locally synthesized missing assets:</strong>{' '}
                  {plan.customAssets.map((c) => c.name).join(', ')}
                </span>
              </div>
            )}

            {gapsMarkdown && (
              <div className="prop-section">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="prop-title">Missing Catalog Concepts (ASSET_PLAN Wishlist)</span>
                  <button
                    className="btn"
                    onClick={() => {
                      void navigator.clipboard?.writeText(gapsMarkdown);
                      setStatusMessage('Copied gaps wishlist markdown to clipboard.');
                    }}
                  >
                    <ClipboardCopy size={12} /> Copy Markdown
                  </button>
                </div>
                <pre style={{ fontSize: 11, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>
                  {gapsMarkdown}
                </pre>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <button className="btn" onClick={() => setStep('input')}>
                <RotateCcw size={13} /> Edit Script
              </button>
              <button className="btn btn-primary" onClick={handleOpenInEditor}>
                <CheckCircle2 size={14} /> Open in Editor
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
