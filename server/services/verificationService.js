const dissemination = require('../repositories/disseminationRepository');
const verifications = require('../repositories/verificationRepository');
const notificationService = require('./notificationService');
const { parsePagination, buildMeta } = require('../core/pagination');
const { AppError, BadRequestError, ForbiddenError, NotFoundError, ConflictError } = require('../core/AppError');
const {
  VERIFICATION_STATUS,
  VALID_VERIFICATION_STATUSES,
  VERIFICATION_ACTIONS,
  VERIFIABLE_TYPES,
  isVerifiableType,
  isVerifier,
  canUnverify,
  ownFacultyIds,
  validateDecision,
} = require('../domain/verification');

function queueFilters(query) {
  const status = query.status === 'all' ? null
    : (VALID_VERIFICATION_STATUSES.includes(query.status) ? query.status : VERIFICATION_STATUS.FOR_VERIFICATION);
  const types = isVerifiableType(query.type) ? [query.type] : Object.keys(VERIFIABLE_TYPES);
  const search = typeof query.search === 'string' ? query.search.trim() || null : null;
  return { types, status, search };
}

/** The most records one Verify All handles; the rest stay for another click. */
const VERIFY_ALL_LIMIT = 500;

const VerificationService = {
  /** The queue, defaulting to what is waiting for a decision. */
  async list(query) {
    const pagination = parsePagination(query);
    const filters = queueFilters(query);
    const total = Number(await verifications.count(filters));
    const rows = await verifications.findQueueRows(filters, pagination);

    // A record that belongs to a research project opens that project.
    const data = rows.map(r => {
      const { link } = VERIFIABLE_TYPES[r.record_type];
      return { ...r, link: r.link_id ? `${link}/${r.link_id}` : link };
    });
    return { data, meta: buildMeta(total, pagination) };
  },

  exportRows(query) {
    return verifications.findQueueRows(queueFilters(query));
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

    // "Own" covers the person, not just the login: an admin login split from
    // its holder's faculty login is linked to that profile (migration 113).
    const facultyIds = ownFacultyIds(user);
    let ownsIt = record.owner_user_id === user.id || facultyIds.includes(Number(record.instructor_id));
    if (!ownsIt && type === 'publication') {
      for (const facultyId of facultyIds) {
        if (await verifications.isPublicationCoAuthor(id, facultyId)) { ownsIt = true; break; }
      }
    }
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
   * Admin only: send a verified record back to the waiting queue. It stops
   * counting in reports until it is verified again. Only a verified record can
   * be unverified, and a record changed meanwhile is refused (409) so the admin
   * acts on what they saw.
   */
  async unverify(type, id, user) {
    if (!canUnverify(user)) throw new ForbiddenError('Only an administrator can mark a record as unverified.');
    if (!isVerifiableType(type)) throw new BadRequestError('Unknown record type.');

    const record = await verifications.findRecord(type, id);
    if (!record) throw new NotFoundError('Record not found.');
    if (record.verification_status !== VERIFICATION_STATUS.VERIFIED) {
      throw new ConflictError('Only a verified record can be marked as unverified.');
    }

    const { affectedRows } = await verifications.unverify(type, id, { updatedAt: record.updated_at });
    if (!affectedRows) throw new ConflictError('This record changed. Refresh the list and try again.');

    if (record.owner_user_id) {
      const { label, link } = VERIFIABLE_TYPES[type];
      await notificationService.notify({
        userId:  record.owner_user_id,
        title:   `${label} marked as unverified`,
        message: `"${record.title}" was marked as unverified by ORME and no longer counts in official reports until it is verified again.`,
        icon:    'fa-circle-exclamation',
        link,
      });
    }

    return {
      oldValues: { verification_status: VERIFICATION_STATUS.VERIFIED },
      newValues: { verification_status: VERIFICATION_STATUS.FOR_VERIFICATION },
    };
  },

  /**
   * Verify every record waiting for verification that matches the queue's Type
   * and Search filters. Each record goes through decide(), so the same rules
   * hold as for a single verify: ORME only, never one's own record, and a
   * record that changed meanwhile is left for a fresh review. Those are skipped
   * and reported, not fatal. Capped so one click cannot run unbounded.
   */
  async verifyAll(query, user) {
    if (!isVerifier(user)) throw new ForbiddenError('Only ORME can verify records.');
    const filters = { ...queueFilters({ type: query?.type, search: query?.search }), status: VERIFICATION_STATUS.FOR_VERIFICATION };
    const rows = await verifications.findQueueRows(filters, { perPage: VERIFY_ALL_LIMIT, offset: 0 }, { oldestFirst: true });

    let verified = 0;
    const skipped = [];
    for (const row of rows) {
      try {
        await this.decide(row.record_type, row.id, { action: 'verify' }, user);
        verified += 1;
      } catch (err) {
        if (!(err instanceof AppError)) throw err;
        skipped.push({ type: row.record_type, id: row.id, title: row.title, reason: err.message });
      }
    }
    const remaining = Number(await verifications.count(filters));
    return { verified, skipped, remaining };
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
