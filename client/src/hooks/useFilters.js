import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Filter state kept in the URL query string.
 *
 * The URL is the only source of truth, so a filtered view can be bookmarked,
 * shared and reloaded, and the browser's back/forward buttons step through
 * filter changes. Discrete changes (a select, a chip) push a history entry;
 * typing into a text filter is debounced and replaces the current entry, so a
 * search does not leave one back-step per keystroke.
 *
 * @param {object} fields — { [key]: 'text' | 'list' | 'value' }
 *   text  — free text, debounced; `inputs[key]` is the live input value
 *   list  — several values, as repeated params (?campus=a&campus=b) and sent
 *           as an array; never comma-joined, since names can contain commas
 *   value — a single value (selects, date bounds, numbers, tri-states)
 * @param {object} [options]
 * @param {number} [options.debounce=350] — ms before a text filter applies
 * @param {object} [options.defaults] — params sent when a key is absent from
 *   the URL (not written to it), e.g. the stages the "All" chip stands for
 *
 * @returns {{
 *   values: object,          applied values (arrays for list keys, '' when unset)
 *   inputs: object,          live text-input values
 *   page: number,
 *   params: object,          request params: non-empty values, lists as arrays, defaults applied
 *   filterParams: object,    params without page — for analytics and export
 *   activeCount: number,     how many filters are set (defaults excluded)
 *   set: (key, value) => void,
 *   toggle: (key, value) => void,  add/remove one value of a list key
 *   setMany: (patch) => void,
 *   setPage: (n) => void,
 *   clear: () => void,
 * }}
 */
export function useFilters(fields, { debounce = 350, defaults = {} } = {}) {
  const [searchParams, setSearchParams] = useSearchParams();

  // Stable across renders even when the caller passes an inline object.
  const fieldsKey = JSON.stringify(fields);
  const defaultsKey = JSON.stringify(defaults);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const fieldDefs = useMemo(() => fields, [fieldsKey]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const defaultParams = useMemo(() => defaults, [defaultsKey]);

  const values = useMemo(() => {
    const out = {};
    for (const [key, type] of Object.entries(fieldDefs)) {
      out[key] = type === 'list'
        ? [...new Set(searchParams.getAll(key).filter(Boolean))]
        : searchParams.get(key) || '';
    }
    return out;
  }, [searchParams, fieldDefs]);

  const page = Math.max(1, parseInt(searchParams.get('page'), 10) || 1);

  /** Apply a patch to the URL. Any filter change returns to page 1. */
  const write = useCallback((patch, { replace = false, keepPage = false } = {}) => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      for (const [key, value] of Object.entries(patch)) {
        next.delete(key);
        if (Array.isArray(value)) value.filter(Boolean).forEach(v => next.append(key, String(v)));
        else if (value !== undefined && value !== null && value !== '') next.set(key, String(value));
      }
      if (!keepPage) next.delete('page');
      return next;
    }, { replace });
  }, [setSearchParams]);

  // ── Text inputs: live locally, applied to the URL after the debounce ──
  const textKeys = useMemo(
    () => Object.keys(fieldDefs).filter(k => fieldDefs[k] === 'text'),
    [fieldDefs]
  );
  const [inputs, setInputs] = useState(() => Object.fromEntries(textKeys.map(k => [k, values[k]])));
  const pending = useRef({});

  // Back/forward (or a cleared filter) changes the URL under the input: follow it,
  // unless the user is mid-typing a value that has not been applied yet.
  useEffect(() => {
    setInputs(prev => {
      let changed = false;
      const next = { ...prev };
      for (const k of textKeys) {
        if (pending.current[k] === undefined && next[k] !== values[k]) {
          next[k] = values[k];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [values, textKeys]);

  useEffect(() => () => {
    Object.values(pending.current).forEach(clearTimeout);
  }, []);

  const set = useCallback((key, value) => {
    if (fieldDefs[key] === 'text') {
      setInputs(prev => ({ ...prev, [key]: value }));
      clearTimeout(pending.current[key]);
      pending.current[key] = setTimeout(() => {
        pending.current[key] = undefined;
        write({ [key]: String(value).trim() }, { replace: true });
      }, debounce);
      return;
    }
    write({ [key]: value });
  }, [fieldDefs, write, debounce]);

  const toggle = useCallback((key, value) => {
    const current = values[key] || [];
    const v = String(value);
    write({ [key]: current.includes(v) ? current.filter(x => x !== v) : [...current, v] });
  }, [values, write]);

  const setMany = useCallback((patch) => write(patch), [write]);

  const setPage = useCallback((n) => write({ page: n > 1 ? n : '' }, { keepPage: true }), [write]);

  const clear = useCallback(() => {
    Object.values(pending.current).forEach(clearTimeout);
    pending.current = {};
    setInputs(Object.fromEntries(textKeys.map(k => [k, ''])));
    write(Object.fromEntries(Object.keys(fieldDefs).map(k => [k, ''])));
  }, [fieldDefs, textKeys, write]);

  const filterParams = useMemo(() => {
    const out = {};
    for (const key of Object.keys(fieldDefs)) {
      const v = values[key];
      if (Array.isArray(v) ? v.length : v) out[key] = v;
      else if (defaultParams[key] !== undefined) out[key] = defaultParams[key];
    }
    return out;
  }, [values, fieldDefs, defaultParams]);

  const params = useMemo(
    () => (page > 1 ? { ...filterParams, page } : filterParams),
    [filterParams, page]
  );

  const activeCount = Object.keys(fieldDefs)
    .filter(k => (Array.isArray(values[k]) ? values[k].length : values[k])).length;

  return { values, inputs, page, params, filterParams, activeCount, set, toggle, setMany, setPage, clear };
}

/**
 * One piece of page state kept in the URL that is not a filter — the
 * List/Analytics view, the trend grouping. The fallback value is left out of
 * the URL; other params (the filters) are untouched.
 *
 * @returns {[string, (value: string) => void]}
 */
export function useUrlState(key, fallback, { replace = false } = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const value = searchParams.get(key) || fallback;
  const set = useCallback((next) => {
    setSearchParams(prev => {
      const params = new URLSearchParams(prev);
      if (!next || next === fallback) params.delete(key); else params.set(key, next);
      return params;
    }, { replace });
  }, [key, fallback, replace, setSearchParams]);
  return [value, set];
}

export default useFilters;
