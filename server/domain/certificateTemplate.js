/**
 * The placeholder contract between an uploaded certificate template and the
 * data RMEO holds about a certificate.
 *
 * An office that wants a different certificate layout writes it in Word and
 * drops `{{placeholders}}` where the facts go. Nothing here touches the
 * database or the filesystem — it turns one certificate row plus one block of
 * HTML into the finished markup, so it can be reasoned about and tested on its
 * own.
 */

/**
 * Every placeholder a template may use, with the plain-English label shown to
 * admins in the settings modal. Adding a row here is the only change needed to
 * offer a new field.
 */
const TEMPLATE_PLACEHOLDERS = [
  ['certificate_id',         'Unique computer-generated certificate ID'],
  ['author_name',            'Faculty member the certificate is issued to'],
  ['all_authors',            'Author and co-authors, comma separated'],
  ['paper_title',            'Title of the published paper'],
  ['publication_type',       'Journal article, book chapter, or book'],
  ['journal_name',           'Journal name'],
  ['publisher',              'Publisher'],
  ['volume_no',              'Volume number'],
  ['issue_no',               'Issue number'],
  ['isbn',                   'ISBN'],
  ['publication_year',       'Year of publication'],
  ['publication_date',       'Full date of publication'],
  ['indexing',               'Indexing (Scopus, Web of Science, ACI, …)'],
  ['faculty_rank',           'Academic rank of the faculty member'],
  ['department',             'Department or college'],
  ['campus',                 'Campus'],
  ['purpose',                'Stated purpose of the certification'],
  ['issue_date',             'Date the certificate was issued'],
  ['issue_day',              'Day of issue, e.g. 11'],
  ['issue_month',            'Month of issue, e.g. September'],
  ['issue_year',             'Year of issue, e.g. 2026'],
  ['director_name',          'Director signatory'],
  ['director_title',         'Director signatory title'],
  ['head_of_research_name',  'Head of Research signatory'],
  ['head_of_research_title', 'Head of Research signatory title'],
  ['pickup_location',        'RMEO pickup location'],
];

const PLACEHOLDER_KEYS = TEMPLATE_PLACEHOLDERS.map(([key]) => key);

/**
 * Names the settings screen advertised before the contract above was settled.
 * A template already written against them keeps working; they are not offered
 * to anyone writing a new one.
 */
const PLACEHOLDER_ALIASES = {
  faculty_name: 'author_name',
  index_type: 'indexing',
  head_of_research: 'head_of_research_name',
  head_name: 'head_of_research_name',
  director: 'director_name',
  paper: 'paper_title',
  title: 'paper_title',
};

/** The canonical key a placeholder refers to, or null if it names nothing. */
function resolveKey(rawKey) {
  const key = String(rawKey).toLowerCase();
  if (PLACEHOLDER_KEYS.includes(key)) return key;
  return PLACEHOLDER_ALIASES[key] || null;
}

const PURPOSE_LABELS = {
  nbc_461_promotion: 'NBC 461 / Faculty Promotion & Ranking',
  university_accreditation: 'University Accreditation & Quality Assurance',
  grant_funding_requirement: 'Grant / Funding Agency Requirement',
  personal_academic_file: 'Personal Academic & Research Portfolio',
  other: 'Other Institutional Requirement',
};

const INDEX_LABELS = {
  web_of_science: 'Web of Science',
  scopus: 'Scopus',
  aci: 'ACI',
  non_indexed: 'Non-indexed',
};

const TYPE_LABELS = {
  journal_article: 'Journal Article',
  book_chapter: 'Book Chapter',
  book: 'Book',
};

/** HTML-escapes a value so a title containing `<` cannot inject markup. */
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function formatIndexing(indexType) {
  const list = String(indexType || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  if (!list.length) return 'Peer-Reviewed / Institutional Index';
  return list.map((t) => INDEX_LABELS[t] || t).join(', ');
}

function formatDate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

/**
 * The values a template's placeholders resolve to, taken from one detailed
 * certificate row. The signatories and pickup location come off the row rather
 * than from current settings: a certificate records who signed it at the time
 * it was issued, and later edits to the settings must not rewrite history.
 */
function buildPlaceholderValues(cert) {
  const authorName = [
    cert.faculty_first_name,
    cert.faculty_middle_name ? `${cert.faculty_middle_name[0]}.` : '',
    cert.faculty_last_name,
  ].filter(Boolean).join(' ');

  const allAuthors = [authorName, cert.linked_co_authors, cert.external_co_authors]
    .filter(Boolean)
    .join(', ');

  const issued = cert.approved_at || cert.ready_at || cert.created_at;
  const issuedDate = issued ? new Date(issued) : new Date();

  return {
    certificate_id:         cert.certificate_id || '',
    author_name:            authorName,
    all_authors:            allAuthors,
    paper_title:            cert.publication_title || '',
    publication_type:       TYPE_LABELS[cert.publication_type] || cert.publication_type || '',
    journal_name:           cert.journal_name || '',
    publisher:              cert.publisher || '',
    volume_no:              cert.volume_no || '',
    issue_no:               cert.issue_no || '',
    isbn:                   cert.isbn || '',
    publication_year:       cert.publication_year || '',
    publication_date:       formatDate(cert.publication_date),
    indexing:               formatIndexing(cert.index_type),
    faculty_rank:           cert.faculty_rank || '',
    department:             cert.department_name || '',
    campus:                 cert.faculty_campus || '',
    purpose:                PURPOSE_LABELS[cert.purpose] || cert.purpose || '',
    issue_date:             formatDate(issued),
    issue_day:              String(issuedDate.getDate()),
    issue_month:            issuedDate.toLocaleString('en-US', { month: 'long' }),
    issue_year:             String(issuedDate.getFullYear()),
    director_name:          cert.director_name || '',
    director_title:         cert.director_title || '',
    head_of_research_name:  cert.head_of_research_name || '',
    head_of_research_title: cert.head_of_research_title || '',
    pickup_location:        cert.pickup_location || '',
  };
}

/**
 * Word splits a run whenever formatting changes, so `{{paper_title}}` typed in
 * a document often survives conversion as `{{paper_<em>title</em>}}`. Tags
 * inside a placeholder are dropped before substitution so the placeholder still
 * matches; tags everywhere else are left exactly as they are.
 */
function healSplitPlaceholders(html) {
  return html.replace(/\{\{[\s\S]{0,300}?\}\}/g, (match) => match.replace(/<[^>]*>/g, ''));
}

/**
 * Defence in depth. Mammoth emits a small, fixed subset of HTML and never a
 * script, but the input is a file from disk and this markup is injected into
 * the page, so the two things that could execute are removed regardless.
 */
function stripActiveContent(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son\w+\s*=\s*"[^"]*"/gi, '')
    .replace(/\son\w+\s*=\s*'[^']*'/gi, '')
    .replace(/javascript:/gi, '');
}

/**
 * Substitutes every `{{placeholder}}` in the template's HTML. An unknown
 * placeholder is left visible rather than blanked, so a typo in the uploaded
 * document shows up in the preview instead of silently producing an empty line
 * on a printed certificate.
 */
function renderTemplateHtml(html, values) {
  const healed = healSplitPlaceholders(stripActiveContent(String(html || '')));

  return healed.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (match, rawKey) => {
    const key = resolveKey(rawKey);
    if (!key || !Object.prototype.hasOwnProperty.call(values, key)) return match;
    return escapeHtml(values[key]);
  });
}

/** The placeholders a template uses that this system cannot fill. */
function unknownPlaceholders(html) {
  const found = new Set();
  const healed = healSplitPlaceholders(String(html || ''));
  for (const [, key] of healed.matchAll(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi)) {
    if (!resolveKey(key)) found.add(key);
  }
  return [...found];
}

module.exports = {
  TEMPLATE_PLACEHOLDERS,
  PLACEHOLDER_KEYS,
  PLACEHOLDER_ALIASES,
  resolveKey,
  buildPlaceholderValues,
  renderTemplateHtml,
  unknownPlaceholders,
  escapeHtml,
  healSplitPlaceholders,
  stripActiveContent,
};
