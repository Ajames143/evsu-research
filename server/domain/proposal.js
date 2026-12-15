const xss = require('xss');

/**
 * Proposal rules that depend on nothing but their inputs.
 */

/**
 * Admin-managed classification lists (migration 044).
 *
 * SDG goal/target/indicator, Cluster, Priority Agenda and Socioeconomic
 * Objective are multi-select checkboxes backed by the editable form_options
 * catalogue, so a proposal's answer to each is a set of option ids rather than
 * one string. This maps the request field the client sends to the list it
 * selects from.
 */
const FORM_OPTION_FIELDS = {
  sdg_goal_ids:                'sdg_goal',
  sdg_target_ids:              'sdg_target',
  sdg_indicator_ids:           'sdg_indicator',
  cluster_ids:                 'cluster',
  priority_agenda_ids:         'priority_agenda',
  socioeconomic_objective_ids: 'socioeconomic_objective',
};

/**
 * The single-value columns each multi-select list still mirrors into, so
 * reports and dashboard analytics that read one column keep working.
 */
const LEGACY_MIRROR_COLUMNS = {
  cluster:                 'research_cluster',
  priority_agenda:         'priority_agenda',
  socioeconomic_objective: 'socioeconomic_objective',
};

/** Maximum length of a proposal title. */
const MAX_TITLE_LENGTH = 500;

/** Statuses from which a researcher may submit or resubmit for review. */
const EDITABLE_STATUSES = ['draft', 'revision'];

/**
 * Stages in which faculty may not change a record's details: from submission
 * until ORME records a decision, and once the record is closed. Accepted and
 * ongoing records stay editable so the Research Update cycle can correct them.
 * Keep in step with FACULTY_LOCKED_STAGES in client/src/utils/constants.js.
 */
const FACULTY_LOCKED_STAGES = ['submitted', 'research_hearing', 'in_house_review', 'review_completed', 'deferred', 'rejected', 'terminated'];

/** Stage changes that are recorded as a decision in the proposal's history. */
const DECISION_ACTIONS = ['approve', 'revise', 'defer', 'reject', 'reopen', 'complete_review', 'suspend', 'resume', 'terminate'];

// multer-parsed bodies bypass the global sanitizeInput middleware, so free-text
// fields arriving as multipart/form-data are cleaned here. Same options as chat.
const xssOptions = { whiteList: {}, stripIgnoreTag: true, stripIgnoreTagBody: ['script'] };

/** XSS-stripped text, preserving a falsy input as-is. */
const sanitize = (value) => (value ? xss(String(value), xssOptions) : value);

/** "Yes"/"No" from a radio group → 1/0; anything else → null (not asked). */
function yesNo(value) {
  if (value === 'Yes' || value === true || value === 1 || value === '1') return 1;
  if (value === 'No'  || value === false || value === 0 || value === '0') return 0;
  return null;
}

/** A PHP amount field ("Indicate '0' if none") → a non-negative number, or null if blank/invalid. */
function phpAmount(value) {
  if (value === undefined || value === null || value === '') return null;
  const n = parseFloat(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Parses a JSON-or-array field the multipart form may send either way. */
function parseList(raw) {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];   // malformed input selects nothing
  }
}

/**
 * Build the author roster to insert for a new proposal.
 *
 * Ensures the owning instructor is present exactly once and that exactly one
 * author is 'lead' — the owner by default, unless the client explicitly names
 * a different lead.
 */
function normalizeAuthors(rawAuthors, owner) {
  let authors = parseList(rawAuthors)
    .filter(a => a && (a.name?.trim() || a.instructor_id))
    .map(a => ({
      instructor_id: a.instructor_id || null,
      name: (a.name || '').trim(),
      email: a.email?.trim() || null,
      author_role: a.author_role === 'lead' ? 'lead' : 'co',
      affiliation: a.affiliation?.trim() || null,
      is_external: a.instructor_id ? 0 : 1,
    }));

  const ownerIndex = authors.findIndex(a => a.instructor_id === owner.instructor_id);
  if (ownerIndex === -1) {
    authors.unshift({
      instructor_id: owner.instructor_id, name: owner.name, email: owner.email,
      author_role: 'lead', affiliation: null, is_external: 0,
    });
  }

  const leads = authors.filter(a => a.author_role === 'lead');
  if (leads.length === 0) {
    (authors.find(a => a.instructor_id === owner.instructor_id) || authors[0]).author_role = 'lead';
  } else if (leads.length > 1) {
    leads.slice(1).forEach(a => { a.author_role = 'co'; });
  }

  return authors.map((a, sort_order) => ({ ...a, sort_order }));
}

/** The five DOST Survey funding sources, and the column each's amount lands in. */
const FUNDING_SOURCE_COLUMNS = {
  institution:   'fundingAmountInstitution',
  other_gov:     'fundingAmountOtherGov',
  private:       'fundingAmountPrivate',
  foreign:       'fundingAmountForeign',
  other_sources: 'fundingAmountOtherSources',
};

/** DOST's fixed 5-value vocabulary — not admin-editable, unlike the form_options lists above. */
const VALID_FUNDING_SOURCES = Object.keys(FUNDING_SOURCE_COLUMNS);

/**
 * A presenter's Source of Funding amounts ("Add Source of Funding" lets a
 * presenter name more than one PHP figure — e.g. separate tranches of the
 * same grant) summed into the one column their Source of Funding radio
 * answer picks. Unselected sources stay null.
 */
function summarizeFundingEntries(sourceOfFunding, rawEntries) {
  const column = FUNDING_SOURCE_COLUMNS[sourceOfFunding];
  let total = null;
  for (const { amount } of Array.isArray(rawEntries) ? rawEntries : []) {
    const value = phpAmount(amount);
    if (value === null) continue;
    total = (total ?? 0) + value;
  }
  return Object.fromEntries(Object.values(FUNDING_SOURCE_COLUMNS).map(col => [col, col === column ? total : null]));
}

/**
 * One DOST survey row, normalised for storage: Highest Qualifications, Area of
 * Specialization/Discipline, Age, Sex, Estimated % of Time Spent in R&D, and
 * (presenters only) Source of Funding — a radio answer plus one or more PHP
 * amounts by source, repeated per presenter the same way the form grows
 * another Qualification/Age/Sex block when "Add Presenter" is clicked.
 */
function normalizeDostEntry(entry, sortOrder) {
  const age = parseInt(entry.age, 10);
  const timeSpent = parseInt(String(entry.timeSpent || '').replace('%', ''), 10);
  const rawSource = entry.sourceOfFunding?.trim();
  // An unrecognized source is stored as not-answered rather than as free text,
  // since nothing downstream (the amount column, the DOST report) knows what to do with it.
  const sourceOfFunding = VALID_FUNDING_SOURCES.includes(rawSource) ? rawSource : null;

  return {
    sortOrder,
    name: entry.name.trim(),
    qualification:  entry.qualification?.trim() || null,
    specialization: entry.specialization?.trim() || null,
    age: Number.isFinite(age) ? age : null,
    sex: entry.sex?.trim() || null,
    timeSpentPercent: Number.isFinite(timeSpent) ? timeSpent : null,
    sourceOfFunding,
    ...summarizeFundingEntries(sourceOfFunding, entry.fundingEntries),
  };
}

module.exports = {
  FORM_OPTION_FIELDS,
  LEGACY_MIRROR_COLUMNS,
  VALID_FUNDING_SOURCES,
  MAX_TITLE_LENGTH,
  EDITABLE_STATUSES,
  FACULTY_LOCKED_STAGES,
  DECISION_ACTIONS,
  sanitize,
  yesNo,
  phpAmount,
  parseList,
  normalizeAuthors,
  normalizeDostEntry,
};
