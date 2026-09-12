const fs = require('fs');
const path = require('path');
const certificateRepository = require('../repositories/certificateRepository');
const publicationRepository = require('../repositories/publicationRepository');
const facultyRepository = require('../repositories/facultyRepository');
const notificationService = require('./notificationService');
const { resolveStored } = require('../infrastructure/fileStore');
const { logger } = require('../utils/logger');
const { parsePagination, buildMeta } = require('../core/pagination');
const { BadRequestError, NotFoundError, ForbiddenError, ConflictError } = require('../core/AppError');
const {
  CERTIFICATE_STATUS,
  CERTIFICATE_STATUS_LABELS,
  generateCertificateId,
  validateCertificateRequest,
} = require('../domain/certificate');
const {
  TEMPLATE_PLACEHOLDERS,
  buildPlaceholderValues,
  renderTemplateHtml,
  unknownPlaceholders,
} = require('../domain/certificateTemplate');

const MANAGER_ROLES = ['admin', 'coordinator', 'director', 'staff'];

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

class CertificateService {
  /**
   * Submit a certificate generation request for a specific published paper.
   */
  async requestCertificate({ publicationId, requestedByUser, purpose, remarks }) {
    const errors = validateCertificateRequest({ publicationId, purpose, remarks });
    if (errors.length) throw new BadRequestError(errors.join(' '));

    // findByIdWithCoAuthors, not the inherited findById: the co-author check
    // below reads a computed column that a plain SELECT * does not carry.
    const pub = await publicationRepository.findByIdWithCoAuthors(publicationId);
    if (!pub || pub.deleted_at) {
      throw new NotFoundError('Publication not found.');
    }

    // Authorization: User must be the owner of the publication, a linked co-author, or an admin.
    const isOwner = requestedByUser.instructor_id && pub.instructor_id === requestedByUser.instructor_id;
    const isCoAuthor = requestedByUser.instructor_id &&
      String(pub.co_author_ids || '').split(',').map(s => s.trim()).includes(String(requestedByUser.instructor_id));
    const isAdmin = requestedByUser.role === 'admin' || requestedByUser.role === 'coordinator';

    if (!isOwner && !isCoAuthor && !isAdmin) {
      throw new ForbiddenError('You can only request certificates for your own published papers.');
    }

    const facultyId = pub.instructor_id;
    const faculty = await facultyRepository.findById(facultyId);
    if (!faculty) throw new NotFoundError('Faculty record for this publication not found.');

    // Check if an active certificate already exists for this publication
    const existing = await certificateRepository.findActiveByPublicationId(publicationId);
    if (existing) {
      const statusLabel = CERTIFICATE_STATUS_LABELS[existing.status] || existing.status;
      throw new ConflictError(
        `A certificate request (${existing.certificate_id}) for this publication already exists and is currently ${statusLabel}.`
      );
    }

    // Load active settings for signatories and pickup location
    const settings = await certificateRepository.getCertificateSettings();
    const year = pub.publication_year || new Date().getFullYear();

    const row = {
      publicationId,
      facultyId,
      requestedByUserId: requestedByUser.id,
      purpose: purpose || 'personal_academic_file',
      remarks: remarks || '',
      directorName: settings.director_name,
      directorTitle: settings.director_title,
      headOfResearchName: settings.head_of_research_name,
      headOfResearchTitle: settings.head_of_research_title,
      pickupLocation: settings.pickup_location,
      templateFilePath: settings.custom_template_path,
      templateFileName: settings.custom_template_name,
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
    await notificationService.notifyAdminCertificateRequest(cert, facultyName, pub.title);

    return cert;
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

    if (query.status && Object.values(CERTIFICATE_STATUS).includes(query.status)) {
      conds.push('rc.status = ?');
      params.push(query.status);
    }

    if (query.publication_id) {
      conds.push('rc.publication_id = ?');
      params.push(query.publication_id);
    }

    if (query.search) {
      const term = `%${query.search.trim()}%`;
      conds.push('(rc.certificate_id LIKE ? OR p.title LIKE ? OR f.first_name LIKE ? OR f.last_name LIKE ?)');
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
   *   `builtin`  no template uploaded — the built-in RMEO layout is used
   *   `html`     a Word template, converted and with its placeholders filled
   *   `pdf`      a PDF template, which carries its own fixed layout and so
   *              cannot have text substituted into it; it is served as-is
   *
   * A template that fails to convert falls back to `builtin` rather than
   * failing the request: an unreadable upload must not cost a faculty member
   * the certificate they are entitled to.
   */
  async renderCertificate(id, user) {
    const cert = await this.getCertificateById(id, user);

    const storedPath = cert.template_file_path;
    if (!storedPath) return { format: 'builtin', certificate: cert };

    const ext = path.extname(storedPath).toLowerCase();

    if (ext === '.pdf') {
      return {
        format: 'pdf',
        url: `/${storedPath}`,
        file_name: cert.template_file_name || null,
        certificate: cert,
      };
    }

    try {
      const absolute = resolveStored(storedPath);
      if (!fs.existsSync(absolute)) {
        throw new Error(`Template file is missing at ${storedPath}`);
      }

      // Required lazily: the conversion library is only needed by offices that
      // have actually uploaded a Word template.
      const mammoth = require('mammoth');
      const { value: rawHtml } = await mammoth.convertToHtml({ path: absolute });

      const values = buildPlaceholderValues(cert);
      return {
        format: 'html',
        html: renderTemplateHtml(rawHtml, values),
        unknown_placeholders: unknownPlaceholders(rawHtml),
        file_name: cert.template_file_name || null,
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
  async approveAndGenerate(id, { adminNotes, pickupLocation, directorName, headOfResearchName }, adminUser) {
    if (!MANAGER_ROLES.includes(adminUser.role)) {
      throw new ForbiddenError('Only admins and RMEO coordinators can approve certificates.');
    }

    const cert = await certificateRepository.findDetailedById(id);
    if (!cert) throw new NotFoundError('Certificate request not found.');

    if (cert.status === CERTIFICATE_STATUS.READY_FOR_PICKUP) {
      throw new BadRequestError('Certificate has already been generated and marked ready for pickup.');
    }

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
      updated.publication_title,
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
      updated.publication_title,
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
      updated.publication_title,
      reason.trim()
    );

    return updated;
  }

  /**
   * Get active signatories and template settings.
   */
  async getSettings() {
    const settings = await certificateRepository.getCertificateSettings();
    // The placeholder list travels with the settings so the admin writing a
    // template reads the contract from the same screen they upload it on.
    return { ...settings, placeholders: TEMPLATE_PLACEHOLDERS.map(([key, label]) => ({ key, label })) };
  }

  /**
   * Update active signatories and defaults.
   */
  async updateSettings(body, adminUser) {
    if (adminUser.role !== 'admin' && adminUser.role !== 'coordinator') {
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
   * Upload custom Word (.docx) or PDF template.
   */
  async uploadTemplate(file, adminUser) {
    if (adminUser.role !== 'admin' && adminUser.role !== 'coordinator') {
      throw new ForbiddenError('Only administrators can upload certificate templates.');
    }

    if (!file) throw new BadRequestError('No template file was uploaded.');

    const storedPath = `uploads/certificate_templates/${file.filename}`;
    const isWord = ['.doc', '.docx'].includes(path.extname(file.filename).toLowerCase());

    // A Word template is checked before it is made active. Uploading a document
    // that cannot be converted, or one with no placeholders at all, is nearly
    // always a mistake, and finding out at upload time beats finding out on a
    // faculty member's certificate.
    let warnings = [];
    if (isWord) {
      let html;
      try {
        const mammoth = require('mammoth');
        ({ value: html } = await mammoth.convertToHtml({ path: resolveStored(storedPath) }));
      } catch (err) {
        logger.error('Rejected unreadable certificate template', { storedPath, error: err.message });
        fs.unlink(resolveStored(storedPath), () => {});
        throw new BadRequestError(
          'That Word document could not be read. Save it as a .docx from Word and try again.'
        );
      }

      const unknown = unknownPlaceholders(html);
      if (unknown.length) {
        warnings.push(
          `These placeholders are not recognised and will print literally: ${unknown.map(u => `{{${u}}}`).join(', ')}.`
        );
      }
      if (!/\{\{\s*certificate_id\s*\}\}/i.test(html.replace(/<[^>]*>/g, ''))) {
        warnings.push(
          'The template does not use {{certificate_id}}, so the certificate will not show its unique verification ID.'
        );
      }
    } else {
      warnings.push(
        'A PDF template carries its own fixed layout, so placeholders cannot be filled in. It is shown as-is; upload a Word (.docx) template to have certificate details merged automatically.'
      );
    }

    await certificateRepository.saveCertificateSettings(
      {
        custom_template_path: storedPath,
        custom_template_name: file.originalname,
      },
      adminUser.id
    );

    return {
      message: 'Certificate template uploaded successfully.',
      file_path: storedPath,
      file_name: file.originalname,
      warnings,
    };
  }

  /**
   * Drop the active custom template and go back to the built-in layout.
   */
  async clearTemplate(adminUser) {
    if (adminUser.role !== 'admin' && adminUser.role !== 'coordinator') {
      throw new ForbiddenError('Only administrators can change certificate templates.');
    }

    // The file itself stays on disk: certificates issued while it was active
    // still point at it, and they must keep rendering the way they were issued.
    await certificateRepository.saveCertificateSettings(
      { custom_template_path: '', custom_template_name: '' },
      adminUser.id
    );

    return { message: 'Custom template removed. New certificates will use the standard RMEO layout.' };
  }
}

module.exports = new CertificateService();
