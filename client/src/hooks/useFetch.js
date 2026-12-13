import { useState, useEffect, useCallback, useRef } from 'react';
import api from '../api/axios.js';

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

  const key = url + JSON.stringify(params) + JSON.stringify(options);

  const fetch = useCallback(async () => {
    // A falsy url means "don't fetch yet" (e.g. a role-gated request) —
    // leave data as-is instead of calling the API with an invalid URL.
    if (!url) { setLoading(false); return; }
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    const { signal } = controller;
    setLoading(true);
    setError(null);
    try {
      const first = await api.get(url, { params, signal });
      if (signal.aborted) return;
      const firstBody = first.data;
      if (!options.allPages || !Array.isArray(firstBody?.data) || !firstBody?.meta?.last_page) {
        setData(firstBody);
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
    } catch (err) {
      if (!signal.aborted) setError(err.response?.data?.error || 'Failed to load data.');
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
  const refetch = useCallback(() => currentFetch.current?.(), []);

  return { data, loading, error, refetch };
}
