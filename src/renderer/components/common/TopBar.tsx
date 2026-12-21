import {
  FilePlus,
  FolderOpen,
  Save,
  Undo2,
  Redo2,
  Play,
  Square,
  Download,
  Settings,
  RefreshCw,
  HelpCircle,
  Sparkles
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import logoUrl from '../../assets/logo.png';

interface TopBarProps {
  onNew: () => void;
  onOpen: () => void;
  onSave: () => void;
  onExport: () => void;
  onSettings: () => void;
  onRefresh?: () => void;
  onShortcuts?: () => void;
  onScriptToVideo?: () => void;
  syncStatus?: 'Up to date' | 'Updating' | 'Offline' | 'New content available';
}

export function TopBar({
  onNew,
  onOpen,
  onSave,
  onExport,
  onSettings,
  onRefresh,
  onShortcuts,
  onScriptToVideo,
  syncStatus = 'Up to date'
}: TopBarProps) {
  const {
    project,
    isDirty,
    historyPast,
    historyFuture,
    isPlaying,
    undo,
    redo,
    setIsPlaying,
    statusMessage
  } = useEditorStore();

  const statusColor =
    syncStatus === 'Up to date'
      ? '#86efac'
      : syncStatus === 'New content available'
      ? '#fde047'
      : syncStatus === 'Updating'
      ? '#93c5fd'
      : '#fca5a5';

  return (
    <header className="topbar">
      <div className="topbar-group">
        <div className="brand">
          <img
            src={logoUrl}
            alt="VidCast"
            style={{ width: 24, height: 24, borderRadius: 6, objectFit: 'cover' }}
          />
          <span>VidCast</span>
        </div>
        <button className="btn" onClick={onNew} title="New Project">
          <FilePlus size={14} /> New
        </button>
        <button className="btn" onClick={onOpen} title="Open .vidcast project">
          <FolderOpen size={14} /> Open
        </button>
        <button className="btn" onClick={onSave} title="Save project (Ctrl+S)">
          <Save size={14} /> Save{isDirty ? '*' : ''}
        </button>
        <button
          className="btn btn-icon"
          onClick={undo}
          disabled={historyPast.length === 0}
          title="Undo (Ctrl+Z)"
        >
          <Undo2 size={14} />
        </button>
        <button
          className="btn btn-icon"
          onClick={redo}
          disabled={historyFuture.length === 0}
          title="Redo (Ctrl+Y)"
        >
          <Redo2 size={14} />
        </button>
      </div>

      <div className="topbar-group">
        <span className="pill">{project.name}</span>
        <span className="pill">{project.aspectRatio}</span>
        <span
          className="pill"
          style={{ color: statusColor, borderColor: 'rgba(148,163,184,0.3)' }}
          title="Asset catalog sync status"
        >
          {syncStatus}
        </span>
        <span style={{ color: 'var(--text-secondary)', fontSize: 11 }}>{statusMessage}</span>
      </div>

      <div className="topbar-group">
        {onScriptToVideo && (
          <button
            className="btn"
            style={{ borderColor: 'rgba(96,165,250,0.5)', color: '#93c5fd' }}
            onClick={onScriptToVideo}
            title="Create scenes from a script or story"
          >
            <Sparkles size={14} /> Script to Video
          </button>
        )}
        {onRefresh && (
          <button className="btn btn-icon" onClick={onRefresh} title="Refresh asset catalog">
            <RefreshCw size={14} />
          </button>
        )}
        {onShortcuts && (
          <button className="btn btn-icon" onClick={onShortcuts} title="Keyboard shortcuts (?)">
            <HelpCircle size={14} />
          </button>
        )}
        <button
          className="btn"
          onClick={() => setIsPlaying(!isPlaying)}
          title="Play / Pause Preview (Space)"
        >
          {isPlaying ? <Square size={14} /> : <Play size={14} />}
          {isPlaying ? 'Stop' : 'Preview'}
        </button>
        <button className="btn btn-primary" onClick={onExport} title="Export MP4 via FFmpeg">
          <Download size={14} /> Export
        </button>
        <button className="btn btn-icon" onClick={onSettings} title="Project Settings">
          <Settings size={14} />
        </button>
      </div>
    </header>
  );
}
