/**
 * Domain rules and constants for Research Certificates.
 * Pure functions with no database dependencies.
 */
const crypto = require('crypto');
const { CREATIVE_WORK_TYPE } = require('./dissemination');

const CERTIFICATE_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  READY_FOR_PICKUP: 'ready_for_pickup',
  REJECTED: 'rejected',
};

const CERTIFICATE_STATUS_LABELS = {
  pending: 'Pending RMEO Approval',
  approved: 'Approved / Processing',
  ready_for_pickup: 'Ready for Pickup at RMEO',
  rejected: 'Request Declined',
};

/**
 * The five kinds of certificate RMEO issues. Each certifies one kind of record
 * (`source`), and the certificate row points at that record through `column`.
 * A proposal-backed type also names the proposal status it certifies.
 */
const CERTIFICATE_TYPES = {
  published:   { label: 'Published',     source: 'publication',   column: 'publication_id' },
  completed:   { label: 'Completed',     source: 'proposal',      column: 'proposal_id', proposalStatus: 'completed' },
  ongoing:     { label: 'On-Going',      source: 'proposal',      column: 'proposal_id', proposalStatus: 'ongoing' },
  ip_products: { label: 'IP Products',   source: 'tech_transfer', column: 'tech_transfer_id' },
  cw:          { label: 'Creative Work', source: 'creative_work', column: 'dissemination_id' },
};

const CERTIFICATE_TYPE_KEYS = Object.keys(CERTIFICATE_TYPES);
const DEFAULT_CERTIFICATE_TYPE = 'published';

/** Every column a certificate may point at its record through. */
const SOURCE_COLUMNS = [...new Set(Object.values(CERTIFICATE_TYPES).map(t => t.column))];

/**
 * Technology transfer stages at which an IP filing exists to be certified. A
 * case still at disclosure has nothing filed yet.
 */
const IP_CERTIFIABLE_STAGES = ['ip_filed', 'ip_granted', 'licensed', 'deployed', 'adopted'];

function isCertificateType(type) {
  return Object.prototype.hasOwnProperty.call(CERTIFICATE_TYPES, type);
}

const VALID_PURPOSES = [
  'nbc_461_promotion',
  'ipcr',
  'university_accreditation',
  'grant_funding_requirement',
  'personal_academic_file',
  'other',
];

const PURPOSE_LABELS = {
  nbc_461_promotion: 'NBC 461 / Faculty Promotion & Ranking',
  ipcr: 'Individual Performance Commitment and Review (IPCR)',
  university_accreditation: 'University Accreditation & Quality Assurance',
  grant_funding_requirement: 'Grant / Funding Agency Requirement',
  personal_academic_file: 'Personal Academic & Research Portfolio',
  other: 'Other Institutional Requirement',
};

const SOURCE_REQUIRED_MESSAGES = {
  publication:   'A valid publication must be selected.',
  proposal:      'A valid research project must be selected.',
  tech_transfer: 'A valid IP product must be selected.',
  creative_work: 'A valid creative work must be selected.',
};

/**
 * Generates a unique, high-entropy certificate verification code.
 * Format: RMEO-CERT-YYYY-XXXXX (e.g. RMEO-CERT-2026-9B4F2)
 */
function generateCertificateId(year = new Date().getFullYear()) {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // base32 without easily confused 0, 1, I, O
  const bytes = crypto.randomBytes(5);
  let randomPart = '';
  for (let i = 0; i < 5; i++) {
    randomPart += chars[bytes[i] % chars.length];
  }
  return `RMEO-CERT-${year}-${randomPart}`;
}

/**
 * Checks a new creative work described inside a certificate request — the one
 * source that may not exist yet when the request is made.
 */
function validateCreativeWork(work) {
  const errors = [];
  const title = typeof work?.title === 'string' ? work.title.trim() : '';
  if (!title) {
    errors.push('Give the title of the creative work.');
    return errors;
  }
  if (title.length > 300) errors.push('The creative work title must not exceed 300 characters.');
  if (work.venue_or_outlet && String(work.venue_or_outlet).length > 200) {
    errors.push('The venue or outlet must not exceed 200 characters.');
  }
  if (work.event_date && !/^\d{4}-\d{2}-\d{2}$/.test(String(work.event_date))) {
    errors.push('The date of the creative work is not a valid date.');
  }
  if (work.description && String(work.description).length > 1000) {
    errors.push('The creative work description must not exceed 1000 characters.');
  }
  return errors;
}

/**
 * Validates request input fields. `sourceId` names the record being certified;
 * `publicationId` is the name older clients send for a Published certificate.
 */
function validateCertificateRequest({
  certificateType = DEFAULT_CERTIFICATE_TYPE,
  sourceId,
  publicationId,
  purpose,
  remarks,
  creativeWork,
}) {
  const errors = [];
  if (!isCertificateType(certificateType)) {
    return ['Choose a valid certificate type.'];
  }

  const { source } = CERTIFICATE_TYPES[certificateType];
  const id = sourceId ?? publicationId;

  if (source === 'creative_work' && !id) {
    errors.push(...validateCreativeWork(creativeWork));
  } else if (!id || isNaN(Number(id))) {
    errors.push(SOURCE_REQUIRED_MESSAGES[source]);
  }

  if (purpose && !VALID_PURPOSES.includes(purpose)) {
    // If not in standard list, verify string length
    if (typeof purpose !== 'string' || purpose.length > 255) {
      errors.push('Purpose description must not exceed 255 characters.');
    }
  }
  if (remarks && typeof remarks === 'string' && remarks.length > 1000) {
    errors.push('Remarks must not exceed 1000 characters.');
  }
  return errors;
}

/** Roles that may delete any certificate request. */
const DELETE_ANY_ROLES = ['admin', 'coordinator'];

/**
 * Whether `user` may delete this certificate request, and if not, why.
 *
 * An issued certificate (approved or ready for pickup) is never deleted: the
 * faculty member may already hold it, and a deleted row would leave a
 * certificate the system no longer recognises. Admins and coordinators may
 * delete a pending or declined request; a faculty member may withdraw only
 * their own request, and only while it is still pending.
 *
 * @returns {{ ok: true } | { ok: false, forbidden: boolean, reason: string }}
 */
function canDeleteCertificate(cert, user) {
  const isOwner = cert.faculty_id === user.instructor_id || cert.requested_by_user_id === user.id;
  const isManager = DELETE_ANY_ROLES.includes(user.role);

  if (!isManager && !isOwner) {
    return { ok: false, forbidden: true, reason: 'You do not have permission to delete this certificate request.' };
  }
  if (![CERTIFICATE_STATUS.PENDING, CERTIFICATE_STATUS.REJECTED].includes(cert.status)) {
    return { ok: false, forbidden: false, reason: 'An issued certificate cannot be deleted.' };
  }
  if (!isManager && cert.status !== CERTIFICATE_STATUS.PENDING) {
    return { ok: false, forbidden: true, reason: 'Only a pending request can be withdrawn.' };
  }
  return { ok: true };
}

module.exports = {
  canDeleteCertificate,
  CERTIFICATE_STATUS,
  CERTIFICATE_STATUS_LABELS,
  CERTIFICATE_TYPES,
  CERTIFICATE_TYPE_KEYS,
  DEFAULT_CERTIFICATE_TYPE,
  SOURCE_COLUMNS,
  IP_CERTIFIABLE_STAGES,
  CREATIVE_WORK_TYPE,
  VALID_PURPOSES,
  PURPOSE_LABELS,
  isCertificateType,
  generateCertificateId,
  validateCertificateRequest,
};
