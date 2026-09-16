const { BadRequestError } = require('./AppError');

/**
 * Shared pieces of every module's GET /<module>/analytics.
 *
 * The payload shape the client's AnalyticsPanel reads:
 *   { total, kpis: [{ key, label, value, unit? }],
 *     byField: { [field]: [{ value, count, sum? }] },
 *     trend: { group, points: [{ period, count, sum }] },
 *     numeric?: { [field]: { sum, avg, min, max } } }
 */

const TREND_GROUPS = ['month', 'quarter', 'year'];

/** `?group=` for the trend, defaulting to month; anything else is a 400. */
function parseTrendGroup(query = {}) {
  const group = query.group || 'month';
  if (!TREND_GROUPS.includes(group)) {
    throw new BadRequestError(`group must be one of: ${TREND_GROUPS.join(', ')}.`);
  }
  return group;
}

/**
 * SQL labelling `dateExpr` by trend period ('2026-09', '2026-Q3', '2026').
 * `group` must already be validated; `dateExpr` is server-side SQL, never input.
 */
function periodExpr(group, dateExpr) {
  switch (group) {
    case 'month':   return `DATE_FORMAT(${dateExpr}, '%Y-%m')`;
    case 'quarter': return `CONCAT(YEAR(${dateExpr}), '-Q', QUARTER(${dateExpr}))`;
    case 'year':    return `CAST(YEAR(${dateExpr}) AS CHAR)`;
    default: throw new Error(`Unknown trend grouping "${group}".`);
  }
}

/** A DECIMAL/aggregate from mysql2 (often a string) as a number, keeping NULL as null. */
const num = (v) => (v === null || v === undefined ? null : Number(v));

/** One decimal place, keeping NULL as null. */
const round1 = (v) => (v === null || v === undefined ? null : Math.round(Number(v) * 10) / 10);

/** `part` as a percentage of `whole`, one decimal; null when there is no whole. */
const percent = (part, whole) => (Number(whole) ? round1((100 * Number(part || 0)) / Number(whole)) : null);

/** countsBy rows ({ bucket, count, sum? }) as byField entries. */
const toBuckets = (rows) => rows.map(r => ({
  value: String(r.bucket),
  count: Number(r.count),
  ...(r.sum !== undefined ? { sum: num(r.sum) || 0 } : {}),
}));

module.exports = { TREND_GROUPS, parseTrendGroup, periodExpr, num, round1, percent, toBuckets };
