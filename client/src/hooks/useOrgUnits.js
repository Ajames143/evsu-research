import { useState, useEffect, useCallback } from 'react';
import { campusesApi, schoolsApi } from '../api/orgUnitsApi';
import { CAMPUS_OPTIONS, SCHOOL_OPTIONS } from '../utils/constants.js';

/**
 * The campus and school option lists, read from the admin-managed tables
 * (migration 069) instead of the constants they replaced.
 *
 * Every picker in the app calls this, so the results are cached at module
 * level and concurrent callers share one in-flight request — otherwise
 * opening a form with a campus *and* a school select would fire a request per
 * select, per mount.
 *
 * If the request fails the seeded constants are served as a fallback. A
 * submission form that cannot reach the list is far worse than one showing
 * the six campuses the install started with, and the server validates the
 * submitted value against the table regardless.
 */
const FALLBACK = { campus: CAMPUS_OPTIONS, school: SCHOOL_OPTIONS };

const cache = { campus: null, school: null };
const inFlight = { campus: null, school: null };
const subscribers = new Set();

const API = { campus: campusesApi, school: schoolsApi };

function load(kind) {
  if (cache[kind]) return Promise.resolve(cache[kind]);
  if (inFlight[kind]) return inFlight[kind];

  inFlight[kind] = API[kind].list()
    .then(res => {
      cache[kind] = res.data.data?.units || [];
      return cache[kind];
    })
    .catch(() => {
      // Not cached: a later mount retries rather than pinning the fallback.
      return FALLBACK[kind].map((name, i) => ({ id: -(i + 1), name, is_active: 1 }));
    })
    .finally(() => { inFlight[kind] = null; });

  return inFlight[kind];
}

/**
 * Drop the cache so the next read re-fetches. System Configuration calls this
 * after an edit, so a campus added there shows up in the pickers without a
 * page reload.
 */
export function invalidateOrgUnits() {
  cache.campus = null;
  cache.school = null;
  subscribers.forEach(fn => fn());
}

/** @returns {{campuses: object[], schools: object[], campusNames: string[], schoolNames: string[], loading: boolean}} */
export function useOrgUnits() {
  const [units, setUnits] = useState(() => ({ campus: cache.campus, school: cache.school }));
  const [loading, setLoading] = useState(!cache.campus || !cache.school);

  const refresh = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([load('campus'), load('school')]).then(([campus, school]) => {
      if (cancelled) return;
      setUnits({ campus, school });
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => refresh(), [refresh]);

  // Re-read after an admin edit anywhere in the app.
  useEffect(() => {
    subscribers.add(refresh);
    return () => subscribers.delete(refresh);
  }, [refresh]);

  const campuses = units.campus || [];
  const schools  = units.school || [];

  return {
    campuses,
    schools,
    campusNames: campuses.length ? campuses.map(u => u.name) : CAMPUS_OPTIONS,
    schoolNames: schools.length ? schools.map(u => u.name) : SCHOOL_OPTIONS,
    loading,
    refresh,
  };
}

export default useOrgUnits;
