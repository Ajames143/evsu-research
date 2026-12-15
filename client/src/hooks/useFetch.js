import { useState, useEffect, useCallback, useRef } from 'react';
import api from '../api/axios.js';
import { useOptionalToast } from '../components/ui/Toast.jsx';
import { reportRefreshError } from '../utils/backgroundRefresh.js';

/**
 * Generic data fetching hook.
 * @param {string} url  - API endpoint (e.g. '/proposals')
 * @param {object} [params] - query params to include
 * @param {object} [options] - set allPages to combine every paginated response
 */
export function useFetch(url, params = {}, options = {}) {
  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState(null);
  const activeRequest = useRef(null);
  const currentFetch = useRef(null);
  // Whether the page is showing loaded data, read by refetch() below.
  const showingData = useRef(false);
  const toast = useOptionalToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;

  const key = url + JSON.stringify(params) + JSON.stringify(options);

  // silent: a live refresh (useLiveRefresh) — keep showing the current data
  // instead of flashing the loading state, and keep it quietly if it fails.
  // background: the refresh after a save (utils/backgroundRefresh.js) — the
  // same, except a failure is reported as an error toast.
  const fetch = useCallback(async ({ silent = false, background = false } = {}) => {
    const quiet = silent || background;
    // A falsy url means "don't fetch yet" (e.g. a role-gated request) —
    // leave data as-is instead of calling the API with an invalid URL.
    if (!url) { setLoading(false); return; }
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    const { signal } = controller;
    if (!quiet) {
      setLoading(true);
      setError(null);
    }
    try {
      const first = await api.get(url, { params, signal });
      if (signal.aborted) return;
      const firstBody = first.data;
      if (!options.allPages || !Array.isArray(firstBody?.data) || !firstBody?.meta?.last_page) {
        setData(firstBody);
        showingData.current = true;
        return;
      }

      const rows = [...firstBody.data];
      const firstPage = Number(firstBody.meta.page) || 1;
      const lastPage = Number(firstBody.meta.last_page) || firstPage;
      for (let page = firstPage + 1; page <= lastPage; page += 1) {
        const response = await api.get(url, { params: { ...params, page }, signal });
        if (signal.aborted) return;
        rows.push(...(response.data?.data || []));
      }
      setData({
        ...firstBody,
        data: rows,
        meta: { ...firstBody.meta, page: 1, total: rows.length },
      });
      showingData.current = true;
    } catch (err) {
      if (signal.aborted) return;
      if (background) reportRefreshError(toastRef.current, err);
      else if (!silent) {
        setError(err.response?.data?.error || 'Failed to load data.');
        showingData.current = false;
      }
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    currentFetch.current = fetch;
    fetch();
    return () => {
      currentFetch.current = null;
      activeRequest.current?.abort();
    };
  }, [fetch]);
  // After a save: refresh in the background while data is on screen; a retry
  // after a failed load (nothing shown yet) loads normally.
  const refetch = useCallback(
    () => currentFetch.current?.(showingData.current ? { background: true } : undefined), []);
  const refresh = useCallback(() => currentFetch.current?.({ silent: true }), []);

  return { data, loading, error, refetch, refresh };
}
