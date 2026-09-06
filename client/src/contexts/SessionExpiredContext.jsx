import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import SessionExpiredModal from '../components/ui/SessionExpiredModal.jsx';

const SessionExpiredContext = createContext(null);

/**
 * Listens for session-expiry events from sessionExpiredBus and renders a
 * blocking modal. The underlying page stays mounted (and form state preserved)
 * while the modal is open.
 *
 * Must be rendered inside <BrowserRouter> so SessionExpiredModal can call
 * useNavigate().
 */
export function SessionExpiredProvider({ children }) {
  const [expired, setExpired]   = useState(false);
  const [returnTo, setReturnTo] = useState('/');

  useEffect(() => {
    // Lazy import avoids a circular dependency: axios.js → sessionExpiredBus,
    // which this context also imports. Importing the bus here at runtime is
    // safe because the module is already loaded by the time the effect runs.
    let unsub;
    import('../api/sessionExpiredBus.js').then(({ sessionExpiredBus }) => {
      unsub = sessionExpiredBus.subscribe(() => {
        // Capture the current path before any navigation can change it.
        const path = window.location.pathname + window.location.search;
        setReturnTo(path);
        setExpired(true);
      });
    });
    return () => unsub?.();
  }, []);

  const dismiss = useCallback(() => setExpired(false), []);

  return (
    <SessionExpiredContext.Provider value={{ returnTo, dismiss }}>
      {children}
      <SessionExpiredModal open={expired} returnTo={returnTo} onDismiss={dismiss} />
    </SessionExpiredContext.Provider>
  );
}

export const useSessionExpired = () => useContext(SessionExpiredContext);
