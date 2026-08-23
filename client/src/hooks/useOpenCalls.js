import { useMemo } from 'react';
import { useFetch } from './useFetch.js';

/**
 * The submission windows that are accepting entries right now.
 *
 * Faculty can only file against a call the RMEC has actually published and
 * whose deadline hasn't passed — with nothing open there is no valid window,
 * so the submission form doesn't open either. The server enforces the same
 * rule on every write; this is what lets the UI say so before the round trip.
 *
 * @returns {{
 *   windows: Array, today: string|null, loading: boolean, error: string|null,
 *   hasOpenCall: boolean,
 * }}
 */
export function useOpenCalls() {
  const { data, loading, error } = useFetch('/call-schedules/open');
  const windows = useMemo(() => data?.windows || [], [data]);

  return useMemo(() => ({
    windows,
    today: data?.today || null,
    loading,
    error,
    hasOpenCall: windows.length > 0,
  }), [windows, data, loading, error]);
}
