import { useEffect, useState } from 'react';
import Modal from './Modal.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import {
  IDLE_WARNING_EVENT, IDLE_WARNING_MS, inactivityLogoutAt, recordActivityNow,
} from '../../hooks/useInactivityTimeout.js';

/**
 * Warns before the inactivity sign-out (hooks/useInactivityTimeout.js) so a
 * user reading a long record is not dropped to the login page mid-task.
 * Any activity, in this tab or another, pushes the deadline back and the
 * dialog closes on its own.
 */
export default function IdleWarning() {
  const { logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    const onWarn = () => setOpen(true);
    window.addEventListener(IDLE_WARNING_EVENT, onWarn);
    return () => window.removeEventListener(IDLE_WARNING_EVENT, onWarn);
  }, []);

  useEffect(() => {
    if (!open) return;
    const tick = () => {
      const at = inactivityLogoutAt();
      const left = at ? at - Date.now() : 0;
      if (!at || left > IDLE_WARNING_MS) { setOpen(false); return; }
      setSecondsLeft(Math.max(0, Math.ceil(left / 1000)));
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [open]);

  const stay = () => { recordActivityNow(); setOpen(false); };

  const mm = Math.floor(secondsLeft / 60);
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <Modal
      open={open}
      onClose={stay}
      title="Are you still there?"
      size="sm"
      footer={<>
        <button type="button" className="btn btn--ghost" onClick={() => { setOpen(false); logout(); }}>
          Sign Out Now
        </button>
        <button type="button" className="btn btn--primary" onClick={stay}>
          <i className="fas fa-user-check" /> Stay Signed In
        </button>
      </>}
    >
      <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 'var(--text-sm)', lineHeight: 1.6 }} aria-live="polite">
        For your security you will be signed out in{' '}
        <strong style={{ color: 'var(--text-primary)' }}>{mm}:{ss}</strong>{' '}
        because there has been no activity. Unsaved changes on this page will be lost.
      </p>
    </Modal>
  );
}
