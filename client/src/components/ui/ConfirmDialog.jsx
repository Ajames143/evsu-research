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
          <button className="btn btn--ghost" onClick={onClose} disabled={loading}>
            {cancelText}
          </button>
          <button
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
        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 'var(--text-sm)', lineHeight: 1.6 }}>
          {message}
        </p>
      </div>
    </Modal>
  );
}
