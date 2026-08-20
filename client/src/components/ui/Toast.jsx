import { createContext, useContext, useState, useCallback, useRef } from 'react';

const ToastContext = createContext(null);

let toastIdCounter = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef({});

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
    timersRef.current[id] = setTimeout(() => removeToast(id), duration);
    return id;
  }, [removeToast]);

  const toast = {
    success: (msg, dur) => addToast('success', msg, dur),
    error:   (msg, dur) => addToast('error',   msg, dur || 6000),
    warning: (msg, dur) => addToast('warning', msg, dur),
    info:    (msg, dur) => addToast('info',    msg, dur),
  };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <ToastContainer toasts={toasts} onClose={removeToast} />
    </ToastContext.Provider>
  );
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
      position: 'fixed', bottom: 24, right: 16, left: 16, zIndex: 9999,
      display: 'flex', flexDirection: 'column-reverse', alignItems: 'flex-end', gap: 10,
      pointerEvents: 'none',
    }}>
      {toasts.map(t => {
        const c = COLORS[t.type] || COLORS.info;
        return (
          <div key={t.id}
            style={{
              display: 'flex', alignItems: 'flex-start', gap: 12,
              padding: '12px 16px', borderRadius: 10,
              background: c.bg, border: `1px solid ${c.border}`,
              boxShadow: '0 4px 16px rgba(0,0,0,0.1)',
              animation: 'toastSlideIn 0.3s ease-out',
              pointerEvents: 'auto', width: 'min(400px, 100%)',
            }}
          >
            <i className={`fas ${ICONS[t.type]}`} style={{ color: c.icon, fontSize: '1.1rem', marginTop: 2, flexShrink: 0 }} />
            <span style={{ flex: 1, fontSize: '0.8125rem', color: c.text, fontWeight: 500, lineHeight: 1.5 }}>
              {t.message}
            </span>
            <button
              onClick={() => onClose(t.id)}
              style={{
                background: 'none', border: 'none', cursor: 'pointer', padding: 0,
                color: c.text, opacity: 0.5, fontSize: '0.875rem', flexShrink: 0, marginTop: 1,
              }}
              aria-label="Dismiss"
            >
              <i className="fas fa-times" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
