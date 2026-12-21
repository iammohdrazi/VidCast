import { useState } from 'react';
import { X } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { getTtsProvider } from '../../services/ttsService';
import logoUrl from '../../assets/logo.png';
import type { AspectRatio, ExportFps } from '../../types';
import { SettingsAiTab } from './SettingsAiTab';

interface SettingsModalProps {
  onClose: () => void;
  initialTab?: 'general' | 'ai';
}

export function SettingsModal({ onClose, initialTab = 'general' }: SettingsModalProps) {
  const { project, setProjectMeta, recentProjects } = useEditorStore();
  const [tab, setTab] = useState<'general' | 'ai'>(initialTab);
  const tts = getTtsProvider();

  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ width: tab === 'ai' ? 620 : 440, maxWidth: '94vw' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img
              src={logoUrl}
              alt="VidCast"
              style={{ width: 28, height: 28, borderRadius: 6, objectFit: 'cover' }}
            />
            <h3 style={{ fontSize: 16 }}>Settings</h3>
          </div>
          <button className="btn btn-icon" onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className={`btn ${tab === 'general' ? 'btn-primary' : ''}`}
            onClick={() => setTab('general')}
          >
            General
          </button>
          <button
            className={`btn ${tab === 'ai' ? 'btn-primary' : ''}`}
            onClick={() => setTab('ai')}
          >
            AI Providers
          </button>
        </div>

        {tab === 'ai' ? (
          <SettingsAiTab />
        ) : (
          <>
            <label className="prop-label">
              Project Name
              <input
                className="input"
                value={project.name}
                onChange={(e) => setProjectMeta({ name: e.target.value })}
              />
            </label>

            <div className="prop-grid-2">
              <label className="prop-label">
                Aspect Ratio
                <select
                  className="select"
                  value={project.aspectRatio}
                  onChange={(e) => setProjectMeta({ aspectRatio: e.target.value as AspectRatio })}
                >
                  <option value="16:9">16:9 Landscape</option>
                  <option value="9:16">9:16 Vertical (Shorts)</option>
                  <option value="1:1">1:1 Square</option>
                </select>
              </label>
              <label className="prop-label">
                Default FPS
                <select
                  className="select"
                  value={project.fps}
                  onChange={(e) => setProjectMeta({ fps: Number(e.target.value) as ExportFps })}
                >
                  <option value={24}>24 fps</option>
                  <option value={30}>30 fps</option>
                  <option value={60}>60 fps</option>
                </select>
              </label>
            </div>

            <div className="prop-section">
              <div className="prop-title">Text-to-Speech Provider</div>
              <div style={{ fontSize: 12 }}>{tts.name}</div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                Windows SAPI offline speech synthesis runs in the main process when enabled.
              </div>
            </div>

            <div className="prop-section">
              <div className="prop-title">On-Demand Data Storage</div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                Downloaded catalog, assets, and cached thumbnails are stored inside{' '}
                <code>&lt;installDir&gt;\data\</code> (fallback to userData if read-only).
              </div>
            </div>

            {recentProjects.length > 0 && (
              <div className="prop-section">
                <div className="prop-title">Recent Projects</div>
                {recentProjects.slice(0, 5).map((p) => (
                  <div
                    key={p}
                    style={{ fontSize: 11, color: 'var(--text-secondary)', wordBreak: 'break-all' }}
                  >
                    {p}
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
