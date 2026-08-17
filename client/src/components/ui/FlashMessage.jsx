import { useEffect, useState } from 'react';

const TYPE_MAP = {
  success: { icon: 'fa-circle-check',     color: 'var(--color-success)', bg: 'var(--color-success-light)' },
  danger:  { icon: 'fa-circle-exclamation', color: 'var(--color-danger)',  bg: 'var(--color-danger-light)' },
  warning: { icon: 'fa-triangle-exclamation', color: 'var(--color-warning)', bg: 'var(--color-warning-light)' },
  info:    { icon: 'fa-circle-info',      color: 'var(--color-info)',    bg: 'var(--color-info-light)' },
};

export default function FlashMessage({ type = 'info', message, onClose, autoDismiss = 5000 }) {
  const [visible, setVisible] = useState(!!message);
  const cfg = TYPE_MAP[type] || TYPE_MAP.info;

  // Reset visibility every time the message changes (new error/success after a previous one)
  useEffect(() => {
    if (message) {
      setVisible(true);
    }
  }, [message]);

  // Restart the auto-dismiss timer every time the message changes
  useEffect(() => {
    if (!autoDismiss || !message) return;
    const t = setTimeout(() => { setVisible(false); onClose?.(); }, autoDismiss);
    return () => clearTimeout(t);
  }, [message, autoDismiss, onClose]);

  if (!visible || !message) return null;

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 'var(--space-3)',
      padding: 'var(--space-4)', borderRadius: 'var(--radius-lg)',
      background: cfg.bg, border: `1px solid ${cfg.color}22`,
      marginBottom: 'var(--space-4)',
    }}>
      <i className={`fas ${cfg.icon}`} style={{ color: cfg.color, flexShrink: 0 }} />
      <span style={{ flex: 1, fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}>{message}</span>
      <button onClick={() => { setVisible(false); onClose?.(); }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: 'var(--text-md)' }}>
        <i className="fas fa-times" />
      </button>
    </div>
  );
}
