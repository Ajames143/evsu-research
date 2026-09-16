/**
 * The placeholder contract between an uploaded certificate template and the
 * data RMEO holds about a certificate.
 *
 * An office writes the certificate in Word and types a placeholder in square
 * brackets wherever a fact belongs — [Name], [Title], [Month and Year] — the
 * way the EVSU forms already mark their blanks. Templates written against the
 * earlier {{snake_case}} names keep working. Nothing here touches the database
 * or the filesystem: it says which name means which fact, and what each fact
 * is for one certificate row.
 */
const { CERTIFICATE_TYPES, PURPOSE_LABELS } = require('./certificate');

/**
 * Every placeholder a template may use: the canonical key, the bracket tag
 * shown to admins, and what it prints. Adding a row here is the only change
 * needed to offer a new field.
 */
const TEMPLATE_PLACEHOLDERS = [
  // The certificate holder
  { key: 'author_name',            tag: 'Name',                          label: 'Faculty member the certificate is issued to' },
  { key: 'faculty_rank',           tag: 'Academic Rank',                 label: 'Academic rank' },
  { key: 'department_college',     tag: 'Department, College',           label: 'Department and college' },
  { key: 'department',             tag: 'Department',                    label: 'Department only' },
  { key: 'college',                tag: 'College',                       label: 'College only' },
  { key: 'campus',                 tag: 'Campus',                        label: 'Campus' },

  // What is certified
  { key: 'title',                  tag: 'Title',                         label: 'Title of the paper, research, IP product or creative work' },
  { key: 'status',                 tag: 'Status',                        label: 'published, completed, on-going, filed, granted …' },
  { key: 'year',                   tag: 'Year',                          label: 'Year published, completed, started, filed or granted' },
  { key: 'co_authors',             tag: 'Co-Author Name',                label: 'Co-authors or co-proponents' },
  { key: 'co_author_departments',  tag: 'Co-Author Department, College', label: 'Departments of co-authors who hold an EVSU account' },
  { key: 'all_authors',            tag: 'All Authors',                   label: 'Certificate holder followed by co-authors' },

  // Publications
  { key: 'full_citation',          tag: 'Full Citation',                 label: 'APA-style citation of the paper' },
  { key: 'indexing',               tag: 'Indexing',                      label: 'Scopus, Web of Science, ACI …' },
  { key: 'publication_type',       tag: 'Publication Type',              label: 'Journal article, book chapter or book' },
  { key: 'journal_name',           tag: 'Journal',                       label: 'Journal name' },
  { key: 'publisher',              tag: 'Publisher',                     label: 'Publisher' },
  { key: 'volume_no',              tag: 'Volume',                        label: 'Volume number' },
  { key: 'issue_no',               tag: 'Issue',                         label: 'Issue number' },
  { key: 'isbn',                   tag: 'ISBN',                          label: 'ISBN' },
  { key: 'publication_date',       tag: 'Publication Date',              label: 'Full date of publication' },

  // Research projects (Completed / On-Going)
  { key: 'funding_source',         tag: 'Funding Source',                label: 'Source of funding' },
  { key: 'start_date',             tag: 'Start Date',                    label: 'Project start date' },
  { key: 'end_date',               tag: 'End Date',                      label: 'Project end or completion date' },

  // IP Products
  { key: 'ip_type',                tag: 'IP Type',                       label: 'Patent, utility model, copyright …' },
  { key: 'ip_application_no',      tag: 'Application No.',               label: 'IP application number' },
  { key: 'ip_registration_no',     tag: 'Registration No.',              label: 'IP registration number' },
  { key: 'ip_filing_date',         tag: 'Filing Date',                   label: 'Date the IP was filed' },
  { key: 'ip_grant_date',          tag: 'Grant Date',                    label: 'Date the IP was granted' },

  // Creative Work
  { key: 'venue',                  tag: 'Venue',                         label: 'Exhibit, venue or outlet of the creative work' },
  { key: 'event_date',             tag: 'Event Date',                    label: 'Date exhibited, performed or published' },

  // The certificate itself
  { key: 'purpose',                tag: 'Purpose',                       label: 'Stated purpose of the certification' },
  { key: 'day',                    tag: 'Day',                           label: 'Day of issue, e.g. 16th' },
  { key: 'month_and_year',         tag: 'Month and Year',                label: 'Month and year of issue, e.g. September 2026' },
  { key: 'issue_date',             tag: 'Date Issued',                   label: 'Full date of issue' },
  { key: 'certificate_id',         tag: 'Certificate ID',                label: 'Unique computer-generated certificate ID' },
  { key: 'certificate_type',       tag: 'Certificate Type',              label: 'Published, Completed, On-Going, IP Products or Creative Work' },
  { key: 'director_name',          tag: 'Director Name',                 label: 'Director signatory' },
  { key: 'director_title',         tag: 'Director Title',                label: 'Director signatory title' },
  { key: 'head_of_research_name',  tag: 'Head Name',                     label: 'Head of Research signatory' },
  { key: 'head_of_research_title', tag: 'Head Title',                    label: 'Head of Research signatory title' },
  { key: 'pickup_location',        tag: 'Pickup Location',               label: 'RMEO pickup location' },
];

const PLACEHOLDER_KEYS = TEMPLATE_PLACEHOLDERS.map(p => p.key);

/**
 * Names that still resolve but are not offered to anyone writing a new
 * template: the {{snake_case}} keys the settings screen used to advertise, and
 * the everyday wordings an office is likely to type instead of the listed tag.
 */
const PLACEHOLDER_ALIASES = {
  faculty_name: 'author_name',
  author: 'author_name',
  author_name: 'author_name',
  rank: 'faculty_rank',
  academic_rank: 'faculty_rank',
  'department and college': 'department_college',
  'college and department': 'department_college',
  paper: 'title',
  paper_title: 'title',
  'research title': 'title',
  publication_year: 'year',
  'co-author': 'co_authors',
  'co-authors': 'co_authors',
  'co author': 'co_authors',
  'co authors': 'co_authors',
  'co-author names': 'co_authors',
  'co-author department': 'co_author_departments',
  'co-author department and college': 'co_author_departments',
  citation: 'full_citation',
  'apa citation': 'full_citation',
  index: 'indexing',
  index_type: 'indexing',
  'indexed in': 'indexing',
  'month year': 'month_and_year',
  'month, year': 'month_and_year',
  date: 'issue_date',
  date_issued: 'issue_date',
  'certificate no.': 'certificate_id',
  head_of_research: 'head_of_research_name',
  head_name: 'head_of_research_name',
  director: 'director_name',
  // Kept with their original meanings for templates that already use them.
  issue_day: 'issue_day',
  issue_month: 'issue_month',
  issue_year: 'issue_year',
};

/** Lower-cased, underscores read as spaces, whitespace and commas tidied. */
function normalizeTag(raw) {
  return String(raw)
    .toLowerCase()
    .replace(/[_\s]+/g, ' ')
    .replace(/\s*,\s*/g, ', ')
    .trim();
}

const TAG_INDEX = new Map([
  ...TEMPLATE_PLACEHOLDERS.flatMap(p => [[normalizeTag(p.key), p.key], [normalizeTag(p.tag), p.key]]),
  ...Object.entries(PLACEHOLDER_ALIASES).map(([alias, key]) => [normalizeTag(alias), key]),
]);

/**
 * The canonical key a placeholder refers to, or null if it names nothing.
 *
 * Forms carry hints inside the blank itself — `[Purpose (e.g., IPCR)]`, or a
 * blank that is nothing but an example, `[(e.g., Scopus, ACI, Web of Science)]`.
 * The hint is dropped before matching, and a blank made only of indexing
 * examples is read as the indexing field.
 */
function resolveKey(rawTag) {
  const norm = normalizeTag(rawTag);
  if (TAG_INDEX.has(norm)) return TAG_INDEX.get(norm);

  const withoutHint = norm.replace(/\s*\(.*$/, '').trim();
  if (withoutHint && TAG_INDEX.has(withoutHint)) return TAG_INDEX.get(withoutHint);

  if (!withoutHint && /scopus|web of science|\baci\b|refereed/.test(norm)) return 'indexing';
  return null;
}

const INDEX_LABELS = {
  web_of_science: 'Web of Science',
  scopus: 'Scopus',
  aci: 'ACI',
  non_indexed: 'Non-indexed',
};

const PUBLICATION_TYPE_LABELS = {
  journal_article: 'Journal Article',
  book_chapter: 'Book Chapter',
  book: 'Book',
};

const IP_TYPE_LABELS = {
  patent: 'Patent',
  utility_model: 'Utility Model',
  industrial_design: 'Industrial Design',
  copyright: 'Copyright',
  trademark: 'Trademark',
  trade_secret: 'Trade Secret',
};

/** How a tech-transfer stage reads in "has a [Status] …". */
const IP_STAGE_STATUS = {
  ip_filed: 'filed',
  ip_granted: 'granted',
  licensed: 'licensed',
  deployed: 'deployed',
  adopted: 'adopted',
};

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

function yearOf(value) {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : String(d.getFullYear());
}

/** 1 → "1st", 12 → "12th", 22 → "22nd". */
function ordinal(n) {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`;
}

function joinPresent(parts, separator = ', ') {
  return [...new Set(parts.map(p => String(p ?? '').trim()).filter(Boolean))].join(separator);
}

/** "Maria Santos Dela Cruz" → "Dela Cruz, M. S." */
function apaName(first, middle, last) {
  const initials = [first, middle]
    .flatMap(n => String(n || '').split(/\s+/))
    .filter(Boolean)
    .map(n => `${n[0].toUpperCase()}.`)
    .join(' ');
  return [last, initials].filter(Boolean).join(', ');
}

/**
 * An APA 7 reference for a publication. The certificate holder's name is put
 * in APA form; co-authors are printed as recorded, since a free-text external
 * co-author cannot be reliably split into surname and initials.
 *
 * The closing period is left off: the forms set the citation mid-sentence
 * ("… (APA Style): [Full Citation], and is indexed in …"), where it would print
 * as "., and".
 */
function apaCitation(cert, year) {
  const authors = [
    apaName(cert.faculty_first_name, cert.faculty_middle_name, cert.faculty_last_name),
    ...[cert.linked_co_authors, cert.external_co_authors]
      .flatMap(list => String(list || '').split(','))
      .map(name => name.trim())
      .filter(Boolean),
  ].filter(Boolean);

  const byline = authors.length > 1
    ? `${authors.slice(0, -1).join(', ')}, & ${authors[authors.length - 1]}`
    : authors[0] || '';

  const title = String(cert.publication_title || '').trim().replace(/\.$/, '');
  let source = '';
  if (cert.journal_name) {
    source = cert.journal_name
      + (cert.volume_no ? `, ${cert.volume_no}` : '')
      + (cert.issue_no ? `(${cert.issue_no})` : '');
  } else if (cert.publisher) {
    source = cert.publisher;
  }

  return [
    byline && `${byline} (${year || 'n.d.'}).`,
    title && `${title}.`,
    source,
  ].filter(Boolean).join(' ').replace(/\.$/, '');
}

/** The certified record's title, status wording and year, by certificate type. */
function describeSubject(type, cert) {
  switch (type) {
    case 'completed':
      return {
        title: cert.proposal_title,
        status: 'completed',
        year: yearOf(cert.proposal_completed_at) || yearOf(cert.proposal_end_date) || cert.proposal_cycle_year,
      };
    case 'ongoing':
      return {
        title: cert.proposal_title,
        status: 'on-going',
        year: yearOf(cert.proposal_start_date) || cert.proposal_cycle_year,
      };
    case 'ip_products':
      return {
        title: cert.tech_transfer_title,
        status: IP_STAGE_STATUS[cert.ip_stage] || 'filed',
        year: yearOf(cert.ip_grant_date) || yearOf(cert.ip_filing_date),
      };
    case 'cw':
      return {
        title: cert.creative_work_title,
        status: 'completed',
        year: yearOf(cert.creative_work_date),
      };
    default:
      return {
        title: cert.publication_title,
        status: 'published',
        year: cert.publication_year || yearOf(cert.publication_date),
      };
  }
}

/**
 * The values a template's placeholders resolve to, taken from one detailed
 * certificate row. The signatories and pickup location come off the row rather
 * than from current settings: a certificate records who signed it at the time
 * it was issued, and later edits to the settings must not rewrite history.
 *
 * Every key is always present, empty when the certificate's record does not
 * carry that fact, so a Published template field never prints on an IP
 * certificate as a stray placeholder.
 */
function buildPlaceholderValues(cert = {}) {
  const type = CERTIFICATE_TYPES[cert.certificate_type] ? cert.certificate_type : 'published';
  const isPublished = type === 'published';
  const isProject = type === 'completed' || type === 'ongoing';

  const authorName = joinPresent([
    cert.faculty_first_name,
    cert.faculty_middle_name ? `${cert.faculty_middle_name[0]}.` : '',
    cert.faculty_last_name,
  ], ' ');

  const coAuthors = isPublished
    ? joinPresent([cert.linked_co_authors, cert.external_co_authors])
    : isProject ? String(cert.proposal_co_authors || '') : '';

  const coAuthorDepartments = isPublished
    ? cert.linked_co_author_departments
    : isProject ? cert.proposal_co_author_departments : '';

  const subject = describeSubject(type, cert);

  const issued = cert.approved_at || cert.ready_at || cert.created_at;
  const issuedDate = issued ? new Date(issued) : new Date();
  const issueMonth = issuedDate.toLocaleString('en-US', { month: 'long' });

  const values = {
    author_name:            authorName,
    faculty_rank:           cert.faculty_rank || '',
    department_college:     joinPresent([cert.department_name, cert.department_college]),
    department:             cert.department_name || '',
    college:                cert.department_college || '',
    campus:                 cert.faculty_campus || '',

    title:                  subject.title || '',
    status:                 subject.status,
    year:                   String(subject.year || ''),
    co_authors:             coAuthors,
    co_author_departments:  coAuthorDepartments || '',
    all_authors:            joinPresent([authorName, coAuthors]),

    full_citation:          isPublished ? apaCitation(cert, subject.year) : '',
    indexing:               isPublished ? formatIndexing(cert.index_type) : '',
    publication_type:       PUBLICATION_TYPE_LABELS[cert.publication_type] || cert.publication_type || '',
    journal_name:           cert.journal_name || '',
    publisher:              cert.publisher || '',
    volume_no:              cert.volume_no || '',
    issue_no:               cert.issue_no || '',
    isbn:                   cert.isbn || '',
    publication_date:       formatDate(cert.publication_date),

    funding_source:         cert.funding_source || '',
    start_date:             formatDate(cert.proposal_start_date),
    end_date:               formatDate(cert.proposal_completed_at || cert.proposal_end_date),

    ip_type:                IP_TYPE_LABELS[cert.ip_type] || cert.ip_type || '',
    ip_application_no:      cert.ip_application_no || '',
    ip_registration_no:     cert.ip_registration_no || '',
    ip_filing_date:         formatDate(cert.ip_filing_date),
    ip_grant_date:          formatDate(cert.ip_grant_date),

    venue:                  cert.creative_work_venue || '',
    event_date:             formatDate(cert.creative_work_date),

    purpose:                PURPOSE_LABELS[cert.purpose] || cert.purpose || '',
    day:                    ordinal(issuedDate.getDate()),
    month_and_year:         `${issueMonth} ${issuedDate.getFullYear()}`,
    issue_date:             formatDate(issuedDate),
    issue_day:              String(issuedDate.getDate()),
    issue_month:            issueMonth,
    issue_year:             String(issuedDate.getFullYear()),
    certificate_id:         cert.certificate_id || '',
    certificate_type:       CERTIFICATE_TYPES[type].label,
    director_name:          cert.director_name || '',
    director_title:         cert.director_title || '',
    head_of_research_name:  cert.head_of_research_name || '',
    head_of_research_title: cert.head_of_research_title || '',
    pickup_location:        cert.pickup_location || '',
  };

  return values;
}

module.exports = {
  TEMPLATE_PLACEHOLDERS,
  PLACEHOLDER_KEYS,
  PLACEHOLDER_ALIASES,
  normalizeTag,
  resolveKey,
  buildPlaceholderValues,
  apaCitation,
  ordinal,
};
