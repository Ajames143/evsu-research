const proposals = require('../repositories/proposalRepository');
const { ForbiddenError } = require('../core/AppError');
const { isManager } = require('../utils/scope');

/**
 * The one ownership rule every module hanging off a proposal shares.
 *
 * Managers act on any proposal. Everyone else — including the Staff and
 * Director oversight roles — must own it. Testing "not faculty" here is what
 * let read-only roles through in audit finding A-5, so the check is written
 * once and reused rather than restated per module.
 *
 * @param {object} user
 * @param {number|string} proposalId
 * @param {string} message — the module's wording for the refusal
 */
async function assertOwnsProposal(user, proposalId, message) {
  if (isManager(user)) return;
  const owned = await proposals.findOwned(proposalId, user.instructor_id);
  if (!owned) throw new ForbiddenError(message);
}

module.exports = { assertOwnsProposal };
