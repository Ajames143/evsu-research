/**
 * Row-level scoping helpers.
 *
 * Every list endpoint used to narrow results with `role === 'faculty' && instructor_id`.
 * When a faculty user had no `faculty` row that condition was false, the ownership
 * filter was dropped entirely, and the endpoint returned every record in the system
 * (audit finding A-7). The guard failed open — exactly backwards.
 *
 * These helpers fail closed instead: a faculty user without a profile is scoped to
 * an id that matches nothing, so they see none of their own data rather than all of
 * everyone's. Use them instead of hand-writing the condition.
 */

/** Roles that legitimately see every researcher's records. */
const OVERSIGHT_ROLES = ['admin', 'coordinator', 'staff', 'director'];

/** Roles allowed to modify research records they do not own. */
const MANAGER_ROLES = ['admin', 'coordinator'];

/** True when this user's queries must be narrowed to their own records. */
function isScoped(user) {
  return !OVERSIGHT_ROLES.includes(user?.role);
}

/**
 * The instructor_id to scope by. Returns -1 — an id no row can have — when a
 * scoped user has no faculty profile, so the query matches nothing.
 */
function scopedInstructorId(user) {
  return user?.instructor_id ?? -1;
}

/** True when the user may act on records belonging to other researchers. */
function isManager(user) {
  return MANAGER_ROLES.includes(user?.role);
}

module.exports = { OVERSIGHT_ROLES, MANAGER_ROLES, isScoped, scopedInstructorId, isManager };
