const dissemination = require('../repositories/disseminationRepository');
const verifications = require('../repositories/verificationRepository');
const notificationService = require('./notificationService');
const { parsePagination, buildMeta } = require('../core/pagination');
const { BadRequestError, ForbiddenError, NotFoundError, ConflictError } = require('../core/AppError');
const {
  VERIFICATION_STATUS,
  VALID_VERIFICATION_STATUSES,
  VERIFICATION_ACTIONS,
  VERIFIABLE_TYPES,
  isVerifiableType,
  isVerifier,
  validateDecision,
} = require('../domain/verification');

const VerificationService = {
  /** The queue, defaulting to what is waiting for a decision. */
  async list(query) {
    const pagination = parsePagination(query);
    const status = query.status === 'all' ? null
      : (VALID_VERIFICATION_STATUSES.includes(query.status) ? query.status : VERIFICATION_STATUS.FOR_VERIFICATION);
    const types = isVerifiableType(query.type) ? [query.type] : Object.keys(VERIFIABLE_TYPES);
    const search = typeof query.search === 'string' && query.search.trim() ? query.search.trim() : null;

    const filters = { types, status, search };
    const total = Number(await verifications.count(filters));
    const rows = await verifications.findPage(filters, pagination);

    // A record that belongs to a research project opens that project.
    const data = rows.map(r => {
      const { link } = VERIFIABLE_TYPES[r.record_type];
      return { ...r, link: r.link_id ? `${link}/${r.link_id}` : link };
    });
    return { data, meta: buildMeta(total, pagination) };
  },

  async evidence(type, id) {
    if (!isVerifiableType(type)) throw new BadRequestError('Unknown record type.');
    const record = await verifications.findEvidence(type, id);
    if (!record) throw new NotFoundError('Record not found.');

    const { file_name, file_path, ...details } = record;
    const documents = type === 'dissemination'
      ? await dissemination.findDocumentsForRecords([id])
      : file_path ? [{ file_name, file_path }] : [];
    return { ...details, documents };
  },

  async counts() {
    const counts = Object.fromEntries(VALID_VERIFICATION_STATUSES.map(s => [s, 0]));
    for (const row of await verifications.countsByStatus()) {
      if (row.status in counts) counts[row.status] = Number(row.count);
    }
    counts.all = VALID_VERIFICATION_STATUSES.reduce((total, status) => total + counts[status], 0);
    return counts;
  },

  /** Verify or return one record. Nobody verifies their own work. */
  async decide(type, id, body, user) {
    if (!isVerifier(user)) throw new ForbiddenError('Only ORME can verify records.');
    if (!isVerifiableType(type)) throw new BadRequestError('Unknown record type.');

    const errors = validateDecision(body);
    if (errors.length) throw new BadRequestError(errors.join(' '));

    const record = await verifications.findRecord(type, id);
    if (!record) throw new NotFoundError('Record not found.');

    const ownsIt = record.owner_user_id === user.id || (user.instructor_id && (
      record.instructor_id === user.instructor_id
      || (type === 'publication' && await verifications.isPublicationCoAuthor(id, user.instructor_id))
    ));
    if (ownsIt) throw new ForbiddenError('You cannot verify a record you are an author of.');

    const status = VERIFICATION_ACTIONS[body.action];
    if (record.verification_status === status) {
      throw new ConflictError(`This record is already ${status === VERIFICATION_STATUS.VERIFIED ? 'verified' : 'returned'}.`);
    }
    // An edit resubmits a returned record to the waiting queue. Skipping that
    // step would let ORME approve evidence that faculty has not corrected.
    if (body.action === 'verify' && record.verification_status === VERIFICATION_STATUS.RETURNED) {
      throw new ConflictError('This record must be corrected and resubmitted before it can be verified.');
    }

    const remarks = typeof body.remarks === 'string' && body.remarks.trim() ? body.remarks.trim() : null;
    const { affectedRows } = await verifications.setDecision(type, id, {
      status, remarks, userId: user.id, previousStatus: record.verification_status, updatedAt: record.updated_at,
    });
    if (!affectedRows) throw new ConflictError('This record changed. Refresh the queue and review the evidence again.');

    if (record.owner_user_id) {
      const { label, link } = VERIFIABLE_TYPES[type];
      const verified = status === VERIFICATION_STATUS.VERIFIED;
      await notificationService.notify({
        userId:  record.owner_user_id,
        title:   verified ? `${label} verified` : `${label} returned for correction`,
        message: verified
          ? `"${record.title}" was verified by ORME and now counts in official reports.`
          : `"${record.title}" was returned: ${remarks}`,
        icon:    verified ? 'fa-check-circle' : 'fa-exclamation-triangle',
        link,
      });
    }

    return {
      oldValues: { verification_status: record.verification_status },
      newValues: { verification_status: status, remarks },
    };
  },

  /**
   * Call after a write to a verifiable record. An edit by anyone but a verifier
   * changes what was checked, so the record goes back in the queue.
   */
  async afterEdit(type, id, user) {
    if (isVerifier(user)) return;
    await verifications.resubmit(type, id);
  },
};

module.exports = VerificationService;
