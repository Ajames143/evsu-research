import { useState, useEffect, useCallback, useMemo } from 'react';
import { formOptionsApi } from '../api/formOptionsApi';
import {
  SDG_LIST, CLUSTER_OPTIONS, PRIORITY_AGENDA_OPTIONS, SOCIOECONOMIC_OBJECTIVE_OPTIONS,
} from '../utils/constants.js';

/**
 * The submission form's four classification lists — SDG (Goal -> Target ->
 * Indicator), Cluster, Priority Agenda and Socioeconomic Objective — as
 * served by /api/form-options, where an admin can add to and edit them
 * (see server/migrations/044_form_options.js).
 *
 * These used to be the hard-coded arrays in utils/constants.js. Those arrays
 * are still there and are used here as the offline fallback: if the request
 * fails, the form renders the seeded catalogue rather than four empty
 * sections that would look like a broken page. Options added through the
 * admin screen naturally only appear when the request succeeds.
 *
 * @param {object}  [opts]
 * @param {'proposal'|'complete_paper'} [opts.formType] which submission
 *   form's catalogue to load — the two are edited independently since
 *   migration 054.
 * @param {boolean} [opts.includeInactive] admin screen only — also return
 *   deactivated options, which the submission form must never offer.
 */
export function useFormOptions({ formType = 'proposal', includeInactive = false } = {}) {
  const [lists,   setLists]   = useState(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState('');

  const fetchOptions = useCallback(() => {
    setLoading(true);
    formOptionsApi.list(formType, includeInactive)
      .then(res => { setLists(res.data.data?.lists || null); setError(''); })
      .catch(err => setError(err.response?.data?.error || 'Failed to load form options.'))
      .finally(() => setLoading(false));
  }, [formType, includeInactive]);

  useEffect(() => { fetchOptions(); }, [fetchOptions]);

  // Shaped exactly like a server response so consumers never branch on
  // whether the fallback is in play.
  const fallback = useMemo(() => buildFallbackLists(formType), [formType]);

  return {
    lists: lists || fallback,
    isFallback: !lists,
    loading,
    error,
    refetch: fetchOptions,
  };
}

// The In-House Review form's own "Type of Research" question — DOST Survey,
// not asked on the Proposal track, so it has no home in constants.js.
const TYPE_OF_RESEARCH_OPTIONS = ['Basic Research', 'Applied Research', 'Experimental Development'];

// Negative ids keep the fallback rows distinguishable from real ones: they
// can be rendered and ticked, but the server drops them on submit (they
// match no form_options row), so a selection made while the API was down is
// never silently mis-recorded against some other option's id.
function buildFallbackLists(formType) {
  let nextId = 0;
  const id = () => --nextId;

  const flat = (listKey, labels) => labels.map((label, i) => ({
    id: id(), list_key: listKey, code: null, label, parent_id: null, sort_order: i + 1, is_active: 1,
  }));

  // The In-House Review form only ever reads the three flat lists below —
  // it has no SDG drill-down or Priority Agenda section of its own.
  if (formType === 'complete_paper') {
    return {
      cluster: flat('cluster', CLUSTER_OPTIONS),
      socioeconomic_objective: flat('socioeconomic_objective', SOCIOECONOMIC_OBJECTIVE_OPTIONS),
      type_of_research: flat('type_of_research', TYPE_OF_RESEARCH_OPTIONS),
    };
  }

  const sdgGoals = [], sdgTargets = [], sdgIndicators = [];
  for (const goal of SDG_LIST) {
    const goalId = id();
    sdgGoals.push({ id: goalId, list_key: 'sdg_goal', code: String(goal.number), label: goal.label, parent_id: null, sort_order: goal.number, is_active: 1 });
    goal.targets.forEach((target, ti) => {
      const targetId = id();
      sdgTargets.push({ id: targetId, list_key: 'sdg_target', code: target.code, label: target.text, parent_id: goalId, sort_order: ti + 1, is_active: 1 });
      target.indicators.forEach((indicator, ii) => {
        sdgIndicators.push({ id: id(), list_key: 'sdg_indicator', code: indicator.code, label: indicator.text, parent_id: targetId, sort_order: ii + 1, is_active: 1 });
      });
    });
  }

  return {
    sdg_goal: sdgGoals,
    sdg_target: sdgTargets,
    sdg_indicator: sdgIndicators,
    cluster: flat('cluster', CLUSTER_OPTIONS),
    priority_agenda: flat('priority_agenda', PRIORITY_AGENDA_OPTIONS),
    socioeconomic_objective: flat('socioeconomic_objective', SOCIOECONOMIC_OBJECTIVE_OPTIONS),
  };
}

/** Toggles one id in a selection array — the checkbox handler every section uses. */
export function toggleSelection(ids, id) {
  return ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id];
}
