/**
 * Canonical role list — single source of truth for the backend.
 * Mirrors client/src/utils/constants.js ROLE_LABELS/PERMISSIONS.
 */
const ROLES = ['admin', 'coordinator', 'faculty', 'staff', 'director', 'executive'];

const ADMIN_POSITIONS = ['head', 'rmeo'];

const ROLE_LABELS = {
  admin:       'Administrator',
  coordinator: 'Research Coordinator',
  faculty:     'Faculty',
  staff:       'Staff',
  director:    'Director',
  // Read-only university management (migration 085); may be scoped to a campus or college.
  executive:   'Executive',
};

module.exports = { ROLES, ADMIN_POSITIONS, ROLE_LABELS };
