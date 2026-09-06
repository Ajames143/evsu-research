import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';

/**
 * SessionExpiredModal
 *
 * Shown when the server rejects a request with 401 while the user is on a
 * protected page. The page underneath stays mounted — React state (form
 * fields, scroll position) is preserved while the user re-authenticates.
 *
 * Design decisions:
 *  - No backdrop-click / Escape dismissal: accidental dismissal would leave
 *    the user on a page where every API call will fail again immediately.
 *  - Uses useNavigate (soft nav) so the tab's history entry is preserved;
 *    the browser Back button still works after re-login.
 *  - returnTo is URL-encoded and guarded against open-redirect in Login.jsx.
 */
export default function SessionExpiredModal({ open, returnTo, onDismiss }) {
  const navigate   = useNavigate();
  const buttonRef  = useRef(null);

  // Move focus to the action button whenever the modal opens, so keyboard
  // users can immediately press Enter to go to the login page.
  useEffect(() => {
    if (open) buttonRef.current?.focus();
  }, [open]);

  if (!open) return null;

  const handleLogin = () => {
    onDismiss();
    const encoded = encodeURIComponent(returnTo && returnTo !== '/' ? returnTo : '');
    navigate(encoded ? `/login?return=${encoded}` : '/login');
  };

  return (
    <div
      className="modal-overlay"
      // Intentionally NOT calling onDismiss on backdrop click — see JSDoc above.
      style={{ zIndex: 'var(--z-modal, 1000)' }}
    >
      <div
        className="modal modal--sm"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="session-expired-title"
        aria-describedby="session-expired-desc"
        style={{ textAlign: 'center' }}
      >
        {/* Icon */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          width: 56, height: 56, borderRadius: '50%',
          background: 'var(--color-warning-light, #FEF9EC)',
          margin: '0 auto var(--space-4)',
        }}>
          <i
            className="fas fa-clock"
            style={{ fontSize: '1.5rem', color: 'var(--color-warning, #D97706)' }}
          />
        </div>

        {/* Title */}
        <h3
          id="session-expired-title"
          className="modal__title"
          style={{ marginBottom: 'var(--space-2)', textAlign: 'center' }}
        >
          Your session has expired
        </h3>

        {/* Description */}
        <p
          id="session-expired-desc"
          style={{
            fontSize: 'var(--text-sm)',
            color: 'var(--text-secondary)',
            lineHeight: 1.6,
            margin: '0 0 var(--space-6)',
          }}
        >
          You were inactive for a while and got signed out automatically.
          {' '}
          <strong>Your work on this page is still here</strong> — log in again to continue.
        </p>

        {/* Action */}
        <button
          ref={buttonRef}
          id="session-expired-login-btn"
          className="btn btn--primary btn--full"
          onClick={handleLogin}
        >
          <i className="fas fa-right-to-bracket" /> Go to login
        </button>
      </div>
    </div>
  );
}
