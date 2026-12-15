/**
 * Canonical submission workflow — single source of truth for the backend.
 * Mirrors client/src/utils/constants.js (PROPOSAL_TRACKS, STAGE_LABELS, etc).
 */

const SUBMISSION_TYPES = ['proposal', 'complete_paper'];

// The one place the Proposal vs Complete Paper tracks diverge.
const REVIEW_STAGE = { proposal: 'research_hearing', complete_paper: 'in_house_review' };

/**
 * Stage codes and what the chat's Version 1 spec calls them. The codes are
 * stored and queried everywhere, so where the chat's name means the same
 * thing only the label changed; review_completed and deferred are new, and
 * rejected — once a dead-end tombstone — is the "Not Approved" outcome again.
 *
 *   draft             Draft
 *   submitted         Submitted
 *   research_hearing  For Research Hearing        (proposal)
 *   in_house_review   For In-House Review         (complete paper)
 *   review_completed  Hearing / Review Completed  — optional, outcome not yet recorded
 *   revision          For Revision
 *   deferred          Deferred                    (proposal) — re-heard later
 *   rejected          Not Approved / Not Accepted
 *   approved          Approved – For In-House Review (proposal)
 *   ongoing           Ongoing                     (proposal)
 *   completed         Completed; for a complete paper, Accepted as Completed Research
 *   suspended         Suspended                   (proposal) — implementation on hold
 *   terminated        Terminated                  (proposal) — implementation stopped for good
 */

// Every stage maps to exactly one legacy status, so existing reports/dashboard
// queries (which still read `status`) keep working unmodified.
const STAGE_STATUS = {
  draft:             'draft',
  submitted:         'submitted',
  research_hearing:  'under_review',
  in_house_review:   'under_review',
  review_completed:  'under_review',
  deferred:          'under_review',
  revision:          'revision',
  approved:          'approved',
  ongoing:           'ongoing',
  completed:         'completed',
  rejected:          'rejected',
  suspended:         'suspended',
  terminated:        'terminated',
};

/** Awaiting a hearing/review or its outcome — the "pending" figure everywhere. */
const PENDING_STAGES = ['submitted', 'research_hearing', 'in_house_review', 'review_completed', 'deferred'];
/** Past submission, at or awaiting the hearing/review itself. */
const IN_REVIEW_STAGES = ['research_hearing', 'in_house_review', 'review_completed', 'deferred'];

const TRANSITIONS = {
  draft:             ['submitted'],
  // A submission can be sent back or turned down before a hearing is convened.
  submitted:         ['research_hearing', 'in_house_review', 'revision', 'rejected'],
  // The outcome ORME records after the hearing/review held outside the system;
  // marking the hearing completed first is optional.
  research_hearing:  ['review_completed', 'approved', 'revision', 'deferred', 'rejected'],
  in_house_review:   ['review_completed', 'completed', 'revision', 'rejected'],
  review_completed:  ['approved', 'completed', 'revision', 'deferred', 'rejected'],
  // A deferred proposal is heard again.
  deferred:          ['research_hearing'],
  // A resubmitted revision re-enters the review stage it was sent back from,
  // so the reviewer doesn't have to re-open the hearing by hand. A revision of
  // a never-reviewed submission goes back to plain 'submitted'.
  revision:          ['submitted', 'research_hearing', 'in_house_review'],
  // 'completed' is only reachable from 'ongoing' — work that was approved but
  // never started cannot be finished.
  approved:          ['ongoing', 'terminated'],
  ongoing:           ['completed', 'suspended', 'terminated'],
  // A suspended project resumes as ongoing, or is terminated.
  suspended:         ['ongoing', 'terminated'],
  terminated:        [],
  completed:         [],
  // Not Approved can be reopened as a revision, never straight back into the queue.
  rejected:          ['revision'],
};

// action -> target stage. 'start_review' resolves per submission_type, and so
// does 'approve': a complete paper accepted at in-house review is completed
// research, with no implementation phase after it.
const ACTIONS = {
  start_review:    null,
  complete_review: 'review_completed',
  approve:         null,
  revise:          'revision',
  defer:           'deferred',
  reject:          'rejected',
  reopen:          'revision',
  ongoing:         'ongoing',
  completed:       'completed',
  suspend:         'suspended',
  resume:          'ongoing',
  terminate:       'terminated',
};

/** Resolve the stage an action moves a submission to, given its type. */
function resolveTarget(action, submissionType) {
  if (!(action in ACTIONS)) return null;
  if (action === 'start_review') return REVIEW_STAGE[submissionType] || null;
  if (action === 'approve') return submissionType === 'complete_paper' ? 'completed' : 'approved';
  return ACTIONS[action];
}

/** Stages only one track uses. */
const PROPOSAL_ONLY = ['research_hearing', 'deferred', 'approved', 'ongoing', 'suspended', 'terminated'];
const PAPER_ONLY = ['in_house_review'];

/**
 * Whether moving `submissionType` from `from` to `to` is legal.
 * Rejects both out-of-order moves and the wrong track (e.g. a proposal
 * being routed into in_house_review, or a complete paper going ongoing).
 */
function canTransition(submissionType, from, to) {
  if (!to) return false;
  if (!TRANSITIONS[from]?.includes(to)) return false;
  if (PROPOSAL_ONLY.includes(to) && submissionType !== 'proposal') return false;
  if (PAPER_ONLY.includes(to) && submissionType !== 'complete_paper') return false;
  // A proposal is only completed after implementation; a paper is completed by acceptance.
  if (to === 'completed' && from !== 'ongoing' && submissionType !== 'complete_paper') return false;
  if (to === 'completed' && from === 'ongoing' && submissionType !== 'proposal') return false;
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
  'Assistant Professor I', 'Assistant Professor II', 'Assistant Professor III', 'Assistant Professor IV',
  'Associate Professor I', 'Associate Professor II', 'Associate Professor III', 'Associate Professor IV', 'Associate Professor V',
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
