import { useEffect } from 'react';

export default function Modal({ open, onClose, title, children, footer, size = 'md' }) {
  useEffect(() => {
    if (open) document.body.style.overflow = 'hidden';
    else       document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  if (!open) return null;

  const widths = { sm: 480, md: 600, lg: 800, xl: 1000 };

  return (
    <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'var(--bg-modal-overlay)', zIndex: 'var(--z-modal-overlay)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'var(--space-4)' }}
         onClick={onClose}>
      <div className="modal" style={{ background: 'var(--bg-card)', borderRadius: 'var(--radius-xl)', boxShadow: 'var(--shadow-xl)', width: '100%', maxWidth: widths[size], maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
           onClick={e => e.stopPropagation()}>
        <div className="modal__header" style={{ padding: 'var(--space-5) var(--space-6)', borderBottom: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h3 style={{ margin: 0, fontSize: 'var(--text-xl)', fontWeight: 700 }}>{title}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 'var(--text-xl)', cursor: 'pointer', color: 'var(--text-muted)', lineHeight: 1 }}>
            <i className="fas fa-times" />
          </button>
        </div>
        <div className="modal__body" style={{ padding: 'var(--space-6)', overflowY: 'auto', flex: 1 }}>
          {children}
        </div>
        {footer && (
          <div className="modal__footer" style={{ padding: 'var(--space-4) var(--space-6)', borderTop: '1px solid var(--border-color)', display: 'flex', gap: 'var(--space-3)', justifyContent: 'flex-end' }}>
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
