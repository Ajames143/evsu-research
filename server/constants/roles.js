/**
 * Canonical role list — single source of truth for the backend.
 * Mirrors client/src/utils/constants.js ROLE_LABELS/PERMISSIONS.
 */
const ROLES = ['admin', 'coordinator', 'faculty', 'staff', 'director'];

const ADMIN_POSITIONS = ['head', 'rmeo'];

const ROLE_LABELS = {
  admin:       'Administrator',
  coordinator: 'Research Coordinator',
  faculty:     'Faculty',
  staff:       'Staff',
  director:    'Director',
};

module.exports = { ROLES, ADMIN_POSITIONS, ROLE_LABELS };
