/**
 * Scoring-instrument rules. Pure — no database, no request.
 */

/** The whole instrument adds up to this. */
const TOTAL_WEIGHT = 100;

const MIN_MAX_SCORE = 1;
const MAX_MAX_SCORE = 100;

/**
 * Weights are percentages of the whole instrument, so they have to sum to 100
 * before it can be used. Enforced here rather than in the schema because a
 * half-built draft must be allowed to exist.
 */
function weightSum(criteria) {
  return Math.round(criteria.reduce((sum, c) => sum + Number(c.weight || 0), 0) * 100) / 100;
}

/** Returns an error string describing the first problem, or null when valid. */
function validateCriteria(criteria) {
  if (!Array.isArray(criteria) || criteria.length === 0) return 'At least one criterion is required.';

  for (const criterion of criteria) {
    if (!String(criterion.label || '').trim()) return 'Every criterion needs a label.';

    const weight = Number(criterion.weight);
    if (!Number.isFinite(weight) || weight <= 0) {
      return `Weight for "${criterion.label}" must be greater than zero.`;
    }

    const maxScore = Number(criterion.max_score);
    if (!Number.isInteger(maxScore) || maxScore < MIN_MAX_SCORE || maxScore > MAX_MAX_SCORE) {
      return `Max score for "${criterion.label}" must be between ${MIN_MAX_SCORE} and ${MAX_MAX_SCORE}.`;
    }
  }
  return null;
}

module.exports = { TOTAL_WEIGHT, weightSum, validateCriteria };
