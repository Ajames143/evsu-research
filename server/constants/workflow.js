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
  submitted:         ['research_hearing', 'in_house_review', 'revision', 'rejected'],
  research_hearing:  ['approved', 'revision', 'rejected'],
  in_house_review:   ['approved', 'revision', 'rejected'],
  revision:          ['submitted'],
  approved:          ['ongoing', 'completed'],
  ongoing:           ['completed'],
  completed:         [],
  rejected:          [],
};

// action -> target stage. 'start_review' resolves per submission_type.
const ACTIONS = {
  start_review: null,
  approve:      'approved',
  revise:       'revision',
  reject:       'rejected',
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

module.exports = {
  SUBMISSION_TYPES,
  REVIEW_STAGE,
  STAGE_STATUS,
  TRANSITIONS,
  ACTIONS,
  resolveTarget,
  canTransition,
};
