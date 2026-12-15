/**
 * Canonical role list — single source of truth for the backend.
 * Mirrors client/src/utils/constants.js ROLE_LABELS/PERMISSIONS.
 */
const ROLES = ['admin', 'coordinator', 'faculty', 'staff', 'director', 'executive', 'external_reviewer', 'ethics_reviewer', 'monitoring_viewer'];

const ADMIN_POSITIONS = ['head', 'rmeo'];

const ROLE_LABELS = {
  admin:       'Admin (RMEO)',
  faculty:     'Faculty',
  coordinator: 'Research Coordinator',
  staff:       'Staff',
  director:    'Director',
  external_reviewer: 'External Reviewer',
  // Read-only university management (migration 085); may be scoped to a campus or college.
  executive:   'Executive',
  ethics_reviewer: 'Ethics Committee Reviewer',
  // The M&E Officer. Monitors and evaluates: records evaluations and their
  // follow-ups (domain/evaluationFollowUp.js) and exports, but never verifies
  // or imports accomplishments (that is ORME: admin and staff). Its allowed API calls are listed in
  // domain/meOfficerAccess.js. Keep the key; it is stored in users.role.
  monitoring_viewer: 'Monitoring and Evaluation Officer',
};

module.exports = { ROLES, ADMIN_POSITIONS, ROLE_LABELS };
