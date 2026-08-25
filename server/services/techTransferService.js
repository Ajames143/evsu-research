const techTransfers = require('../repositories/techTransferRepository');
const { resolveOwnerInstructorId, assertMayModify } = require('./recordOwnership');
const { parsePagination, buildMeta } = require('../core/pagination');
const { buildPatch } = require('../core/sqlPatch');
const { BadRequestError, ForbiddenError, NotFoundError } = require('../core/AppError');
const { isScoped, scopedInstructorId } = require('../utils/scope');
const { VALID_STAGES, VALID_STATUSES, WRITABLE, schema } = require('../domain/techTransfer');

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
    return row;
  },

  async create(body, user) {
    if (!body.title || !String(body.title).trim()) throw new BadRequestError('Title is required.');

    const instructorId = resolveOwnerInstructorId(user, body);

    const values = schema.normalizeAll(WRITABLE, body);
    values.stage  = values.stage  || 'disclosure';
    values.status = values.status || 'active';

    const id = await techTransfers.create(instructorId, WRITABLE, values);
    return { id, audit: { title: values.title, stage: values.stage } };
  },

  async update(id, body, user) {
    const row = await techTransfers.findLiveForWrite(id);
    if (!row) throw new NotFoundError(NOT_FOUND);
    assertMayModify(user, row, 'You can only edit your own technology transfer records.');

    if (body.title !== undefined && !String(body.title).trim()) {
      throw new BadRequestError('Title cannot be empty.');
    }

    const patch = buildPatch(schema.normalizePresent(WRITABLE, body));
    if (patch.isEmpty) throw new BadRequestError('Nothing to update.');

    await techTransfers.patch(id, patch);
    return { oldValues: { stage: row.stage } };
  },

  async remove(id, user) {
    const row = await techTransfers.findLiveForWrite(id);
    if (!row) throw new NotFoundError(NOT_FOUND);
    assertMayModify(user, row, 'You can only delete your own technology transfer records.');
    await techTransfers.softDelete(id);
  },
};

module.exports = TechTransferService;
