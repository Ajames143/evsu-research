const proposals = require('../repositories/proposalRepository');
const reviews = require('../repositories/reviewRepository');
const { ForbiddenError } = require('../core/AppError');
const { isManager, isScoped } = require('../utils/scope');
const OrgScopeService = require('./orgScopeService');

async function assertMayReadProposal(user, proposal) {
  try {
    await assertReadByRole(user, proposal);
  } catch (err) {
    // A panel member reads the research they were seated to hear, even when it
    // is outside their own records or their organization scope.
    if (err instanceof ForbiddenError && user?.id && await reviews.findActiveAssignment(proposal.id, user.id)) return;
    throw err;
  }
}

async function assertReadByRole(user, proposal) {
  if (!isScoped(user)) return OrgScopeService.assertCovers(user, proposal.instructor_id);
  if (user.role === 'faculty' && (
    (user.instructor_id != null && proposal.instructor_id === user.instructor_id)
    || await proposals.findAuthorship(proposal.id, user.instructor_id, user.email)
  )) return;
  throw new ForbiddenError('Access denied.');
}

/**
 * The one ownership rule every module hanging off a proposal shares.
 *
 * Managers may act within their organization scope. Faculty must own the
 * proposal. Output links can also require the proposal to share the output owner.
 *
 * @param {object} user
 * @param {number|string} proposalId
 * @param {string} message — the module's wording for the refusal
 */
async function assertOwnsProposal(user, proposalId, message, outputOwnerId) {
  if (!isManager(user)) {
    if (!await proposals.findOwned(proposalId, user.instructor_id)) throw new ForbiddenError(message);
    return;
  }
  const proposal = await proposals.findEditable(proposalId);
  if (!proposal || (outputOwnerId != null && proposal.instructor_id !== outputOwnerId)) {
    throw new ForbiddenError(message);
  }
  await OrgScopeService.assertCovers(user, proposal.instructor_id);
}

module.exports = { assertMayReadProposal, assertOwnsProposal };
