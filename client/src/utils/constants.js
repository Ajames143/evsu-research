/* ============================================================
   Shared Constants — RMEIMS
   Single source of truth for status maps, role labels, colors.
   ============================================================ */

export const STATUS_LABELS = {
  draft:        'Draft',
  submitted:    'Submitted',
  under_review: 'Under Review',
  approved:     'Approved',
  revision:     'Revision',
  rejected:     'Rejected',
  ongoing:      'Ongoing',
  completed:    'Completed',
};

export const STATUS_COLORS = {
  draft:        '#6B7280',
  submitted:    '#3B82F6',
  under_review: '#F59E0B',
  approved:     '#10B981',
  revision:     '#F97316',
  rejected:     '#EF4444',
  ongoing:      '#06B6D4',
  completed:    '#8B5CF6',
};

export const PUBLICATION_INDEX_TYPES = {
  web_of_science: 'Web of Science',
  scopus: 'Scopus',
  aci: 'ASEAN Citation Index',
  non_indexed: 'Non-indexed',
};

export const PUBLICATION_INDEX_COLORS = {
  web_of_science: '#3B82F6',
  scopus: '#10B981',
  aci: '#F59E0B',
  non_indexed: '#6B7280',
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
 * Roles that see institution-wide figures rather than only their own records.
 * Mirrors server/utils/scope.js OVERSIGHT_ROLES.
 */
export const OVERSIGHT_ROLES = ['admin', 'coordinator', 'staff', 'director'];

/**
 * Two-series chart colors. Validated for colorblind separation and 3:1 contrast
 * against the white card surface — the darker brand maroon (--color-primary)
 * fails the contrast band when used as a fill, so bars use these steps instead.
 */
export const CHART_SERIES = {
  primary: '#A81D25',
  success: '#0F9D63',
  track:   '#EDE9E2',
};

export const ROLE_LABELS = {
  admin:       'Administrator',
  coordinator: 'Research Coordinator',
  faculty:     'Faculty',
  staff:       'Staff',
  director:    'Director',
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
  { key: '',             label: 'All' },
  { key: 'draft',        label: 'Draft' },
  { key: 'submitted',    label: 'Pending Review' },
  { key: 'under_review', label: 'Under Review' },
  { key: 'approved',     label: 'Approved' },
  { key: 'revision',     label: 'Revision' },
  { key: 'rejected',     label: 'Rejected' },
  { key: 'ongoing',      label: 'Ongoing' },
  { key: 'completed',    label: 'Completed' },
];

/* ── Submission workflow (Proposals vs Complete Papers) ──────────────────
   Mirrors server/constants/workflow.js — keep both in sync. */

export const SUBMISSION_TYPES = {
  proposal:       'Proposal Hearing',
  complete_paper: 'In-House Review',
};

export const QUARTERS = {
  1: '1st Quarter',
  2: '2nd Quarter',
  3: '3rd Quarter',
  4: '4th Quarter',
};

// The one place the Proposal vs Complete Paper tracks diverge.
export const REVIEW_STAGE_BY_TYPE = {
  proposal:       'research_hearing',
  complete_paper: 'in_house_review',
};

export const STAGE_LABELS = {
  draft:             'Draft',
  submitted:         'Submitted',
  research_hearing:  'Research Hearing',
  in_house_review:   'In-House Review',
  revision:          'Revision',
  approved:          'Approved',
  ongoing:           'Ongoing',
  completed:         'Completed',
  rejected:          'Rejected',
};

export const STAGE_COLORS = {
  draft:             '#6B7280',
  submitted:         '#EF4444',
  research_hearing:  '#F59E0B',
  in_house_review:   '#F59E0B',
  revision:          '#F97316',
  approved:          '#10B981',
  ongoing:           '#06B6D4',
  completed:         '#8B5CF6',
  rejected:          '#EF4444',
};

// Ordered stage stepper per submission type.
export const PROPOSAL_TRACKS = {
  proposal:       ['draft', 'submitted', 'research_hearing', 'approved', 'ongoing', 'completed'],
  complete_paper: ['draft', 'submitted', 'in_house_review',  'approved', 'ongoing', 'completed'],
};

export const STAGE_FILTER_CHIPS = [
  { key: '',                label: 'All' },
  { key: 'research_hearing', label: 'Research Hearing' },
  { key: 'in_house_review',  label: 'In-House Review' },
  { key: 'ongoing',          label: 'Ongoing' },
  { key: 'completed',        label: 'Completed' },
];

// The 17 UN Sustainable Development Goals, drilling down Goal -> Target ->
// Indicator to match the real EVSU form (pick exactly one of each, not a
// flat multi-select). Only SDG 1's targets/indicators are populated so far —
// the rest are filled in as their form pages are provided. `number`/`label`
// stay flat fields so existing lookups (e.g. ProposalDetail's SDG chip) keep
// working unchanged.
export const SDG_LIST = [
  { number: 1,  label: 'No Poverty', targets: [
      { code: '1.1', text: 'By 2030, eradicate extreme poverty for all people everywhere, currently measured as people living on less than $1.25 a day',
        indicators: [{ code: '1.1.1', text: 'Proportion of the population living below the international poverty line by sex, age, employment status and geographic location (urban/rural)' }] },
      { code: '1.2', text: 'By 2030, reduce at least by half the proportion of men, women and children of all ages living in poverty in all its dimensions according to national definitions', indicators: [] },
      { code: '1.3', text: 'Implement nationally appropriate social protection systems and measures for all, including floors, and by 2030 achieve substantial coverage of the poor and the vulnerable', indicators: [] },
      { code: '1.4', text: 'By 2030, ensure that all men and women, in particular the poor and the vulnerable, have equal rights to economic resources, as well as access to basic services, ownership and control over land and other forms of property, inheritance, natural resources, appropriate new technology and financial services, including microfinance', indicators: [] },
      { code: '1.5', text: 'By 2030, build the resilience of the poor and those in vulnerable situations and reduce their exposure and vulnerability to climate-related extreme events and other economic, social and environmental shocks and disasters', indicators: [] },
      { code: '1.a', text: 'Ensure significant mobilization of resources from a variety of sources, including through enhanced development cooperation, in order to provide adequate and predictable means for developing countries, in particular least developed countries, to implement programmes and policies to end poverty in all its dimensions', indicators: [] },
      { code: '1.b', text: 'Create sound policy frameworks at the national, regional and international levels, based on pro-poor and gender sensitive development strategies, to support accelerated investment in poverty eradication actions', indicators: [] },
  ]},
  { number: 2,  label: 'Zero Hunger', targets: [] },
  { number: 3,  label: 'Good Health and Well-being', targets: [] },
  { number: 4,  label: 'Quality Education', targets: [] },
  { number: 5,  label: 'Gender Equality', targets: [] },
  { number: 6,  label: 'Clean Water and Sanitation', targets: [] },
  { number: 7,  label: 'Affordable and Clean Energy', targets: [] },
  { number: 8,  label: 'Decent Work and Economic Growth', targets: [] },
  { number: 9,  label: 'Industry, Innovation and Infrastructure', targets: [] },
  { number: 10, label: 'Reduced Inequality', targets: [] },
  { number: 11, label: 'Sustainable Cities and Communities', targets: [] },
  { number: 12, label: 'Responsible Consumption and Production', targets: [] },
  { number: 13, label: 'Climate Action', targets: [] },
  { number: 14, label: 'Life Below Water', targets: [] },
  { number: 15, label: 'Life On Land', targets: [] },
  { number: 16, label: 'Peace, Justice, and Strong Institutions', targets: [] },
  { number: 17, label: 'Partnerships for the Goals', targets: [] },
];

// EVSU campuses — mirrors server/constants/workflow.js CAMPUS_OPTIONS.
export const CAMPUS_OPTIONS = ['Main', 'Burauen', 'Carigara', 'Dulag', 'Ormoc', 'Tanauan'];

// Academic ranks — mirrors server/constants/workflow.js ACADEMIC_RANKS.
export const ACADEMIC_RANKS = [
  'Instructor I', 'Instructor II', 'Instructor III',
  'Assistant Professor I', 'Assistant Professor II', 'Assistant Professor III',
  'Associate Professor I', 'Associate Professor II',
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

export const REVIEW_FILTERS = [
  { key: 'all',          label: 'All Pending' },
  { key: 'submitted',    label: 'Submitted' },
  { key: 'under_review', label: 'Under Review' },
];

export const REVIEW_DECISIONS = [
  { key: 'approve', label: 'Approve',           icon: 'fa-check',        btnClass: 'btn--success' },
  { key: 'revise',  label: 'Request Revision',  icon: 'fa-rotate-left',  btnClass: 'btn--warning' },
  { key: 'reject',  label: 'Reject',            icon: 'fa-times',        btnClass: 'btn--danger'  },
];

export const STATUS_ACTIONS = [
  { key: 'approve',   label: 'Approve',          icon: 'fa-check',           className: 'btn--success' },
  { key: 'revise',    label: 'Request Revision',  icon: 'fa-rotate-left',    className: 'btn--warning' },
  { key: 'reject',    label: 'Reject',            icon: 'fa-times',          className: 'btn--danger'  },
  { key: 'ongoing',   label: 'Mark Ongoing',      icon: 'fa-spinner',        className: 'btn--primary' },
  { key: 'completed', label: 'Mark Completed',    icon: 'fa-flag-checkered', className: 'btn--success' },
  { key: 'reopen',    label: 'Reopen',            icon: 'fa-folder-open',    className: 'btn--warning' },
];

// Advisory recommendation an individual reviewer records on a score sheet.
// Distinct from a panel decision — a recommendation moves nothing.
export const REVIEW_RECOMMENDATIONS = {
  approve: { label: 'Recommend approval', color: 'var(--color-success)', icon: 'fa-check' },
  revise:  { label: 'Recommend revision', color: 'var(--color-warning)', icon: 'fa-rotate-left' },
  reject:  { label: 'Recommend rejection', color: 'var(--color-danger)', icon: 'fa-times' },
};

export const ASSIGNMENT_STATUS = {
  pending:   { label: 'Awaiting your review', color: 'var(--color-warning)' },
  submitted: { label: 'Submitted',            color: 'var(--color-success)' },
  declined:  { label: 'Declined',             color: 'var(--text-muted)' },
};

export const PERMISSIONS = {
  admin:       ['*'],
  coordinator: ['proposals.*', 'reviews.*', 'reports.*', 'faculty.view', 'progress.*', 'publications.*', 'notifications.*', 'settings.*',
                 'outcomes.*', 'budget.*', 'ethics.*', 'dissemination.*'],
  faculty:     ['proposals.create', 'proposals.view', 'proposals.edit_own', 'progress.add_own', 'publications.create', 'publications.view', 'publications.edit_own', 'notifications.*', 'settings.*', 'faculty.view',
                 'outcomes.view', 'outcomes.create_own', 'outcomes.edit_own',
                 'budget.view_own', 'budget.create_own',
                 'ethics.view_own', 'ethics.submit_own',
                 'dissemination.view', 'dissemination.create_own', 'dissemination.edit_own'],
  staff:       ['proposals.view', 'reports.view', 'faculty.view', 'progress.view', 'publications.view', 'notifications.*', 'settings.*',
                 'outcomes.view', 'budget.view', 'ethics.view', 'dissemination.view'],
  director:    ['proposals.view', 'reports.*', 'dashboard.view', 'faculty.view', 'publications.view', 'notifications.*', 'settings.*',
                 'outcomes.view', 'budget.view', 'ethics.view', 'dissemination.view'],
};

export const ETHICS_DECISIONS = [
  { key: 'approved',           label: 'Approve',           icon: 'fa-check',       btnClass: 'btn--success' },
  { key: 'revision_required',  label: 'Request Revision',  icon: 'fa-rotate-left', btnClass: 'btn--warning' },
  { key: 'rejected',           label: 'Reject',            icon: 'fa-times',       btnClass: 'btn--danger'  },
];
