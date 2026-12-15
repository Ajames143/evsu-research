/**
 * Publication rules that depend on nothing but their inputs.
 *
 * Pure functions, no database and no request object, so they can be reasoned
 * about — and tested — on their own. The service layer decides what to do when
 * one of them rejects an input; these only say whether it is valid.
 */

const VALID_INDEX_TYPES  = ['web_of_science', 'scopus', 'aci', 'peer_reviewed_journal', 'non_indexed'];
/**
 * Where a paper is on its way to publication (migration 090). Only a
 * published paper counts; `status` mirrors it as 'completed' so the report
 * queries that count status = 'completed' still mean "published".
 */
const PUBLICATION_STATUSES = ['not_submitted', 'submitted', 'under_review', 'revision', 'accepted', 'published'];
const PUBLISHED = 'published';
const PUBLICATION_STATUS = 'completed';
const statusColumnFor = (publicationStatus) => (publicationStatus === PUBLISHED ? PUBLICATION_STATUS : 'in_progress');

/**
 * What happened to the output after publication — a second fact about the row,
 * not a status of its own. A paper is "completed, and technology transferred";
 * it is never technology-transferred *instead* of completed. Most are 'none'.
 */
const UTILIZATION_NONE = 'none';
const VALID_UTILIZATIONS = ['none', 'technology_transfer', 'commercialized'];

/**
 * The kinds of output faculty report, and the bibliographic columns that
 * belong to each. Anything outside a type's list is written as NULL, so a row
 * retyped from article to book does not keep a stale volume number. Title,
 * indexing, year, URL and co-authors are common to all of them.
 */
const VALID_PUBLICATION_TYPES = ['journal_article', 'book_chapter', 'book', 'conference_proceedings'];
const TYPE_FIELDS = {
  journal_article:        ['journal_name', 'volume_no', 'issue_no'],
  book_chapter:           ['publisher'],
  book:                   ['publisher', 'isbn'],
  conference_proceedings: ['conference_name', 'conference_date', 'publisher', 'conference_location'],
};
const ALL_TYPE_FIELDS = ['journal_name', 'volume_no', 'issue_no', 'publisher', 'isbn',
                         'conference_name', 'conference_date', 'conference_location'];
/** Type fields stored as DATE rather than text (migration 112). */
const DATE_TYPE_FIELDS = ['conference_date'];

/** A real 'YYYY-MM-DD' calendar day; 2025-02-30 is not one. */
function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return false;
  const text = value.trim();
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

/**
 * A publication can sit in several indexes at once (Scopus + Web of Science is
 * the usual pair), so `index_type` is stored as a comma-separated list.
 *
 * Accepts either an array (what the form sends) or a comma-separated string
 * (what older clients send, and what comes back out of the column), and returns
 * the canonical string: de-duplicated, ordered as VALID_INDEX_TYPES, with
 * `non_indexed` dropped whenever a more specific classification is selected.
 *
 * Returns null when the input names anything that isn't a known index, so
 * callers can reject it; an empty selection falls back to 'non_indexed'.
 */
function normalizeIndexTypes(value) {
  const list = (Array.isArray(value) ? value : String(value).split(','))
    .map(v => String(v).trim())
    .filter(Boolean);

  if (list.some(v => !VALID_INDEX_TYPES.includes(v))) return null;

  const selected = VALID_INDEX_TYPES.filter(v => v !== 'non_indexed' && list.includes(v));
  return (selected.length ? selected : ['non_indexed']).join(',');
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
    if (DATE_TYPE_FIELDS.includes(field)) {
      out[field] = isCalendarDate(value) ? value.trim() : null;
      continue;
    }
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

/**
 * Co-authors from outside the institution have no account to link them to, so
 * they are kept as one free-text line instead of a table of rows. Each of them
 * has to carry both halves of an attribution — the full name and the school
 * they belong to — written as "Full Name (School)" and separated by commas. A
 * school whose own name contains a comma still reads back correctly because
 * the split only cuts at commas outside the parentheses.
 */
function splitExternalCoAuthors(line) {
  const entries = [];
  let depth = 0;
  let current = '';
  for (const ch of String(line)) {
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) { entries.push(current); current = ''; }
    else current += ch;
  }
  entries.push(current);
  return entries.map(e => e.trim()).filter(Boolean);
}

/** "Full Name (School)" — neither half may be blank, and neither may nest. */
const EXTERNAL_CO_AUTHOR = /^([^(),]+?)\s*\(\s*([^()]+?)\s*\)$/;

/**
 * Canonicalises the other-co-author line. Accepts the stored string or the
 * list of { name, school } objects the form holds, and returns the line as it
 * should be stored: "Full Name (School), Full Name (School)".
 *
 * Returns undefined when the request did not mention them at all, and null
 * when an entry is missing its name or its school, so the service can reject a
 * half-filled attribution rather than store one.
 */
function normalizeExternalCoAuthors(value) {
  if (value === undefined) return undefined;
  if (value === null) return '';

  const entries = Array.isArray(value)
    ? value.map(v => (v && typeof v === 'object' ? `${v.name ?? ''} (${v.school ?? ''})` : String(v)))
           .map(e => e.trim())
           .filter(e => e && e !== '()')
    : splitExternalCoAuthors(value);

  const parts = [];
  for (const entry of entries) {
    const match = EXTERNAL_CO_AUTHOR.exec(entry);
    if (!match) return null;
    parts.push(`${match[1].trim()} (${match[2].trim()})`);
  }
  return parts.join(', ');
}

/**
 * The date of publication, as the form sends it: 'YYYY-MM-DD'. Anything that
 * is not that shape, names a day that does not exist (2025-02-30 rolls over in
 * Date), predates 1900 or lies in the future is rejected — a paper cannot be
 * published tomorrow.
 *
 * Returns the canonical string, or null when the input is not a usable date.
 */
function parsePublicationDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return null;

  const text = value.trim();
  const date = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  // Round-trip: catches 2025-02-30, which Date silently moves to 2 March.
  if (date.toISOString().slice(0, 10) !== text) return null;

  const today = new Date().toISOString().slice(0, 10);
  if (text < '1900-01-01' || text > today) return null;

  return text;
}

/** The year a dated publication counts towards, for the yearly reports. */
const yearOf = (date) => Number(date.slice(0, 4));

module.exports = {
  VALID_INDEX_TYPES,
  PUBLICATION_STATUS,
  UTILIZATION_NONE,
  VALID_UTILIZATIONS,
  VALID_PUBLICATION_TYPES,
  TYPE_FIELDS,
  ALL_TYPE_FIELDS,
  normalizeIndexTypes,
  typeFieldValues,
  normalizeCoAuthorIds,
  splitExternalCoAuthors,
  normalizeExternalCoAuthors,
  parsePublicationDate,
  PUBLICATION_STATUSES,
  PUBLISHED,
  statusColumnFor,
  yearOf,
};
