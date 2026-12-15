/**
 * The M&E Officer's evaluation follow-up loop (migration 109).
 *
 * A "Needs follow-up" or "Non-compliant" evaluation opens a follow-up with a
 * due date. The researcher answers it from their research page, and the
 * officer marks it resolved. A project's follow-up state is the state of its
 * latest evaluation: a newer evaluation replaces whatever the older one asked.
 *
 *   open       flagged, no response yet, due date not passed
 *   overdue    flagged, no response yet, due date passed
 *   responded  the researcher answered; waiting for the officer
 *   resolved   the officer closed it
 *   (null)     the latest evaluation is Compliant, or there is none
 */

const RESULTS = ['compliant', 'needs_follow_up', 'non_compliant'];
const FOLLOW_UP_STATES = ['open', 'overdue', 'responded', 'resolved'];
const TEXT_MAX = 2000;

/**
 * How long after saving an evaluation its officer may still correct it. Once
 * the researcher has responded, or the follow-up is resolved, it is fixed:
 * the officer records a new evaluation instead.
 */
const EDIT_WINDOW_HOURS = 24;

function canEditEvaluation(evaluation, user, now = new Date()) {
  if (!evaluation || !user || evaluation.evaluator_id !== user.id) return false;
  if (evaluation.responded_at || evaluation.resolved_at) return false;
  const saved = new Date(evaluation.evaluated_at).getTime();
  return Number.isFinite(saved) && now.getTime() - saved < EDIT_WINDOW_HOURS * 3600 * 1000;
}

/** Results that need the researcher to act. */
function needsFollowUp(result) {
  return result === 'needs_follow_up' || result === 'non_compliant';
}

/** `today` is a YYYY-MM-DD string, so the comparison is a plain string compare. */
function followUpState(evaluation, today) {
  if (!evaluation || !needsFollowUp(evaluation.result)) return null;
  if (evaluation.resolved_at) return 'resolved';
  if (evaluation.responded_at) return 'responded';
  const due = toDateString(evaluation.follow_up_due);
  return due && due < today ? 'overdue' : 'open';
}

function toDateString(value) {
  if (!value) return null;
  if (value instanceof Date) {
    const pad = n => String(n).padStart(2, '0');
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  return String(value).slice(0, 10);
}

/** The latest evaluation of the row aliased `rp`, as a correlated subquery. */
const latest = column => `(SELECT e.${column} FROM research_evaluations e
      WHERE e.proposal_id = rp.id ORDER BY e.id DESC LIMIT 1)`;

/** SQL twin of followUpState() for the row aliased `rp`. */
const FOLLOW_UP_STATE_SQL = `(SELECT CASE
        WHEN e.result = 'compliant' THEN NULL
        WHEN e.resolved_at IS NOT NULL THEN 'resolved'
        WHEN e.responded_at IS NOT NULL THEN 'responded'
        WHEN e.follow_up_due < CURDATE() THEN 'overdue'
        ELSE 'open' END
      FROM research_evaluations e WHERE e.proposal_id = rp.id ORDER BY e.id DESC LIMIT 1)`;

const LATEST_FINDING_SQL = latest('result');

/**
 * List filters. `follow_up=unresolved` is every follow-up still on the
 * officer's plate (open, overdue or responded).
 * @returns {{ condition: string, params: any[] }[]}
 */
function evaluationFilters(query) {
  const filters = [];
  if (RESULTS.includes(query?.finding)) {
    filters.push({ condition: `${LATEST_FINDING_SQL} = ?`, params: [query.finding] });
  }
  if (query?.follow_up === 'unresolved') {
    filters.push({ condition: `${FOLLOW_UP_STATE_SQL} IN ('open', 'overdue', 'responded')`, params: [] });
  } else if (FOLLOW_UP_STATES.includes(query?.follow_up)) {
    filters.push({ condition: `${FOLLOW_UP_STATE_SQL} = ?`, params: [query.follow_up] });
  }
  return filters;
}

module.exports = {
  RESULTS,
  FOLLOW_UP_STATES,
  TEXT_MAX,
  EDIT_WINDOW_HOURS,
  canEditEvaluation,
  needsFollowUp,
  followUpState,
  toDateString,
  FOLLOW_UP_STATE_SQL,
  LATEST_FINDING_SQL,
  evaluationFilters,
};
