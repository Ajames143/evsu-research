import { useEffect } from 'react';
import { useToast } from './Toast.jsx';
import { sessionExpiredBus } from '../../api/sessionExpiredBus.js';

/**
 * Announces session expiry as a toast.
 *
 * Renders nothing — it only bridges the axios interceptor (which runs outside
 * React and can't reach a hook) to the toast queue via sessionExpiredBus.
 *
 * Deliberately non-blocking: the page stays mounted and anything typed into a
 * form survives, so signing back in another tab and retrying costs nothing.
 * Navigation is left to ProtectedRoute, which already redirects once the auth
 * probe clears the user.
 *
 * Must be rendered inside <ToastProvider>.
 */
const SUPPRESS_MS = 5000;

// Module scope, not the effect closure: StrictMode's double-mount and any
// remount must share one clock, or each fresh closure starts at 0 and lets the
// same expiry through again.
let lastShown = 0;

export default function SessionExpiredWatcher() {
  const toast = useToast();

  useEffect(() => {
    // A single expiry usually fails several in-flight requests at once, and
    // each rejection emits. Without this window the user gets a stack of
    // identical toasts for one event.
    //
    // The bus is imported statically so subscribe/unsubscribe both happen
    // synchronously. An async import leaked a subscriber under StrictMode:
    // cleanup ran before the promise resolved, so the first subscription was
    // never removed and the second mount added a duplicate — two toasts.
    const unsub = sessionExpiredBus.subscribe(() => {
      const now = Date.now();
      if (now - lastShown < SUPPRESS_MS) return;
      lastShown = now;
      toast.warning('Your session has expired — please log in again to continue.', 8000);
    });

    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
