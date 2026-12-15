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

/** Roles that legitimately see every researcher's records (within their org scope, below). */
const OVERSIGHT_ROLES = ['admin', 'coordinator', 'staff', 'director', 'executive'];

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

/**
 * True when the user may edit or delete a record that carries an
 * `instructor_id`: managers may touch any of them, everyone else only their own.
 *
 * The record modules each spelled this out as their own `mayModify` helper;
 * one definition keeps them from drifting apart.
 */
function canModifyRecord(user, row) {
  return isManager(user) || row?.instructor_id === user?.instructor_id;
}

// ── Organisational scope (migration 085) ────────────────────────────────────

/** Oversight roles that may be limited to one campus or college. */
const ORG_SCOPED_ROLES = ['coordinator', 'executive'];

/**
 * The campus/college this user is limited to: null when they see the whole
 * university, `{ none: true }` when they see nothing. An Executive with no
 * scope is university management; a Coordinator with no scope has not been
 * assigned one yet, so fails closed like the faculty helpers above.
 */
function orgScopeOf(user) {
  if (!ORG_SCOPED_ROLES.includes(user?.role)) return null;
  const campus = user.scope_campus || null;
  const college = user.scope_college || null;
  const departmentId = user.scope_department_id ? Number(user.scope_department_id) : null;
  if (!campus && !college && !departmentId) return user.role === 'coordinator' ? { none: true } : null;
  return { campus, college, departmentId };
}

/** True when the user sees only part of the university. */
function isOrgScoped(user) {
  return orgScopeOf(user) !== null;
}

/**
 * SQL limiting rows to the user's scope, by the faculty id that owns each row.
 * A record belongs to its researcher's campus (their profile's, else their
 * department's), their department's college and, when the scope names one, their
 * department (migration 115). `facultyIdExpr` is a column
 * reference from server code, never request input.
 *
 * @returns {{ sql: string, params: any[] }} — `1 = 1` when unrestricted
 */
function orgScopeSql(user, facultyIdExpr) {
  const scope = orgScopeOf(user);
  if (!scope) return { sql: '1 = 1', params: [] };
  if (scope.none) return { sql: '1 = 0', params: [] };

  const conds = [];
  const params = [];
  if (scope.campus)  { conds.push("COALESCE(NULLIF(scope_f.campus, ''), scope_d.campus) = ?"); params.push(scope.campus); }
  if (scope.college) { conds.push('scope_d.college = ?'); params.push(scope.college); }
  if (scope.departmentId) { conds.push('scope_f.department_id = ?'); params.push(scope.departmentId); }
  return {
    sql: `EXISTS (SELECT 1 FROM faculty scope_f
                   LEFT JOIN departments scope_d ON scope_d.id = scope_f.department_id
                  WHERE scope_f.id = ${facultyIdExpr} AND ${conds.join(' AND ')})`,
    params,
  };
}

module.exports = {
  OVERSIGHT_ROLES,
  ORG_SCOPED_ROLES,
  orgScopeOf,
  isOrgScoped,
  orgScopeSql,
  MANAGER_ROLES,
  isScoped,
  scopedInstructorId,
  isManager,
  canModifyRecord,
};
