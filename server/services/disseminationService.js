const dissemination = require('../repositories/disseminationRepository');
const publications = require('../repositories/publicationRepository');
const verificationService = require('./verificationService');
const { removeStored } = require('../infrastructure/fileStore');
const { storedPathFor } = require('../middleware/presentationUpload');
const { validateMagicBytes } = require('../middleware/upload');
const { parsePagination, buildMeta } = require('../core/pagination');
const { escapeLike } = require('../core/filters');
const { buildPatch, raw } = require('../core/sqlPatch');
const { BadRequestError, ForbiddenError, NotFoundError } = require('../core/AppError');
const { isScoped, scopedInstructorId, isManager, isOrgScoped, orgScopeSql } = require('../utils/scope');
const OrgScopeService = require('./orgScopeService');
const { resolveOwnerInstructorId } = require('./recordOwnership');
const { assertOwnsProposal } = require('./proposalAccess');
const { safeExternalUrl } = require('../utils/url');

const { logger } = require('../utils/logger');
const {
  VALID_TYPES,
  PRESENTATION_TYPES,
  CONFERENCE_STATUSES,
  PRESENTATION_DOC_TYPES,
  maxBytesFor,
  docTypeLabel,
} = require('../domain/dissemination');

const PRESENTATION = 'conference_presentation';

async function assertPublicationLink(user, publicationId, instructorId) {
  if (publicationId == null || publicationId === '') return;
  const publication = await publications.findByIdWithCoAuthors(publicationId);
  const coAuthors = String(publication?.co_author_ids || '').split(',');
  if (!publication || publication.deleted_at ||
      (publication.instructor_id !== instructorId && !coAuthors.includes(String(instructorId)))) {
    throw new ForbiddenError('The publication must be credited to the researcher who owns this output.');
  }
  await OrgScopeService.assertCovers(user, publication.instructor_id);
}

/**
 * The write rule shared by every mutating use case: the faculty member who owns
 * the record, or a manager.
 */
async function loadRecordForWrite(recordId, user, options) {
  const record = await dissemination.findForWrite(recordId, options);
  if (!record) throw new NotFoundError('Dissemination record not found.');

  const isOwner = record.instructor_id === user.instructor_id;
  if (!isOwner && !isManager(user)) {
    throw new ForbiddenError('You can only modify your own dissemination records.');
  }
  if (!isOwner) await OrgScopeService.assertCovers(user, record.instructor_id);
  return record;
}

/**
 * Hangs each record's uploaded documents off it as `documents`. One extra query
 * for the whole page rather than one per row.
 */
async function attachDocuments(rows) {
  const ids = rows.map(r => r.id);
  if (!ids.length) return rows;

  const docs = await dissemination.findDocumentsForRecords(ids);

  const byRecord = new Map(ids.map(id => [id, []]));
  for (const doc of docs) {
    const list = byRecord.get(doc.record_id);
    if (list) list.push(doc);
  }
  // Present them in form order, not insertion order, so the UI can render the
  // slots straight from the list.
  for (const list of byRecord.values()) {
    list.sort((a, b) => PRESENTATION_DOC_TYPES.indexOf(a.doc_type) - PRESENTATION_DOC_TYPES.indexOf(b.doc_type));
  }
  return rows.map(r => ({ ...r, documents: byRecord.get(r.id) || [] }));
}

const DisseminationService = {
  async list(user, query) {
    const pagination = parsePagination(query);

    let where = 'WHERE d.deleted_at IS NULL';
    const params = [];

    if (isScoped(user)) {
      where += ' AND d.instructor_id = ?';
      params.push(scopedInstructorId(user));
    }
    if (isOrgScoped(user)) {
      const org = orgScopeSql(user, 'd.instructor_id');
      where += ` AND ${org.sql}`;
      params.push(...org.params);
    }
    if (query.proposal_id) {
      where += ' AND d.proposal_id = ?';
      params.push(query.proposal_id);
    }
    if (query.type && VALID_TYPES.includes(query.type)) {
      where += ' AND d.type = ?';
      params.push(query.type);
    }
    // Presentations have their own screen, so the general dissemination list
    // asks for everything except them.
    if (query.exclude_type && VALID_TYPES.includes(query.exclude_type)) {
      where += ' AND d.type <> ?';
      params.push(query.exclude_type);
    }
    if (query.search && query.type === PRESENTATION) {
      where += ` AND (d.title LIKE ? OR d.venue_or_outlet LIKE ? OR d.organizer LIKE ?
        OR CONCAT_WS(' ', i.first_name, i.last_name) LIKE ? OR rp.title LIKE ?)`;
      params.push(...Array(5).fill(`%${escapeLike(query.search)}%`));
    } else if (query.search) {
      where += ' AND d.title LIKE ?';
      params.push(`%${query.search}%`);
    }

    const total = await dissemination.count(where, params);
    const rows  = await dissemination.findPage(where, params, pagination);

    return { data: await attachDocuments(rows), meta: buildMeta(total, pagination) };
  },

  async create(body, user, { conn, allowUnknownReach = false, importFacultyId } = {}) {
    const { proposal_id, publication_id, type, title, venue_or_outlet,
            organizer, presentation_type, event_date, url, description } = body;

    if (!title || !title.trim()) throw new BadRequestError('Title is required.');
    if (!VALID_TYPES.includes(type)) throw new BadRequestError('Invalid type.');

    // Reach is required of a presentation and meaningless on anything else.
    const isPresentation = type === PRESENTATION;
    if (isPresentation && !PRESENTATION_TYPES.includes(presentation_type) && !(allowUnknownReach && !presentation_type)) {
      throw new BadRequestError('Select a presentation type: Regional, National or International.');
    }
    const conferenceStatus = isPresentation ? (body.conference_status || 'presented') : null;
    if (isPresentation && !CONFERENCE_STATUSES.includes(conferenceStatus)) {
      throw new BadRequestError('Invalid conference status.');
    }

    const ownerInstructorId = importFacultyId ?? resolveOwnerInstructorId(user, body);
    if (isManager(user)) await OrgScopeService.assertCovers(user, ownerInstructorId);
    if (proposal_id) {
      await assertOwnsProposal(user, proposal_id, 'The output and research must belong to the same researcher.', ownerInstructorId);
    }
    await assertPublicationLink(user, publication_id, ownerInstructorId);

    const id = await dissemination.create({
      proposalId:       proposal_id || null,
      publicationId:    publication_id || null,
      instructorId:     ownerInstructorId,
      type,
      presentationType: isPresentation ? (presentation_type || null) : null,
      conferenceStatus,
      title:            title.trim(),
      venueOrOutlet:    venue_or_outlet || null,
      organizer:        isPresentation ? (organizer || null) : null,
      eventDate:        event_date || null,
      url:              safeExternalUrl(url, 'External URL'),
      description:      description || null,
    }, conn);

    return { id, audit: { type, title } };
  },

  async update(recordId, body, user) {
    const { proposal_id, publication_id, type, title, venue_or_outlet,
            organizer, presentation_type, event_date, url, description } = body;

    const record = await loadRecordForWrite(recordId, user);
    if (proposal_id) {
      await assertOwnsProposal(user, proposal_id, 'The output and research must belong to the same researcher.', record.instructor_id);
    }
    await assertPublicationLink(user, publication_id, record.instructor_id);

    if (title !== undefined && !title.trim()) throw new BadRequestError('Title cannot be empty.');
    if (type !== undefined && !VALID_TYPES.includes(type)) throw new BadRequestError('Invalid type.');

    // The row is a presentation after this write if the request says so, or if
    // it already was and the request is not retyping it.
    const isPresentation = (type !== undefined ? type : record.type) === PRESENTATION;
    if (presentation_type !== undefined && isPresentation && !PRESENTATION_TYPES.includes(presentation_type)) {
      throw new BadRequestError('Select a presentation type: Regional, National or International.');
    }
    if (body.conference_status !== undefined && isPresentation && !CONFERENCE_STATUSES.includes(body.conference_status)) {
      throw new BadRequestError('Invalid conference status.');
    }

    const assignments = {
      proposal_id, publication_id: publication_id === '' ? null : publication_id, type,
      title: title !== undefined ? title.trim() : undefined,
      venue_or_outlet, event_date, url: safeExternalUrl(url, 'External URL'), description,
    };

    if (isPresentation) {
      assignments.presentation_type = presentation_type;
      assignments.organizer = organizer !== undefined ? (organizer || null) : undefined;
      assignments.conference_status = body.conference_status
        ?? (record.type !== PRESENTATION ? 'presented' : undefined);
    } else {
      // Retyping a presentation into a patent clears the two presentation-only
      // columns rather than leaving them to describe a row they no longer fit.
      assignments.presentation_type = raw('presentation_type = NULL');
      assignments.organizer         = raw('organizer = NULL');
      assignments.conference_status = raw('conference_status = NULL');
    }

    await dissemination.patch(recordId, buildPatch(assignments));
    await verificationService.afterEdit('dissemination', recordId, user);
  },

  async remove(recordId, user) {
    await loadRecordForWrite(recordId, user, { includeDeleted: true });
    await dissemination.softDelete(recordId);
  },

  // ── Presentation documents ────────────────────────────────────────────────

  /**
   * Files one document per named slot. Uploading a slot that is already filled
   * replaces what is there — a presentation has one abstract, not a pile of
   * revisions.
   *
   * `uploaded` is [[docType, file], ...] as picked off the multipart request.
   */
  async attachDocuments(recordId, uploaded, user) {
    const record = await loadRecordForWrite(recordId, user);

    if (record.type !== PRESENTATION) {
      throw new BadRequestError('Documents can only be attached to a conference presentation.');
    }
    if (!uploaded.length) throw new BadRequestError('No documents were uploaded.');

    for (const [docType, file] of uploaded) {
      const max = maxBytesFor(docType);
      if (file.size > max) {
        throw new BadRequestError(
          `The ${docTypeLabel(docType)} file exceeds ${Math.round(max / (1024 * 1024))} MB.`
        );
      }
    }

    // A declared PDF that does not start with %PDF is refused before anything
    // reaches the database — the same check the proposal and policy uploads make.
    for (const [docType, file] of uploaded) {
      if (!validateMagicBytes(file.path, file.mimetype)) {
        logger.warn('Presentation document rejected — magic byte mismatch', {
          filename: file.originalname, mimetype: file.mimetype, docType,
        });
        throw new BadRequestError(`The ${docTypeLabel(docType)} file is not a valid PDF.`);
      }
    }

    const saved = [];
    for (const [docType, file] of uploaded) {
      const existing = await dissemination.findDocumentSlot(recordId, docType);
      if (existing) {
        await dissemination.deleteDocument(existing.id);
        removeStored(existing.file_path);
      }

      const id = await dissemination.createDocument({
        recordId,
        docType,
        fileName:   file.originalname,
        filePath:   storedPathFor(file.filename),
        fileSize:   file.size,
        fileType:   file.mimetype,
        uploadedBy: user.id,
      });
      saved.push({ id, doc_type: docType, file_name: file.originalname });
    }
    await verificationService.afterEdit('dissemination', recordId, user);

    return saved;
  },

  async removeDocument(recordId, docId, user) {
    await loadRecordForWrite(recordId, user);

    const doc = await dissemination.findDocument(docId, recordId);
    if (!doc) throw new NotFoundError('Document not found.');

    await dissemination.deleteDocument(docId);
    removeStored(doc.file_path);
    await verificationService.afterEdit('dissemination', recordId, user);

    return doc.doc_type;
  },
};

module.exports = DisseminationService;
