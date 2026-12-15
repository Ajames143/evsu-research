/* ============================================================
   Shared Constants — RMEIMS
   Single source of truth for status maps, role labels, colors.
   ============================================================ */

export const STATUS_LABELS = {
  draft: 'Draft',
  submitted: 'Submitted',
  under_review: 'Under Review',
  approved: 'Approved – For In-House Review',
  revision: 'Revision',
  ongoing: 'Ongoing',
  completed: 'Completed',
};

export const STATUS_COLORS = {
  draft: '#6B7280',
  submitted: '#3B82F6',
  under_review: '#F59E0B',
  approved: '#10B981',
  revision: '#F97316',
  ongoing: '#06B6D4',
  completed: '#8B5CF6',
};

/**
 * The shapes a publication can take. Each carries its own bibliographic
 * fields — journal name / volume / issue for an article, publisher for a
 * chapter, publisher + ISBN for a book, conference name / date / location +
 * publisher for proceedings; the form and the API agree on these keys.
 */
export const PUBLICATION_TYPES = {
  journal_article: 'Journal Article',
  book_chapter: 'Edited Book Chapter',
  book: 'Book',
  conference_proceedings: 'Conference Proceedings',
};

/**
 * What happened to a publication after it was published — a second fact about
 * the row, alongside its status, which is always Completed. A paper is
 * "completed, and technology transferred", never one instead of the other.
 */
// Where a paper is on its way to publication; only Published counts (migration 090).
export const PUBLICATION_STATUSES = {
  not_submitted: 'Not Submitted',
  submitted: 'Submitted',
  under_review: 'Under Review',
  revision: 'Revision',
  accepted: 'Accepted',
  published: 'Published',
};

export const PUBLICATION_UTILIZATIONS = {
  none: 'Not yet utilized',
  technology_transfer: 'Technology Transferred',
  commercialized: 'Commercialized',
};

export const PUBLICATION_INDEX_TYPES = {
  web_of_science: 'Web of Science',
  scopus: 'Scopus',
  aci: 'ASEAN Citation Index',
  peer_reviewed_journal: 'Peer Reviewed Journal',
  non_indexed: 'Non-indexed',
};

export const PUBLICATION_INDEX_COLORS = {
  web_of_science: { bg: 'var(--color-info-light)', color: 'var(--color-info)' },
  scopus: { bg: 'var(--color-success-light)', color: 'var(--color-success)' },
  aci: { bg: 'var(--color-accent-light)', color: 'var(--color-accent)' },
  peer_reviewed_journal: { bg: 'var(--color-info-light)', color: 'var(--color-info)' },
  non_indexed: { bg: 'var(--border-color-subtle)', color: 'var(--text-muted)' },
};

/**
 * A publication can be indexed in several databases at once (Scopus + Web of
 * Science, typically), so the API stores `index_type` as a comma-separated
 * list. Everything that renders it goes through here so a single value and a
 * combination are handled the same way.
 */
export function parseIndexTypes(value) {
  if (Array.isArray(value)) return value.filter(Boolean);
  return String(value || '').split(',').map(v => v.trim()).filter(Boolean);
}

/**
 * Tick or untick one index. Indexes combine, except Non-indexed: it stands
 * alone, so picking it clears the rest and picking a real index clears it.
 * Unticking the last index falls back to Non-indexed rather than nothing.
 */
export function toggleIndexType(selected, key) {
  if (key === 'non_indexed') return ['non_indexed'];
  const next = (selected.includes(key) ? selected.filter(t => t !== key) : [...selected, key])
    .filter(t => t !== 'non_indexed');
  return next.length ? next : ['non_indexed'];
}

/**
 * A proposal is overdue when its end date has passed while it's still
 * approved/ongoing — completed/rejected/etc. proposals are never overdue.
 */
export function isProposalOverdue(proposal) {
  if (!proposal?.end_date) return false;
  if (!['approved', 'ongoing'].includes(proposal.stage)) return false;
  return new Date(proposal.end_date) < new Date();
}

/**
 * Roles that see institution-wide figures rather than only their own records.
 * Mirrors server/utils/scope.js OVERSIGHT_ROLES.
 */
export const OVERSIGHT_ROLES = ['admin', 'coordinator', 'staff', 'director', 'executive'];

/**
 * Two-series chart colors. Validated for colorblind separation and 3:1 contrast
 * against the white card surface — the darker brand maroon (--color-primary)
 * fails the contrast band when used as a fill, so bars use these steps instead.
 */
export const CHART_SERIES = {
  primary: '#A81D25',
  success: '#0F9D63',
  track: '#EDE9E2',
};

export const ROLE_LABELS = {
  admin: 'Admin (RMEO)',
  faculty: 'Faculty',
  coordinator: 'Research Coordinator',
  staff: 'Staff',
  director: 'Director',
  external_reviewer: 'External Reviewer',
  executive: 'Executive',
  ethics_reviewer: 'Ethics Committee Reviewer',
  monitoring_viewer: 'Monitoring and Evaluation Officer',
};

export const ADMIN_POSITION_LABELS = {
  head: 'Head',
  rmeo: 'RMEO',
};

export const AVATAR_COLORS = [
  '#8B1218', '#1E3A8A', '#D97706', '#059669', '#7C3AED',
  '#DB2777', '#0891B2', '#65A30D', '#DC2626', '#0D9488',
];

export const PROPOSAL_FILTER_CHIPS = [
  { key: '', label: 'All' },
  { key: 'draft', label: 'Draft' },
  { key: 'submitted', label: 'Pending Review' },
  { key: 'under_review', label: 'Under Review' },
  { key: 'approved', label: 'Approved' },
  { key: 'revision', label: 'Revision' },
  { key: 'ongoing', label: 'Ongoing' },
  { key: 'completed', label: 'Completed' },
];

/* ── Submission workflow (Proposals vs Complete Papers) ──────────────────
   Mirrors server/constants/workflow.js — keep both in sync. */

export const SUBMISSION_TYPES = {
  proposal: 'Proposal Hearing',
  complete_paper: 'In-House Review',
};

/** What a single record is called (breadcrumbs); SUBMISSION_TYPES names its review track. */
// Stages in which faculty may not edit a record's details: from submission until
// ORME decides, and once it is closed. Mirrors FACULTY_LOCKED_STAGES in server/domain/proposal.js.
export const FACULTY_LOCKED_STAGES = ['submitted', 'research_hearing', 'in_house_review', 'review_completed', 'deferred', 'rejected', 'terminated'];
export const isFacultyEditLocked = (user, record) =>
  user?.role === 'faculty' && FACULTY_LOCKED_STAGES.includes(record?.stage);

export const recordTypeLabel = (type) => (type === 'complete_paper' ? SUBMISSION_TYPES.complete_paper : 'Proposal');

/**
 * Cycle years offered on every submission form and on Call for Proposals:
 * next year back to 2020. A saved year outside that range is kept as an
 * option so editing never drops it.
 */
const FIRST_CYCLE_YEAR = 2020;

export function cycleYearOptions(savedYear) {
  const next = new Date().getFullYear() + 1;
  const years = Array.from({ length: next - FIRST_CYCLE_YEAR + 1 }, (_, i) => next - i);
  const saved = Number(savedYear);
  return saved && !years.includes(saved) ? [saved, ...years] : years;
}

export const QUARTERS = {
  1: '1st Quarter',
  2: '2nd Quarter',
  3: '3rd Quarter',
  4: '4th Quarter',
};

// The one place the Proposal vs Complete Paper tracks diverge.
export const REVIEW_STAGE_BY_TYPE = {
  proposal: 'research_hearing',
  complete_paper: 'in_house_review',
};

// Stage names follow the RMEIMS Version 1 spec; the stored codes did not change
// (see server/constants/workflow.js). A complete paper names some stages
// differently — use stageLabel(stage, submissionType) where the type is known.
export const STAGE_LABELS = {
  draft: 'Draft',
  submitted: 'Submitted',
  research_hearing: 'For Research Hearing',
  in_house_review: 'In-House Review',
  review_completed: 'Hearing Completed',
  presented: 'Presented',
  published: 'Published',
  presented_published: 'Presented & Published',
  revision: 'For Revision',
  deferred: 'Deferred',
  approved: 'Approved – For In-House Review',
  ongoing: 'Ongoing',
  completed: 'Completed',
  rejected: 'Not Approved',
  suspended: 'Suspended',
  terminated: 'Terminated',
};

// Implementation status of approved research (server/domain/implementationStatus.js).
export const IMPLEMENTATION_STATUS = {
  not_started: { label: 'Not Started', tone: 'muted' },
  on_schedule: { label: 'Ongoing – On Schedule', tone: 'success' },
  delayed: { label: 'Ongoing – Delayed', tone: 'warning' },
  due_soon: { label: 'Due Soon', tone: 'warning' },
  past_due: { label: 'Past Due', tone: 'danger' },
  completed: { label: 'Completed', tone: 'success' },
  suspended: { label: 'Suspended', tone: 'warning' },
  terminated: { label: 'Terminated', tone: 'danger' },
};

const PAPER_STAGE_LABELS = {
  // Saved but not yet accepted by ORME, so not finished research yet.
  draft: 'Saved',
  review_completed: 'Review Completed',
  completed: 'Accepted as Completed Research',
  rejected: 'Not Accepted',
};

// The research Status filter's buckets (ResearchStatusDropdown, OngoingResearch).
// A complete paper's Status badge names its bucket, so the badge and the filter
// that finds it always read the same.
export const RESEARCH_STATUS_LABELS = {
  draft: 'Draft',
  submitted: 'Submitted',
  under_review: 'Under Hearing / Review',
  approved: 'Approved – For In-House Review',
  ongoing: 'Ongoing',
  completed: 'Completed',
  rejected: 'Not Approved',
  presented: 'Presented',
  published: 'Published',
  presented_published: 'Presented & Published',
};

const RESEARCH_STATUS_BUCKET = {
  research_hearing: 'under_review', in_house_review: 'under_review', review_completed: 'under_review',
  deferred: 'under_review', revision: 'under_review',
  // Approved stays Approved: a proposal is Ongoing once it is marked Ongoing.
  suspended: 'ongoing',
  terminated: 'rejected',
};

/** The Status a research row shows: research_status from the server, else its display stage. */
export function researchStatusOf(row) {
  return row?.research_status ?? row?.display_stage ?? row?.stage;
}

/**
 * A complete paper still with ORME (submitted, at hearing or review, deferred or
 * returned). It is not accepted yet, so it shows no Presented or Published tag.
 * Mirrors PAPER_IN_REVIEW_STAGES in server/domain/proposalFilters.js.
 */
export const PAPER_IN_REVIEW_STAGES = ['submitted', 'research_hearing', 'in_house_review', 'review_completed', 'deferred', 'revision'];
export function isPaperInReview(row) {
  return row?.submission_type === 'complete_paper' && PAPER_IN_REVIEW_STAGES.includes(row.stage);
}

export function researchStatusLabel(stage) {
  return RESEARCH_STATUS_LABELS[RESEARCH_STATUS_BUCKET[stage] || stage] || stageLabel(stage);
}

export function stageLabel(stage, submissionType) {
  if (submissionType === 'complete_paper' && PAPER_STAGE_LABELS[stage]) return PAPER_STAGE_LABELS[stage];
  return STAGE_LABELS[stage] || stage;
}

export const STAGE_COLORS = {
  draft: '#6B7280',
  submitted: '#EF4444',
  research_hearing: '#F59E0B',
  in_house_review: '#F59E0B',
  review_completed: '#F59E0B',
  revision: '#F97316',
  deferred: '#A855F7',
  rejected: '#B85050',
  suspended: '#D97706',
  terminated: '#6B7280',
  approved: '#10B981',
  ongoing: '#06B6D4',
  completed: '#8B5CF6',
};

// Ordered stage stepper per submission type.
export const PROPOSAL_TRACKS = {
  proposal: ['draft', 'submitted', 'research_hearing', 'approved', 'ongoing', 'completed'],
  // An accepted complete paper is completed research — no implementation phase.
  complete_paper: ['draft', 'submitted', 'in_house_review', 'completed'],
};

export const STAGE_FILTER_CHIPS = [
  { key: '', label: 'All' },
  { key: 'research_hearing', label: 'For Research Hearing' },
  { key: 'in_house_review', label: 'For In-House Review' },
  { key: 'deferred', label: 'Deferred' },
  { key: 'ongoing', label: 'Ongoing' },
  { key: 'completed', label: 'Completed' },
];

// The 17 UN Sustainable Development Goals, drilling down Goal -> Target ->
// Indicator to match the real EVSU form (pick exactly one of each, not a
// flat multi-select). Only SDG 1's targets/indicators are populated so far —
// the rest are filled in as their form pages are provided. `number`/`label`
// stay flat fields so existing lookups (e.g. ProposalDetail's SDG chip) keep
// working unchanged.
export const SDG_LIST = [
  {
    number: 1, label: 'No Poverty', targets: [
      {
        code: '1.1', text: 'By 2030, eradicate extreme poverty for all people everywhere, currently measured as people living on less than $1.25 a day',
        indicators: [{ code: '1.1.1', text: 'Proportion of the population living below the international poverty line by sex, age, employment status and geographic location (urban/rural)' }]
      },
      { code: '1.2', text: 'By 2030, reduce at least by half the proportion of men, women and children of all ages living in poverty in all its dimensions according to national definitions', indicators: [] },
      { code: '1.3', text: 'Implement nationally appropriate social protection systems and measures for all, including floors, and by 2030 achieve substantial coverage of the poor and the vulnerable', indicators: [] },
      { code: '1.4', text: 'By 2030, ensure that all men and women, in particular the poor and the vulnerable, have equal rights to economic resources, as well as access to basic services, ownership and control over land and other forms of property, inheritance, natural resources, appropriate new technology and financial services, including microfinance', indicators: [] },
      { code: '1.5', text: 'By 2030, build the resilience of the poor and those in vulnerable situations and reduce their exposure and vulnerability to climate-related extreme events and other economic, social and environmental shocks and disasters', indicators: [] },
      { code: '1.a', text: 'Ensure significant mobilization of resources from a variety of sources, including through enhanced development cooperation, in order to provide adequate and predictable means for developing countries, in particular least developed countries, to implement programmes and policies to end poverty in all its dimensions', indicators: [] },
      { code: '1.b', text: 'Create sound policy frameworks at the national, regional and international levels, based on pro-poor and gender sensitive development strategies, to support accelerated investment in poverty eradication actions', indicators: [] },
    ]
  },
  { number: 2, label: 'Zero Hunger', targets: [] },
  { number: 3, label: 'Good Health and Well-being', targets: [] },
  { number: 4, label: 'Quality Education', targets: [] },
  { number: 5, label: 'Gender Equality', targets: [] },
  { number: 6, label: 'Clean Water and Sanitation', targets: [] },
  { number: 7, label: 'Affordable and Clean Energy', targets: [] },
  { number: 8, label: 'Decent Work and Economic Growth', targets: [] },
  { number: 9, label: 'Industry, Innovation and Infrastructure', targets: [] },
  { number: 10, label: 'Reduced Inequality', targets: [] },
  { number: 11, label: 'Sustainable Cities and Communities', targets: [] },
  { number: 12, label: 'Responsible Consumption and Production', targets: [] },
  { number: 13, label: 'Climate Action', targets: [] },
  { number: 14, label: 'Life Below Water', targets: [] },
  { number: 15, label: 'Life On Land', targets: [] },
  { number: 16, label: 'Peace, Justice, and Strong Institutions', targets: [] },
  { number: 17, label: 'Partnerships for the Goals', targets: [] },
];

// EVSU campuses — superseded by the admin-managed campuses table
// (migration 069). Kept as the seed list and as the fallback the
// useOrgUnits hook falls back to when the API is unreachable; screens read
// the live list from that hook instead of importing this.
export const CAMPUS_OPTIONS = ['Main', 'Burauen', 'Carigara', 'Dulag', 'Ormoc', 'Tanauan'];

// Host schools — same story as CAMPUS_OPTIONS: seed and offline fallback for
// the admin-managed schools table.
export const SCHOOL_OPTIONS = [
  'School of Technology',
  'School of Arts & Science',
  'School of Engineering',
  'School of Education',
  'School of Architecture & Allied Machine',
  'School of Accountancy Management & Entrepreneurship',
];

export const HIGHEST_DEGREES = [
  'Bachelor’s Degree',
  'Master’s Degree',
  'Doctor of Philosophy (PhD)',
  'Doctor of Education (EdD)',
  'Doctor of Management (DM)',
  'Doctor of Information Technology (DIT)',
  'Doctor of Business Administration (DBA)',
  'Doctor of Public Administration (DPA)',
];

// Academic ranks — mirrors server/constants/workflow.js ACADEMIC_RANKS.
export const ACADEMIC_RANKS = [
  'Instructor I', 'Instructor II', 'Instructor III',
  'Assistant Professor I', 'Assistant Professor II', 'Assistant Professor III', 'Assistant Professor IV',
  'Associate Professor I', 'Associate Professor II', 'Associate Professor III', 'Associate Professor IV', 'Associate Professor V',
  'Professor I', 'Professor II',
];

export const CLUSTER_OPTIONS = [
  'Science, Technology, Engineering, Agri-Fisheries and Mathematics',
  'Education, Humanities and the Arts',
  'Environmental Science, Health, and Community Development',
  'Policy Studies, Economics, and Laws',
  'Interior Design, Architecture, and Urban Planning',
];

export const PRIORITY_AGENDA_OPTIONS = [
  'Poverty Reduction',
  'Food Security',
  'Nutrition and Health',
  'Climate Change Adaptation and Disaster Mitigation Management',
  'Inclusive Economic Growth',
  'Good Governance and Public Resource Management',
  'Human Capital Development',
  'Gender and Development',
  '"Waray" Culture and Arts',
  'Education (to be proposed in URDE Council)',
];

// *Required information needed by DOST Survey on R&D Expenditure & Human
// Resources (Public Higher Education Sector)
export const SOCIOECONOMIC_OBJECTIVE_OPTIONS = [
  'Exploration and Exploitation of the Earth',
  'Environment',
  'Exploration and Exploitation of Space',
  'Transport, Telecommunication and the Other Infrastructure',
  'Energy',
  'Industrial Production and Technology',
  'Health',
  'Agriculture',
  'Education',
  'Culture, Recreation, Religion, and Mass Media',
  'Political and Social Systems, Structures and Processes',
  'Defense',
  'Information and Communication and Technology',
  'Disaster Risk Reduction and Climate Change',
];

/**
 * The five DOST Survey sources of funding, as the EVSU In-House Review
 * Submission form asks them. The key is what proposal_dost_entries
 * .source_of_funding stores, and each has a matching
 * funding_amount_<key> column holding the PHP figure.
 */
export const FUNDING_SOURCE_LABELS = {
  institution: "Institution's Own Funds",
  other_gov: 'Other Government Funds',
  private: 'Private Funds',
  foreign: 'Foreign Funds',
  other_sources: 'Other Sources',
};

export const REVIEW_FILTERS = [
  { key: 'all', label: 'All Pending' },
  { key: 'submitted', label: 'Submitted' },
  { key: 'under_review', label: 'Under Review' },
];

export const REVIEW_DECISIONS = [
  { key: 'approve', label: 'Approve', icon: 'fa-check', btnClass: 'btn--success' },
  { key: 'revise', label: 'Request Revision', icon: 'fa-rotate-left', btnClass: 'btn--warning' },
];

// The outcome ORME records after a hearing/review held outside the system.
// labelFor overrides the label on a complete paper.
export const STATUS_ACTIONS = [
  { key: 'complete_review', label: 'Mark Hearing Completed', paperLabel: 'Mark Review Completed', icon: 'fa-clipboard-check', className: 'btn--ghost' },
  { key: 'approve', label: 'Approve', paperLabel: 'Accept as Completed Research', icon: 'fa-check', className: 'btn--success' },
  { key: 'revise', label: 'For Revision', icon: 'fa-rotate-left', className: 'btn--warning' },
  { key: 'defer', label: 'Defer', icon: 'fa-clock', className: 'btn--ghost' },
  { key: 'reject', label: 'Not Approved', paperLabel: 'Not Accepted', icon: 'fa-xmark', className: 'btn--danger' },
  { key: 'reopen', label: 'Reopen for Revision', icon: 'fa-folder-open', className: 'btn--ghost' },
  { key: 'suspend', label: 'Suspend', icon: 'fa-circle-pause', className: 'btn--warning' },
  { key: 'resume', label: 'Resume', icon: 'fa-circle-play', className: 'btn--primary' },
  { key: 'terminate', label: 'Terminate', icon: 'fa-circle-stop', className: 'btn--danger' },
  { key: 'ongoing', label: 'Mark Ongoing', icon: 'fa-spinner', className: 'btn--primary' },
  { key: 'completed', label: 'Mark Completed', icon: 'fa-flag-checkered', className: 'btn--success' },
];

// Advisory recommendation an individual reviewer records on a score sheet.
// Distinct from a panel decision — a recommendation moves nothing.
export const REVIEW_RECOMMENDATIONS = {
  approve: { label: 'Recommend approval', color: 'var(--color-success)', icon: 'fa-check' },
  revise: { label: 'Recommend revision', color: 'var(--color-warning)', icon: 'fa-rotate-left' },
};

export const ASSIGNMENT_STATUS = {
  pending: { label: 'Awaiting your review', color: 'var(--color-warning)' },
  submitted: { label: 'Submitted', color: 'var(--color-success)' },
  declined: { label: 'Declined', color: 'var(--text-muted)' },
  // A pending seat on a submission ORME already decided (server reviewService).
  concluded: { label: 'Concluded', color: 'var(--text-muted)' },
};

export const PERMISSIONS = {
  admin: ['*'],
  coordinator: ['proposals.*', 'reviews.*', 'reports.*', 'faculty.view', 'progress.*', 'publications.*', 'notifications.*', 'settings.*',
    'outcomes.*', 'budget.*', 'ethics.*', 'dissemination.*', 'policies.*',
    'tech_transfer.*', 'commercialization.*'],
  faculty: ['proposals.create', 'proposals.view', 'proposals.edit_own', 'progress.add_own', 'publications.create', 'publications.view', 'publications.edit_own', 'notifications.*', 'settings.*', 'faculty.view',
    'outcomes.view', 'outcomes.create_own', 'outcomes.edit_own',
    'budget.view_own', 'budget.create_own',
    'ethics.view_own', 'ethics.submit_own',
    'dissemination.view', 'dissemination.create_own', 'dissemination.edit_own',
    'policies.view',
    'tech_transfer.view_own', 'tech_transfer.create_own', 'tech_transfer.edit_own',
    'commercialization.view_own', 'commercialization.create_own', 'commercialization.edit_own'],
  staff: ['proposals.view', 'reports.view', 'faculty.view', 'progress.view', 'publications.view', 'notifications.*', 'settings.*',
    'outcomes.view', 'budget.view', 'ethics.view', 'dissemination.view', 'policies.view',
    'tech_transfer.view', 'commercialization.view'],
  director: ['proposals.view', 'reports.*', 'dashboard.view', 'faculty.view', 'publications.view', 'notifications.*', 'settings.*',
    'outcomes.view', 'budget.view', 'ethics.view', 'dissemination.view', 'policies.view',
    'tech_transfer.view', 'commercialization.view'],
  // University management: dashboards, reports and research records, read-only.
  executive: ['proposals.view', 'reports.view', 'dashboard.view', 'publications.view', 'notifications.*', 'settings.*',
    'dissemination.view', 'policies.view', 'tech_transfer.view', 'commercialization.view'],
  ethics_reviewer: ['ethics.view_assigned', 'ethics.decide_assigned', 'notifications.*', 'settings.*'],
  monitoring_viewer: ['monitoring.view'],
};

// ── Policy register (server/routes/policies.js) ──────────────────────────────
// Keys must stay in step with DOC_TYPES / STATUSES there — the API rejects
// anything outside those lists and silently falls back to the default.
export const POLICY_TYPES = {
  policy: 'Policy',
  guideline: 'Guideline',
  memorandum: 'Memorandum',
  circular: 'Circular',
  manual: 'Manual',
};

export const POLICY_STATUS_LABELS = {
  draft: 'Draft',
  active: 'In Effect',
  superseded: 'Superseded',
  archived: 'Archived',
};

export const POLICY_STATUS_COLORS = {
  draft: { bg: 'var(--bg-tertiary)', color: 'var(--text-muted)' },
  active: { bg: 'var(--color-success-light)', color: 'var(--color-success)' },
  superseded: { bg: 'var(--color-warning-light)', color: 'var(--color-warning)' },
  archived: { bg: 'var(--bg-tertiary)', color: 'var(--text-muted)' },
};

// ── Technology transfer (server/routes/techTransfer.js) ──────────────────────
// The API rejects anything outside these lists rather than defaulting, so keys
// must stay in step with VALID_STAGES / VALID_IP_TYPES / VALID_MODES there.
export const TECH_TRANSFER_STAGES = {
  potential: 'Potential',
  for_assessment: 'For Assessment',
  ready_for_transfer: 'Ready for Transfer',
  partner_identified: 'Partner Identified',
  transferred: 'Transferred',
  utilized: 'Utilized',
};

// Ordered as the pipeline runs, for the stage tracker on the card.
export const TECH_TRANSFER_STAGE_ORDER = [
  'potential', 'for_assessment', 'ready_for_transfer', 'partner_identified', 'transferred', 'utilized',
];

// The IP pipeline, tracked alongside the transfer (tech_transfers.ip_status).
export const IP_STATUSES = {
  none: 'Not applicable / none yet',
  potential: 'Potential IP Identified',
  referred: 'Referred to Innovation Office',
  assessment: 'IP Assessment',
  application_prepared: 'Application Prepared',
  filed: 'Filed',
  granted: 'Registered/Granted',
};

export const IP_TYPES = {
  patent: 'Patent',
  utility_model: 'Utility Model',
  industrial_design: 'Industrial Design',
  copyright: 'Copyright',
  trademark: 'Trademark',
  trade_secret: 'Trade Secret',
};

export const TRANSFER_MODES = {
  license: 'License',
  assignment: 'Assignment',
  joint_venture: 'Joint Venture',
  mou: 'MOU',
  non_commercial_adoption: 'Non-commercial Adoption',
};

export const PARTNER_TYPES = {
  industry: 'Industry',
  lgu: 'LGU',
  ngo: 'NGO',
  academic: 'Academic',
  government: 'Government',
  cooperative: 'Cooperative',
};

export const TECH_TRANSFER_STATUS = {
  active: 'Active',
  completed: 'Completed',
  terminated: 'Terminated',
};

export const TECH_TRANSFER_STATUS_COLORS = {
  active: { bg: 'var(--color-success-light)', color: 'var(--color-success)' },
  completed: { bg: 'var(--bg-tertiary)', color: 'var(--text-muted)' },
  terminated: { bg: 'var(--color-danger-light)', color: 'var(--color-danger)' },
};

// ── Commercialization (server/routes/commercialization.js) ───────────────────
export const COMMERCIALIZATION_STAGES = {
  potential: 'Potential',
  under_assessment: 'Under Assessment',
  market_validation: 'Business/Market Validation',
  licensed: 'Licensed',
  commercialized: 'Commercialized',
  discontinued: 'Discontinued',
};

export const COMMERCIALIZATION_STAGE_COLORS = {
  potential: { bg: 'var(--bg-tertiary)', color: 'var(--text-muted)' },
  under_assessment: { bg: 'var(--color-warning-light)', color: 'var(--color-warning)' },
  market_validation: { bg: 'var(--color-warning-light)', color: 'var(--color-warning)' },
  licensed: { bg: 'var(--color-success-light)', color: 'var(--color-success)' },
  commercialized: { bg: 'var(--color-success-light)', color: 'var(--color-success)' },
  discontinued: { bg: 'var(--color-danger-light)', color: 'var(--color-danger)' },
};

// ── Conference presentations (server/routes/dissemination.js) ───────────────
// The reach of a presentation. Kept in the canonical order rather than
// alphabetical, so the select reads as a ladder.
// Where a conference paper is; only Presented or later counts (migration 090).
export const CONFERENCE_STATUSES = {
  not_submitted: 'Not Submitted',
  submitted: 'Submitted',
  accepted: 'Accepted',
  presented: 'Presented',
  published_in_proceedings: 'Published in Proceedings',
};

export const PRESENTATION_TYPES = {
  regional: 'Regional',
  national: 'National',
  international: 'International',
};

export const PRESENTATION_TYPE_COLORS = {
  regional: { bg: 'var(--bg-tertiary)', color: 'var(--text-muted)' },
  national: { bg: 'var(--color-warning-light)', color: 'var(--color-warning)' },
  international: { bg: 'var(--color-success-light)', color: 'var(--color-success)' },
};

// The four documents a presented paper carries, in the order they are filed.
// The keys are the multipart field names the upload endpoint expects.
export const PRESENTATION_DOC_TYPES = {
  abstract: 'Abstract',
  acceptance: 'Acceptance',
  travel_authority: 'Authority to Travel / Approval',
  certificate: 'Certificate of Presentation',
};

// Not everyone files the four separately — a scanned packet is often one PDF.
// This is that alternative: a single file standing in for all four, kept out of
// PRESENTATION_DOC_TYPES so the four slots stay four.
export const PRESENTATION_COMBINED_DOC = {
  key: 'combined',
  label: 'All Documents (Single PDF)',
};

/** Label for any presentation document slot, the combined one included. */
export const presentationDocLabel = (key) =>
  key === PRESENTATION_COMBINED_DOC.key
    ? PRESENTATION_COMBINED_DOC.label
    : PRESENTATION_DOC_TYPES[key] || key;

// Intended next steps for a study. These are plans, not completed outputs;
// selecting one must never make the corresponding output appear as recorded.
export const WAYS_FORWARD_OPTIONS = [
  { value: 'publication', label: 'Publication', icon: 'fa-book-open', description: 'Journal article, book chapter, or proceedings paper' },
  { value: 'policy_utilization', label: 'Policy Development / Utilization', icon: 'fa-gavel', description: 'Policy brief, recommendation, adoption, or implementation' },
  { value: 'conference_presentation', label: 'Conference Presentation', icon: 'fa-microphone', description: 'Regional, national, or international presentation' },
  { value: 'technology_transfer', label: 'Technology Transfer / IP', icon: 'fa-lightbulb', description: 'Patent, licensing, adoption, or technology transfer' },
  { value: 'commercialization', label: 'Commercialization', icon: 'fa-store', description: 'Product development, market launch, or spinoff' },
  { value: 'external_funding', label: 'External Funding', icon: 'fa-hand-holding-dollar', description: 'Apply for a grant or other funding opportunity' },
  { value: 'community_extension', label: 'Community Extension / Adoption', icon: 'fa-people-group', description: 'Apply findings through community or institutional programs' },
  { value: 'further_research', label: 'Further Research', icon: 'fa-flask', description: 'Replication, follow-up study, or expanded investigation' },
];

export const ETHICS_DECISIONS = [
  { key: 'approved', label: 'Approve', icon: 'fa-check', btnClass: 'btn--success' },
  { key: 'revision_required', label: 'Request Revision', icon: 'fa-rotate-left', btnClass: 'btn--warning' },
  { key: 'rejected', label: 'Not Approve', icon: 'fa-xmark', btnClass: 'btn--danger' },
];
