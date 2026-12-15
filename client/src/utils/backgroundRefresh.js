/**
 * Background refresh after a successful save.
 *
 * A page re-reads its data without leaving the screen: no loading state (which
 * would swap the content for a skeleton and lose scroll position, filters,
 * selections and unsaved input), no full-page reload, no "refreshed" notice.
 * If the refresh fails the last loaded data stays on screen and the failure is
 * reported the way the app reports any failed action — an error toast. A 401
 * is left to the session-expired handling in api/axios.js.
 */
export function reportRefreshError(toast, err, fallback = 'Could not refresh the latest data.') {
  if (err?.response?.status === 401) return;
  toast?.error(err?.response?.data?.error || fallback);
}
