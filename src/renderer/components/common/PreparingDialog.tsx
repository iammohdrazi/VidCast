import logoUrl from '../../assets/logo.png';

interface PreparingDialogProps {
  stepText: string;
  progress: number;
  error: string | null;
  onRetry: () => void;
  onCancel: () => void;
}

export function PreparingDialog({
  stepText,
  progress,
  error,
  onRetry,
  onCancel
}: PreparingDialogProps) {
  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ alignItems: 'center', textAlign: 'center' }}>
        <img
          src={logoUrl}
          alt="VidCast Logo"
          style={{ width: 64, height: 64, borderRadius: 14 }}
        />
        <h2 style={{ fontSize: 18, marginTop: 4 }}>Preparing VidCast</h2>
        <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{stepText}</p>

        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
        </div>

        {error && (
          <div
            style={{
              width: '100%',
              color: '#fca5a5',
              fontSize: 12,
              background: 'rgba(239,68,68,0.14)',
              padding: 10,
              borderRadius: 6
            }}
          >
            {error}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          <button className="btn" onClick={onCancel}>
            Cancel
          </button>
          {error && (
            <button className="btn btn-primary" onClick={onRetry}>
              Retry
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
