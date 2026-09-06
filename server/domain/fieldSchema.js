const { BadRequestError } = require('../core/AppError');

/**
 * Declarative field normalisation for the record modules.
 *
 * Technology Transfer and Commercialization each describe their columns as a
 * table of enums, dates, money, integers and free text, then drive both the
 * INSERT and the PATCH off that one declaration so the two cannot drift. The
 * normalisation itself was written twice, almost identically; this is it once.
 *
 * Enum and range checks fail loudly rather than falling back to a default —
 * silently storing 'disclosure' when the client asked for 'licensed' would be
 * worse than a 400.
 */

/** null unless the value is a real YYYY-MM-DD date. */
function cleanDate(value) {
  if (!value) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

/**
 * Like cleanDate but also rejects dates that lie in the future.
 * Used for fields that record events that have already happened
 * (e.g. ip_filing_date, launch_date) where a future date is a
 * data-entry error.
 */
function cleanPastDate(value) {
  const cleaned = cleanDate(value);
  if (!cleaned) return null;
  // Compare as strings — ISO-8601 YYYY-MM-DD sorts lexicographically.
  const today = new Date().toISOString().slice(0, 10);
  if (cleaned > today) throw new BadRequestError(`Date cannot be in the future: ${value}.`);
  return cleaned;
}

/** True for the three ways a client says "no value". */
const isBlank = (value) => value === null || value === undefined || value === '';

/**
 * @param {object} schema
 * @param {Record<string,string[]>} [schema.enums]     — column → allowed values
 * @param {string[]} [schema.dates]                    — YYYY-MM-DD columns (any date)
 * @param {string[]} [schema.pastDates]                — YYYY-MM-DD columns that must not be in the future
 * @param {string[]} [schema.money]                    — non-negative decimals
 * @param {string[]} [schema.ints]                     — non-negative integers
 * @param {Record<string,{min,max,message}>} [schema.ranges] — extra bounds on an int
 * @returns {{ normalize: Function, normalizeAll: Function, normalizePresent: Function }}
 */
function createFieldSchema({ enums = {}, dates = [], pastDates = [], money = [], ints = [], ranges = {} } = {}) {
  /** Normalises one field for storage, throwing BadRequestError if it is invalid. */
  function normalize(key, value) {
    if (key in enums) {
      if (value === null || value === '') return null;
      if (!enums[key].includes(value)) throw new BadRequestError(`Invalid ${key}.`);
      return value;
    }

    if (pastDates.includes(key)) return cleanPastDate(value);
    if (dates.includes(key)) return cleanDate(value);

    if (money.includes(key)) {
      if (isBlank(value)) return null;
      const n = Number(value);
      if (!Number.isFinite(n) || n < 0) throw new BadRequestError(`Invalid ${key}.`);
      return n;
    }

    if (ints.includes(key)) {
      if (isBlank(value)) return null;
      const n = parseInt(value, 10);
      if (!Number.isInteger(n) || n < 0) throw new BadRequestError(`Invalid ${key}.`);
      const range = ranges[key];
      if (range && (n < range.min || n > range.max)) throw new BadRequestError(range.message);
      return n;
    }

    const text = isBlank(value) ? '' : String(value).trim();
    return text === '' ? null : text;
  }

  /** Normalises every writable column, present or not — the shape an INSERT needs. */
  function normalizeAll(columns, body) {
    const values = {};
    for (const key of columns) values[key] = normalize(key, body[key]);
    return values;
  }

  /** Normalises only the columns the request actually carried — a PATCH. */
  function normalizePresent(columns, body) {
    const values = {};
    for (const key of columns) {
      if (body[key] === undefined) continue;
      values[key] = normalize(key, body[key]);
    }
    return values;
  }

  return { normalize, normalizeAll, normalizePresent };
}

module.exports = { createFieldSchema, cleanDate, cleanPastDate };
