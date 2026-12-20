import { Copy, FlipHorizontal, Trash2 } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { createId } from '../../utils/id';
import type {
  CharacterStageItem,
  ElementStageItem,
  StageLayer,
  TextStageItem
} from '../../types';

export function PropertiesPanel() {
  const {
    project,
    library,
    selectedSegmentId,
    selectedItemId,
    updateSegment,
    updateItem,
    deleteItem,
    duplicateItem,
    copyItem
  } = useEditorStore();

  const segment = project.segments.find((s) => s.id === selectedSegmentId);
  const item = segment?.items.find((i) => i.id === selectedItemId) ?? null;

  return (
    <aside className="properties-panel">
      {/* Segment & Walk Sync Settings */}
      {segment && (
        <div className="prop-section">
          <div className="prop-title">Active Segment</div>
          <label className="prop-label">
            Name
            <input
              className="input"
              value={segment.name}
              onChange={(e) => updateSegment(segment.id, { name: e.target.value })}
            />
          </label>
          <div className="prop-grid-2">
            <label className="prop-label">
              Duration (s)
              <input
                className="input"
                type="number"
                min={0.5}
                step={0.5}
                value={segment.duration}
                onChange={(e) =>
                  updateSegment(segment.id, { duration: Math.max(0.5, Number(e.target.value)) })
                }
              />
            </label>
            <label className="prop-label">
              Manual Scroll
              <input
                className="input"
                type="number"
                placeholder="Auto"
                value={segment.manualScrollSpeed ?? ''}
                onChange={(e) =>
                  updateSegment(segment.id, {
                    manualScrollSpeed: e.target.value === '' ? null : Number(e.target.value)
                  })
                }
              />
            </label>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <input
              type="checkbox"
              checked={segment.syncWalkToBackground}
              onChange={(e) =>
                updateSegment(segment.id, { syncWalkToBackground: e.target.checked })
              }
            />
            Sync Walk/Run to Parallax Scroll
          </label>
        </div>
      )}

      {!item && (
        <div className="prop-section" style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
          Select a character, element, or text item on the stage to edit its properties.
        </div>
      )}

      {item && (
        <>
          <div className="prop-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="prop-title">{item.kind} Properties</span>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  className="btn btn-icon"
                  title="Copy between segments"
                  onClick={() => copyItem(item.id)}
                >
                  <Copy size={12} />
                </button>
                <button
                  className="btn btn-icon"
                  title="Duplicate (Ctrl+D)"
                  onClick={() => duplicateItem(item.id)}
                >
                  +
                </button>
                <button
                  className="btn btn-icon btn-danger"
                  title="Delete (Del)"
                  onClick={() => deleteItem(item.id)}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>

            <div className="prop-grid-2">
              <label className="prop-label">
                X
                <input
                  className="input"
                  type="number"
                  value={Math.round(item.x)}
                  onChange={(e) => updateItem(item.id, { x: Number(e.target.value) })}
                />
              </label>
              <label className="prop-label">
                Y
                <input
                  className="input"
                  type="number"
                  value={Math.round(item.y)}
                  onChange={(e) => updateItem(item.id, { y: Number(e.target.value) })}
                />
              </label>
              <label className="prop-label">
                Scale
                <input
                  className="input"
                  type="number"
                  step={0.05}
                  min={0.1}
                  value={item.scale}
                  onChange={(e) => updateItem(item.id, { scale: Number(e.target.value) })}
                />
              </label>
              <label className="prop-label">
                Rotation (°)
                <input
                  className="input"
                  type="number"
                  value={item.rotation}
                  onChange={(e) => updateItem(item.id, { rotation: Number(e.target.value) })}
                />
              </label>
              <label className="prop-label">
                Opacity
                <input
                  className="input"
                  type="number"
                  step={0.05}
                  min={0}
                  max={1}
                  value={item.opacity}
                  onChange={(e) => updateItem(item.id, { opacity: Number(e.target.value) })}
                />
              </label>
              <label className="prop-label">
                Z-Index
                <input
                  className="input"
                  type="number"
                  value={item.zIndex}
                  onChange={(e) => updateItem(item.id, { zIndex: Number(e.target.value) })}
                />
              </label>
              <label className="prop-label">
                Start (s)
                <input
                  className="input"
                  type="number"
                  step={0.25}
                  min={0}
                  value={item.startTime}
                  onChange={(e) => updateItem(item.id, { startTime: Number(e.target.value) })}
                />
              </label>
              <label className="prop-label">
                Duration (s)
                <input
                  className="input"
                  type="number"
                  step={0.25}
                  min={0.25}
                  value={item.duration}
                  onChange={(e) => updateItem(item.id, { duration: Number(e.target.value) })}
                />
              </label>
            </div>

            <div className="prop-grid-2">
              <label className="prop-label">
                Layer
                <select
                  className="select"
                  value={item.layer}
                  onChange={(e) => updateItem(item.id, { layer: e.target.value as StageLayer })}
                >
                  <option value="background">Background</option>
                  <option value="midground">Midground</option>
                  <option value="ground">Ground</option>
                  <option value="foreground">Foreground</option>
                </select>
              </label>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <button
                  className={`btn ${item.flipX ? 'btn-primary' : ''}`}
                  style={{ width: '100%', justifyContent: 'center' }}
                  onClick={() => updateItem(item.id, { flipX: !item.flipX })}
                >
                  <FlipHorizontal size={14} /> Flip
                </button>
              </div>
            </div>
          </div>

          {item.kind === 'character' && library && (
            <div className="prop-section">
              <div className="prop-title">Character Variant & Animations</div>
              <label className="prop-label">
                Outfit Variant
                <select
                  className="select"
                  value={(item as CharacterStageItem).variantId}
                  onChange={(e) =>
                    updateItem(item.id, { variantId: e.target.value } as Partial<CharacterStageItem>)
                  }
                >
                  {(
                    library.characters.find((c) => c.id === (item as CharacterStageItem).characterId)
                      ?.variants ?? []
                  ).map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>

              {(item as CharacterStageItem).animations.map((assign, idx) => (
                <div
                  key={assign.id}
                  style={{
                    padding: 6,
                    background: 'var(--bg-app)',
                    borderRadius: 6,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4
                  }}
                >
                  <div style={{ display: 'flex', gap: 4 }}>
                    <select
                      className="select"
                      value={assign.animationId}
                      onChange={(e) => {
                        const list = [...(item as CharacterStageItem).animations];
                        list[idx] = { ...assign, animationId: e.target.value };
                        updateItem(item.id, { animations: list } as Partial<CharacterStageItem>);
                      }}
                    >
                      {Object.values(library.characterAnimations).map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                    <button
                      className="btn btn-icon btn-danger"
                      onClick={() => {
                        const list = (item as CharacterStageItem).animations.filter(
                          (a) => a.id !== assign.id
                        );
                        updateItem(item.id, { animations: list } as Partial<CharacterStageItem>);
                      }}
                    >
                      ×
                    </button>
                  </div>
                  <div className="prop-grid-2">
                    <label className="prop-label">
                      Start (s)
                      <input
                        className="input"
                        type="number"
                        step={0.25}
                        value={assign.startTime}
                        onChange={(e) => {
                          const list = [...(item as CharacterStageItem).animations];
                          list[idx] = { ...assign, startTime: Number(e.target.value) };
                          updateItem(item.id, { animations: list } as Partial<CharacterStageItem>);
                        }}
                      />
                    </label>
                    <label className="prop-label">
                      Dur (s)
                      <input
                        className="input"
                        type="number"
                        step={0.25}
                        value={assign.duration}
                        onChange={(e) => {
                          const list = [...(item as CharacterStageItem).animations];
                          list[idx] = { ...assign, duration: Number(e.target.value) };
                          updateItem(item.id, { animations: list } as Partial<CharacterStageItem>);
                        }}
                      />
                    </label>
                    <label className="prop-label">
                      Speed
                      <input
                        className="input"
                        type="number"
                        step={0.1}
                        min={0.2}
                        value={assign.speed}
                        onChange={(e) => {
                          const list = [...(item as CharacterStageItem).animations];
                          list[idx] = { ...assign, speed: Number(e.target.value) };
                          updateItem(item.id, { animations: list } as Partial<CharacterStageItem>);
                        }}
                      />
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, marginTop: 14 }}>
                      <input
                        type="checkbox"
                        checked={assign.loop}
                        onChange={(e) => {
                          const list = [...(item as CharacterStageItem).animations];
                          list[idx] = { ...assign, loop: e.target.checked };
                          updateItem(item.id, { animations: list } as Partial<CharacterStageItem>);
                        }}
                      />
                      Loop
                    </label>
                  </div>
                </div>
              ))}

              <button
                className="btn"
                onClick={() => {
                  const list = [
                    ...(item as CharacterStageItem).animations,
                    {
                      id: createId('anim'),
                      animationId: 'wave',
                      startTime: 0,
                      duration: 2,
                      speed: 1,
                      loop: true,
                      crossfadeDuration: 0.25
                    }
                  ];
                  updateItem(item.id, { animations: list } as Partial<CharacterStageItem>);
                }}
              >
                + Add Animation Track
              </button>
            </div>
          )}

          {item.kind === 'element' && library && (
            <div className="prop-section">
              <div className="prop-title">Element Motion</div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <input
                  type="checkbox"
                  checked={(item as ElementStageItem).movesWithGround}
                  onChange={(e) =>
                    updateItem(item.id, {
                      movesWithGround: e.target.checked
                    } as Partial<ElementStageItem>)
                  }
                />
                Moves with Ground (Parallax)
              </label>
              <label className="prop-label">
                Animation
                <select
                  className="select"
                  value={(item as ElementStageItem).animationId ?? ''}
                  onChange={(e) =>
                    updateItem(item.id, {
                      animationId: e.target.value || null
                    } as Partial<ElementStageItem>)
                  }
                >
                  <option value="">None</option>
                  {Object.values(library.elementAnimations).map((ea) => (
                    <option key={ea.id} value={ea.id}>
                      {ea.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {item.kind === 'text' && (
            <div className="prop-section">
              <div className="prop-title">Text & Bubble</div>
              <label className="prop-label">
                Content
                <input
                  className="input"
                  value={(item as TextStageItem).text}
                  onChange={(e) =>
                    updateItem(item.id, { text: e.target.value } as Partial<TextStageItem>)
                  }
                />
              </label>
              <div className="prop-grid-2">
                <label className="prop-label">
                  Font Size
                  <input
                    className="input"
                    type="number"
                    value={(item as TextStageItem).fontSize}
                    onChange={(e) =>
                      updateItem(item.id, {
                        fontSize: Number(e.target.value)
                      } as Partial<TextStageItem>)
                    }
                  />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, marginTop: 14 }}>
                  <input
                    type="checkbox"
                    checked={(item as TextStageItem).isSpeechBubble}
                    onChange={(e) =>
                      updateItem(item.id, {
                        isSpeechBubble: e.target.checked
                      } as Partial<TextStageItem>)
                    }
                  />
                  Speech Bubble
                </label>
              </div>
            </div>
          )}
        </>
      )}
    </aside>
  );
}
