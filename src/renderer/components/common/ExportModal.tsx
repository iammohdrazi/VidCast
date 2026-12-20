import { useRef, useState } from 'react';
import { X, Download } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { exportProjectToMp4 } from '../../engine/export/frameExporter';
import type { ExportFps, ExportResolution } from '../../types';

interface ExportModalProps {
  onClose: () => void;
}

export function ExportModal({ onClose }: ExportModalProps) {
  const { project, library, setStatusMessage } = useEditorStore();
  const [resolution, setResolution] = useState<ExportResolution>('1080p');
  const [fps, setFps] = useState<ExportFps>(project.fps);
  const [savePath, setSavePath] = useState<string>('');
  const [exportedPath, setExportedPath] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [frameInfo, setFrameInfo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const handleBrowse = async () => {
    if (!window.vidcastAPI) {
      setError('File dialog requires the Electron desktop app.');
      return;
    }
    const picked = await window.vidcastAPI.chooseExportPath(`${project.name}.mp4`);
    if (picked) {
      setSavePath(picked);
      setExportedPath(null);
      setError(null);
    }
  };

  const handleStart = async () => {
    if (!library) return;
    setError(null);
    setExportedPath(null);

    if (!window.vidcastAPI) {
      setError('MP4 export uses FFmpeg via Electron. Run the desktop app via `npm run dev`.');
      return;
    }

    let outputPath = savePath.trim();
    if (!outputPath) {
      const picked = await window.vidcastAPI.chooseExportPath(`${project.name}.mp4`);
      if (!picked) return;
      outputPath = picked;
      setSavePath(picked);
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsExporting(true);
    setProgress(0);

    try {
      await exportProjectToMp4({
        project,
        library,
        resolution,
        fps,
        outputPath,
        signal: controller.signal,
        onProgress: (pct, frame, total) => {
          setProgress(pct);
          setFrameInfo(`Frame ${frame} / ${total}`);
        }
      });
      setExportedPath(outputPath);
      setStatusMessage(`Exported ${outputPath}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setIsExporting(false);
      abortRef.current = null;
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    void window.vidcastAPI?.cancelExport();
    setIsExporting(false);
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: 16 }}>Export MP4 Video</h3>
          <button className="btn btn-icon" onClick={onClose} disabled={isExporting}>
            <X size={14} />
          </button>
        </div>

        <div className="prop-grid-2">
          <label className="prop-label">
            Resolution
            <select
              className="select"
              value={resolution}
              disabled={isExporting}
              onChange={(e) => setResolution(e.target.value as ExportResolution)}
            >
              <option value="720p">720p (HD)</option>
              <option value="1080p">1080p (Full HD)</option>
              <option value="4K">4K (Ultra HD)</option>
            </select>
          </label>
          <label className="prop-label">
            Frame Rate
            <select
              className="select"
              value={fps}
              disabled={isExporting}
              onChange={(e) => setFps(Number(e.target.value) as ExportFps)}
            >
              <option value={24}>24 fps (Cinematic)</option>
              <option value={30}>30 fps (Standard)</option>
              <option value={60}>60 fps (Smooth)</option>
            </select>
          </label>
        </div>

        <div className="prop-label">
          Save Location
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              className="input"
              placeholder="Choose where to save .mp4..."
              value={savePath}
              disabled={isExporting}
              onChange={(e) => setSavePath(e.target.value)}
            />
            <button
              className="btn"
              type="button"
              disabled={isExporting}
              onClick={() => void handleBrowse()}
            >
              Browse...
            </button>
          </div>
        </div>

        {isExporting && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${progress}%` }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-secondary)' }}>
              <span>{frameInfo}</span>
              <span>{progress}%</span>
            </div>
          </div>
        )}

        {exportedPath && (
          <div
            style={{
              color: '#86efac',
              fontSize: 12,
              background: 'rgba(34, 197, 94, 0.14)',
              border: '1px solid rgba(34, 197, 94, 0.4)',
              padding: 10,
              borderRadius: 6,
              wordBreak: 'break-all'
            }}
          >
            <strong>Video exported successfully!</strong>
            <div style={{ marginTop: 4, color: 'var(--text-primary)' }}>
              Saved at: <code>{exportedPath}</code>
            </div>
          </div>
        )}

        {error && (
          <div style={{ color: '#fca5a5', fontSize: 12, background: 'rgba(239,68,68,0.12)', padding: 8, borderRadius: 6 }}>
            {error}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          {isExporting ? (
            <button className="btn btn-danger" onClick={handleCancel}>
              Cancel Export
            </button>
          ) : (
            <>
              <button className="btn" onClick={onClose}>
                Close
              </button>
              <button className="btn btn-primary" onClick={() => void handleStart()}>
                <Download size={14} /> Start Export
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
