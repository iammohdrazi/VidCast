import { useState } from 'react';
import { Plus, Copy, Trash2, ClipboardPaste, ZoomIn, ZoomOut } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { buildSegmentSlices, snapToGrid } from '../../engine/timeline/sequencer';
import type { TransitionDef } from '../../types';

export function TimelinePanel() {
  const {
    project,
    selectedSegmentId,
    selectedItemId,
    playheadTime,
    timelineZoom,
    snapEnabled,
    clipboardItem,
    setSelectedSegment,
    setSelectedItem,
    setPlayheadTime,
    setTimelineZoom,
    setSnapEnabled,
    addSegment,
    duplicateSegment,
    deleteSegment,
    reorderSegments,
    setSegmentTransition,
    pasteItem
  } = useEditorStore();

  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const slices = buildSegmentSlices(project.segments);
  const activeSlice = slices.find((s) => s.segment.id === selectedSegmentId) ?? slices[0]!;
  const activeSegment = activeSlice.segment;
  const localPlayhead = Math.max(
    0,
    Math.min(activeSegment.duration, playheadTime - activeSlice.startTime)
  );
  const laneWidth = Math.max(400, activeSegment.duration * timelineZoom);

  return (
    <section className="timeline-panel">
      <div className="timeline-toolbar">
        <div className="topbar-group">
          <strong style={{ fontSize: 12 }}>Timeline</strong>
          <button className="btn" onClick={addSegment}>
            <Plus size={12} /> Segment
          </button>
          <button className="btn" onClick={() => duplicateSegment(activeSegment.id)}>
            <Copy size={12} /> Duplicate
          </button>
          <button
            className="btn btn-danger"
            disabled={project.segments.length <= 1}
            onClick={() => deleteSegment(activeSegment.id)}
          >
            <Trash2 size={12} /> Delete
          </button>
          {clipboardItem && (
            <button className="btn" onClick={pasteItem} title="Paste copied item into segment">
              <ClipboardPaste size={12} /> Paste {clipboardItem.name}
            </button>
          )}
        </div>

        <div className="topbar-group">
          <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11 }}>
            <input
              type="checkbox"
              checked={snapEnabled}
              onChange={(e) => setSnapEnabled(e.target.checked)}
            />
            Snap 0.25s
          </label>
          <button className="btn btn-icon" onClick={() => setTimelineZoom(timelineZoom - 20)}>
            <ZoomOut size={13} />
          </button>
          <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{timelineZoom}px/s</span>
          <button className="btn btn-icon" onClick={() => setTimelineZoom(timelineZoom + 20)}>
            <ZoomIn size={13} />
          </button>
        </div>
      </div>

      {/* Segments Strip with drag reorder & transition markers */}
      <div className="segments-strip">
        {slices.map((s, idx) => (
          <div key={s.segment.id} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div
              className={`segment-chip ${s.segment.id === selectedSegmentId ? 'active' : ''}`}
              draggable
              onDragStart={() => setDragIndex(idx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragIndex !== null && dragIndex !== idx) {
                  reorderSegments(dragIndex, idx);
                }
                setDragIndex(null);
              }}
              onClick={() => {
                setSelectedSegment(s.segment.id);
                setPlayheadTime(s.startTime);
              }}
            >
              <span style={{ fontWeight: 600 }}>{s.segment.name}</span>
              <span style={{ fontSize: 10, color: 'var(--text-secondary)' }}>
                {s.segment.duration}s
              </span>
            </div>

            {idx < slices.length - 1 && (
              <select
                className="transition-marker"
                style={{ border: 'none', cursor: 'pointer' }}
                title="Segment transition"
                value={s.segment.transitionOut.type}
                onChange={(e) =>
                  setSegmentTransition(
                    s.segment.id,
                    e.target.value as TransitionDef['effect'],
                    s.segment.transitionOut.duration
                  )
                }
              >
                <option value="fade">Fade</option>
                <option value="cross_dissolve">Dissolve</option>
                <option value="slide">Slide</option>
                <option value="wipe">Wipe</option>
                <option value="push">Push</option>
                <option value="zoom">Zoom</option>
              </select>
            )}
          </div>
        ))}
      </div>

      {/* Per-Item Tracks */}
      <div className="tracks-area">
        {activeSegment.items.map((item) => {
          const leftPx = item.startTime * timelineZoom;
          const widthPx = Math.max(24, item.duration * timelineZoom);
          return (
            <div key={item.id} className="track-row">
              <div
                className="track-label"
                style={item.id === selectedItemId ? { color: '#93c5fd', fontWeight: 700 } : undefined}
              >
                {item.name}
              </div>
              <div
                className="track-lane"
                style={{ minWidth: laneWidth }}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const local = (e.clientX - rect.left) / timelineZoom;
                  const snapped = snapEnabled ? snapToGrid(local, 0.25) : local;
                  setPlayheadTime(activeSlice.startTime + snapped);
                }}
              >
                <div
                  className={`track-bar ${item.kind}`}
                  style={{
                    left: leftPx,
                    width: widthPx,
                    outline: item.id === selectedItemId ? '2px solid #fff' : 'none'
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedItem(item.id);
                  }}
                >
                  {item.kind === 'character' ? 'Char' : item.kind === 'element' ? 'El' : 'Txt'}:{' '}
                  {item.startTime.toFixed(1)}s–{(item.startTime + item.duration).toFixed(1)}s
                </div>
                <div
                  className="playhead-line"
                  style={{ left: localPlayhead * timelineZoom }}
                />
              </div>
            </div>
          );
        })}

        {activeSegment.audio.map((aud) => (
          <div key={aud.id} className="track-row">
            <div className="track-label">♪ {aud.name}</div>
            <div className="track-lane" style={{ minWidth: laneWidth }}>
              <div
                className="track-bar audio"
                style={{
                  left: aud.startTime * timelineZoom,
                  width: Math.max(24, aud.duration * timelineZoom)
                }}
              >
                {aud.type.toUpperCase()} ({Math.round(aud.volume * 100)}%)
              </div>
              <div
                className="playhead-line"
                style={{ left: localPlayhead * timelineZoom }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
