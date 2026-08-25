/**
 * Publication rules that depend on nothing but their inputs.
 *
 * Pure functions, no database and no request object, so they can be reasoned
 * about — and tested — on their own. The service layer decides what to do when
 * one of them rejects an input; these only say whether it is valid.
 */

const VALID_INDEX_TYPES  = ['web_of_science', 'scopus', 'aci', 'non_indexed'];
const VALID_STATUSES     = ['ongoing', 'completed'];

/**
 * The three kinds of output faculty report, and the bibliographic columns that
 * belong to each. Anything outside a type's list is written as NULL, so a row
 * retyped from article to book does not keep a stale volume number. Title,
 * indexing, year, URL and co-authors are common to all three.
 */
const VALID_PUBLICATION_TYPES = ['journal_article', 'book_chapter', 'book'];
const TYPE_FIELDS = {
  journal_article: ['journal_name', 'volume_no', 'issue_no'],
  book_chapter:    ['publisher'],
  book:            ['publisher', 'isbn'],
};
const ALL_TYPE_FIELDS = ['journal_name', 'volume_no', 'issue_no', 'publisher', 'isbn'];

/**
 * A publication can sit in several indexes at once (Scopus + Web of Science is
 * the usual pair), so `index_type` is stored as a comma-separated list.
 *
 * Accepts either an array (what the form sends) or a comma-separated string
 * (what older clients send, and what comes back out of the column), and returns
 * the canonical string: de-duplicated, ordered as VALID_INDEX_TYPES, with
 * `non_indexed` dropped whenever a real index is present — "non-indexed and
 * also in Scopus" is a contradiction, not a combination.
 *
 * Returns null when the input names anything that isn't a known index, so
 * callers can reject it; an empty selection falls back to 'non_indexed'.
 */
function normalizeIndexTypes(value) {
  const list = (Array.isArray(value) ? value : String(value).split(','))
    .map(v => String(v).trim())
    .filter(Boolean);

  if (list.some(v => !VALID_INDEX_TYPES.includes(v))) return null;

  const picked  = VALID_INDEX_TYPES.filter(v => list.includes(v));
  const indexed = picked.filter(v => v !== 'non_indexed');
  return (indexed.length ? indexed : ['non_indexed']).join(',');
}

/**
 * The per-type column values for an INSERT/UPDATE: the fields the type owns
 * take the trimmed request value, every other field is nulled out.
 */
function typeFieldValues(type, body) {
  const owned = TYPE_FIELDS[type] || [];
  const out = {};
  for (const field of ALL_TYPE_FIELDS) {
    const value = owned.includes(field) ? body[field] : null;
    out[field] = value == null ? null : (String(value).trim().substring(0, 255) || null);
  }
  return out;
}

/**
 * Co-authors who hold a faculty account are linked by id rather than typed as
 * text, so the paper is reachable from their record too. Returns null for
 * anything that isn't a list of positive integers, and undefined when the
 * request did not mention co-authors at all; the owning author is dropped
 * (they are the author, not their own co-author).
 */
function normalizeCoAuthorIds(value, ownerId) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) return null;

  const ids = [];
  for (const v of value) {
    const id = Number(v);
    if (!Number.isInteger(id) || id < 1) return null;
    if (id !== ownerId && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/** True when a year is plausible for a published work. */
function isValidPublicationYear(year) {
  return !(year && (year < 1900 || year > new Date().getFullYear()));
}

module.exports = {
  VALID_INDEX_TYPES,
  VALID_STATUSES,
  VALID_PUBLICATION_TYPES,
  TYPE_FIELDS,
  ALL_TYPE_FIELDS,
  normalizeIndexTypes,
  typeFieldValues,
  normalizeCoAuthorIds,
  isValidPublicationYear,
};
