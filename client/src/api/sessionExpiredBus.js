/**
 * sessionExpiredBus — a minimal pub/sub singleton.
 *
 * The axios interceptor runs outside React's component tree, so it cannot
 * call a context method directly. This bus decouples the two: the interceptor
 * calls emit(), and SessionExpiredContext subscribes on mount.
 *
 * Only one subscriber is expected at a time; multiple would each show their
 * own modal, which is wrong. subscribe() returns an unsubscribe function so
 * the context can clean up on unmount.
 */
const listeners = new Set();

export const sessionExpiredBus = {
  emit() {
    listeners.forEach((fn) => fn());
  },
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
