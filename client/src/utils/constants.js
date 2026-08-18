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
  submitted:    '#EF4444',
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
  proposal:       'Proposal',
  complete_paper: 'Complete Paper',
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
  { key: 'draft',            label: 'Draft' },
  { key: 'submitted',        label: 'Submitted' },
  { key: 'research_hearing', label: 'Research Hearing' },
  { key: 'in_house_review',  label: 'In-House Review' },
  { key: 'revision',         label: 'Revision' },
  { key: 'approved',         label: 'Approved' },
  { key: 'ongoing',          label: 'Ongoing' },
  { key: 'completed',        label: 'Completed' },
  { key: 'rejected',         label: 'Rejected' },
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
];

export const PERMISSIONS = {
  admin:       ['*'],
  coordinator: ['proposals.*', 'reviews.*', 'reports.*', 'instructors.view', 'progress.*', 'publications.*', 'notifications.*', 'settings.*'],
  faculty:     ['proposals.create', 'proposals.view', 'proposals.edit_own', 'progress.add_own', 'publications.create', 'publications.view', 'publications.edit_own', 'notifications.*', 'settings.*', 'instructors.view'],
  staff:       ['proposals.view', 'reports.view', 'instructors.view', 'progress.view', 'publications.view', 'notifications.*', 'settings.*'],
  director:    ['proposals.view', 'reports.*', 'dashboard.view', 'instructors.view', 'publications.view', 'notifications.*', 'settings.*'],
};
