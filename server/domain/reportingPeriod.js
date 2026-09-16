const { parseDate } = require('./updateCycle');

/** Reporting periods ORME defines once and every period picker reuses (migration 084). */
const PERIOD_TYPES = Object.freeze({
  semester:      'Semester',
  academic_year: 'Academic Year',
  calendar_year: 'Calendar Year',
  quarter:       'Quarter',
  other:         'Other',
});

const NAME_MAX = 100;

/**
 * Checks a period as submitted; `partial` validates only the fields present.
 * @returns {string[]} error messages; empty when valid
 */
function validatePeriod({ name, period_type, starts_on, ends_on }) {
  const errors = [];
  const trimmed = typeof name === 'string' ? name.trim() : '';
  if (!trimmed) errors.push('Name the period, e.g. "Semester 1, AY 2026-2027".');
  else if (trimmed.length > NAME_MAX) errors.push(`The name must be ${NAME_MAX} characters or fewer.`);

  if (!Object.prototype.hasOwnProperty.call(PERIOD_TYPES, period_type)) errors.push('Choose the kind of period.');

  const start = parseDate(starts_on);
  const end = parseDate(ends_on);
  if (!start) errors.push('Give a valid start date.');
  if (!end) errors.push('Give a valid end date.');
  if (start && end && end < start) errors.push('The end date cannot be before the start date.');
  return errors;
}

module.exports = { PERIOD_TYPES, validatePeriod };
