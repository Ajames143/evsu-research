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
 * `hasOpenCall` answers "is a window accepting entries", which is only
 * meaningful once the lookup succeeded: on `error` it is false because nothing
 * is known, not because the RMEC closed everything. Callers must check `error`
 * first, or a dropped request reads as a closed call.
 *
 * @returns {{
 *   windows: Array, today: string|null, loading: boolean, error: string|null,
 *   hasOpenCall: boolean, refetch: () => void,
 * }}
 */
export function useOpenCalls() {
  const { data, loading, error, refetch } = useFetch('/call-schedules/open');
  const windows = useMemo(() => data?.windows || [], [data]);

  return useMemo(() => ({
    windows,
    today: data?.today || null,
    loading,
    error,
    hasOpenCall: windows.length > 0,
    refetch,
  }), [windows, data, loading, error, refetch]);
}
