import { useMemo, useState } from 'react';
import {
  Users,
  Shapes,
  Image as ImageIcon,
  Sparkles,
  Music,
  Type,
  Star,
  Plus
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { getAssetUrl } from '../../services/assetLoader';
import { createId } from '../../utils/id';
import type { SidebarTab } from '../../types';

const TABS: Array<{ id: SidebarTab; label: string; icon: React.ReactNode }> = [
  { id: 'characters', label: 'Chars', icon: <Users size={13} /> },
  { id: 'elements', label: 'Elements', icon: <Shapes size={13} /> },
  { id: 'backgrounds', label: 'BG', icon: <ImageIcon size={13} /> },
  { id: 'animations', label: 'Anim', icon: <Sparkles size={13} /> },
  { id: 'audio', label: 'Audio', icon: <Music size={13} /> },
  { id: 'text', label: 'Text', icon: <Type size={13} /> }
];

export function LeftSidebar() {
  const {
    activeTab,
    setActiveTab,
    library,
    favorites,
    toggleFavorite,
    selectedSegmentId,
    selectedItemId,
    project,
    addItem,
    updateItem,
    updateSegment,
    addAudioTrack,
    setStatusMessage
  } = useEditorStore();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  const segment = project.segments.find((s) => s.id === selectedSegmentId);
  const selectedItem = segment?.items.find((i) => i.id === selectedItemId) ?? null;

  const categories = useMemo(() => {
    if (!library) return ['all'];
    const set = new Set<string>(['all']);
    if (activeTab === 'characters') library.characters.forEach((c) => set.add(c.category));
    if (activeTab === 'elements') library.elements.forEach((e) => set.add(e.category));
    if (activeTab === 'backgrounds') library.backgrounds.forEach((b) => set.add(b.category));
    if (activeTab === 'animations') {
      Object.values(library.characterAnimations).forEach((a) => set.add(a.category));
    }
    return Array.from(set);
  }, [library, activeTab]);

  const matches = (id: string, name: string, cat: string, tags: string[] = []) => {
    if (onlyFavorites && !favorites.includes(id)) return false;
    if (category !== 'all' && cat !== category) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      name.toLowerCase().includes(q) ||
      cat.toLowerCase().includes(q) ||
      tags.some((t) => t.toLowerCase().includes(q))
    );
  };

  const handleDragStart = (e: React.DragEvent, payload: Record<string, string>) => {
    e.dataTransfer.setData('application/vidcast-item', JSON.stringify(payload));
  };

  const handleImportAudio = async () => {
    const picked = await window.vidcastAPI?.pickAudioFile();
    if (!picked) {
      setStatusMessage('Audio file picker requires the Electron desktop app.');
      return;
    }
    const name = picked.split(/[\\/]/).pop() ?? 'Audio Track';
    addAudioTrack({
      id: createId('aud'),
      name,
      type: 'music',
      filePath: picked,
      startTime: 0,
      duration: segment?.duration ?? 5,
      volume: 0.8,
      fadeIn: 0.5,
      fadeOut: 0.5
    });
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`sidebar-tab ${activeTab === t.id ? 'active' : ''}`}
            onClick={() => {
              setActiveTab(t.id);
              setCategory('all');
            }}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      <div className="sidebar-filters">
        <input
          className="input"
          placeholder={`Search ${activeTab}...`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div style={{ display: 'flex', gap: 6 }}>
          <select
            className="select"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c === 'all' ? 'All Categories' : c}
              </option>
            ))}
          </select>
          <button
            className={`btn btn-icon ${onlyFavorites ? 'btn-primary' : ''}`}
            title="Show Favorites Only"
            onClick={() => setOnlyFavorites((v) => !v)}
          >
            <Star size={14} />
          </button>
        </div>
      </div>

      <div className="sidebar-scroll">
        {!library && <div style={{ color: 'var(--text-secondary)' }}>Loading manifests...</div>}

        {library && activeTab === 'characters' && (
          <div className="asset-grid">
            {library.characters
              .filter((c) => matches(c.id, c.name, c.category, c.tags))
              .map((c) => {
                const isReady = c.status === 'ready';
                return (
                  <div
                    key={c.id}
                    className={`asset-card ${isReady ? '' : 'planned'}`}
                    draggable={isReady}
                    onDragStart={(e) =>
                      isReady && handleDragStart(e, { kind: 'character', id: c.id })
                    }
                    onClick={() => {
                      if (!isReady) return;
                      addItem({
                        id: createId('char'),
                        kind: 'character',
                        name: c.name,
                        characterId: c.id,
                        variantId: c.variants[0]?.id ?? 'classic',
                        x: 640,
                        y: 440,
                        scale: 0.56,
                        rotation: 0,
                        opacity: 1,
                        flipX: false,
                        layer: 'ground',
                        zIndex: 10,
                        startTime: 0,
                        duration: segment?.duration ?? 6,
                        animations: [
                          {
                            id: createId('anim'),
                            animationId: 'idle',
                            startTime: 0,
                            duration: segment?.duration ?? 6,
                            speed: 1,
                            loop: true,
                            crossfadeDuration: 0.25
                          }
                        ]
                      });
                    }}
                  >
                    <button
                      className={`fav-btn ${favorites.includes(c.id) ? 'active' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFavorite(c.id);
                      }}
                    >
                      <Star size={11} />
                    </button>
                    {isReady ? (
                      <img src={getAssetUrl(c.fullSvg)} alt={c.name} />
                    ) : (
                      <div style={{ height: 64, display: 'grid', placeItems: 'center', fontSize: 10, color: 'var(--text-secondary)' }}>
                        Data Slot
                      </div>
                    )}
                    <div className="asset-card-name">{c.name}</div>
                    <div className="asset-card-sub">{isReady ? c.category : 'Planned'}</div>
                  </div>
                );
              })}
          </div>
        )}

        {library && activeTab === 'elements' && (
          <div className="asset-grid">
            {library.elements
              .filter((el) => matches(el.id, el.name, el.category, el.tags))
              .map((el) => (
                <div
                  key={el.id}
                  className="asset-card"
                  draggable
                  onDragStart={(e) => handleDragStart(e, { kind: 'element', id: el.id })}
                  onClick={() =>
                    addItem({
                      id: createId('el'),
                      kind: 'element',
                      name: el.name,
                      elementId: el.id,
                      x: 640,
                      y: el.defaultLayer === 'background' ? 180 : 450,
                      scale: 0.85,
                      rotation: 0,
                      opacity: 1,
                      flipX: false,
                      layer: el.defaultLayer,
                      zIndex: 5,
                      startTime: 0,
                      duration: segment?.duration ?? 6,
                      movesWithGround: el.movesWithGround,
                      animationId: el.isVehicle ? 'drive_across' : null,
                      animationSpeed: 1,
                      animationLoop: el.isVehicle
                    })
                  }
                >
                  <button
                    className={`fav-btn ${favorites.includes(el.id) ? 'active' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFavorite(el.id);
                    }}
                  >
                    <Star size={11} />
                  </button>
                  <img src={getAssetUrl(el.file)} alt={el.name} />
                  <div className="asset-card-name">{el.name}</div>
                  <div className="asset-card-sub">{el.category}</div>
                </div>
              ))}
          </div>
        )}

        {library && activeTab === 'backgrounds' && (
          <div className="asset-grid">
            {library.backgrounds
              .filter((bg) => matches(bg.id, bg.name, bg.category, bg.tags))
              .map((bg) => (
                <div
                  key={bg.id}
                  className="asset-card"
                  style={
                    segment?.backgroundId === bg.id
                      ? { borderColor: 'var(--accent)', background: 'rgba(59,130,246,0.16)' }
                      : undefined
                  }
                  onClick={() => {
                    if (segment) updateSegment(segment.id, { backgroundId: bg.id });
                  }}
                >
                  <button
                    className={`fav-btn ${favorites.includes(bg.id) ? 'active' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFavorite(bg.id);
                    }}
                  >
                    <Star size={11} />
                  </button>
                  <img
                    src={getAssetUrl(bg.preview)}
                    alt={bg.name}
                    style={{ width: '100%', height: 56, borderRadius: 4, objectFit: 'cover' }}
                  />
                  <div className="asset-card-name">{bg.name}</div>
                  <div className="asset-card-sub">
                    {bg.type === 'animated' ? 'Parallax Animated' : 'Static'}
                  </div>
                </div>
              ))}
          </div>
        )}

        {library && activeTab === 'animations' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div className="prop-title">Character Animations (Click to apply)</div>
            {Object.values(library.characterAnimations)
              .filter((a) => matches(a.id, a.name, a.category, [a.id]))
              .map((a) => (
                <button
                  key={a.id}
                  className="btn"
                  style={{ justifyContent: 'space-between' }}
                  onClick={() => {
                    if (selectedItem?.kind === 'character') {
                      updateItem(selectedItem.id, {
                        animations: [
                          ...selectedItem.animations,
                          {
                            id: createId('anim'),
                            animationId: a.id,
                            startTime: 0,
                            duration: Math.min(segment?.duration ?? 5, a.duration * 2),
                            speed: 1,
                            loop: a.loop,
                            crossfadeDuration: 0.25
                          }
                        ]
                      });
                    } else {
                      setStatusMessage('Select a character on the stage to apply an animation.');
                    }
                  }}
                >
                  <span>{a.name}</span>
                  <span style={{ color: 'var(--text-secondary)', fontSize: 10 }}>
                    {a.category}
                  </span>
                </button>
              ))}
            <div className="prop-title" style={{ marginTop: 10 }}>
              Element Animations
            </div>
            {Object.values(library.elementAnimations).map((ea) => (
              <button
                key={ea.id}
                className="btn"
                style={{ justifyContent: 'space-between' }}
                onClick={() => {
                  if (selectedItem?.kind === 'element') {
                    updateItem(selectedItem.id, {
                      animationId: ea.id,
                      animationLoop: ea.loop
                    });
                  } else {
                    setStatusMessage('Select an element on the stage to apply an effect.');
                  }
                }}
              >
                <span>{ea.name}</span>
                <span style={{ color: 'var(--text-secondary)', fontSize: 10 }}>{ea.duration}s</span>
              </button>
            ))}
          </div>
        )}

        {activeTab === 'audio' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button className="btn btn-primary" onClick={() => void handleImportAudio()}>
              <Plus size={14} /> Import Music / SFX
            </button>
            <div className="prop-section">
              <div className="prop-title">Built-in SFX</div>
              <button
                className="btn"
                onClick={() =>
                  addAudioTrack({
                    id: createId('sfx'),
                    name: 'Pop SFX',
                    type: 'sfx',
                    filePath: 'assets/audio/sfx/pop.wav',
                    startTime: 0,
                    duration: 0.5,
                    volume: 0.9,
                    fadeIn: 0,
                    fadeOut: 0
                  })
                }
              >
                + Pop Sound
              </button>
              <button
                className="btn"
                onClick={() =>
                  addAudioTrack({
                    id: createId('sfx'),
                    name: 'Chime SFX',
                    type: 'sfx',
                    filePath: 'assets/audio/sfx/chime.wav',
                    startTime: 0.5,
                    duration: 0.8,
                    volume: 0.8,
                    fadeIn: 0,
                    fadeOut: 0.1
                  })
                }
              >
                + Chime Sound
              </button>
            </div>
            <div className="prop-section">
              <div className="prop-title">Segment Tracks ({segment?.audio.length ?? 0})</div>
              {(segment?.audio ?? []).map((t) => (
                <div key={t.id} style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                  • {t.name} ({t.type})
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'text' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button
              className="btn btn-primary"
              onClick={() =>
                addItem({
                  id: createId('txt'),
                  kind: 'text',
                  name: 'Headline Text',
                  text: 'Your Explainer Title',
                  x: 640,
                  y: 160,
                  scale: 1,
                  rotation: 0,
                  opacity: 1,
                  flipX: false,
                  layer: 'foreground',
                  zIndex: 40,
                  startTime: 0,
                  duration: segment?.duration ?? 5,
                  fontFamily: 'Segoe UI, sans-serif',
                  fontSize: 38,
                  color: '#0f172a',
                  bgColor: 'rgba(255,255,255,0.9)',
                  effect: 'pop',
                  isSpeechBubble: false,
                  attachedToCharacterId: null
                })
              }
            >
              <Plus size={14} /> Add Headline Text
            </button>
            <button
              className="btn"
              onClick={() =>
                addItem({
                  id: createId('bub'),
                  kind: 'text',
                  name: 'Speech Bubble',
                  text: 'Hello! Let me explain.',
                  x: 720,
                  y: 230,
                  scale: 1,
                  rotation: 0,
                  opacity: 1,
                  flipX: false,
                  layer: 'foreground',
                  zIndex: 45,
                  startTime: 0,
                  duration: segment?.duration ?? 5,
                  fontFamily: 'Segoe UI, sans-serif',
                  fontSize: 24,
                  color: '#1e293b',
                  bgColor: '#ffffff',
                  effect: 'fade',
                  isSpeechBubble: true,
                  attachedToCharacterId:
                    selectedItem?.kind === 'character' ? selectedItem.id : null
                })
              }
            >
              <Plus size={14} /> Add Speech Bubble
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
