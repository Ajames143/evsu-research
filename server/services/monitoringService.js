const monitoring = require('../repositories/monitoringRepository');
const { OPEN_DEADLINE, PENDING_EVALUATION } = monitoring;
const { parsePagination, buildMeta } = require('../core/pagination');
const { buildFilters, toWhere } = require('../core/filters');
const { PROPOSAL_FILTERS, ACTIVE_STAGES, STALE_DAYS, STAGES, DISPLAY_STAGE_EXPR, COUNTED_ONCE } = require('../domain/proposalFilters');

/** Research with at least one publication ORME has verified. */
const VERIFIED_PUBLICATION = `EXISTS (SELECT 1 FROM publications pub
  WHERE pub.proposal_id = rp.id AND pub.deleted_at IS NULL AND pub.verification_status = 'verified')`;

/** The officer's Stage filter matches the stage shown, so Presented/Published work too. */
const DISPLAY_STAGES = [...STAGES, 'presented', 'published'];
const { evaluationFilters, toDateString } = require('../domain/evaluationFollowUp');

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
function buildMonitoringFilters(query) {
  const { stage, ...rest } = query || {};
  // Monitoring counts only publications ORME has verified, so here the
  // Publication output means a verified one. The shared track filter (Research
  // list, Reports) still counts any linked publication.
  const verifiedPublications = String(rest.track ?? '').trim() === 'publication';
  const { conditions, params } = buildFilters(PROPOSAL_FILTERS, rest, { omit: verifiedPublications ? ['track'] : [] });
  if (verifiedPublications) conditions.push(VERIFIED_PUBLICATION);
  if (DISPLAY_STAGES.includes(stage)) {
    conditions.push(`(${DISPLAY_STAGE_EXPR}) = ?`);
    params.push(stage);
  }
  conditions.unshift('rp.deleted_at IS NULL', COUNTED_ONCE);
  if (query?.deadline === 'overdue') conditions.push(`${OPEN_DEADLINE} AND rp.end_date < CURDATE()`);
  if (query?.evaluation === 'pending') conditions.push(PENDING_EVALUATION);
  for (const filter of evaluationFilters(query)) {
    conditions.push(filter.condition);
    params.push(...filter.params);
  }
  const pathway = query?.planned_pathway;
  if (typeof pathway === 'string' && pathway.trim()) {
    conditions.push(`JSON_CONTAINS(
      CASE WHEN JSON_VALID(rp.future_plan_pathways) THEN rp.future_plan_pathways ELSE '[]' END,
      ?, '$'
    ) = 1`);
    params.push(JSON.stringify(pathway.trim()));
  }
  return { where: toWhere(conditions), params };
}

// SUM() over zero rows is NULL where COUNT() is 0 — normalise both so the page
// never has to special-case an empty filter result.
const num = (v) => Number(v || 0);

const MonitoringService = {
  reportRows(query) {
    const { where, params } = buildMonitoringFilters(query);
    return monitoring.findPage(where, params, {});
  },
  /** One row per submission, across both tracks. */
  async list(query) {
    const pagination = parsePagination(query, { defaultPerPage: 25, maxPerPage: 100 });
    const { where, params } = buildMonitoringFilters(query);
    const search = Array.isArray(query?.search) ? query.search[0] : query?.search;
    const presentationSearch = String(query?.track).trim() === 'presentation'
      ? String(search ?? '').trim()
      : undefined;

    const total = await monitoring.count(where, params);
    const rows  = await monitoring.findPage(where, params, { ...pagination, orderById: true, presentationSearch });

    return {
      // Derived here rather than in the page, so the "needs attention" rule has
      // one definition shared by the rows, the summary tile and the stale filter.
      data: rows.map(r => ({
        ...r,
        is_stale: ACTIVE_STAGES.includes(r.stage) && r.days_in_stage > STALE_DAYS,
        follow_up_due: toDateString(r.follow_up_due),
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
    const { where, params } = buildMonitoringFilters(query);

    const totals  = await monitoring.totals(where, params, STALE_DAYS);
    const byStage = await monitoring.countsByStage(where, params);
    const cycles  = await monitoring.distinctCycleYears();
    const locations = await monitoring.distinctLocations();

    return {
      totals: {
        total:           num(totals.total),
        proposals:       num(totals.proposals),
        complete_papers: num(totals.complete_papers),
        in_review:       num(totals.in_review),
        ongoing:         num(totals.ongoing),
        completed:       num(totals.completed),
        overdue:         num(totals.overdue),
        pending_evaluation: num(totals.pending_evaluation),
        stale:           num(totals.stale),
        avg_progress:    totals.avg_progress == null ? null : Number(totals.avg_progress),
      },
      by_stage:    byStage.map(r => ({ ...r, count: num(r.count) })),
      cycle_years: cycles.map(c => c.cycle_year),
      campuses: [...new Set(locations.map(row => row.campus).filter(Boolean))].sort(),
      departments: [...new Set(locations.map(row => row.department).filter(Boolean))].sort(),
      stale_days:  STALE_DAYS,
    };
  },
};

module.exports = MonitoringService;
