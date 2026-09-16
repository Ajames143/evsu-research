const monitoring = require('../repositories/monitoringRepository');
const { parsePagination, buildMeta } = require('../core/pagination');
const { toWhere } = require('../core/filters');
const { proposalConditions, ACTIVE_STAGES, STALE_DAYS } = require('../domain/proposalFilters');

/**
 * Monitoring & Evaluation — the admin's single view over both submission
 * tracks (Proposals and Complete Papers).
 *
 * Everything here already existed, scattered: the stage lives on the proposal,
 * the score lives in `reviews`, the milestones live in `progress_updates`, and
 * each was readable only from its own page, one submission at a time. This
 * service joins them so an admin can answer "where is everything, and what is
 * stalled?" in one request.
 *
 * Read-only by design. Every action an admin might take from here — seating a
 * panel, recording a decision, advancing a stage — already has an endpoint that
 * enforces its own rules, and duplicating those here would mean two places to
 * keep the workflow honest.
 */

/**
 * Filters come from domain/proposalFilters — the same spec as the Research list
 * and Reports — so the list and its summary tiles can never disagree about what
 * they cover, and neither can disagree with the other pages. That spec also
 * owns the "stale" rule (ACTIVE_STAGES past STALE_DAYS) shared with the rows.
 */
function buildFilters(user, query) {
  const { conditions, params } = proposalConditions(user, query);
  return { where: toWhere(conditions), params };
}

// SUM() over zero rows is NULL where COUNT() is 0 — normalise both so the page
// never has to special-case an empty filter result.
const num = (v) => Number(v || 0);

const MonitoringService = {
  /** One row per submission, across both tracks. */
  async list(user, query) {
    const pagination = parsePagination(query, { defaultPerPage: 25, maxPerPage: 100 });
    const { where, params } = buildFilters(user, query);

    const total = await monitoring.count(where, params);
    const rows  = await monitoring.findPage(where, params, pagination);

    return {
      // Derived here rather than in the page, so the "needs attention" rule has
      // one definition shared by the rows, the summary tile and the stale filter.
      data: rows.map(r => ({
        ...r,
        is_stale: ACTIVE_STAGES.includes(r.stage) && r.days_in_stage > STALE_DAYS,
      })),
      meta: {
        ...buildMeta(total, pagination),
        last_page: Math.ceil(total / pagination.perPage) || 1,
        stale_days: STALE_DAYS,
      },
    };
  },

  /**
   * The headline counts above the table. Honours the same filters as the list,
   * so the tiles describe what the admin is actually looking at rather than the
   * system as a whole.
   */
  async summary(user, query) {
    const { where, params } = buildFilters(user, query);

    const totals  = await monitoring.totals(where, params, STALE_DAYS);
    const byStage = await monitoring.countsByStage(where, params);
    const cycles  = await monitoring.distinctCycleYears();

    return {
      totals: {
        total:           num(totals.total),
        proposals:       num(totals.proposals),
        complete_papers: num(totals.complete_papers),
        in_review:       num(totals.in_review),
        ongoing:         num(totals.ongoing),
        completed:       num(totals.completed),
        stale:           num(totals.stale),
        avg_progress:    num(totals.avg_progress),
      },
      by_stage:    byStage.map(r => ({ ...r, count: num(r.count) })),
      cycle_years: cycles.map(c => c.cycle_year),
      stale_days:  STALE_DAYS,
    };
  },
};

module.exports = MonitoringService;
