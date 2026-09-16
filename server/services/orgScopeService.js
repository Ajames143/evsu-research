const orgScope = require('../repositories/orgScopeRepository');
const { BadRequestError, ForbiddenError } = require('../core/AppError');
const { orgScopeOf, ORG_SCOPED_ROLES } = require('../utils/scope');

/**
 * Organisational scope checks on a single record (migration 085). List queries
 * narrow themselves with utils/scope orgScopeSql; opening or changing one record
 * owned by a researcher outside the user's campus or college is refused here.
 */
const OrgScopeService = {
  /** Whether this user's scope covers records owned by this faculty member. */
  async covers(user, facultyId) {
    const scope = orgScopeOf(user);
    if (!scope) return true;
    if (scope.none) return false;
    const org = facultyId ? await orgScope.findFacultyOrg(facultyId) : null;
    if (!org) return false;
    return (!scope.campus || org.campus === scope.campus) && (!scope.college || org.college === scope.college);
  },

  async assertCovers(user, facultyId) {
    if (!await OrgScopeService.covers(user, facultyId)) {
      throw new ForbiddenError(
        orgScopeOf(user)?.none
          ? 'Your account has no campus or college assigned yet. Ask the ORME Head to assign one.'
          : 'This record belongs to a campus or college outside your scope.'
      );
    }
  },

  /**
   * The scope fields for an account, validated. Only coordinators and
   * executives carry one; every other role is cleared.
   */
  async resolveScope(role, body) {
    if (!ORG_SCOPED_ROLES.includes(role)) return { scope_campus: null, scope_college: null };
    const campus = typeof body.scope_campus === 'string' && body.scope_campus.trim() ? body.scope_campus.trim() : null;
    const college = typeof body.scope_college === 'string' && body.scope_college.trim() ? body.scope_college.trim() : null;
    if (campus && !await orgScope.campusExists(campus)) throw new BadRequestError('Invalid scope campus.');
    if (college && !await orgScope.collegeExists(college)) throw new BadRequestError('Invalid scope college.');
    return { scope_campus: campus, scope_college: college };
  },

  colleges() {
    return orgScope.colleges();
  },
};

module.exports = OrgScopeService;
