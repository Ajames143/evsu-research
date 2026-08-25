const { BadRequestError, ForbiddenError } = require('../core/AppError');
const { isManager, canModifyRecord } = require('../utils/scope');

/**
 * Ownership rules shared by the standalone record modules (technology transfer,
 * commercialization) — records that belong to a researcher but are not attached
 * to a proposal.
 */

/**
 * Whose record this is going to be.
 *
 * Admin/coordinator record a case on a researcher's behalf; a faculty member's
 * own profile is the only owner they can name.
 */
function resolveOwnerInstructorId(user, body) {
  let instructorId = user.instructor_id;
  if (isManager(user) && body.instructor_id) {
    instructorId = parseInt(body.instructor_id, 10);
  }
  if (!Number.isInteger(instructorId) || instructorId <= 0) {
    throw new BadRequestError('A faculty profile is required to own this record.');
  }
  return instructorId;
}

/** Throws unless the user may write to this record. */
function assertMayModify(user, row, message) {
  if (!canModifyRecord(user, row)) throw new ForbiddenError(message);
}

module.exports = { resolveOwnerInstructorId, assertMayModify };
