const fs = require('fs');
const path = require('path');
const certificateRepository = require('../repositories/certificateRepository');
const publicationRepository = require('../repositories/publicationRepository');
const proposalRepository = require('../repositories/proposalRepository');
const techTransferRepository = require('../repositories/techTransferRepository');
const disseminationRepository = require('../repositories/disseminationRepository');
const facultyRepository = require('../repositories/facultyRepository');
const verificationRepository = require('../repositories/verificationRepository');
const notificationService = require('./notificationService');
const { resolveStored } = require('../infrastructure/fileStore');
const { fillDocx, appendNotice, DocxTemplateError } = require('../infrastructure/docxTemplate');
const { logger } = require('../utils/logger');
const { validateMagicBytes } = require('../middleware/upload');
const { parsePagination, buildMeta } = require('../core/pagination');
const { BadRequestError, NotFoundError, ForbiddenError, ConflictError } = require('../core/AppError');
const {
  CERTIFICATE_STATUS,
  CERTIFICATE_STATUS_LABELS,
  CERTIFICATE_TYPES,
  CERTIFICATE_TYPE_KEYS,
  DEFAULT_CERTIFICATE_TYPE,
  IP_CERTIFIABLE_STATUSES,
  CREATIVE_WORK_TYPE,
  isCertificateType,
  generateCertificateId,
  validateCertificateRequest,
  canDeleteCertificate,
} = require('../domain/certificate');
const {
  TEMPLATE_PLACEHOLDERS,
  resolveKey,
  buildPlaceholderValues,
} = require('../domain/certificateTemplate');
const { SUBJECT_TITLE } = require('../repositories/certificateRepository');
const { VERIFICATION_STATUS } = require('../domain/verification');
const { isOrgScoped, orgScopeSql } = require('../utils/scope');
const OrgScopeService = require('./orgScopeService');

const MANAGER_ROLES = ['admin', 'coordinator', 'director', 'staff'];
const SETTINGS_ROLES = ['admin', 'coordinator'];

/**
 * Who hears about a decision on a certificate.
 *
 * The requester is not always the faculty member the certificate is issued to —
 * an admin may raise the request on someone's behalf, and a linked co-author may
 * raise it for the lead author's paper. Notifying only requested_by_user_id left
 * the person named on the certificate with no word that it was ready. Both are
 * told, and the same account is never told twice.
 */
function recipientsOf(cert) {
  return [...new Set([cert.faculty_user_id, cert.requested_by_user_id].filter(Boolean))];
}

/** Admins and coordinators may raise a request on any faculty member's record. */
function actsForOthers(user) {
  return SETTINGS_ROLES.includes(user.role);
}

function yearOf(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.getFullYear();
}

/** Deletes an upload the service has decided not to keep. */
function discardUpload(file) {
  if (file?.path) fs.unlink(file.path, () => {});
}

async function fillStoredTemplate(storedPath, values) {
  const template = await fs.promises.readFile(resolveStored(storedPath));
  return fillDocx(template, { resolveKey, values });
}

/** Certificate kinds whose subject is a faculty-reported record ORME must verify. */
const VERIFIED_SOURCE_TYPES = { publication: 'publication', tech_transfer: 'tech_transfer', creative_work: 'dissemination' };

/**
 * A certificate attests to a record, so it is only issued once ORME has
 * verified that record. Proposal-based kinds follow the proposal workflow instead.
 */
async function assertSubjectVerified(cert) {
  const { source, column } = CERTIFICATE_TYPES[cert.certificate_type] || {};
  const recordType = VERIFIED_SOURCE_TYPES[source];
  if (!recordType || !cert[column]) return;

  const record = await verificationRepository.findRecord(recordType, cert[column]);
  if (!record) throw new NotFoundError('The record this certificate is for no longer exists.');
  if (record.verification_status !== VERIFICATION_STATUS.VERIFIED) {
    throw new BadRequestError('This record has not been verified yet. Verify it in the Verification queue before issuing the certificate.');
  }
}

function countOf(text, char) {
  return text.split(char).length - 1;
}

class CertificateService {
  /**
   * Submit a certificate request for one record: a published paper, a completed
   * or on-going research project, an IP product, or a creative work.
   */
  async requestCertificate({ certificateType, sourceId, creativeWork, requestedByUser, purpose, remarks }) {
    const type = certificateType || DEFAULT_CERTIFICATE_TYPE;
    const errors = validateCertificateRequest({ certificateType: type, sourceId, purpose, remarks, creativeWork });
    if (errors.length) throw new BadRequestError(errors.join(' '));

    const { column } = CERTIFICATE_TYPES[type];
    const subject = await this.resolveSubject(type, sourceId, requestedByUser, creativeWork);

    // After the ownership check, so the certificate ID of someone else's
    // request is never disclosed. A creative work recorded just now cannot
    // have a request yet.
    if (sourceId) {
      const existing = await certificateRepository.findActiveBySource(column, subject.id, type);
      if (existing) {
        const statusLabel = CERTIFICATE_STATUS_LABELS[existing.status] || existing.status;
        throw new ConflictError(
          `A ${CERTIFICATE_TYPES[type].label} certificate request (${existing.certificate_id}) for this record already exists and is currently ${statusLabel}.`
        );
      }
    }

    const faculty = await facultyRepository.findById(subject.facultyId);
    if (!faculty) throw new NotFoundError('Faculty record for this certificate not found.');

    // Load active settings for signatories and pickup location. The template is
    // not recorded yet — it is fixed when the certificate is issued.
    const settings = await certificateRepository.getCertificateSettings();
    const year = subject.year || new Date().getFullYear();

    const row = {
      certificateType: type,
      sourceColumn: column,
      sourceId: subject.id,
      facultyId: subject.facultyId,
      requestedByUserId: requestedByUser.id,
      purpose: purpose || 'personal_academic_file',
      remarks: remarks || '',
      directorName: settings.director_name,
      directorTitle: settings.director_title,
      headOfResearchName: settings.head_of_research_name,
      headOfResearchTitle: settings.head_of_research_title,
      pickupLocation: settings.pickup_location,
    };

    // The verification code is random against a UNIQUE column, so a collision is
    // possible however unlikely. Retry on one rather than handing the faculty
    // member a 500 for a clash they can do nothing about.
    let newId;
    for (let attempt = 1; ; attempt++) {
      try {
        newId = await certificateRepository.create({
          ...row,
          certificateId: generateCertificateId(year),
        });
        break;
      } catch (err) {
        if (err.code !== 'ER_DUP_ENTRY' || attempt >= 5) throw err;
      }
    }

    const cert = await certificateRepository.findDetailedById(newId);

    // Notify admins / RMEO monitors
    const facultyName = `${faculty.first_name} ${faculty.last_name}`;
    await notificationService.notifyAdminCertificateRequest(cert, facultyName, subject.title);

    return cert;
  }

  /**
   * The record a request names — checked to exist, to belong to the person
   * asking, and to be the right kind of record for the certificate type.
   * Returns what the certificate row needs from it.
   */
  resolveSubject(type, sourceId, user, creativeWork) {
    switch (CERTIFICATE_TYPES[type].source) {
      case 'publication':   return this.resolvePublication(sourceId, user);
      case 'proposal':      return this.resolveProposal(type, sourceId, user);
      case 'tech_transfer': return this.resolveTechTransfer(sourceId, user);
      case 'creative_work': return this.resolveCreativeWork(sourceId, user, creativeWork);
      default:              throw new BadRequestError('Choose a valid certificate type.');
    }
  }

  async resolvePublication(publicationId, user) {
    // findByIdWithCoAuthors, not the inherited findById: the co-author check
    // below reads a computed column that a plain SELECT * does not carry.
    const pub = await publicationRepository.findByIdWithCoAuthors(publicationId);
    if (!pub || pub.deleted_at) throw new NotFoundError('Publication not found.');

    const isOwner = user.instructor_id && pub.instructor_id === user.instructor_id;
    const isCoAuthor = user.instructor_id &&
      String(pub.co_author_ids || '').split(',').map(s => s.trim()).includes(String(user.instructor_id));

    if (!isOwner && !isCoAuthor && !actsForOthers(user)) {
      throw new ForbiddenError('You can only request certificates for your own published papers.');
    }
    if (pub.publication_status && pub.publication_status !== 'published') {
      throw new BadRequestError('A Published certificate can only be issued once the paper is published.');
    }

    return { id: pub.id, facultyId: pub.instructor_id, title: pub.title, year: pub.publication_year };
  }

  async resolveProposal(type, proposalId, user) {
    const proposal = await proposalRepository.findLive(
      proposalId,
      'id, title, status, instructor_id, start_date, completed_at, cycle_year'
    );
    if (!proposal) throw new NotFoundError('Research project not found.');

    // Ownership before status, so the status of someone else's project is not
    // disclosed to a person who may not see it.
    const isOwner = user.instructor_id && proposal.instructor_id === user.instructor_id;
    const isAuthor = !isOwner && user.instructor_id &&
      await proposalRepository.findAuthorship(proposalId, user.instructor_id);
    if (!isOwner && !isAuthor && !actsForOthers(user)) {
      throw new ForbiddenError('You can only request certificates for research you are an author of.');
    }

    const { label, proposalStatus } = CERTIFICATE_TYPES[type];
    if (proposal.status !== proposalStatus) {
      throw new BadRequestError(
        `A ${label} certificate is only issued for ${label.toLowerCase()} research; this project is currently ${String(proposal.status).replace(/_/g, ' ')}.`
      );
    }

    const year = type === 'completed' ? yearOf(proposal.completed_at) : yearOf(proposal.start_date);
    return { id: proposal.id, facultyId: proposal.instructor_id, title: proposal.title, year: year || proposal.cycle_year };
  }

  async resolveTechTransfer(techTransferId, user) {
    const record = await techTransferRepository.findDetail(techTransferId);
    if (!record) throw new NotFoundError('IP product not found.');

    if (record.instructor_id !== user.instructor_id && !actsForOthers(user)) {
      throw new ForbiddenError('You can only request certificates for your own IP products.');
    }
    if (!IP_CERTIFIABLE_STATUSES.includes(record.ip_status)) {
      throw new BadRequestError(
        'An IP Products certificate needs an IP filing on record. Set the technology transfer case\'s IP status to "Filed" or "Registered/Granted" first.'
      );
    }

    return {
      id: record.id,
      facultyId: record.instructor_id,
      title: record.title,
      year: yearOf(record.ip_grant_date) || yearOf(record.ip_filing_date),
    };
  }

  async resolveCreativeWork(recordId, user, work) {
    if (recordId) {
      const record = await disseminationRepository.findForWrite(recordId);
      if (!record || record.type !== CREATIVE_WORK_TYPE) throw new NotFoundError('Creative work not found.');
      if (record.instructor_id !== user.instructor_id && !actsForOthers(user)) {
        throw new ForbiddenError('You can only request certificates for your own creative works.');
      }
      return { id: record.id, facultyId: record.instructor_id, title: record.title, year: null };
    }

    // A creative work not yet on record is recorded as part of the request, so
    // the certificate points at a row RMEO verifies like any other.
    if (!user.instructor_id) {
      throw new BadRequestError('Only a faculty member can record a new creative work.');
    }
    const title = work.title.trim();
    const id = await disseminationRepository.create({
      proposalId: null,
      publicationId: null,
      instructorId: user.instructor_id,
      type: CREATIVE_WORK_TYPE,
      presentationType: null,
      title,
      venueOrOutlet: work.venue_or_outlet?.trim() || null,
      organizer: null,
      eventDate: work.event_date || null,
      url: null,
      description: work.description?.trim() || null,
    });
    return { id, facultyId: user.instructor_id, title, year: yearOf(work.event_date) };
  }

  /**
   * List certificate requests with optional filters and pagination.
   */
  async listCertificates(query = {}, user) {
    const pagination = parsePagination(query, { defaultPerPage: 20, maxPerPage: 100 });
    const conds = ['rc.deleted_at IS NULL'];
    const params = [];

    const isManager = MANAGER_ROLES.includes(user.role);

    // If faculty, scope to their own requests or where they are the faculty author
    if (!isManager) {
      if (!user.instructor_id) {
        return { data: [], meta: buildMeta(0, pagination) };
      }
      conds.push('(rc.faculty_id = ? OR rc.requested_by_user_id = ?)');
      params.push(user.instructor_id, user.id);
    } else if (query.faculty_id) {
      conds.push('rc.faculty_id = ?');
      params.push(query.faculty_id);
    }
    if (isManager && isOrgScoped(user)) {
      const org = orgScopeSql(user, 'rc.faculty_id');
      conds.push(org.sql);
      params.push(...org.params);
    }

    if (query.status && Object.values(CERTIFICATE_STATUS).includes(query.status)) {
      conds.push('rc.status = ?');
      params.push(query.status);
    }

    if (query.certificate_type && isCertificateType(query.certificate_type)) {
      conds.push('rc.certificate_type = ?');
      params.push(query.certificate_type);
    }

    if (query.publication_id) {
      conds.push('rc.publication_id = ?');
      params.push(query.publication_id);
    }

    if (query.search) {
      const term = `%${query.search.trim()}%`;
      conds.push(`(rc.certificate_id LIKE ? OR ${SUBJECT_TITLE} LIKE ? OR f.first_name LIKE ? OR f.last_name LIKE ?)`);
      params.push(term, term, term, term);
    }

    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const total = await certificateRepository.count(where, params);
    const rows = await certificateRepository.findPage(where, params, pagination);

    return {
      data: rows,
      meta: buildMeta(total, pagination),
    };
  }

  /**
   * Pending requests count for badges.
   */
  async getPendingCount(user) {
    const isManager = MANAGER_ROLES.includes(user.role);
    // A faculty account with no faculty profile has no requests of its own, so
    // it must not fall through to the office-wide count.
    if (!isManager && !user.instructor_id) return { count: 0 };
    const count = await certificateRepository.countPending(isManager ? null : user.instructor_id);
    return { count: Number(count) || 0 };
  }

  /**
   * Fetch certificate history for a specific publication.
   */
  async getByPublicationId(publicationId, user) {
    const rows = await certificateRepository.findByPublicationId(publicationId);
    const isManager = MANAGER_ROLES.includes(user.role);
    if (!isManager && user.instructor_id) {
      return rows.filter(r => r.faculty_id === user.instructor_id || r.requested_by_user_id === user.id);
    }
    return rows;
  }

  /**
   * Fetch single certificate details.
   */
  async getCertificateById(id, user) {
    const cert = await certificateRepository.findDetailedById(id);
    if (!cert) throw new NotFoundError('Research certificate not found.');

    const isManager = MANAGER_ROLES.includes(user.role);
    if (!isManager && cert.faculty_id !== user.instructor_id && cert.requested_by_user_id !== user.id) {
      throw new ForbiddenError('You do not have permission to view this certificate.');
    }

    return cert;
  }

  /**
   * The finished certificate, in whichever form its template dictates.
   *
   * Three outcomes, and the caller renders whichever comes back:
   *
   *   `builtin`  no template for this type — the built-in RMEO layout is used
   *   `docx`     a Word template with its placeholders filled, returned as the
   *              finished .docx so it previews, prints and downloads with the
   *              layout exactly as the office designed it
   *   `pdf`      a PDF template, which carries its own fixed layout and so
   *              cannot have text substituted into it; it is served as-is
   *
   * A certificate's layout is fixed when it is issued. Until then — and for a
   * certificate issued while no template existed — it follows the template
   * currently active for its type, so an upload shows on pending requests at
   * once.
   *
   * A template that fails to fill falls back to `builtin` rather than failing
   * the request: an unreadable upload must not cost a faculty member the
   * certificate they are entitled to.
   */
  async renderCertificate(id, user) {
    const cert = await this.getCertificateById(id, user);

    let storedPath = cert.template_file_path;
    let templateName = cert.template_file_name;
    if (!storedPath) {
      const { templates } = await certificateRepository.getCertificateSettings();
      ({ path: storedPath, name: templateName } = templates[cert.certificate_type] || {});
    }

    if (!storedPath) return { format: 'builtin', certificate: cert };

    const ext = path.extname(storedPath).toLowerCase();

    if (ext === '.pdf') {
      return {
        format: 'pdf',
        url: `/${storedPath}`,
        file_name: templateName || null,
        certificate: cert,
      };
    }

    try {
      if (ext !== '.docx') throw new Error(`Unsupported template format "${ext}"`);

      const { buffer: filled, unknown } = await fillStoredTemplate(storedPath, buildPlaceholderValues(cert));
      // The office's form is printed as designed, with the same computer-generated
      // notice and certificate ID the built-in layout carries stamped below it.
      const buffer = appendNotice(filled, {
        left: 'This is a Computer Generated',
        right: `Certificate ID: ${cert.certificate_id}`,
      });
      return {
        format: 'docx',
        docx_base64: buffer.toString('base64'),
        file_name: `EVSU-Certificate-${cert.certificate_id}.docx`,
        template_name: templateName || null,
        unknown_placeholders: unknown,
        certificate: cert,
      };
    } catch (err) {
      logger.error('Certificate template render failed; falling back to the built-in layout', {
        certId: cert.id, storedPath, error: err.message,
      });
      return {
        format: 'builtin',
        certificate: cert,
        template_error: 'The uploaded template could not be read, so the standard RMEO layout was used.',
      };
    }
  }

  /**
   * Admin approves and generates the certificate, setting it ready for pickup.
   */
  async approveAndGenerate(id, { adminNotes, pickupLocation }, adminUser) {
    if (!MANAGER_ROLES.includes(adminUser.role)) {
      throw new ForbiddenError('Only admins and RMEO coordinators can approve certificates.');
    }

    const cert = await certificateRepository.findDetailedById(id);
    if (!cert) throw new NotFoundError('Certificate request not found.');

    if (cert.status === CERTIFICATE_STATUS.READY_FOR_PICKUP) {
      throw new BadRequestError('Certificate has already been generated and marked ready for pickup.');
    }
    await OrgScopeService.assertCovers(adminUser, cert.faculty_id);
    await assertSubjectVerified(cert);

    // The layout is fixed at the moment of issue, so replacing the template
    // later does not change a certificate that has already been handed out.
    const { templates } = await certificateRepository.getCertificateSettings();
    await certificateRepository.setTemplate(id, templates[cert.certificate_type] || {});

    const now = new Date();
    await certificateRepository.updateStatus(id, {
      status: CERTIFICATE_STATUS.READY_FOR_PICKUP,
      adminNotes: adminNotes || null,
      rejectionReason: null,
      approvedByUserId: adminUser.id,
      approvedAt: now,
      readyAt: now,
    });

    const updated = await certificateRepository.findDetailedById(id);

    // Notify the faculty member named on the certificate and, when different,
    // whoever raised the request.
    await notificationService.notifyFacultyCertificateReady(
      recipientsOf(updated),
      updated.certificate_id,
      updated.subject_title,
      pickupLocation || updated.pickup_location
    );

    return updated;
  }

  /**
   * Admin explicitly marks certificate ready for pickup and notifies faculty.
   */
  async markReadyForPickup(id, { adminNotes, pickupLocation }, adminUser) {
    if (!MANAGER_ROLES.includes(adminUser.role)) {
      throw new ForbiddenError('Only admins and RMEO coordinators can update certificate pickup status.');
    }

    const cert = await certificateRepository.findDetailedById(id);
    if (!cert) throw new NotFoundError('Certificate request not found.');
    await OrgScopeService.assertCovers(adminUser, cert.faculty_id);
    await assertSubjectVerified(cert);

    const now = new Date();
    await certificateRepository.updateStatus(id, {
      status: CERTIFICATE_STATUS.READY_FOR_PICKUP,
      adminNotes: adminNotes || cert.admin_notes,
      rejectionReason: null,
      approvedByUserId: cert.approved_by_user_id || adminUser.id,
      approvedAt: cert.approved_at || now,
      readyAt: now,
    });

    const updated = await certificateRepository.findDetailedById(id);

    await notificationService.notifyFacultyCertificateReady(
      recipientsOf(updated),
      updated.certificate_id,
      updated.subject_title,
      pickupLocation || updated.pickup_location
    );

    return updated;
  }

  /**
   * Admin declines/rejects a certificate request with reasons.
   */
  async rejectRequest(id, { reason }, adminUser) {
    if (!MANAGER_ROLES.includes(adminUser.role)) {
      throw new ForbiddenError('Only admins and RMEO coordinators can decline certificate requests.');
    }

    if (!reason || !reason.trim()) {
      throw new BadRequestError('A reason for declining must be provided.');
    }

    const cert = await certificateRepository.findDetailedById(id);
    if (!cert) throw new NotFoundError('Certificate request not found.');
    await OrgScopeService.assertCovers(adminUser, cert.faculty_id);

    await certificateRepository.updateStatus(id, {
      status: CERTIFICATE_STATUS.REJECTED,
      adminNotes: reason.trim(),
      rejectionReason: reason.trim(),
      approvedByUserId: adminUser.id,
      approvedAt: null,
      readyAt: null,
    });

    const updated = await certificateRepository.findDetailedById(id);

    await notificationService.notifyFacultyCertificateRejected(
      recipientsOf(updated),
      updated.certificate_id,
      updated.subject_title,
      reason.trim()
    );

    return updated;
  }

  /**
   * Soft-deletes a pending or declined request. Issued certificates stay;
   * see canDeleteCertificate for who may delete what.
   */
  async deleteRequest(id, user) {
    const cert = await certificateRepository.findDetailedById(id);
    if (!cert) throw new NotFoundError('Certificate request not found.');

    const check = canDeleteCertificate(cert, user);
    if (!check.ok) {
      throw check.forbidden ? new ForbiddenError(check.reason) : new ConflictError(check.reason);
    }

    await certificateRepository.softDelete(id);
    return { id: cert.id, certificate_id: cert.certificate_id };
  }

  /**
   * Get active signatories and the template for each certificate type.
   */
  async getSettings() {
    const settings = await certificateRepository.getCertificateSettings();
    // The type list and placeholder contract travel with the settings so the
    // admin writing a template reads them on the same screen they upload it on.
    return {
      ...settings,
      types: CERTIFICATE_TYPE_KEYS.map(key => ({ key, label: CERTIFICATE_TYPES[key].label })),
      placeholders: TEMPLATE_PLACEHOLDERS.map(({ key, tag, label }) => ({ key, tag, label })),
    };
  }

  /**
   * Update active signatories and defaults.
   */
  async updateSettings(body, adminUser) {
    if (!SETTINGS_ROLES.includes(adminUser.role)) {
      throw new ForbiddenError('Only administrators can update certificate settings.');
    }

    const settings = {
      director_name: body.director_name,
      director_title: body.director_title,
      head_of_research_name: body.head_of_research_name,
      head_of_research_title: body.head_of_research_title,
      pickup_location: body.pickup_location,
    };

    await certificateRepository.saveCertificateSettings(settings, adminUser.id);
    return certificateRepository.getCertificateSettings();
  }

  /**
   * Upload the Word (.docx) or PDF template for one certificate type.
   */
  async uploadTemplate(type, file, adminUser) {
    if (!SETTINGS_ROLES.includes(adminUser.role)) {
      discardUpload(file);
      throw new ForbiddenError('Only administrators can upload certificate templates.');
    }
    if (!file) throw new BadRequestError('No template file was uploaded.');
    if (!isCertificateType(type)) {
      discardUpload(file);
      throw new BadRequestError('Unknown certificate type.');
    }

    if (!validateMagicBytes(file.path, file.mimetype)) {
      discardUpload(file);
      throw new BadRequestError('Template content does not match its declared file type. Upload rejected.');
    }

    const { label } = CERTIFICATE_TYPES[type];
    const storedPath = `uploads/certificate_templates/${file.filename}`;
    const warnings = [];

    // A Word template is test-filled before it is made active. A document that
    // cannot be read, or whose placeholders are malformed, is nearly always a
    // mistake, and finding out at upload beats finding out on a certificate.
    if (path.extname(file.filename).toLowerCase() === '.docx') {
      let result;
      try {
        result = await fillStoredTemplate(storedPath, buildPlaceholderValues({ certificate_type: type }));
      } catch (err) {
        logger.error('Rejected unusable certificate template', { storedPath, type, error: err.message });
        discardUpload(file);
        if (err instanceof DocxTemplateError && err.fromTemplate) {
          throw new BadRequestError(`That Word template has a placeholder problem: ${err.message}`);
        }
        throw new BadRequestError('That file could not be read as a Word document. Save it as a .docx from Word and try again.');
      }

      const { unknown, usage, text } = result;
      if (unknown.length) {
        warnings.push(
          `These placeholders are not recognised and will print as written: ${unknown.map(u => `[${u}]`).join(', ')}.`
        );
      }
      if ((usage.author_name || 0) > 1) {
        warnings.push(
          '[Name] appears more than once, and every one prints the certificate holder\'s name. Where a co-author belongs, type [Co-Author Name] instead.'
        );
      }
      if ((usage.department_college || 0) > 1) {
        warnings.push(
          '[Department, College] appears more than once, and every one prints the certificate holder\'s department. Where a co-author\'s belongs, type [Co-Author Department, College] instead.'
        );
      }
      if (countOf(text, '[') !== countOf(text, ']')) {
        warnings.push(
          'The template has an unmatched square bracket (for example "]]"). The extra bracket will print as written; fix it in Word and upload again.'
        );
      }
      if (!Object.keys(usage).length && !unknown.length) {
        warnings.push('No placeholders were found, so every certificate of this type will print the same text.');
      }
    } else {
      warnings.push(
        'A PDF template carries its own fixed layout, so placeholders cannot be filled in. It is shown as-is; upload a Word (.docx) template to have certificate details merged automatically.'
      );
    }

    await certificateRepository.saveTemplate(type, { path: storedPath, name: file.originalname }, adminUser.id);

    return {
      message: `${label} certificate template uploaded successfully.`,
      type,
      file_path: storedPath,
      file_name: file.originalname,
      warnings,
    };
  }

  /**
   * Drop a type's template and go back to the built-in layout for it.
   */
  async clearTemplate(type, adminUser) {
    if (!SETTINGS_ROLES.includes(adminUser.role)) {
      throw new ForbiddenError('Only administrators can change certificate templates.');
    }
    if (!isCertificateType(type)) throw new BadRequestError('Unknown certificate type.');

    // The file itself stays on disk: certificates issued while it was active
    // still point at it, and they must keep rendering the way they were issued.
    await certificateRepository.saveTemplate(type, { path: '', name: '' }, adminUser.id);

    return {
      message: `${CERTIFICATE_TYPES[type].label} template removed. Those certificates will use the standard RMEO layout.`,
    };
  }
}

module.exports = new CertificateService();
