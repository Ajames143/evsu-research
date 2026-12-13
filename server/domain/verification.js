/**
 * Evidence verification of faculty-reported outputs (migration 079).
 *
 * A record reported or corrected by faculty waits for ORME; only a verified
 * record counts in reports, compliance, clearance and certificates.
 */

const VERIFICATION_STATUS = Object.freeze({
  FOR_VERIFICATION: 'for_verification',
  VERIFIED:         'verified',
  RETURNED:         'returned',
});

const VALID_VERIFICATION_STATUSES = Object.values(VERIFICATION_STATUS);

/** ORME Head, ORME Staff and the M&E Officer verify faculty outputs. */
const VERIFIER_ROLES = ['admin', 'staff', 'monitoring_viewer'];

const VERIFICATION_ACTIONS = Object.freeze({
  verify: VERIFICATION_STATUS.VERIFIED,
  return: VERIFICATION_STATUS.RETURNED,
});

/**
 * The record kinds that carry a verification status. Keys are the `type` the
 * API takes; every SQL identifier here is a constant, never request input.
 */
const VERIFIABLE_TYPES = Object.freeze({
  publication: {
    label: 'Publication', table: 'publications',
    titleColumn: 'title', dateColumn: 'publication_date', link: '/publications',
  },
  dissemination: {
    label: 'Dissemination', table: 'dissemination_records',
    titleColumn: 'title', dateColumn: 'event_date', link: '/presentations',
  },
  tech_transfer: {
    label: 'Technology Transfer', table: 'tech_transfers',
    titleColumn: 'title', dateColumn: 'created_at', link: '/tech-transfer',
  },
  commercialization: {
    label: 'Commercialization', table: 'commercialization_records',
    titleColumn: 'product_name', dateColumn: 'launch_date', link: '/commercialization',
  },
  policy_utilization: {
    label: 'Policy Utilization', table: 'research_policy_utilizations',
    titleColumn: 'title', dateColumn: 'stage_date', link: '/research', linkIdColumn: 'proposal_id',
  },
});

const REMARKS_MAX = 500;

function isVerifiableType(type) {
  return Object.prototype.hasOwnProperty.call(VERIFIABLE_TYPES, type);
}

function isVerifier(user) {
  return VERIFIER_ROLES.includes(user?.role);
}

/** SQL condition that keeps only verified rows of the aliased table. */
function verifiedClause(alias) {
  const prefix = alias ? `${alias}.` : '';
  return `${prefix}verification_status = '${VERIFICATION_STATUS.VERIFIED}'`;
}

/**
 * Checks a verify/return request. Returning a record needs remarks: the faculty
 * member has to be told what to correct.
 * @returns {string[]} error messages; empty when valid
 */
function validateDecision({ action, remarks }) {
  const errors = [];
  if (!Object.prototype.hasOwnProperty.call(VERIFICATION_ACTIONS, action)) {
    errors.push('Choose to verify or return the record.');
  }
  const text = typeof remarks === 'string' ? remarks.trim() : '';
  if (action === 'return' && !text) {
    errors.push('Say what needs correcting before returning the record.');
  }
  if (text.length > REMARKS_MAX) {
    errors.push(`Remarks must be ${REMARKS_MAX} characters or fewer.`);
  }
  return errors;
}

module.exports = {
  VERIFICATION_STATUS,
  VALID_VERIFICATION_STATUSES,
  VERIFIER_ROLES,
  VERIFICATION_ACTIONS,
  VERIFIABLE_TYPES,
  isVerifiableType,
  isVerifier,
  verifiedClause,
  validateDecision,
};
