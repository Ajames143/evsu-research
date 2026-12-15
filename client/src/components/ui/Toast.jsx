import { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';

const ToastContext = createContext(null);

let toastIdCounter = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef({});

  useEffect(() => () => { Object.values(timersRef.current).forEach(clearTimeout); }, []);

  const removeToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
    if (timersRef.current[id]) {
      clearTimeout(timersRef.current[id]);
      delete timersRef.current[id];
    }
  }, []);

  const addToast = useCallback((type, message, duration = 4000) => {
    const id = ++toastIdCounter;
    setToasts(prev => [...prev, { id, type, message }]);
    if (duration > 0) timersRef.current[id] = setTimeout(() => removeToast(id), duration);
    return id;
  }, [removeToast]);

  const toast = {
    success: (msg, dur) => addToast('success', msg, dur),
    error:   (msg, dur = 0) => addToast('error',   msg, dur),
    warning: (msg, dur = 0) => addToast('warning', msg, dur),
    info:    (msg, dur) => addToast('info',    msg, dur),
  };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <ToastContainer toasts={toasts} onClose={removeToast} />
    </ToastContext.Provider>
  );
}

/** The toast API, or null outside a ToastProvider (e.g. a hook under test). */
export function useOptionalToast() {
  return useContext(ToastContext);
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

/* ── Toast Container ── */
const ICONS = {
  success: 'fa-check-circle',
  error:   'fa-times-circle',
  warning: 'fa-exclamation-triangle',
  info:    'fa-info-circle',
};

const COLORS = {
  success: { bg: '#F0FDF4', border: '#BBF7D0', icon: '#16A34A', text: '#15803D' },
  error:   { bg: '#FEF2F2', border: '#FECACA', icon: '#DC2626', text: '#991B1B' },
  warning: { bg: '#FFFBEB', border: '#FDE68A', icon: '#D97706', text: '#92400E' },
  info:    { bg: '#EFF6FF', border: '#BFDBFE', icon: '#2563EB', text: '#1E40AF' },
};

function ToastContainer({ toasts, onClose }) {
  return (
    <div style={{
      position: 'fixed', top: 20, right: 20, zIndex: 99999,
      display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 10,
      pointerEvents: 'none',
    }}>
      {toasts.map(t => {
        const c = COLORS[t.type] || COLORS.info;
        return (
          <div key={t.id}
            role="alert"
            style={{
              pointerEvents: 'auto',
              width: 'min(340px, calc(100vw - 32px))',
              background: '#FFFFFF',
              borderRadius: 12,
              border: '1px solid rgba(0, 0, 0, 0.12)',
              boxShadow: '0 12px 28px -4px rgba(0, 0, 0, 0.16), 0 6px 12px -4px rgba(0, 0, 0, 0.08)',
              padding: '12px 14px 12px 14px',
              fontFamily: 'var(--font-sans, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif)',
              animation: 'notifySlideDown 0.24s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            {/* Header: origin + close button */}
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              paddingBottom: 8, marginBottom: 8, borderBottom: '1px solid #F1F5F9',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', fontWeight: 600, color: '#334155' }}>
                <i className="fas fa-lock" style={{ fontSize: '0.72rem', color: '#64748b' }} />
                <span>evsu.edu.ph</span>
              </div>
              <button
                type="button"
                onClick={() => onClose(t.id)}
                style={{
                  background: 'none', border: 'none', cursor: 'pointer', padding: '2px 4px',
                  color: '#94a3b8', fontSize: '0.8125rem', lineHeight: 1, display: 'flex', alignItems: 'center',
                  borderRadius: 4, transition: 'color 0.15s',
                }}
                aria-label="Dismiss"
                onMouseEnter={e => e.currentTarget.style.color = '#0f172a'}
                onMouseLeave={e => e.currentTarget.style.color = '#94a3b8'}
              >
                <i className="fas fa-times" />
              </button>
            </div>

            {/* Message Body with status icon */}
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, margin: '4px 0 10px 0' }}>
              <div style={{
                width: 28, height: 28, borderRadius: '50%', background: c.bg,
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1,
              }}>
                <i className={`fas ${ICONS[t.type]}`} style={{ color: c.icon, fontSize: '0.85rem' }} />
              </div>
              <div style={{
                flex: 1, fontSize: '0.84rem', color: '#1e293b', lineHeight: 1.45,
                fontWeight: 500, wordBreak: 'break-word', paddingTop: 3,
              }}>
                {t.message}
              </div>
            </div>

            {/* Action button */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 2 }}>
              <button
                type="button"
                onClick={() => onClose(t.id)}
                style={{
                  padding: '4px 14px', borderRadius: 6, border: '1px solid #cbd5e1',
                  background: '#ffffff', color: '#334155', fontSize: '0.78rem', fontWeight: 500,
                  cursor: 'pointer', transition: 'all 0.15s ease', boxShadow: '0 1px 2px rgba(0, 0, 0, 0.04)',
                }}
                onMouseEnter={e => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#94a3b8'; }}
                onMouseLeave={e => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
              >
                Dismiss
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

