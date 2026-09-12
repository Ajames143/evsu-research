/**
 * Domain rules and constants for Research Certificates.
 * Pure functions with no database dependencies.
 */
const crypto = require('crypto');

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

const VALID_PURPOSES = [
  'nbc_461_promotion',
  'university_accreditation',
  'grant_funding_requirement',
  'personal_academic_file',
  'other',
];

const PURPOSE_LABELS = {
  nbc_461_promotion: 'NBC 461 / Faculty Promotion & Ranking',
  university_accreditation: 'University Accreditation & Quality Assurance',
  grant_funding_requirement: 'Grant / Funding Agency Requirement',
  personal_academic_file: 'Personal Academic & Research Portfolio',
  other: 'Other Institutional Requirement',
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
 * Validates request input fields.
 */
function validateCertificateRequest({ publicationId, purpose, remarks }) {
  const errors = [];
  if (!publicationId || isNaN(Number(publicationId))) {
    errors.push('A valid publication must be selected.');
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

module.exports = {
  CERTIFICATE_STATUS,
  CERTIFICATE_STATUS_LABELS,
  VALID_PURPOSES,
  PURPOSE_LABELS,
  generateCertificateId,
  validateCertificateRequest,
};
