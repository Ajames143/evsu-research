import { useState, useEffect, useRef } from 'react';
import { proposalsApi } from '../api/proposalsApi';

/**
 * Debounced duplicate-title checker for submission forms.
 *
 * Returns:
 *   duplicates  – array of matching proposals (may be empty)
 *   checking    – true while the request is in-flight
 *
 * The check is skipped when `title` has fewer than 5 characters (after
 * trimming) — short fragments produce too many false positives.
 *
 * @param {string}  title      - the title field value being typed
 * @param {number}  [excludeId] - proposal id to ignore (edit flow)
 * @param {number}  [delay=600] - debounce ms
 */
export function useDuplicateCheck(title, excludeId = null, delay = 600) {
  const [duplicates, setDuplicates] = useState([]);
  const [checking,   setChecking]   = useState(false);
  const timerRef   = useRef(null);
  const abortRef   = useRef(null);

  useEffect(() => {
    const trimmed = (title || '').trim();

    // Clear results immediately when title is too short
    if (trimmed.length < 5) {
      setDuplicates([]);
      setChecking(false);
      clearTimeout(timerRef.current);
      return;
    }

    setChecking(true);
    clearTimeout(timerRef.current);

    timerRef.current = setTimeout(async () => {
      // Cancel any previous in-flight request
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await proposalsApi.checkSimilar(trimmed, excludeId);
        if (!controller.signal.aborted) {
          setDuplicates(res.data?.duplicates || []);
        }
      } catch (_) {
        if (!controller.signal.aborted) setDuplicates([]);
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    }, delay);

    return () => {
      clearTimeout(timerRef.current);
      abortRef.current?.abort();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, excludeId]);

  return { duplicates, checking };
}
