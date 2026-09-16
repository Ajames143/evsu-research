/**
 * The Monitoring Queue ("Needs Attention").
 *
 * Instead of ORME searching record by record, each rule below names a condition
 * that calls for follow-up. A record can match several rules and is listed once
 * per reason, because each reason asks for a different action.
 *
 * Thresholds are days. They are constants for now; move them to System
 * Configuration when the office wants to tune them.
 */

const THRESHOLDS = Object.freeze({
  /** Days in submitted / research_hearing / in_house_review before it is stalled. */
  reviewStalled: 30,
  /** Days an ongoing project may go without a progress update. */
  noProgress: 90,
  /** Days after in-house review acceptance with no publication or dissemination on record. */
  noPublication: 180,
  /** Days a tech-transfer candidate may go without a case update. */
  techTransferIdle: 180,
  /** Days a record may wait for ORME's evidence check. */
  verificationWait: 7,
  /** Days a returned record may wait for the faculty member's correction. */
  returnedIdle: 30,
});

/**
 * Every reason, in the order the page lists them. `owner` says who has to act:
 * 'orme' for the office's own backlog, 'faculty' for a follow-up with the
 * researcher.
 */
const REASONS = Object.freeze({
  overdue_completion: {
    label: 'Past expected completion',
    owner: 'faculty',
    describe: (days) => `Expected completion date exceeded by ${days} day${days === 1 ? '' : 's'}`,
  },
  overdue_milestone: {
    label: 'Overdue milestone',
    owner: 'faculty',
    describe: (days, detail) => `Milestone "${detail}" overdue by ${days} day${days === 1 ? '' : 's'}`,
  },
  no_progress_update: {
    label: 'No recent progress update',
    owner: 'faculty',
    describe: (days) => `Ongoing with no progress update for ${days} days`,
  },
  completed_no_paper: {
    label: 'Completed, no in-house review',
    owner: 'faculty',
    describe: (days) => `Completed ${days} days ago; no complete paper linked for in-house review`,
  },
  reviewed_no_publication: {
    label: 'Reviewed, not disseminated',
    owner: 'faculty',
    describe: (days) => `In-house review completed ${Math.floor(days / 30)} months ago; no publication or dissemination on record`,
  },
  tech_transfer_idle: {
    label: 'Tech-transfer candidate idle',
    owner: 'orme',
    describe: (days) => `Flagged as transferable; no technology transfer update for ${days} days`,
  },
  review_stalled: {
    label: 'Stalled in review',
    owner: 'orme',
    describe: (days, detail) => `Waiting at "${detail}" for ${days} days`,
  },
  awaiting_verification: {
    label: 'Evidence awaiting verification',
    owner: 'orme',
    describe: (days, detail) => `${detail} reported ${days} days ago; evidence not yet verified`,
  },
  update_cycle_overdue: {
    label: 'Research update overdue',
    owner: 'faculty',
    describe: (days, detail) => `Has not submitted the ${detail} research update; ${days} day${days === 1 ? '' : 's'} past due`,
  },
  returned_not_corrected: {
    label: 'Returned, not corrected',
    owner: 'faculty',
    describe: (days, detail) => `${detail} returned ${days} days ago; no correction yet`,
  },
});

const REASON_KEYS = Object.keys(REASONS);

function isReason(key) {
  return Object.prototype.hasOwnProperty.call(REASONS, key);
}

const STAGE_LABELS = {
  submitted: 'Submitted', research_hearing: 'Research Hearing', in_house_review: 'In-House Review',
  review_completed: 'Hearing/Review Completed (outcome pending)', deferred: 'Deferred',
};

/** Turns a repository row into what the page shows. */
function toQueueItem(row) {
  const days = Number(row.days) || 0;
  const reason = REASONS[row.reason];
  const detail = row.reason === 'review_stalled' ? (STAGE_LABELS[row.detail] || row.detail) : row.detail;
  return {
    key:           `${row.reason}:${row.record_type}:${row.record_id}`,
    reason:        row.reason,
    reason_label:  reason.label,
    owner:         reason.owner,
    description:   reason.describe(days, detail),
    days,
    record_type:   row.record_type,
    record_id:     row.record_id,
    title:         row.title,
    faculty_id:    row.faculty_id,
    faculty_name:  [row.first_name, row.last_name].filter(Boolean).join(' '),
    department:    row.department,
  };
}

module.exports = { THRESHOLDS, REASONS, REASON_KEYS, isReason, toQueueItem };
