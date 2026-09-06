const { SUBMISSION_TYPES } = require('../constants/workflow');

/**
 * Call calendar rules — shaping and validating one scheduling window.
 *
 * Pure: no database, no request. The service decides what to do when validate()
 * rejects something; this only decides whether it is valid.
 */

const DATE_RE     = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME_RE = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/;

const MAX_HOST_ENTRIES = 10;
const MAX_HOST_ENTRY_LENGTH = 200;
const MAX_HOST_LINE_LENGTH  = 500;
const MAX_NOTES_LENGTH      = 500;

const TYPE_LABELS    = { proposal: 'Proposal Hearing', complete_paper: 'In-House Review' };
const QUARTER_LABELS = { 1: '1st Quarter', 2: '2nd Quarter', 3: '3rd Quarter', 4: '4th Quarter' };

/**
 * A host list (campuses, or institutions) as it arrives from the editor: an
 * array of names, blanks dropped. Anything else — a string, null — becomes an
 * empty list rather than an error, so an older client can still save.
 */
function hostList(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map(v => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean)
    .slice(0, MAX_HOST_ENTRIES);
}

/**
 * The display line the calendar table shows — campuses first, then the
 * schools/colleges, exactly how the circulated call writes it. Derived from the
 * lists on every write, so `host` can never disagree with them.
 */
function composeHost(campuses, institutions) {
  const line = [...campuses, ...institutions].join(', ');
  return line || null;
}

/** Rows carry the two lists as JSON text; hand the client real arrays. */
function parseRow(row) {
  const parse = (v) => {
    if (Array.isArray(v)) return v;
    try { const out = JSON.parse(v || '[]'); return Array.isArray(out) ? out : []; } catch { return []; }
  };
  return {
    ...row,
    host_campuses:     parse(row.host_campuses),
    host_institutions: parse(row.host_institutions),
  };
}

/**
 * Check whether the incoming window's activity period overlaps any sibling
 * quarter's window for the same (cycle_year, submission_type).
 *
 * @param {object} values   - The values object being written (must have
 *                            `activity_start` and optionally `activity_end`).
 * @param {number} quarter  - The quarter being saved (excluded from checks).
 * @param {Array}  siblings - Rows returned by findSiblings(); each must have
 *                            `quarter`, `activity_start`, `activity_end`.
 * @returns {string|null}   - An error string, or null when there is no overlap.
 */
function validateOverlap(values, quarter, siblings) {
  const newStart = values.activity_start;
  const newEnd   = values.activity_end || newStart;  // treat missing end as single-day

  for (const sib of siblings) {
    if (sib.quarter === quarter) continue;  // same row being edited — skip

    const sibStart = sib.activity_start;
    const sibEnd   = sib.activity_end || sibStart;

    // Two windows overlap when neither ends strictly before the other begins.
    if (newStart <= sibEnd && sibStart <= newEnd) {
      return `The activity window overlaps with the ${QUARTER_LABELS[sib.quarter]} window ` +
             `(${sibStart}${sibEnd !== sibStart ? ' – ' + sibEnd : ''}). ` +
             'Call windows for the same cycle year and submission type must not overlap.';
    }
  }
  return null;
}

/** Validate an upsert payload. Returns an error string, or null when valid. */
function validate(body) {
  const year = parseInt(body.cycle_year, 10);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return 'cycle_year must be a year between 2000 and 2100.';

  const quarter = parseInt(body.quarter, 10);
  if (!Number.isInteger(quarter) || quarter < 1 || quarter > 4) return 'quarter must be 1, 2, 3 or 4.';

  if (!SUBMISSION_TYPES.includes(body.submission_type)) return 'submission_type must be proposal or complete_paper.';

  if (!DATE_RE.test(body.activity_start || '')) return 'activity_start is required (YYYY-MM-DD).';
  for (const field of ['activity_end', 'deadline_date']) {
    const value = body[field];
    if (value && !DATE_RE.test(value)) return `${field} must be a date (YYYY-MM-DD).`;
  }
  if (body.activity_end && body.activity_end < body.activity_start) {
    return 'activity_end cannot be before activity_start.';
  }
  if (body.deadline_date && body.deadline_date > body.activity_start) {
    return 'The submission deadline must fall on or before the activity date.';
  }

  if (body.scheduled_send_at) {
    if (!DATETIME_RE.test(body.scheduled_send_at)) {
      return 'scheduled_send_at must be a date and time (YYYY-MM-DDTHH:mm).';
    }
    // A draft stays silent (see announce()'s own invariant) — scheduling a
    // send for a window nobody has published yet would fire on nothing.
    const willPublish = body.is_published === undefined ? true : !!body.is_published;
    if (!willPublish) return 'Publish the window before scheduling its announcement.';
  }

  for (const field of ['host_campuses', 'host_institutions']) {
    if (body[field] !== undefined && !Array.isArray(body[field])) return `${field} must be a list.`;
    if (Array.isArray(body[field])) {
      if (body[field].length > MAX_HOST_ENTRIES) return `${field} allows at most ${MAX_HOST_ENTRIES} entries.`;
      if (body[field].some(v => typeof v === 'string' && v.length > MAX_HOST_ENTRY_LENGTH)) {
        return `Each ${field} entry is limited to ${MAX_HOST_ENTRY_LENGTH} characters.`;
      }
    }
  }

  // `host` is derived, so its column limit is enforced against what the two
  // lists will compose into rather than against a field anyone can type in.
  if ((composeHost(hostList(body.host_campuses), hostList(body.host_institutions)) || '').length > MAX_HOST_LINE_LENGTH) {
    return `The campus and institution list is too long (max ${MAX_HOST_LINE_LENGTH} characters combined).`;
  }
  if ((body.notes || '').length > MAX_NOTES_LENGTH) return `notes is too long (max ${MAX_NOTES_LENGTH} characters).`;

  return null;
}

/**
 * The current moment, formatted to match scheduled_send_at exactly (minute
 * precision, no seconds) so the two compare as plain strings.
 *
 * Computed in JS rather than a DB round trip like today() — this only feeds a
 * friendly "that time has already passed" validation message, not the actual
 * send decision (services/callScheduleService.js sendDueScheduled() leaves
 * that to MySQL's own NOW() in findDueScheduledSends(), which is what
 * actually has to be authoritative). Fixed at +08:00 to match the DB pool's
 * own fixed timezone (server/config/db.js) regardless of where Node runs.
 */
function nowDateTime() {
  return new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 16);
}

/** Normalise an optional text/date field: '' from a form input means "unset". */
const nullable = (value) => {
  const trimmed = typeof value === 'string' ? value.trim() : value;
  return trimmed === '' || trimmed === undefined ? null : trimmed;
};

/**
 * The first date field that has already lapsed, if any.
 *
 * A lapsed date is a data-entry slip: the window it describes can never open. A
 * value the stored row already carries is left alone, so an old window's host or
 * notes stay editable.
 */
function findStaleDate(values, previous, today) {
  return [
    ['activity_start', 'The schedule start date'],
    ['activity_end',   'The schedule end date'],
    ['deadline_date',  'The submission deadline'],
  ].find(([field]) =>
    values[field] && values[field] !== (previous ? previous[field] : null) && values[field] < today);
}

/**
 * True when scheduled_send_at is a newly set or moved value that already lies
 * in the past — the same "leave what's already there alone" rule findStaleDate
 * applies to the activity/deadline dates, but compared against the clock
 * rather than the calendar day, since a send time carries minutes.
 */
function staleScheduledSend(value, previous, now) {
  if (!value) return false;
  if (value === (previous || null)) return false;
  return value < now;
}

/** How a window reads in an announcement. */
function describeWindow(row) {
  return `${QUARTER_LABELS[row.quarter]} ${row.cycle_year} — ${TYPE_LABELS[row.submission_type]}`;
}

module.exports = {
  DATE_RE,
  MAX_HOST_ENTRIES,
  TYPE_LABELS,
  QUARTER_LABELS,
  hostList,
  composeHost,
  parseRow,
  validate,
  validateOverlap,
  nullable,
  findStaleDate,
  staleScheduledSend,
  nowDateTime,
  describeWindow,
};
