/**
 * Monitoring & Evaluation — the admin's single view over both submission
 * tracks (Proposals and Complete Papers).
 *
 * Everything here already existed, scattered: the stage lives on the proposal,
 * the score lives in `reviews`, the milestones live in `progress_updates`, and
 * each was readable only from its own page, one submission at a time. This
 * route joins them so an admin can answer "where is everything, and what is
 * stalled?" in one request, keyed by the reference code from
 * migrations/050_submission_reference_code.sql.
 *
 * Read-only by design. Every action an admin might take from here — seating a
 * panel, recording a decision, advancing a stage — already has an endpoint that
 * enforces its own rules, and duplicating those here would mean two places to
 * keep the workflow honest.
 */
const router = require('express').Router();
const db     = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { SUBMISSION_TYPES } = require('../constants/workflow');

router.use(verifyToken);
// Admin-only: this is the oversight view of every researcher's work, including
// the score spread and how long each submission has sat in its current stage.
router.use(requireRole('admin'));

// Stages a submission can be filtered to. 'draft' is included because an
// abandoned draft is itself a monitoring signal.
const STAGES = [
  'draft', 'submitted', 'research_hearing', 'in_house_review',
  'revision', 'approved', 'ongoing', 'completed', 'rejected',
];

// Stages where the submission is waiting on the office: sitting here past
// STALE_DAYS is what the view flags. Terminal and proponent-held stages are
// excluded — a completed record is not "stalled", and a revision is the
// proponent's to move, not the office's.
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

// The evaluation half of a row. Kept as correlated subqueries rather than a
// GROUP BY join: a submission can carry several rounds of scored reviews plus
// the chair's unscored decisions, and folding those into the main query's
// grouping would multiply the progress counts against them.
//
// `is_panel_decision = 0` isolates the individual scored reviews from
// migration 042 — the chair's decision row carries no score of its own.
const SCORE_SELECT = `
      (SELECT ROUND(AVG(r.total_score), 1) FROM reviews r
        WHERE r.proposal_id = rp.id AND r.is_panel_decision = 0 AND r.total_score IS NOT NULL) AS avg_score,
      (SELECT COUNT(*) FROM reviews r
        WHERE r.proposal_id = rp.id AND r.is_panel_decision = 0 AND r.total_score IS NOT NULL) AS scored_reviews,
      (SELECT COUNT(*) FROM review_assignments ra
        WHERE ra.proposal_id = rp.id AND ra.status = 'pending') AS pending_reviews,
      (SELECT COUNT(*) FROM review_assignments ra WHERE ra.proposal_id = rp.id) AS panel_size`;

// GET /api/monitoring — one row per submission, across both tracks.
router.get('/', async (req, res, next) => {
  try {
    const page    = Math.max(1, parseInt(req.query.page, 10) || 1);
    const perPage = Math.min(parseInt(req.query.per_page, 10) || 25, 100);
    const offset  = (page - 1) * perPage;

    const { where, params } = buildFilters(req.query);

    const [[{ total }]] = await db.query(
      `SELECT COUNT(*) AS total
         FROM research_proposals rp
         JOIN faculty f ON f.id = rp.instructor_id
        ${where}`,
      params
    );

    const [rows] = await db.query(
      `SELECT rp.id, rp.reference_code, rp.title, rp.submission_type, rp.stage, rp.status,
              rp.cycle_year, rp.quarter, rp.progress_percent, rp.budget,
              rp.submitted_at, rp.stage_changed_at, rp.approved_at, rp.completed_at,
              COALESCE(rp.presenter_campus, f.campus) AS campus,
              f.id AS faculty_id, f.first_name, f.last_name, f.photo,
              d.name AS department,
              DATEDIFF(NOW(), COALESCE(rp.stage_changed_at, rp.submitted_at, rp.created_at)) AS days_in_stage,
              (SELECT MAX(pu.created_at) FROM progress_updates pu WHERE pu.proposal_id = rp.id) AS last_progress_at,
              (SELECT COUNT(*)           FROM progress_updates pu WHERE pu.proposal_id = rp.id) AS progress_updates,
              ${SCORE_SELECT}
         FROM research_proposals rp
         JOIN faculty f ON f.id = rp.instructor_id
         LEFT JOIN departments d ON d.id = f.department_id
        ${where}
        ORDER BY rp.stage_changed_at IS NULL, rp.stage_changed_at DESC, rp.id DESC
        LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );

    // Derived here rather than in the page, so the "needs attention" rule has
    // one definition shared by the rows, the summary tile and the stale filter.
    const data = rows.map(r => ({
      ...r,
      is_stale: ACTIVE_STAGES.includes(r.stage) && r.days_in_stage > STALE_DAYS,
    }));

    res.json({
      data,
      meta: {
        total, page, per_page: perPage,
        last_page: Math.ceil(total / perPage) || 1,
        stale_days: STALE_DAYS,
      },
    });
  } catch (err) { next(err); }
});

// GET /api/monitoring/summary — the headline counts above the table. Honours
// the same filters as the list, so the tiles describe what the admin is
// actually looking at rather than the system as a whole.
router.get('/summary', async (req, res, next) => {
  try {
    const { where, params } = buildFilters(req.query);

    const [[totals]] = await db.query(
      `SELECT COUNT(*) AS total,
              SUM(rp.submission_type = 'proposal')       AS proposals,
              SUM(rp.submission_type = 'complete_paper') AS complete_papers,
              SUM(rp.stage IN ('submitted','research_hearing','in_house_review')) AS in_review,
              SUM(rp.stage = 'ongoing')   AS ongoing,
              SUM(rp.stage = 'completed') AS completed,
              SUM(rp.stage IN ('submitted','research_hearing','in_house_review')
                  AND DATEDIFF(NOW(), COALESCE(rp.stage_changed_at, rp.submitted_at, rp.created_at)) > ?) AS stale,
              ROUND(AVG(NULLIF(rp.progress_percent, 0)), 0) AS avg_progress
         FROM research_proposals rp
         JOIN faculty f ON f.id = rp.instructor_id
        ${where}`,
      [STALE_DAYS, ...params]
    );

    const [byStage] = await db.query(
      `SELECT rp.stage, rp.submission_type, COUNT(*) AS count
         FROM research_proposals rp
         JOIN faculty f ON f.id = rp.instructor_id
        ${where}
        GROUP BY rp.stage, rp.submission_type`,
      params
    );

    // Deliberately unfiltered: the cycle dropdown has to keep offering every
    // cycle, including the ones the current filter excludes.
    const [cycles] = await db.query(
      `SELECT DISTINCT cycle_year FROM research_proposals
        WHERE cycle_year IS NOT NULL AND deleted_at IS NULL
        ORDER BY cycle_year DESC`
    );

    // SUM() over zero rows is NULL where COUNT() is 0 — normalise both so the
    // page never has to special-case an empty filter result.
    const num = (v) => Number(v || 0);

    res.json({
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
    });
  } catch (err) { next(err); }
});

module.exports = router;
