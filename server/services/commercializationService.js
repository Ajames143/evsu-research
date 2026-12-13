const records = require('../repositories/commercializationRepository');
const verificationService = require('./verificationService');
const { resolveOwnerInstructorId, assertMayModify } = require('./recordOwnership');
const { assertOwnsProposal } = require('./proposalAccess');
const { parsePagination, buildMeta } = require('../core/pagination');
const { buildPatch } = require('../core/sqlPatch');
const { toId } = require('../core/ids');
const { BadRequestError, NotFoundError } = require('../core/AppError');
const { isScoped, scopedInstructorId, isOrgScoped, orgScopeSql } = require('../utils/scope');
const OrgScopeService = require('./orgScopeService');

const { VALID_STAGES, WRITABLE, schema } = require('../domain/commercialization');

const OWNERSHIP_MESSAGE = 'You can only link a commercialization record to your own proposals.';

const NOT_FOUND = 'Commercialization record not found.';

const CommercializationService = {
  async list(user, query) {
    const pagination = parsePagination(query);

    let where = 'WHERE c.deleted_at IS NULL';
    const params = [];

    if (isScoped(user)) {
      where += ' AND c.instructor_id = ?';
      params.push(scopedInstructorId(user));
    }
    if (isOrgScoped(user)) {
      const org = orgScopeSql(user, 'c.instructor_id');
      where += ` AND ${org.sql}`;
      params.push(...org.params);
    }
    if (query.id !== undefined) {
      where += ' AND c.id = ?';
      params.push(toId(query.id, 'record ID'));
    }
    if (query.proposal_id) {
      where += ' AND c.proposal_id = ?';
      params.push(query.proposal_id);
    }
    if (query.stage && VALID_STAGES.includes(query.stage)) {
      where += ' AND c.stage = ?';
      params.push(query.stage);
    }
    if (query.search) {
      where += ' AND (c.product_name LIKE ? OR c.partner_name LIKE ?)';
      params.push(`%${query.search}%`, `%${query.search}%`);
    }

    const total = await records.count(where, params);
    const rows  = await records.findPage(where, params, pagination);

    return { data: rows, meta: buildMeta(total, pagination) };
  },

  async create(body, user) {
    if (!body.product_name || !String(body.product_name).trim()) {
      throw new BadRequestError('Product name is required.');
    }

    const instructorId = resolveOwnerInstructorId(user, body);
    await OrgScopeService.assertCovers(user, instructorId);

    const values = schema.normalizeAll(WRITABLE, body);
    values.stage = values.stage || 'under_assessment';

    // Verify the referenced proposal exists and belongs to the acting user,
    // matching the guard outcomeService applies on every proposal-linked create.
    if (values.proposal_id != null) {
      await assertOwnsProposal(user, values.proposal_id, OWNERSHIP_MESSAGE, instructorId);
    }

    const id = await records.create(instructorId, WRITABLE, values);
    return { id, audit: { product_name: values.product_name, stage: values.stage } };
  },

  async update(id, body, user) {
    const row = await records.findLiveForWrite(id);
    if (!row) throw new NotFoundError(NOT_FOUND);
    assertMayModify(user, row, 'You can only edit your own commercialization records.');
    await OrgScopeService.assertCovers(user, row.instructor_id);
    if (body.product_name !== undefined && !String(body.product_name).trim()) {
      throw new BadRequestError('Product name cannot be empty.');
    }

    const values = schema.normalizePresent(WRITABLE, body);
    if (values.proposal_id != null && values.proposal_id !== row.proposal_id) {
      await assertOwnsProposal(user, values.proposal_id, OWNERSHIP_MESSAGE, row.instructor_id);
    }

    const patch = buildPatch(values);
    if (patch.isEmpty) throw new BadRequestError('Nothing to update.');

    await records.patch(id, patch);
    await verificationService.afterEdit('commercialization', id, user);
    return { oldValues: { stage: row.stage } };
  },

  async remove(id, user) {
    const row = await records.findLiveForWrite(id);
    if (!row) throw new NotFoundError(NOT_FOUND);
    assertMayModify(user, row, 'You can only delete your own commercialization records.');
    await OrgScopeService.assertCovers(user, row.instructor_id);
    await records.softDelete(id);
  },
};

module.exports = CommercializationService;
