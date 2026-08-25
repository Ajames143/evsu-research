const monitoring = require('../repositories/monitoringRepository');
const { parsePagination, buildMeta } = require('../core/pagination');
const { SUBMISSION_TYPES } = require('../constants/workflow');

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

// Stages a submission can be filtered to. 'draft' is included because an
// abandoned draft is itself a monitoring signal.
const STAGES = [
  'draft', 'submitted', 'research_hearing', 'in_house_review',
  'revision', 'approved', 'ongoing', 'completed', 'rejected',
];

// Stages where the submission is waiting on the office: sitting here past
// STALE_DAYS is what the view flags. Terminal and proponent-held stages are
// excluded — a completed record is not "stalled", and a revision belongs to
// the proponent to move, not the office.
const ACTIVE_STAGES = ['submitted', 'research_hearing', 'in_house_review'];
const STALE_DAYS = 30;

/**
 * Builds the shared WHERE clause for both the list and the summary, so a
 * filtered list and its totals can never disagree about what they cover.
 */
function buildFilters(query) {
  const conditions = ['rp.deleted_at IS NULL'];
  const params = [];

  if (SUBMISSION_TYPES.includes(query.type)) {
    conditions.push('rp.submission_type = ?');
    params.push(query.type);
  }
  if (STAGES.includes(query.stage)) {
    conditions.push('rp.stage = ?');
    params.push(query.stage);
  }

  const cycleYear = parseInt(query.cycle_year, 10);
  if (cycleYear) { conditions.push('rp.cycle_year = ?'); params.push(cycleYear); }

  const quarter = parseInt(query.quarter, 10);
  if (quarter >= 1 && quarter <= 4) { conditions.push('rp.quarter = ?'); params.push(quarter); }

  if (query.campus) {
    conditions.push('COALESCE(rp.presenter_campus, f.campus) = ?');
    params.push(query.campus);
  }

  // Searching the reference code is the point of having one — an admin holding
  // a printed packet types the code, not the title.
  if (query.search && query.search.trim()) {
    conditions.push(`(rp.reference_code LIKE ? OR rp.title LIKE ?
                      OR CONCAT(f.first_name, ' ', f.last_name) LIKE ?)`);
    const like = `%${query.search.trim()}%`;
    params.push(like, like, like);
  }

  if (query.stale === 'true') {
    conditions.push(`rp.stage IN (${ACTIVE_STAGES.map(() => '?').join(',')})`);
    params.push(...ACTIVE_STAGES);
    conditions.push('DATEDIFF(NOW(), COALESCE(rp.stage_changed_at, rp.submitted_at, rp.created_at)) > ?');
    params.push(STALE_DAYS);
  }

  return { where: `WHERE ${conditions.join(' AND ')}`, params };
}

// SUM() over zero rows is NULL where COUNT() is 0 — normalise both so the page
// never has to special-case an empty filter result.
const num = (v) => Number(v || 0);

const MonitoringService = {
  /** One row per submission, across both tracks. */
  async list(query) {
    const pagination = parsePagination(query, { defaultPerPage: 25, maxPerPage: 100 });
    const { where, params } = buildFilters(query);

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
  async summary(query) {
    const { where, params } = buildFilters(query);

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

  STAGES,
  ACTIVE_STAGES,
  STALE_DAYS,
};

module.exports = MonitoringService;
