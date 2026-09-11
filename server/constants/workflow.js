/**
 * Canonical submission workflow — single source of truth for the backend.
 * Mirrors client/src/utils/constants.js (PROPOSAL_TRACKS, STAGE_LABELS, etc).
 */

const SUBMISSION_TYPES = ['proposal', 'complete_paper'];

// The one place the Proposal vs Complete Paper tracks diverge.
const REVIEW_STAGE = { proposal: 'research_hearing', complete_paper: 'in_house_review' };

// Every stage maps to exactly one legacy status, so existing reports/dashboard
// queries (which still read `status`) keep working unmodified.
const STAGE_STATUS = {
  draft:             'draft',
  submitted:         'submitted',
  research_hearing:  'under_review',
  in_house_review:   'under_review',
  revision:          'revision',
  approved:          'approved',
  ongoing:           'ongoing',
  completed:         'completed',
  rejected:          'rejected',
};

const TRANSITIONS = {
  draft:             ['submitted'],
  // 'submitted' can proceed to the review stage or be sent back for revision;
  // rejection is no longer an available action — revision covers that case.
  submitted:         ['research_hearing', 'in_house_review', 'revision'],
  research_hearing:  ['approved', 'revision'],
  in_house_review:   ['approved', 'revision'],
  // A resubmitted revision re-enters the review stage it was sent back from,
  // so the reviewer doesn't have to re-open the hearing by hand. A revision of
  // a never-reviewed submission goes back to plain 'submitted'.
  revision:          ['submitted', 'research_hearing', 'in_house_review'],
  // 'completed' is only reachable from 'ongoing' — work that was approved but
  // never started cannot be finished.
  approved:          ['ongoing'],
  ongoing:           ['completed'],
  completed:         [],
  // Tombstone: 'rejected' can no longer be reached, but legacy rows with this
  // stage must not crash canTransition(). They are treated as a dead-end.
  rejected:          [],
};

// action -> target stage. 'start_review' resolves per submission_type.
// 'reject' and 'reopen' are removed — revision covers the send-back use-case.
const ACTIONS = {
  start_review: null,
  approve:      'approved',
  revise:       'revision',
  ongoing:      'ongoing',
  completed:    'completed',
};

/** Resolve the stage an action moves a submission to, given its type. */
function resolveTarget(action, submissionType) {
  if (!(action in ACTIONS)) return null;
  return action === 'start_review' ? (REVIEW_STAGE[submissionType] || null) : ACTIONS[action];
}

/**
 * Whether moving `submissionType` from `from` to `to` is legal.
 * Rejects both out-of-order moves and the wrong track (e.g. a proposal
 * being routed into in_house_review).
 */
function canTransition(submissionType, from, to) {
  if (!to) return false;
  if (!TRANSITIONS[from]?.includes(to)) return false;
  if (to === 'research_hearing' && submissionType !== 'proposal') return false;
  if (to === 'in_house_review'  && submissionType !== 'complete_paper') return false;
  return true;
}

// The 17 UN Sustainable Development Goals — mirrors client/src/utils/constants.js SDG_LIST.
const SDG_LIST = [
  { number: 1,  label: 'No Poverty' },
  { number: 2,  label: 'Zero Hunger' },
  { number: 3,  label: 'Good Health and Well-being' },
  { number: 4,  label: 'Quality Education' },
  { number: 5,  label: 'Gender Equality' },
  { number: 6,  label: 'Clean Water and Sanitation' },
  { number: 7,  label: 'Affordable and Clean Energy' },
  { number: 8,  label: 'Decent Work and Economic Growth' },
  { number: 9,  label: 'Industry, Innovation and Infrastructure' },
  { number: 10, label: 'Reduced Inequality' },
  { number: 11, label: 'Sustainable Cities and Communities' },
  { number: 12, label: 'Responsible Consumption and Production' },
  { number: 13, label: 'Climate Action' },
  { number: 14, label: 'Life Below Water' },
  { number: 15, label: 'Life On Land' },
  { number: 16, label: 'Peace, Justice, and Strong Institutions' },
  { number: 17, label: 'Partnerships for the Goals' },
];
const SDG_NUMBERS = SDG_LIST.map(s => s.number);

// EVSU campuses — superseded by the admin-managed `campuses` table
// (migration 069). Kept only as the list that table was seeded from; nothing
// validates against it any more. Use OrgUnitService.assertKnown('campus', …)
// so a campus an admin adds is accepted and one they retire is not.
const CAMPUS_OPTIONS = ['Main', 'Burauen', 'Carigara', 'Dulag', 'Ormoc', 'Tanauan'];

// Academic ranks — mirrors client/src/utils/constants.js ACADEMIC_RANKS.
const ACADEMIC_RANKS = [
  'Instructor I', 'Instructor II', 'Instructor III',
  'Assistant Professor I', 'Assistant Professor II', 'Assistant Professor III',
  'Associate Professor I', 'Associate Professor II',
  'Professor I', 'Professor II',
];

module.exports = {
  SUBMISSION_TYPES,
  REVIEW_STAGE,
  STAGE_STATUS,
  TRANSITIONS,
  ACTIONS,
  resolveTarget,
  canTransition,
  SDG_LIST,
  SDG_NUMBERS,
  CAMPUS_OPTIONS,
  ACADEMIC_RANKS,
};
