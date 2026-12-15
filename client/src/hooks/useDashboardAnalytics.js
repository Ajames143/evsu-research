import { useMemo } from 'react';
import { useFetch } from './useFetch.js';
import { useLiveRefresh } from './useLiveRefresh.js';
import { DASHBOARD_ENTITIES } from './useDashboardStats.js';
import { OVERSIGHT_ROLES } from '../utils/constants.js';

/**
 * useDashboardAnalytics
 *
 * Institution-wide operational analytics for the dashboard's admin section.
 * Faculty never see these figures, so the request is skipped entirely for
 * them — useFetch treats a falsy url as "don't fetch".
 */
export function useDashboardAnalytics(user, year) {
  const allowed = OVERSIGHT_ROLES.includes(user?.role);
  const { data, loading, error, refresh } = useFetch(
    allowed ? `/dashboard/analytics?year=${year}` : ''
  );
  // Follow other accounts' changes quietly, like the tiles above it.
  useLiveRefresh(allowed ? DASHBOARD_ENTITIES : [], refresh);

  const derived = useMemo(() => {
    const {
      kpis = {},
      funnel = [],
      departments = [],
      budget_by_category = [],
      publications_by_index = [],
      top_researchers = [],
      reviewer_activity = [],
      attention = {},
      midyear_faculty_publications = {
        total_publications: 0,
        total_faculty: 0,
        verified_count: 0,
        pending_count: 0,
        faculty: [],
      },
    } = data || {};

    // Funnel bars are drawn relative to the widest stage, and each stage also
    // reports what share of the previous stage survived it.
    const funnelMax = Math.max(1, ...funnel.map(f => f.count));
    const funnelSteps = funnel.map((step, i) => ({
      ...step,
      width: (step.count / funnelMax) * 100,
      dropoff: i === 0 || !funnel[i - 1].count
        ? null
        : Math.round((step.count / funnel[i - 1].count) * 100),
    }));

    // Department bars share one scale so the columns stay comparable.
    const deptMax = Math.max(1, ...departments.map(d => d.proposals));
    const deptBars = departments.map(d => ({
      ...d,
      proposalWidth: (d.proposals / deptMax) * 100,
      completedWidth: (d.completed / deptMax) * 100,
    }));

    const budgetBars = budget_by_category.map(c => ({
      ...c,
      spentWidth: c.allocated > 0 ? Math.min(100, (c.spent / c.allocated) * 100) : 0,
    }));

    const attentionCount =
      (attention.stalled?.length || 0) +
      (attention.overdue_milestones?.length || 0) +
      (attention.ethics_pending?.length || 0);

    return {
      kpis,
      funnelSteps,
      deptBars,
      budgetBars,
      publications_by_index,
      top_researchers,
      reviewer_activity,
      attention: {
        stalled: attention.stalled || [],
        overdue_milestones: attention.overdue_milestones || [],
        ethics_pending: attention.ethics_pending || [],
      },
      attentionCount,
      midyear_faculty_publications,
    };
  }, [data]);

  return { allowed, loading, error, ...derived };
}
