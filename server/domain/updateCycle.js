/**
 * Faculty Update Cycle (migration 080).
 *
 * Each reporting period every faculty member answers each active research
 * record — "No change" or "Updated" — and then submits. Submitting is what
 * sets their "last confirmed" date.
 */

const RESPONSES = Object.freeze({
  NO_CHANGE: 'no_change',
  UPDATED:   'updated',
});
const VALID_RESPONSES = Object.values(RESPONSES);

/** Where a faculty member stands in a cycle. */
const FACULTY_STATUS = Object.freeze({
  UPDATED:     'updated',
  NOT_UPDATED: 'not_updated',
  OVERDUE:     'overdue',
});

/**
 * The records a faculty member confirms. `link` opens the record for editing;
 * `active` describes which rows count, in words the page can show.
 */
const CYCLE_RECORD_TYPES = Object.freeze({
  proposal: {
    label: 'Research', active: 'Approved or ongoing research, and complete papers not yet published',
    link: (id) => `/research/${id}`,
  },
  tech_transfer: {
    label: 'Technology Transfer', active: 'Active technology transfer cases',
    link: () => '/tech-transfer',
  },
  commercialization: {
    label: 'Commercialization', active: 'Products not discontinued',
    link: () => '/commercialization',
  },
});

const NOTE_MAX = 500;
const NAME_MAX = 100;

function isCycleRecordType(type) {
  return Object.prototype.hasOwnProperty.call(CYCLE_RECORD_TYPES, type);
}

/** A real calendar date in YYYY-MM-DD, or null. */
function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value ? null : value;
}

/**
 * Checks a cycle as ORME defines it.
 * @returns {string[]} error messages; empty when valid
 */
function validateCycle({ name, opens_on, due_on }) {
  const errors = [];
  const trimmed = typeof name === 'string' ? name.trim() : '';
  if (!trimmed) errors.push('Name the cycle, e.g. "Semester 1, AY 2026-2027".');
  else if (trimmed.length > NAME_MAX) errors.push(`The name must be ${NAME_MAX} characters or fewer.`);

  const opens = parseDate(opens_on);
  const due = parseDate(due_on);
  if (!opens) errors.push('Give a valid opening date.');
  if (!due) errors.push('Give a valid due date.');
  if (opens && due && due < opens) errors.push('The due date cannot be before the opening date.');
  return errors;
}

/** Where a faculty member stands, given their submission and the cycle's due date. */
function facultyStatus({ submitted_at: submittedAt }, dueOn, today) {
  if (submittedAt) return FACULTY_STATUS.UPDATED;
  return dueOn < today ? FACULTY_STATUS.OVERDUE : FACULTY_STATUS.NOT_UPDATED;
}

module.exports = {
  RESPONSES,
  VALID_RESPONSES,
  FACULTY_STATUS,
  CYCLE_RECORD_TYPES,
  NOTE_MAX,
  isCycleRecordType,
  parseDate,
  validateCycle,
  facultyStatus,
};
