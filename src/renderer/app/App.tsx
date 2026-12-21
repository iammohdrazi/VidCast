import { useEffect, useState } from 'react';
import { TopBar } from '../components/common/TopBar';
import { ExportModal } from '../components/common/ExportModal';
import { SettingsModal } from '../components/common/SettingsModal';
import { ShortcutsModal } from '../components/common/ShortcutsModal';
import { ScriptToVideoModal } from '../components/common/ScriptToVideoModal';
import { LeftSidebar } from '../components/sidebar/LeftSidebar';
import { StageCanvas } from '../components/stage/StageCanvas';
import { PropertiesPanel } from '../components/properties/PropertiesPanel';
import { TimelinePanel } from '../components/timeline/TimelinePanel';
import { useEditorStore } from '../store/useEditorStore';
import { loadAssetLibrary } from '../services/assetLoader';
import { parseProject, serializeProject } from '../services/projectIO';
import { getTotalProjectDuration } from '../engine/timeline/sequencer';

export function App() {
  const {
    project,
    projectPath,
    isDirty,
    isPlaying,
    selectedItemId,
    selectedSegmentId,
    setLibrary,
    setLibraryError,
    setRecentProjects,
    newProject,
    loadProject,
    markSaved,
    undo,
    redo,
    setIsPlaying,
    setPlayheadTime,
    updateItem,
    deleteItem,
    duplicateItem,
    setStatusMessage
  } = useEditorStore();

  const [showExport, setShowExport] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'general' | 'ai'>('general');
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showScriptToVideo, setShowScriptToVideo] = useState(false);

  // Load manifests on startup
  useEffect(() => {
    loadAssetLibrary()
      .then((lib) => {
        setLibrary(lib);
        setStatusMessage(
          `Loaded ${lib.characters.length} characters, ${lib.elements.length} elements, ${lib.backgrounds.length} backgrounds`
        );
      })
      .catch((err) => {
        setLibraryError(err instanceof Error ? err.message : 'Failed to load assets');
      });

    window.vidcastAPI
      ?.getRecentProjects()
      .then((paths) => setRecentProjects(paths))
      .catch(() => {});
  }, [setLibrary, setLibraryError, setRecentProjects, setStatusMessage]);

  // Auto-save recovery every 15s when dirty
  useEffect(() => {
    if (!isDirty || !window.vidcastAPI) return;
    const timer = window.setInterval(() => {
      void window.vidcastAPI?.saveRecovery(serializeProject(project));
    }, 15000);
    return () => window.clearInterval(timer);
  }, [isDirty, project]);

  // Playback loop (deterministic RAF advancing playheadTime)
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let last = performance.now();
    const total = getTotalProjectDuration(project.segments);

    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const current = useEditorStore.getState().playheadTime;
      const next = current + dt;
      if (next >= total) {
        setPlayheadTime(0);
        setIsPlaying(false);
        return;
      }
      setPlayheadTime(next);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, project.segments, setIsPlaying, setPlayheadTime]);

  const handleSave = async () => {
    const content = serializeProject(project);
    if (window.vidcastAPI) {
      const savedPath = await window.vidcastAPI.saveProject(projectPath, content);
      if (savedPath) {
        markSaved(savedPath);
        void window.vidcastAPI.clearRecovery();
      }
    } else {
      const blob = new Blob([content], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${project.name}.vidcast`;
      a.click();
      URL.revokeObjectURL(url);
      markSaved(`${project.name}.vidcast`);
    }
  };

  const handleOpen = async () => {
    if (!window.vidcastAPI) return;
    const result = await window.vidcastAPI.openProject();
    if (!result) return;
    try {
      const parsed = parseProject(result.content);
      loadProject(parsed, result.filePath);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Failed to open project.');
    }
  };

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying(!useEditorStore.getState().isPlaying);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSave();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && selectedItemId) {
        e.preventDefault();
        duplicateItem(selectedItemId);
      } else if (e.key === '?') {
        e.preventDefault();
        setShowShortcuts((v) => !v);
      } else if (e.key === 'Delete' && selectedItemId) {
        deleteItem(selectedItemId);
      } else if (selectedItemId && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        const seg = project.segments.find((s) => s.id === selectedSegmentId);
        const item = seg?.items.find((i) => i.id === selectedItemId);
        if (!item) return;
        const step = e.shiftKey ? 20 : 5;
        if (e.key === 'ArrowLeft') updateItem(item.id, { x: item.x - step });
        if (e.key === 'ArrowRight') updateItem(item.id, { x: item.x + step });
        if (e.key === 'ArrowUp') updateItem(item.id, { y: item.y - step });
        if (e.key === 'ArrowDown') updateItem(item.id, { y: item.y + step });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div className="studio-shell">
      <TopBar
        onNew={newProject}
        onOpen={() => void handleOpen()}
        onSave={() => void handleSave()}
        onExport={() => setShowExport(true)}
        onSettings={() => {
          setSettingsTab('general');
          setShowSettings(true);
        }}
        onShortcuts={() => setShowShortcuts(true)}
        onScriptToVideo={() => setShowScriptToVideo(true)}
        onRefresh={() => setStatusMessage('Everything is up to date')}
      />

      <main className="studio-main">
        <LeftSidebar />
        <StageCanvas />
        <PropertiesPanel />
      </main>

      <TimelinePanel />

      {showExport && <ExportModal onClose={() => setShowExport(false)} />}
      {showSettings && (
        <SettingsModal
          initialTab={settingsTab}
          onClose={() => setShowSettings(false)}
        />
      )}
      {showShortcuts && <ShortcutsModal onClose={() => setShowShortcuts(false)} />}
      {showScriptToVideo && (
        <ScriptToVideoModal
          onClose={() => setShowScriptToVideo(false)}
          onOpenAiSettings={() => {
            setShowScriptToVideo(false);
            setSettingsTab('ai');
            setShowSettings(true);
          }}
        />
      )}
    </div>
  );
}
