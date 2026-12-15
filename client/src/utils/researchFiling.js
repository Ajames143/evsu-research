/**
 * Who may file research (start a draft, save its form, submit it): faculty,
 * and an admin or research coordinator whose account also has a faculty profile.
 *
 * Mirrors server/domain/researchFiling.js, which the API enforces; keep the two in step.
 */
const FILER_ROLES_WITH_PROFILE = ['admin', 'coordinator'];

export function canFileResearch(user) {
  if (!user) return false;
  if (user.role === 'faculty') return true;
  return FILER_ROLES_WITH_PROFILE.includes(user.role) && Boolean(user.instructor_id);
}
