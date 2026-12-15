import { useEffect, useRef } from 'react';
import { useOptionalSocket } from '../contexts/SocketContext.jsx';

/** How often a page without a live socket re-checks (the M&E Officer's workspace). */
export const LIVE_REFRESH_POLL_MS = 30_000;

/** Signals arriving within this window cause one refresh, e.g. during Verify All. */
const DEBOUNCE_MS = 400;

/**
 * Re-run `refresh` when another account changes one of the given kinds of
 * record, so the page stays current without a manual reload.
 *
 * The server sends 'data_changed' after each successful write
 * (server/middleware/liveChanges.js). An account without a socket (the M&E
 * Officer) re-checks every LIVE_REFRESH_POLL_MS while the tab is visible and
 * whenever it becomes visible again.
 *
 * @param {string[]} entities kinds of record, e.g. ['verification', 'publication']
 * @param {() => void} refresh re-fetches the page's data
 */
export function useLiveRefresh(entities, refresh) {
  const live = useOptionalSocket();
  const hasSocket = Boolean(live?.connected);
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  const key = entities.join(',');

  useEffect(() => {
    const wanted = new Set(key.split(','));
    let timer = null;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => refreshRef.current?.(), DEBOUNCE_MS);
    };
    const onChange = (event) => {
      if (wanted.has(event.detail?.entity)) schedule();
    };
    window.addEventListener('rmeims:data_changed', onChange);

    // Without a socket, fall back to re-checking on a timer and on return to the tab.
    let poll = null;
    const onVisible = () => { if (!document.hidden) schedule(); };
    if (!hasSocket) {
      poll = setInterval(() => { if (!document.hidden) refreshRef.current?.(); }, LIVE_REFRESH_POLL_MS);
      document.addEventListener('visibilitychange', onVisible);
    }

    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      window.removeEventListener('rmeims:data_changed', onChange);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [key, hasSocket]);
}

/** Every kind of record a verification or research output page shows. */
export const OUTPUT_ENTITIES = ['verification', 'publication', 'presentation', 'tech_transfer', 'commercialization', 'policy', 'outcome', 'research'];
