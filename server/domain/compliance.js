/**
 * Research compliance: required output vs. verified accomplishment.
 *
 * Each requirement a rank sets (min > 0) reads as
 *   exceeded             actual above the target
 *   compliant            actual equal to the target
 *   at_risk              short, and the period is still open — time to intervene
 *   partially_compliant  short when the period closed, but some output was made
 *   non_compliant        nothing when the period closed
 *
 * and a faculty member's overall result is
 *   exempt               an authorized exemption covers the period
 *   no_requirement       their rank (or exemption) sets no target
 *   exceeded / compliant every target met, exceeded if any was beaten
 *   at_risk              a target is short and the period is still open
 *   partially_compliant  period closed with at least one target met or started
 *   non_compliant        period closed with no output toward any target
 */
const REQUIREMENTS = [
  { key: 'proposals',        min: 'min_proposals',        actual: 'actual_proposals' },
  { key: 'publications',     min: 'min_publications',     actual: 'actual_publications' },
  { key: 'completed_papers', min: 'min_completed_papers', actual: 'actual_completed' },
];

const STATUSES = ['exceeded', 'compliant', 'partially_compliant', 'at_risk', 'non_compliant', 'exempt', 'no_requirement'];

const today = () => new Date().toISOString().slice(0, 10);

/**
 * The measured period as an inclusive date window, and whether it is still
 * running. A cycle year runs Jan 1 – Dec 31. All-time has no end, so it is
 * always open and has no window (exemptions do not apply to it).
 */
function periodWindow(period, now = today()) {
  if (period.from || period.to) {
    return { starts_on: period.from || null, ends_on: period.to || null, open: !period.to || period.to >= now };
  }
  if (!period.year) return { starts_on: null, ends_on: null, open: true };
  return {
    starts_on: `${period.year}-01-01`,
    ends_on: `${period.year}-12-31`,
    open: `${period.year}-12-31` >= now,
  };
}

function requirementStatus(min, actual, open) {
  if (actual > min) return 'exceeded';
  if (actual === min) return 'compliant';
  if (open) return 'at_risk';
  return actual > 0 ? 'partially_compliant' : 'non_compliant';
}

/**
 * The thresholds that apply to one faculty member: the rank's, replaced by an
 * exemption's where it sets them.
 */
function applyExemption(rankMins, exemption) {
  if (!exemption) return { mins: rankMins, exempt: false };
  const overrides = REQUIREMENTS.map(r => exemption[r.min]);
  if (overrides.every(v => v === null || v === undefined)) return { mins: rankMins, exempt: true };
  const mins = { ...rankMins };
  for (const r of REQUIREMENTS) {
    if (exemption[r.min] !== null && exemption[r.min] !== undefined) mins[r.min] = Number(exemption[r.min]);
  }
  return { mins, exempt: false };
}

/**
 * One faculty member's compliance. `row` carries the rank's min_* and the
 * actual_* counts; `exemption` is the one covering the period, if any.
 */
function evaluate(row, { open, exemption = null }) {
  const rankMins = Object.fromEntries(REQUIREMENTS.map(r => [r.min, Number(row[r.min]) || 0]));
  const { mins, exempt } = applyExemption(rankMins, exemption);

  const requirements = REQUIREMENTS
    .map(r => ({ key: r.key, target: mins[r.min], actual: Number(row[r.actual]) || 0 }))
    .filter(r => r.target > 0)
    .map(r => ({ ...r, status: requirementStatus(r.target, r.actual, open) }));

  const percent = requirements.length
    ? Math.round(requirements.reduce((t, r) => t + Math.min(r.actual / r.target, 1), 0) / requirements.length * 100)
    : null;

  let status;
  if (exempt) status = 'exempt';
  else if (!requirements.length) status = 'no_requirement';
  else if (requirements.every(r => r.actual >= r.target)) {
    status = requirements.some(r => r.actual > r.target) ? 'exceeded' : 'compliant';
  } else if (open) status = 'at_risk';
  else status = requirements.some(r => r.actual > 0) ? 'partially_compliant' : 'non_compliant';

  return {
    ...mins,
    status,
    compliance_percent: exempt ? null : percent,
    requirements: exempt ? [] : requirements,
    exemption: exemption
      ? { id: exemption.id, kind: exempt ? 'exempt' : 'adjusted', reason: exemption.reason,
          starts_on: exemption.starts_on, ends_on: exemption.ends_on }
      : null,
  };
}

module.exports = { REQUIREMENTS, STATUSES, periodWindow, requirementStatus, applyExemption, evaluate };
