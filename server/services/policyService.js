const policies = require('../repositories/policyRepository');
const NotificationService = require('./notificationService');
const { storedPathFor } = require('../middleware/policyUpload');
const { validateMagicBytes } = require('../middleware/upload');
const { removeStored } = require('../infrastructure/fileStore');
const { parsePagination, buildMeta } = require('../core/pagination');
const { BadRequestError, NotFoundError, ConflictError } = require('../core/AppError');
const { isManager } = require('../utils/scope');
const { assertOwnsProposal } = require('./proposalAccess');
const { logger } = require('../utils/logger');
const {
  DOC_TYPES, STATUSES, PUBLIC_STATUSES, TYPE_LABELS, clean, cleanDate,
} = require('../domain/policy');

/** Attachment columns for a newly uploaded file, or nulls when there is none. */
function attachmentColumns(file) {
  return {
    fileName: file ? file.originalname : null,
    filePath: file ? storedPathFor(file.filename) : null,
    fileSize: file ? file.size : null,
    fileType: file ? file.mimetype : null,
  };
}

/** A declared PDF/Word file whose bytes say otherwise is refused. */
function assertFileMatchesType(file, context) {
  if (!file || validateMagicBytes(file.path, file.mimetype)) return;
  logger.warn(`${context} — magic byte mismatch`, { filename: file.originalname, mimetype: file.mimetype });
  throw new BadRequestError('File content does not match its type');
}

/** Tells every active user that a new issuance is in force. */
async function announce(policyId, title, docType) {
  try {
    const users = await policies.findActiveUserIds();
    const truncTitle = title.length > 60 ? `${title.substring(0, 60)}…` : title;
    await NotificationService.notifyBulk(users.map(u => u.id), {
      title:   `New ${TYPE_LABELS[docType] || 'Policy'} Issued`,
      message: `"${truncTitle}" is now in effect.`,
      icon:     'fa-gavel',
      link:     `/policies?highlight=${policyId}`,
      category: 'announcements',
    });
  } catch (err) {
    // A failed announcement must not undo a published policy.
    logger.error('Policy announcement failed', { policyId, error: err.message });
  }
}

/** A duplicate policy number is the caller's problem, not a server fault. */
function rethrowAsConflict(err) {
  if (err.code === 'ER_DUP_ENTRY') throw new ConflictError('That policy number is already in use');
  throw err;
}

const PolicyService = {
  /** Everyone reads the register; only managers see anything not yet active. */
  async list(user, query) {
    const pagination = parsePagination(query);

    let where = 'WHERE p.deleted_at IS NULL';
    const params = [];

    if (!isManager(user)) {
      where += ` AND p.status IN (${PUBLIC_STATUSES.map(() => '?').join(', ')})`;
      params.push(...PUBLIC_STATUSES);
    } else if (query.status && STATUSES.includes(query.status)) {
      where += ' AND p.status = ?';
      params.push(query.status);
    }

    if (query.doc_type && DOC_TYPES.includes(query.doc_type)) {
      where += ' AND p.doc_type = ?';
      params.push(query.doc_type);
    }

    if (query.q) {
      where += ' AND (p.title LIKE ? OR p.policy_number LIKE ? OR p.description LIKE ?)';
      const like = `%${query.q}%`;
      params.push(like, like, like);
    }

    const total = await policies.count(where, params);
    const rows  = await policies.findPage(where, params, pagination);

    return { policies: rows, meta: buildMeta(total, pagination) };
  },

  async find(id, user) {
    const policy = await policies.findDetail(id);
    // An unpublished issuance is invisible rather than forbidden — a 403 would
    // confirm that a draft with this id exists.
    if (!policy) throw new NotFoundError('Policy not found');
    if (!isManager(user) && !PUBLIC_STATUSES.includes(policy.status)) {
      throw new NotFoundError('Policy not found');
    }
    return policy;
  },

  async create(body, file, user) {
    const title = clean(body.title);
    if (!title) throw new BadRequestError('Title is required');

    const docType = DOC_TYPES.includes(body.doc_type) ? body.doc_type : 'policy';
    const status  = STATUSES.includes(body.status)   ? body.status   : 'draft';

    assertFileMatchesType(file, 'Policy upload rejected');

    const supersedesId = parseInt(body.supersedes_id, 10);
    const supersedes = Number.isInteger(supersedesId) && supersedesId > 0 ? supersedesId : null;
    if (supersedes && !await policies.findLiveId(supersedes)) {
      throw new BadRequestError('The policy being superseded does not exist');
    }

    const sourceProposalIdRaw = parseInt(body.source_proposal_id, 10);
    const sourceProposalId = Number.isInteger(sourceProposalIdRaw) && sourceProposalIdRaw > 0
      ? sourceProposalIdRaw
      : null;

    let id;
    try {
      if (sourceProposalId) await assertOwnsProposal(user, sourceProposalId, 'The source proposal is outside your scope.');
      id = await policies.create({
        policyNumber:  clean(body.policy_number),
        title,
        docType,
        description:   clean(body.description),
        issuingOffice: clean(body.issuing_office),
        effectiveDate: cleanDate(body.effective_date),
        reviewDate:    cleanDate(body.review_date),
        status,
        supersedesId:  supersedes,
        sourceProposalId,
        version:       clean(body.version),
        ...attachmentColumns(file),
        createdBy:     user.id,
      });
    } catch (err) {
      rethrowAsConflict(err);
    }

    // Retiring the predecessor is part of publishing the replacement — doing it
    // here keeps the register from showing two active versions at once.
    if (supersedes && status === 'active') await policies.markSuperseded(supersedes);
    if (status === 'active') await announce(id, title, docType);

    return { id, audit: { title, doc_type: docType, status } };
  },

  /**
   * Fields left out of the body keep their current value; a new `document`
   * replaces the attachment and the old file is deleted.
   */
  async update(id, body, file, user) {
    const current = await policies.findLive(id);
    if (!current) throw new NotFoundError('Policy not found');

    assertFileMatchesType(file, 'Policy upload rejected');

    const title = body.title !== undefined ? clean(body.title) : current.title;
    if (!title) throw new BadRequestError('Title is required');

    const status  = STATUSES.includes(body.status)   ? body.status   : current.status;
    const docType = DOC_TYPES.includes(body.doc_type) ? body.doc_type : current.doc_type;

    // COALESCE-style: only overwrite a column the request actually carried.
    const pick = (key, transform = clean) =>
      (body[key] !== undefined ? transform(body[key]) : current[key]);

    const parseProposalId = (value) => {
      const id = parseInt(value, 10);
      return Number.isInteger(id) && id > 0 ? id : null;
    };

    const sourceProposalId = pick('source_proposal_id', parseProposalId);
    try {
      if (current.source_proposal_id) await assertOwnsProposal(user, current.source_proposal_id, 'The source proposal is outside your scope.');
      if (sourceProposalId && sourceProposalId !== current.source_proposal_id) {
        await assertOwnsProposal(user, sourceProposalId, 'The source proposal is outside your scope.');
      }
      await policies.update(id, {
        policyNumber:  pick('policy_number'),
        title,
        docType,
        description:   pick('description'),
        issuingOffice: pick('issuing_office'),
        effectiveDate: pick('effective_date', cleanDate),
        reviewDate:    pick('review_date', cleanDate),
        status,
        version:       pick('version'),
        sourceProposalId,
      }, file ? attachmentColumns(file) : null);
    } catch (err) {
      rethrowAsConflict(err);
    }

    if (file && current.file_path) removeStored(current.file_path);

    // Publishing is the moment the issuance becomes real, so the announcement
    // fires on that transition rather than on every save.
    if (status === 'active' && current.status !== 'active') {
      if (current.supersedes_id) await policies.markSuperseded(current.supersedes_id);
      await announce(id, title, docType);
    }

    return {
      oldValues: { title: current.title, status: current.status, doc_type: current.doc_type },
      newValues: { title, status, doc_type: docType },
    };
  },

  /**
   * Soft delete. A withdrawn issuance still has to be produceable for audit,
   * and anything that superseded it points back at this row, so the file stays.
   */
  async remove(id) {
    const result = await policies.softDelete(id);
    if (result.affectedRows === 0) throw new NotFoundError('Policy not found');
  },
};

module.exports = PolicyService;
