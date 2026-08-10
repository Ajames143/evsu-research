import { useState, useEffect, useCallback } from 'react';
import api from '../api/axios.js';

/**
 * Generic data fetching hook.
 * @param {string} url  - API endpoint (e.g. '/proposals')
 * @param {object} [params] - query params to include
 */
export function useFetch(url, params = {}) {
  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState(null);

  const key = url + JSON.stringify(params);

  const fetch = useCallback(() => {
    setLoading(true);
    setError(null);
    api.get(url, { params })
      .then(res => setData(res.data))
      .catch(err => setError(err.response?.data?.error || 'Failed to load data.'))
      .finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => { fetch(); }, [fetch]);

  return { data, loading, error, refetch: fetch };
}
