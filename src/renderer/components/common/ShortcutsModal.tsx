import { X } from 'lucide-react';

interface ShortcutsModalProps {
  onClose: () => void;
}

const SHORTCUTS: Array<{ keys: string; desc: string }> = [
  { keys: 'Space', desc: 'Play / Pause timeline preview' },
  { keys: 'Ctrl + Z', desc: 'Undo last change' },
  { keys: 'Ctrl + Y', desc: 'Redo change' },
  { keys: 'Ctrl + S', desc: 'Save .vidcast project' },
  { keys: 'Ctrl + D', desc: 'Duplicate selected item' },
  { keys: 'Delete', desc: 'Delete selected item' },
  { keys: 'Arrow Keys', desc: 'Nudge selected item (5 px)' },
  { keys: 'Shift + Arrows', desc: 'Large nudge selected item (20 px)' },
  { keys: '?', desc: 'Toggle this shortcuts overlay' }
];

export function ShortcutsModal({ onClose }: ShortcutsModalProps) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: 16 }}>Keyboard Shortcuts</h3>
          <button className="btn btn-icon" onClick={onClose}>
            <X size={14} />
          </button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {SHORTCUTS.map((s) => (
            <div
              key={s.keys}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '6px 8px',
                background: 'var(--bg-elevated)',
                borderRadius: 6,
                fontSize: 12
              }}
            >
              <span style={{ color: 'var(--text-secondary)' }}>{s.desc}</span>
              <code
                style={{
                  background: 'var(--bg-app)',
                  padding: '2px 6px',
                  borderRadius: 4,
                  fontSize: 11,
                  border: '1px solid var(--border)'
                }}
              >
                {s.keys}
              </code>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button className="btn btn-primary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
