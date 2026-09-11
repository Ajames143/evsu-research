/**
 * sessionExpiredBus — a minimal pub/sub singleton.
 *
 * The axios interceptor runs outside React's component tree, so it cannot call
 * a hook directly. This bus decouples the two: the interceptor calls emit(),
 * and SessionExpiredWatcher subscribes on mount.
 *
 * Only one subscriber is expected at a time; multiple would each raise their
 * own toast for the same expiry. subscribe() returns an unsubscribe function
 * so the watcher can clean up on unmount.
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
