const { isScoped, scopedInstructorId, isManager, OVERSIGHT_ROLES } = require('../utils/scope');

/**
 * Row-level scoping (audit finding A-7).
 *
 * List endpoints narrowed results with `role === 'faculty' && instructor_id`.
 * A faculty user with no faculty profile made that false, the ownership filter
 * was skipped entirely, and the endpoint returned every record in the system.
 * The guard failed open; these tests pin the fail-closed behaviour.
 */
describe('isScoped', () => {
  it('scopes faculty to their own records', () => {
    expect(isScoped({ role: 'faculty', instructor_id: 3 })).toBe(true);
  });

  it('scopes a faculty user who has no profile', () => {
    expect(isScoped({ role: 'faculty', instructor_id: null })).toBe(true);
  });

  it.each(OVERSIGHT_ROLES)('does not scope the %s oversight role', (role) => {
    expect(isScoped({ role, instructor_id: null })).toBe(false);
  });

  it('scopes an unknown or missing role rather than exposing everything', () => {
    expect(isScoped({ role: 'something_new' })).toBe(true);
    expect(isScoped({})).toBe(true);
    expect(isScoped(null)).toBe(true);
  });
});

describe('scopedInstructorId', () => {
  it('returns the real instructor id when there is one', () => {
    expect(scopedInstructorId({ role: 'faculty', instructor_id: 42 })).toBe(42);
  });

  it('returns an id that matches no row when the profile is missing', () => {
    // -1 is the whole point: the query must return nothing, not everything.
    expect(scopedInstructorId({ role: 'faculty', instructor_id: null })).toBe(-1);
    expect(scopedInstructorId({ role: 'faculty' })).toBe(-1);
    expect(scopedInstructorId(null)).toBe(-1);
  });

  it('never returns null or undefined, which would break the SQL comparison', () => {
    for (const user of [null, undefined, {}, { instructor_id: undefined }]) {
      expect(scopedInstructorId(user)).not.toBeNull();
      expect(scopedInstructorId(user)).not.toBeUndefined();
    }
  });
});

describe('isManager', () => {
  it('admits admin and coordinator', () => {
    expect(isManager({ role: 'admin' })).toBe(true);
    expect(isManager({ role: 'coordinator' })).toBe(true);
  });

  it('excludes the read-only oversight roles', () => {
    // The bug this replaces tested `role !== 'faculty'`, which let both through.
    expect(isManager({ role: 'staff' })).toBe(false);
    expect(isManager({ role: 'director' })).toBe(false);
  });

  it('excludes faculty and unknown roles', () => {
    expect(isManager({ role: 'faculty' })).toBe(false);
    expect(isManager({ role: 'whatever' })).toBe(false);
    expect(isManager(null)).toBe(false);
  });
});
