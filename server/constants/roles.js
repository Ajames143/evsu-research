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
  monitoring_viewer: 'Monitoring and Evaluation Officer',
};

module.exports = { ROLES, ADMIN_POSITIONS, ROLE_LABELS };
