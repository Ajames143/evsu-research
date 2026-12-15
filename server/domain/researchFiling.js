/**
 * Who may file research (start a draft, save its form, submit it).
 *
 * A faculty member always may. An admin or a research coordinator may too when
 * the account also has a faculty profile: staff who are researchers themselves
 * (migrations 022–025 gave these roles to roster members) file their own work
 * under that profile.
 * What a filer may then do to a given record — own drafts only, open call,
 * quota — is still decided per record in proposalService.
 *
 * Mirrored on the client in client/src/utils/researchFiling.js; keep the two in step.
 */

/** Roles that may file only when the account has a faculty profile. */
const FILER_ROLES_WITH_PROFILE = ['admin', 'coordinator'];

function canFileResearch(user) {
  if (!user) return false;
  if (user.role === 'faculty') return true;
  return FILER_ROLES_WITH_PROFILE.includes(user.role) && Boolean(user.instructor_id);
}

module.exports = { canFileResearch, FILER_ROLES_WITH_PROFILE };
