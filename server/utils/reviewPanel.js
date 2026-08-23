const db = require('../config/db');

/**
 * Shared logic for the scored evaluation instrument (docs/review-rubric-spec.md).
 *
 * The rule this file exists to keep in one place: a *scored review* is one
 * assigned reviewer's score sheet and moves nothing, while a *panel decision*
 * is the chair's and is the only thing that changes a proposal's stage. Scores
 * feed the decision; they never make it.
 */

const DEFAULT_SETTINGS = {
  review_min_reviewers: 2,
  review_blind:         false,
  review_band_approve:  80,
  review_band_revise:   60,
};

/** The review settings, falling back to the documented defaults when unset. */
async function reviewSettings(conn = db) {
  const [rows] = await conn.query(
    "SELECT setting_key, setting_value FROM system_settings WHERE setting_key LIKE 'review\\_%'"
  );
  const raw = Object.fromEntries(rows.map(r => [r.setting_key, r.setting_value]));
  const num = (k) => {
    const v = Number(raw[k]);
    return Number.isFinite(v) ? v : DEFAULT_SETTINGS[k];
  };
  return {
    minReviewers: Math.max(0, num('review_min_reviewers')),
    blind:        raw.review_blind === 'true' || raw.review_blind === '1',
    bandApprove:  num('review_band_approve'),
    bandRevise:   num('review_band_revise'),
  };
}

/**
 * The active rubric for a submission type, with its criteria, or null.
 *
 * A type with no active rubric is a supported state, not an error: the seeded
 * instruments ship as drafts until the RMEO confirms the criteria, and until
 * then the chair simply decides without a score sheet, exactly as before.
 */
async function activeRubric(submissionType, conn = db) {
  const [[rubric]] = await conn.query(
    `SELECT id, name, submission_type, version
       FROM review_rubrics
      WHERE submission_type = ? AND is_active = 1
      ORDER BY version DESC LIMIT 1`,
    [submissionType]
  );
  if (!rubric) return null;

  const [criteria] = await conn.query(
    `SELECT id, sort_order, label, description, weight, max_score
       FROM review_criteria WHERE rubric_id = ? ORDER BY sort_order, id`,
    [rubric.id]
  );
  return { ...rubric, criteria };
}

/**
 * Weighted percentage for one score sheet, 0..100.
 *
 * Dividing by max_score before applying the weight is what keeps rubrics with
 * different score ranges comparable — a 4/5 and an 8/10 both contribute 80% of
 * their criterion's weight.
 *
 * @param {Array<{id:number, weight:number, max_score:number}>} criteria
 * @param {Map<number, number>} scoreByCriterion
 */
function weightedTotal(criteria, scoreByCriterion) {
  const total = criteria.reduce((sum, c) => {
    const score = scoreByCriterion.get(c.id);
    if (score === undefined) return sum;
    return sum + (score / Number(c.max_score)) * Number(c.weight);
  }, 0);
  return Math.round(total * 100) / 100;
}

/** The recommendation the score bands suggest. Advisory — the chair is free. */
function bandedRecommendation(totalScore, settings) {
  if (totalScore >= settings.bandApprove) return 'approve';
  if (totalScore >= settings.bandRevise)  return 'revise';
  return 'reject';
}

/**
 * The round a proposal is currently on for a stage.
 *
 * The revision loop returns a proposal to the *same* review stage, so a
 * second pass needs its own assignment rows. The round is one past the
 * highest already recorded for that stage.
 */
async function currentRound(proposalId, stage, conn = db) {
  const [[row]] = await conn.query(
    'SELECT MAX(round) AS r FROM review_assignments WHERE proposal_id = ? AND stage = ?',
    [proposalId, stage]
  );
  return Number(row?.r) || 1;
}

/**
 * The panel as it stands for one proposal/stage/round: the roster, each
 * reviewer's state, and the aggregate.
 *
 * `includeIdentities` is false for anyone who is not admin or coordinator —
 * a proponent may see that their work was reviewed and, once decided, what it
 * scored, but never by whom.
 */
async function panelSummary(proposalId, stage, round, { includeIdentities = false } = {}, conn = db) {
  const [members] = await conn.query(
    `SELECT a.id, a.reviewer_id, a.status, a.due_date, a.coi_declared, a.submitted_at,
            COALESCE(NULLIF(TRIM(CONCAT(COALESCE(f.first_name,''),' ',COALESCE(f.last_name,''))),''), u.email) AS reviewer_name,
            u.email AS reviewer_email,
            r.id AS review_id, r.total_score, r.recommendation
       FROM review_assignments a
       JOIN users u ON u.id = a.reviewer_id
       LEFT JOIN faculty f ON f.user_id = u.id
       LEFT JOIN reviews r ON r.assignment_id = a.id
      WHERE a.proposal_id = ? AND a.stage = ? AND a.round = ?
      ORDER BY reviewer_name`,
    [proposalId, stage, round]
  );

  const submitted = members.filter(m => m.status === 'submitted' && m.total_score !== null);
  const panelScore = submitted.length
    ? Math.round((submitted.reduce((s, m) => s + Number(m.total_score), 0) / submitted.length) * 100) / 100
    : null;

  return {
    stage,
    round,
    panel_score: panelScore,
    submitted_count: submitted.length,
    assigned_count: members.filter(m => m.status !== 'declined').length,
    reviewers: members.map(m => ({
      assignment_id: m.id,
      status: m.status,
      due_date: m.due_date,
      coi_declared: !!m.coi_declared,
      submitted_at: m.submitted_at,
      total_score: m.total_score === null ? null : Number(m.total_score),
      recommendation: m.recommendation,
      ...(includeIdentities
        ? { reviewer_id: m.reviewer_id, reviewer_name: m.reviewer_name, reviewer_email: m.reviewer_email }
        : {}),
    })),
  };
}

/**
 * Users who may be assigned to review, with the conflicts the system can
 * actually prove flagged.
 *
 * A hard conflict — the proponent, or a listed author — is refused at
 * assignment time. A soft one (same department) is only surfaced, because
 * a small campus cannot always staff a panel from outside the department and
 * that judgement belongs to the chair.
 */
async function eligibleReviewers(proposalId, conn = db) {
  const [[proposal]] = await conn.query(
    `SELECT rp.instructor_id, f.user_id AS owner_user_id, f.department_id
       FROM research_proposals rp
       JOIN faculty f ON f.id = rp.instructor_id
      WHERE rp.id = ? AND rp.deleted_at IS NULL`,
    [proposalId]
  );
  if (!proposal) return null;

  const [rows] = await conn.query(
    `SELECT u.id, u.email, u.role,
            COALESCE(NULLIF(TRIM(CONCAT(COALESCE(f.first_name,''),' ',COALESCE(f.last_name,''))),''), u.email) AS name,
            f.id AS faculty_id, f.is_mentor, f.department_id,
            d.name AS department
       FROM users u
       LEFT JOIN faculty f ON f.user_id = u.id
       LEFT JOIN departments d ON d.id = f.department_id
      WHERE u.is_active = 1 AND u.deleted_at IS NULL
        AND (u.role IN ('admin', 'coordinator', 'director') OR f.is_mentor = 1)
      ORDER BY name`
  );

  const [authors] = await conn.query(
    `SELECT f.user_id
       FROM submission_authors sa
       JOIN faculty f ON f.id = sa.instructor_id
      WHERE sa.proposal_id = ? AND f.user_id IS NOT NULL`,
    [proposalId]
  );
  const authorUserIds = new Set(authors.map(a => a.user_id));

  return rows.map(u => {
    const isOwner  = u.id === proposal.owner_user_id;
    const isAuthor = authorUserIds.has(u.id);
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      department: u.department,
      is_mentor: !!u.is_mentor,
      // Hard: provable conflict, refused at assignment time.
      conflict: isOwner || isAuthor,
      conflict_reason: isOwner ? 'Proponent of this submission'
        : isAuthor ? 'Listed as an author'
        : null,
      // Soft: surfaced for the chair to weigh, not enforced.
      same_department: !isOwner && !isAuthor && u.department_id != null &&
        u.department_id === proposal.department_id,
    };
  });
}

module.exports = {
  reviewSettings,
  activeRubric,
  weightedTotal,
  bandedRecommendation,
  currentRound,
  panelSummary,
  eligibleReviewers,
};
