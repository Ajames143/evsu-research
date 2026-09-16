const repo = require('../repositories/policyUtilizationRepository');
const proposals = require('../repositories/proposalRepository');
const OrgScopeService = require('./orgScopeService');
const verificationService = require('./verificationService');
const { BadRequestError, ForbiddenError, NotFoundError } = require('../core/AppError');
const { isScoped, canModifyRecord } = require('../utils/scope');
const { POLICY_UTILIZATION_STAGES, normalize } = require('../domain/policyUtilization');

/** Same reading rule as the research itself: oversight roles in scope, the owner, or a listed author. */
async function assertMayRead(user, research) {
  if (!isScoped(user)) return OrgScopeService.assertCovers(user, research.instructor_id);
  if (research.instructor_id === user.instructor_id) return;
  if (await proposals.findAuthorship(research.id, user.instructor_id)) return;
  throw new ForbiddenError('Access denied.');
}

async function assertMayWrite(user, row) {
  if (!canModifyRecord(user, row)) throw new ForbiddenError('Only the researcher or ORME can record policy utilization for this research.');
  await OrgScopeService.assertCovers(user, row.instructor_id);
}

async function validated(body, options) {
  const { errors, values } = normalize(body, options);
  if (errors.length) throw new BadRequestError(errors[0]);
  if (values.policy_id && !(await repo.policyExists(values.policy_id))) {
    throw new BadRequestError('That policy is not in the register.');
  }
  return values;
}

const PolicyUtilizationService = {
  async list(proposalId, user) {
    const research = await repo.findResearchOwner(proposalId);
    if (!research) throw new NotFoundError('Research record not found.');
    await assertMayRead(user, research);
    const canWrite = canModifyRecord(user, research);
    return {
      stages: POLICY_UTILIZATION_STAGES,
      can_write: canWrite,
      records: await repo.findForResearch([proposalId]),
      policies: canWrite ? await repo.policyOptions() : [],
    };
  },

  async create(proposalId, body, user) {
    const research = await repo.findResearchOwner(proposalId);
    if (!research) throw new NotFoundError('Research record not found.');
    await assertMayWrite(user, research);
    const values = await validated(body, { partial: false });
    const id = await repo.create({
      ...values, proposal_id: proposalId, instructor_id: research.instructor_id, created_by: user.id,
    });
    return repo.find(id);
  },

  async update(id, body, user) {
    const row = await repo.find(id);
    if (!row) throw new NotFoundError('Policy utilization record not found.');
    await assertMayWrite(user, row);
    const values = await validated(body, { partial: true });
    await repo.update(id, values);
    await verificationService.afterEdit('policy_utilization', id, user);
    return { oldValues: row, newValues: await repo.find(id) };
  },

  async remove(id, user) {
    const row = await repo.find(id);
    if (!row) throw new NotFoundError('Policy utilization record not found.');
    await assertMayWrite(user, row);
    await repo.softDelete(id);
    return row;
  },
};

module.exports = PolicyUtilizationService;
