import { useEffect, useRef, useCallback } from 'react';
import { authApi } from '../api/authApi';
import { sessionExpiredBus } from '../api/sessionExpiredBus';

const INACTIVITY_STORAGE_KEY = 'rmeims_last_active';

/** Default inactivity timeout: 30 minutes */
export const DEFAULT_INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000;

/** Check interval: every 15 seconds */
const CHECK_INTERVAL_MS = 15 * 1000;

/** Throttle event recording to once every 5 seconds */
const RECORD_THROTTLE_MS = 5 * 1000;

/** How long before the automatic sign-out the user is warned (IdleWarning). */
export const IDLE_WARNING_MS = 2 * 60 * 1000;
export const IDLE_WARNING_EVENT = 'rmeims:idle-warning';

/** Marks the user active now, in every tab — used by the warning dialog. */
export function recordActivityNow() {
  try { localStorage.setItem(INACTIVITY_STORAGE_KEY, String(Date.now())); } catch { /* storage blocked */ }
}

/** When this session will be signed out for inactivity, or null if unknown. */
export function inactivityLogoutAt(timeoutMs = DEFAULT_INACTIVITY_TIMEOUT_MS) {
  try {
    const stored = parseInt(localStorage.getItem(INACTIVITY_STORAGE_KEY), 10);
    return stored ? stored + timeoutMs : null;
  } catch { return null; }
}

const ACTIVITY_EVENTS = ['mousedown', 'keydown', 'scroll', 'touchstart', 'mousemove'];

/**
 * useInactivityTimeout — Automatically logs out the user when inactive for a period,
 * synchronizing across tabs via localStorage and announcing it on
 * sessionExpiredBus, which SessionExpiredWatcher surfaces as a toast.
 *
 * @param {object|null} user - Current user from AuthContext
 * @param {function} setUser - State setter from AuthContext
 * @param {number} [timeoutMs] - Inactivity threshold in ms (defaults to 30 mins)
 */
export function useInactivityTimeout(user, setUser, timeoutMs = DEFAULT_INACTIVITY_TIMEOUT_MS) {
  const isTimingOutRef = useRef(false);

  const performLogout = useCallback(async () => {
    if (isTimingOutRef.current) return;
    isTimingOutRef.current = true;

    try {
      await authApi.logout();
    } catch {
      // Ignore network errors or already-expired 401s
    } finally {
      setUser(null);
      try {
        localStorage.removeItem(INACTIVITY_STORAGE_KEY);
      } catch {
        // Ignore storage access errors
      }
      isTimingOutRef.current = false;
      sessionExpiredBus.emit();
    }
  }, [setUser]);

  useEffect(() => {
    if (!user) {
      try {
        localStorage.removeItem(INACTIVITY_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
      return;
    }

    // Set initial activity timestamp on login / mount
    let lastRecorded = Date.now();
    try {
      const stored = localStorage.getItem(INACTIVITY_STORAGE_KEY);
      if (!stored) {
        localStorage.setItem(INACTIVITY_STORAGE_KEY, String(lastRecorded));
      } else {
        lastRecorded = parseInt(stored, 10) || lastRecorded;
      }
    } catch {
      // Ignore storage errors
    }

    // Record user activity
    const recordActivity = () => {
      const now = Date.now();
      if (now - lastRecorded >= RECORD_THROTTLE_MS) {
        lastRecorded = now;
        try {
          localStorage.setItem(INACTIVITY_STORAGE_KEY, String(now));
        } catch {
          // Ignore storage errors
        }
      }
    };

    // Check if inactivity limit was exceeded
    const checkInactivity = () => {
      if (isTimingOutRef.current) return;
      try {
        const stored = localStorage.getItem(INACTIVITY_STORAGE_KEY);
        const lastActive = stored ? parseInt(stored, 10) : Date.now();
        const idle = Date.now() - lastActive;
        if (idle >= timeoutMs) {
          performLogout();
        } else if (idle >= timeoutMs - IDLE_WARNING_MS) {
          window.dispatchEvent(new CustomEvent(IDLE_WARNING_EVENT, { detail: { logoutAt: lastActive + timeoutMs } }));
        }
      } catch {
        // Ignore storage errors
      }
    };

    // Attach user activity listeners
    ACTIVITY_EVENTS.forEach((event) => {
      window.addEventListener(event, recordActivity, { passive: true });
    });

    // When returning to tab or waking up computer from sleep, check immediately
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkInactivity();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    // Periodic check interval
    const timer = setInterval(checkInactivity, CHECK_INTERVAL_MS);

    return () => {
      ACTIVITY_EVENTS.forEach((event) => {
        window.removeEventListener(event, recordActivity);
      });
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      clearInterval(timer);
    };
  }, [user, timeoutMs, performLogout]);
}

export default useInactivityTimeout;
