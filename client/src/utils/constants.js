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

export const ROLE_LABELS = {
  admin:       'Administrator',
  coordinator: 'Research Coordinator',
  instructor:  'Instructor',
};

export const AVATAR_COLORS = [
  '#8B1218', '#1E3A8A', '#D97706', '#059669', '#7C3AED',
  '#DB2777', '#0891B2', '#65A30D', '#DC2626', '#0D9488',
];

export const PROPOSAL_FILTER_CHIPS = [
  { key: '',             label: 'All' },
  { key: 'submitted',    label: 'Pending Review' },
  { key: 'under_review', label: 'Under Review' },
  { key: 'ongoing',      label: 'Ongoing' },
  { key: 'completed',    label: 'Completed' },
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
  coordinator: ['proposals.*', 'reviews.*', 'reports.*', 'instructors.view', 'progress.*', 'notifications.*', 'settings.*'],
  instructor:  ['proposals.create', 'proposals.view', 'proposals.edit_own', 'progress.add_own', 'notifications.*', 'settings.*', 'instructors.view'],
};
