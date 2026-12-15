import { createContext, useCallback, useContext, useRef, useState } from 'react';
import Modal from './Modal.jsx';

/**
 * Reusable confirmation dialog for destructive or important actions.
 *
 * Usage:
 *   <ConfirmDialog
 *     open={showConfirm}
 *     onClose={() => setShowConfirm(false)}
 *     onConfirm={handleDelete}
 *     title="Delete Proposal?"
 *     message="This action cannot be undone. The proposal will be permanently removed."
 *     confirmText="Delete"
 *     danger
 *   />
 */
export default function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title = 'Are you sure?',
  message = 'This action cannot be undone.',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  danger = false,
  loading = false,
  icon,
  children,
}) {
  const defaultIcon = danger ? 'fa-trash-alt' : 'fa-question-circle';
  const iconClass   = icon || defaultIcon;
  const iconColor   = danger ? 'var(--color-danger)' : 'var(--color-warning)';
  const iconBg      = danger ? 'var(--color-danger-light)' : 'var(--color-warning-light)';
  const btnClass    = danger ? 'btn--danger' : 'btn--primary';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={loading}>
            {cancelText}
          </button>
          <button
            type="button"
            className={`btn ${btnClass}`}
            onClick={() => { onConfirm(); onClose(); }}
            disabled={loading}
          >
            {loading
              ? <><i className="fas fa-spinner fa-spin" /> Processing…</>
              : <>{danger && <i className="fas fa-trash-alt" />} {confirmText}</>
            }
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-4)', padding: 'var(--space-2) 0' }}>
        <div style={{
          width: 44, height: 44, borderRadius: '50%',
          background: iconBg, display: 'flex',
          alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        }}>
          <i className={`fas ${iconClass}`} style={{ color: iconColor, fontSize: '1.15rem' }} />
        </div>
        <div style={{ flex: 1 }}>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 'var(--text-sm)', lineHeight: 1.6 }}>
            {message}
          </p>
          {children}
        </div>
      </div>
    </Modal>
  );
}

/* ── Promise-based confirm ────────────────────────────────────────────────────
 * The styled replacement for window.confirm():
 *
 *   const confirm = useConfirm();
 *   if (!(await confirm({ title: 'Delete period?', message: '…', confirmText: 'Delete', danger: true }))) return;
 *
 * Resolves true on confirm, false on cancel, Escape or a backdrop click.
 */
const ConfirmContext = createContext(null);

export function ConfirmProvider({ children }) {
  const [options, setOptions] = useState(null);
  const resolverRef = useRef(null);

  const confirm = useCallback((opts) => new Promise((resolve) => {
    // A second request while one is open cancels the first rather than hanging it.
    resolverRef.current?.(false);
    resolverRef.current = resolve;
    setOptions(typeof opts === 'string' ? { message: opts } : opts);
  }), []);

  // ConfirmDialog calls onConfirm then onClose; the second call finds the
  // resolver already cleared, so a confirm never resolves false afterwards.
  const settle = useCallback((value) => {
    resolverRef.current?.(value);
    resolverRef.current = null;
    setOptions(null);
  }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <ConfirmDialog
        {...(options || {})}
        open={!!options}
        onConfirm={() => settle(true)}
        onClose={() => settle(false)}
      />
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm must be used within ConfirmProvider');
  return ctx;
}
