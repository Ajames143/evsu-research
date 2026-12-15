const { BadRequestError } = require('./AppError');

/**
 * Declarative list filters.
 *
 * Every list endpoint used to translate its query string into SQL by hand, and
 * the copies drifted: the same `campus` filter read presenter_campus on one
 * page and faculty.campus on another, one endpoint ignored an unknown stage
 * while another passed it straight to MySQL, and none escaped LIKE wildcards.
 *
 * An entity now declares its filters once, as a spec keyed by query parameter:
 *
 *   { stage: { type: 'enum', column: 'rp.stage', values: STAGES } }
 *
 * and `buildFilters(spec, query)` turns a request's query into WHERE
 * conditions. Column names and SQL fragments only ever come from the spec —
 * server code — while every user-supplied value becomes a `?` parameter.
 * Unknown query keys are ignored (pagination, sort …); a known key with an
 * invalid value is a 400, because silently dropping it would show the caller
 * more rows than they asked for.
 *
 * Field types:
 *   text     `columns: [...]`            (c1 LIKE ? OR c2 LIKE ?), wildcards escaped
 *   enum     `values: [...]`, `aliases`  one or more allowed values (repeated or comma-separated)
 *   string   —                          one or more free values (names from a lookup table);
 *                                        repeated params only — a comma is part of the value
 *   int      `min`, `max`                one or more whole numbers (repeated or comma-separated)
 *   bool     —                          tri-state: '1'/'true' or '0'/'false'; absent = any
 *   anyFlag  `flags: { key: column }`    rows where ANY of the named flag columns is set
 *   dateRange `from`, `to` (param names) inclusive YYYY-MM-DD bounds on `column`
 *   range    `min`, `max` (param names)  inclusive numeric bounds on `column`
 *   toggle   `sql`, `params`             a fixed condition applied when the value is 'true'
 *
 * enum / string / int match `column` by default. A field whose match is not a
 * plain column (an EXISTS over a child table, say) gives `match(placeholders)`
 * instead, returning SQL with `placeholders` substituted where `?, ?` belongs;
 * `matchRepeat` says how many times that SQL consumes the value list.
 */

const MAX_VALUES = 50;
const MAX_VALUE_LENGTH = 200;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Escape LIKE's own wildcards so a search for "100%" matches that text literally. */
function escapeLike(value) {
  return String(value).replace(/[\\%_]/g, ch => `\\${ch}`);
}

/**
 * A query value as a list. Repeated params (?a=1&a=2, or axios' a[]=1&a[]=2)
 * always work; comma lists (?a=1,2) only when `splitCommas` — never for free
 * values, since names like "Industry, Innovation and Infrastructure" contain commas.
 */
function toList(raw, { splitCommas = true } = {}) {
  const parts = (Array.isArray(raw) ? raw : [raw])
    .flatMap(v => (splitCommas ? String(v).split(',') : [String(v)]))
    .map(v => v.trim())
    .filter(Boolean);
  return [...new Set(parts)];
}

function isAbsent(raw) {
  return raw === undefined || raw === null || raw === '' || (Array.isArray(raw) && raw.length === 0);
}

function placeholders(n) {
  return Array.from({ length: n }, () => '?').join(', ');
}

/** `column IN (?, ?)` or the field's own `match`, with its parameters. */
function membership(field, values) {
  const ph = placeholders(values.length);
  if (field.match) {
    const repeat = field.matchRepeat || 1;
    return { sql: field.match(ph), params: Array.from({ length: repeat }, () => values).flat() };
  }
  return { sql: `${field.column} IN (${ph})`, params: values };
}

function assertListSize(key, values) {
  if (values.length > MAX_VALUES) throw new BadRequestError(`${key} accepts at most ${MAX_VALUES} values.`);
}

const builders = {
  text(key, field, query) {
    const raw = query[key];
    if (isAbsent(raw)) return null;
    const term = String(Array.isArray(raw) ? raw[0] : raw).trim();
    if (!term) return null;
    if (term.length > MAX_VALUE_LENGTH) throw new BadRequestError(`${key} is too long.`);
    const like = `%${escapeLike(term)}%`;
    // Each additional predicate consumes one copy of the same LIKE pattern.
    const predicates = [...field.columns.map(column => `${column} LIKE ?`), ...(field.additionalPredicates?.(query) ?? [])];
    return {
      sql: `(${predicates.join(' OR ')})`,
      params: predicates.map(() => like),
    };
  },

  enum(key, field, query) {
    const raw = query[key];
    if (isAbsent(raw)) return null;
    const values = toList(raw).map(v => field.aliases?.[v] ?? v);
    if (!values.length) return null;
    assertListSize(key, values);
    const invalid = values.filter(v => !field.values.includes(v));
    if (invalid.length) throw new BadRequestError(`Invalid ${key}: ${invalid.join(', ')}.`);
    return membership(field, [...new Set(values)]);
  },

  string(key, field, query) {
    const raw = query[key];
    if (isAbsent(raw)) return null;
    const values = toList(raw, { splitCommas: false });
    if (!values.length) return null;
    assertListSize(key, values);
    if (values.some(v => v.length > MAX_VALUE_LENGTH)) throw new BadRequestError(`${key} value is too long.`);
    return membership(field, values);
  },

  int(key, field, query) {
    const raw = query[key];
    if (isAbsent(raw)) return null;
    const values = toList(raw).filter(v => v !== 'all' && v !== '');
    if (!values.length) return null;
    assertListSize(key, values);
    const nums = values.map(v => (/^-?\d+$/.test(v) ? Number(v) : NaN));
    const { min = -Infinity, max = Infinity } = field;
    if (nums.some(n => !Number.isSafeInteger(n) || n < min || n > max)) {
      throw new BadRequestError(`${key} must be whole number(s) between ${min} and ${max}.`);
    }
    return membership(field, nums);
  },

  bool(key, field, query) {
    const raw = query[key];
    if (isAbsent(raw)) return null;
    const value = String(raw).toLowerCase();
    if (value === '1' || value === 'true')  return { sql: `${field.column} = 1`, params: [] };
    if (value === '0' || value === 'false') return { sql: `COALESCE(${field.column}, 0) = 0`, params: [] };
    throw new BadRequestError(`${key} must be true or false.`);
  },

  anyFlag(key, field, query) {
    const raw = query[key];
    if (isAbsent(raw)) return null;
    const keys = toList(raw);
    if (!keys.length) return null;
    const invalid = keys.filter(k => !field.flags[k]);
    if (invalid.length) throw new BadRequestError(`Invalid ${key}: ${invalid.join(', ')}.`);
    return { sql: `(${keys.map(k => `${field.flags[k]} = 1`).join(' OR ')})`, params: [] };
  },

  dateRange(key, field, query) {
    const conditions = [];
    const params = [];
    const from = query[field.from];
    const to = query[field.to];
    for (const [name, value] of [[field.from, from], [field.to, to]]) {
      if (!isAbsent(value) && !DATE_RE.test(String(value))) {
        throw new BadRequestError(`${name} must be a date in YYYY-MM-DD format.`);
      }
    }
    if (!isAbsent(from) && !isAbsent(to) && String(from) > String(to)) {
      throw new BadRequestError(`${field.from} must not be after ${field.to}.`);
    }
    // The upper bound is exclusive of the next day so a DATETIME column keeps
    // everything recorded during the `to` day itself.
    if (!isAbsent(from)) { conditions.push(`${field.column} >= ?`); params.push(String(from)); }
    if (!isAbsent(to))   { conditions.push(`${field.column} < DATE_ADD(?, INTERVAL 1 DAY)`); params.push(String(to)); }
    return conditions.length ? { sql: conditions.join(' AND '), params } : null;
  },

  range(key, field, query) {
    const conditions = [];
    const params = [];
    const bounds = {};
    for (const [name, op] of [[field.min, '>='], [field.max, '<=']]) {
      const raw = query[name];
      if (isAbsent(raw)) continue;
      const n = Number(raw);
      if (!Number.isFinite(n)) throw new BadRequestError(`${name} must be a number.`);
      bounds[op] = n;
      conditions.push(`${field.column} ${op} ?`);
      params.push(n);
    }
    if (bounds['>='] !== undefined && bounds['<='] !== undefined && bounds['>='] > bounds['<=']) {
      throw new BadRequestError(`${field.min} must not exceed ${field.max}.`);
    }
    return conditions.length ? { sql: conditions.join(' AND '), params } : null;
  },

  toggle(key, field, query) {
    const raw = query[key];
    if (isAbsent(raw) || String(raw) === 'false') return null;
    if (String(raw) !== 'true') throw new BadRequestError(`${key} must be true or false.`);
    return { sql: field.sql, params: field.params || [] };
  },

  custom(key, field, query) {
    const raw = query[key];
    if (isAbsent(raw)) return null;
    return field.build ? field.build(raw, query) : null;
  },
};

/**
 * @param {object} spec  — { [queryKey]: fieldDefinition }
 * @param {object} query — the request query
 * @param {object} [options]
 * @param {string[]} [options.omit] — spec keys to skip (facet counts leave their own field out)
 * @returns {{ conditions: string[], params: any[] }}
 */
function buildFilters(spec, query = {}, { omit = [] } = {}) {
  const conditions = [];
  const params = [];
  for (const [key, field] of Object.entries(spec)) {
    if (omit.includes(key)) continue;
    const build = builders[field.type];
    if (!build) throw new Error(`Unknown filter type "${field.type}" for ${key}.`);
    const clause = build(key, field, query);
    if (!clause) continue;
    conditions.push(clause.sql);
    params.push(...clause.params);
  }
  return { conditions, params };
}

/** `WHERE a AND b`, or '' when there is nothing to filter on. */
function toWhere(conditions) {
  return conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
}

/** The query keys a spec reads — what an export or a saved view has to carry over. */
function filterKeys(spec) {
  return Object.entries(spec).flatMap(([key, f]) => {
    if (f.type === 'dateRange') return [f.from, f.to];
    if (f.type === 'range') return [f.min, f.max];
    return [key];
  });
}

/** Query keys that shape a download rather than the slice, left off an export's filter line. */
const NON_FILTER_KEYS = new Set(['format', 'page', 'limit', 'per_page', 'sort', 'order', 'dir']);

/** A request's filters as [label, value] pairs for an export heading, e.g. ['Cycle Year', '2026']. */
const exportFilterLabels = (query = {}) => Object.entries(query)
  .filter(([key, value]) => !NON_FILTER_KEYS.has(key) && value !== undefined && value !== '')
  .map(([key, value]) => [
    key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
    Array.isArray(value) ? value.join(', ') : String(value),
  ]);

module.exports = { buildFilters, toWhere, escapeLike, filterKeys, exportFilterLabels, MAX_VALUES };
