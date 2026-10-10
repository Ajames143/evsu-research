import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

const TYPE_MAP = {
  success: { icon: 'fa-circle-check',        color: '#16A34A', bg: '#F0FDF4' },
  danger:  { icon: 'fa-circle-exclamation',  color: '#DC2626', bg: '#FEF2F2' },
  warning: { icon: 'fa-triangle-exclamation', color: '#D97706', bg: '#FFFBEB' },
  info:    { icon: 'fa-bell',                color: '#2563EB', bg: '#EFF6FF' },
};

export default function FlashMessage({
  type = 'info',
  message,
  onClose,
  autoDismiss,
  inline = false,
}) {
  // Success/info fade on their own; errors and warnings wait to be dismissed.
  if (autoDismiss === undefined) autoDismiss = type === 'danger' || type === 'warning' ? 0 : 5000;
  const [visible, setVisible] = useState(!!message);
  const cfg = TYPE_MAP[type] || TYPE_MAP.info;

  // Reset visibility every time the message changes
  useEffect(() => {
    setVisible(!!message);
  }, [message]);

  // Restart the auto-dismiss timer every time the message changes
  useEffect(() => {
    if (!autoDismiss || !message) return;
    const t = setTimeout(() => {
      setVisible(false);
      onClose?.();
    }, autoDismiss);
    return () => clearTimeout(t);
  }, [message, autoDismiss, onClose]);

  const handleClose = () => {
    setVisible(false);
    onClose?.();
  };

  if (!visible || !message) return null;

  // Inline fallback if explicitly requested
  if (inline) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', gap: 'var(--space-3)',
        padding: '10px 14px', borderRadius: 8,
        background: cfg.bg, border: `1px solid ${cfg.color}33`,
        marginBottom: 'var(--space-4)',
      }}>
        <i className={`fas ${cfg.icon}`} style={{ color: cfg.color, flexShrink: 0 }} />
        <span style={{ flex: 1, fontSize: '0.85rem', color: '#1e293b' }}>{message}</span>
        <button
          type="button"
          onClick={handleClose}
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', fontSize: '0.9rem' }}
          aria-label="Dismiss"
        >
          <i className="fas fa-times" />
        </button>
      </div>
    );
  }

  // Floating notification card styled directly like browser prompt (Image 2)
  const card = (
    <div
      role="alert"
      style={{
        position: 'fixed',
        top: 20,
        right: 20,
        zIndex: 99999,
        width: 'min(340px, calc(100vw - 32px))',
        background: '#FFFFFF',
        borderRadius: 12,
        border: '1px solid rgba(0, 0, 0, 0.12)',
        boxShadow: '0 12px 28px -4px rgba(0, 0, 0, 0.16), 0 6px 12px -4px rgba(0, 0, 0, 0.08)',
        padding: '12px 14px 12px 14px',
        fontFamily: 'var(--font-sans, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif)',
        animation: 'notifySlideDown 0.24s cubic-bezier(0.16, 1, 0.3, 1)',
        pointerEvents: 'auto',
      }}
    >
      {/* Top Header Bar: evsu.edu.ph + close button (matches cleverpush.com wants to + X) */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingBottom: 8,
        marginBottom: 8,
        borderBottom: '1px solid #F1F5F9',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', fontWeight: 600, color: '#334155' }}>
          <i className="fas fa-lock" style={{ fontSize: '0.72rem', color: '#64748b' }} />
          <span>evsu.edu.ph</span>
        </div>
        <button
          type="button"
          onClick={handleClose}
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            padding: '2px 4px',
            color: '#94a3b8',
            fontSize: '0.8125rem',
            lineHeight: 1,
            display: 'flex',
            alignItems: 'center',
            borderRadius: 4,
            transition: 'color 0.15s',
          }}
          aria-label="Dismiss"
          onMouseEnter={e => e.currentTarget.style.color = '#0f172a'}
          onMouseLeave={e => e.currentTarget.style.color = '#94a3b8'}
        >
          <i className="fas fa-times" />
        </button>
      </div>

      {/* Message Row with Icon: Status/Bell icon + Message text */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, margin: '4px 0 10px 0' }}>
        <div style={{
          width: 28,
          height: 28,
          borderRadius: '50%',
          background: cfg.bg,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          marginTop: 1,
        }}>
          <i className={`fas ${cfg.icon}`} style={{ color: cfg.color, fontSize: '0.85rem' }} />
        </div>
        <div style={{
          flex: 1,
          fontSize: '0.84rem',
          color: '#1e293b',
          lineHeight: 1.45,
          fontWeight: 500,
          wordBreak: 'break-word',
          paddingTop: 3,
        }}>
          {message}
        </div>
      </div>

      {/* Bottom Action / Dismiss button (matches Image 2 button style) */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 2 }}>
        <button
          type="button"
          onClick={handleClose}
          style={{
            padding: '4px 14px',
            borderRadius: 6,
            border: '1px solid #cbd5e1',
            background: '#ffffff',
            color: '#334155',
            fontSize: '0.78rem',
            fontWeight: 500,
            cursor: 'pointer',
            transition: 'all 0.15s ease',
            boxShadow: '0 1px 2px rgba(0, 0, 0, 0.04)',
          }}
          onMouseEnter={e => {
            e.currentTarget.style.background = '#f8fafc';
            e.currentTarget.style.borderColor = '#94a3b8';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.background = '#ffffff';
            e.currentTarget.style.borderColor = '#cbd5e1';
          }}
        >
          Dismiss
        </button>
      </div>
    </div>
  );

  return createPortal(card, document.body);
}

