const techTransfers = require('../repositories/techTransferRepository');
const verificationService = require('./verificationService');
const { resolveOwnerInstructorId, assertMayModify } = require('./recordOwnership');
const { assertOwnsProposal } = require('./proposalAccess');
const { parsePagination, buildMeta } = require('../core/pagination');
const { buildPatch } = require('../core/sqlPatch');
const { BadRequestError, ForbiddenError, NotFoundError } = require('../core/AppError');
const { isScoped, scopedInstructorId, isOrgScoped, orgScopeSql } = require('../utils/scope');
const OrgScopeService = require('./orgScopeService');

const { VALID_STAGES, VALID_STATUSES, WRITABLE, schema } = require('../domain/techTransfer');

const OWNERSHIP_MESSAGE = 'You can only link a technology transfer record to your own proposals.';

const NOT_FOUND = 'Technology transfer record not found.';

const TechTransferService = {
  async list(user, query) {
    const pagination = parsePagination(query);

    let where = 'WHERE t.deleted_at IS NULL';
    const params = [];

    if (isScoped(user)) {
      where += ' AND t.instructor_id = ?';
      params.push(scopedInstructorId(user));
    }
    if (isOrgScoped(user)) {
      const org = orgScopeSql(user, 't.instructor_id');
      where += ` AND ${org.sql}`;
      params.push(...org.params);
    }
    if (query.proposal_id) {
      where += ' AND t.proposal_id = ?';
      params.push(query.proposal_id);
    }
    if (query.stage && VALID_STAGES.includes(query.stage)) {
      where += ' AND t.stage = ?';
      params.push(query.stage);
    }
    if (query.status && VALID_STATUSES.includes(query.status)) {
      where += ' AND t.status = ?';
      params.push(query.status);
    }
    if (query.search) {
      where += ' AND (t.title LIKE ? OR t.partner_name LIKE ?)';
      params.push(`%${query.search}%`, `%${query.search}%`);
    }

    const total = await techTransfers.count(where, params);
    const rows  = await techTransfers.findPage(where, params, pagination);

    return { data: rows, meta: buildMeta(total, pagination) };
  },

  async find(id, user) {
    const row = await techTransfers.findDetail(id);
    if (!row) throw new NotFoundError(NOT_FOUND);
    if (isScoped(user) && row.instructor_id !== scopedInstructorId(user)) {
      throw new ForbiddenError('Access denied.');
    }
    await OrgScopeService.assertCovers(user, row.instructor_id);
    return row;
  },

  async create(body, user, { conn, importFacultyId } = {}) {
    if (!body.title || !String(body.title).trim()) throw new BadRequestError('Title is required.');

    const instructorId = importFacultyId ?? resolveOwnerInstructorId(user, body);
    await OrgScopeService.assertCovers(user, instructorId);

    const values = schema.normalizeAll(WRITABLE, body);
    values.stage  = values.stage  || 'for_assessment';
    values.ip_status = values.ip_status || 'none';
    values.status = values.status || 'active';

    // Verify the referenced proposal exists and belongs to the acting user,
    // matching the guard outcomeService applies on every proposal-linked create.
    if (values.proposal_id != null) {
      await assertOwnsProposal(user, values.proposal_id, OWNERSHIP_MESSAGE, instructorId);
    }

    const id = await techTransfers.create(instructorId, WRITABLE, values, conn);
    return { id, audit: { title: values.title, stage: values.stage } };
  },

  async update(id, body, user) {
    const row = await techTransfers.findLiveForWrite(id);
    if (!row) throw new NotFoundError(NOT_FOUND);
    assertMayModify(user, row, 'You can only edit your own technology transfer records.');
    await OrgScopeService.assertCovers(user, row.instructor_id);
    if (body.title !== undefined && !String(body.title).trim()) {
      throw new BadRequestError('Title cannot be empty.');
    }

    const values = schema.normalizePresent(WRITABLE, body);
    if (values.proposal_id != null && values.proposal_id !== row.proposal_id) {
      await assertOwnsProposal(user, values.proposal_id, OWNERSHIP_MESSAGE, row.instructor_id);
    }

    const patch = buildPatch(values);
    if (patch.isEmpty) throw new BadRequestError('Nothing to update.');

    await techTransfers.patch(id, patch);
    await verificationService.afterEdit('tech_transfer', id, user);
    return { oldValues: { stage: row.stage } };
  },

  async remove(id, user) {
    const row = await techTransfers.findLiveForWrite(id);
    if (!row) throw new NotFoundError(NOT_FOUND);
    assertMayModify(user, row, 'You can only delete your own technology transfer records.');
    await OrgScopeService.assertCovers(user, row.instructor_id);
    await techTransfers.softDelete(id);
  },
};

module.exports = TechTransferService;
