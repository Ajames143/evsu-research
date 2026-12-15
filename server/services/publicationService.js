const publications = require('../repositories/publicationRepository');
const verificationService = require('./verificationService');
const { removeStored } = require('../infrastructure/fileStore');
const { validateMagicBytes } = require('../middleware/upload');
const { storedPathFor, MAX_BYTES } = require('../middleware/publicationUpload');
const { parsePagination, buildMeta } = require('../core/pagination');
const { buildPatch, raw } = require('../core/sqlPatch');
const { BadRequestError, ForbiddenError, NotFoundError } = require('../core/AppError');
const { isScoped, scopedInstructorId, isManager, isOrgScoped, orgScopeSql } = require('../utils/scope');
const OrgScopeService = require('./orgScopeService');
const { resolveOwnerInstructorId } = require('./recordOwnership');
const { assertOwnsProposal } = require('./proposalAccess');
const { safeExternalUrl } = require('../utils/url');

const {
  PUBLICATION_STATUSES, PUBLISHED, statusColumnFor,
  UTILIZATION_NONE,
  VALID_UTILIZATIONS,
  VALID_PUBLICATION_TYPES,
  ALL_TYPE_FIELDS,
  normalizeIndexTypes,
  typeFieldValues,
  normalizeCoAuthorIds,
  normalizeExternalCoAuthors,
  parsePublicationDate,
  yearOf,
} = require('../domain/publication');

/**
 * The other-co-author line, as stored. Every co-author from outside the
 * institution has to name both themselves and their school, so a half-filled
 * attribution is rejected here rather than written as a bare name.
 */
function coAuthorText(value) {
  const line = normalizeExternalCoAuthors(value);
  if (line === undefined) return undefined;
  if (line === null) {
    throw new BadRequestError('Each other co-author must give a full name and a school, as "Full Name (School)".');
  }
  if (line.length > 500) {
    throw new BadRequestError('The other co-author list is too long — keep it under 500 characters.');
  }
  return line || null;
}

/** Validates the co-author ids a request carried and checks they exist. */
async function resolveCoAuthorIds(raw, ownerId) {
  const ids = normalizeCoAuthorIds(raw, ownerId);
  if (ids === null) throw new BadRequestError('Invalid co_author_ids.');
  if (ids !== undefined && !await publications.allFacultyExist(ids)) {
    throw new BadRequestError('One or more co-authors are not faculty members.');
  }
  return ids;
}

const PublicationService = {
  async list(user, query) {
    const pagination = parsePagination(query);

    let where = 'WHERE p.deleted_at IS NULL';
    const params = [];

    if (isScoped(user)) {
      // A linked co-author sees the paper too — that is the point of linking
      // them to their account rather than typing their name as free text.
      where += ` AND (p.instructor_id = ?
                      OR EXISTS (SELECT 1 FROM publication_co_authors pca
                                  WHERE pca.publication_id = p.id AND pca.faculty_id = ?))`;
      params.push(scopedInstructorId(user), scopedInstructorId(user));
    }
    if (isOrgScoped(user)) {
      const org = orgScopeSql(user, 'p.instructor_id');
      where += ` AND ${org.sql}`;
      params.push(...org.params);
    }

    if (query.utilization && VALID_UTILIZATIONS.includes(query.utilization)) {
      where += ' AND p.utilization = ?';
      params.push(query.utilization);
    }
    if (query.type && VALID_PUBLICATION_TYPES.includes(query.type)) {
      where += ' AND p.publication_type = ?';
      params.push(query.type);
    }
    if (typeof query.search === 'string' && query.search.trim()) {
      const term = `%${query.search.trim()}%`;
      where += ` AND (p.title LIKE ? OR EXISTS (
        SELECT 1 FROM faculty lead_faculty WHERE lead_faculty.id = p.instructor_id
          AND CONCAT_WS(' ', lead_faculty.first_name, lead_faculty.last_name) LIKE ?
      ) OR EXISTS (
        SELECT 1 FROM publication_co_authors ca JOIN faculty co_faculty ON co_faculty.id = ca.faculty_id
         WHERE ca.publication_id = p.id AND CONCAT_WS(' ', co_faculty.first_name, co_faculty.last_name) LIKE ?
      ))`;
      params.push(term, term, term);
    }
    if (/^\d{4}$/.test(query.year)) {
      where += ' AND p.publication_year = ?';
      params.push(Number(query.year));
    }
    if (/^[1-4]$/.test(query.quarter)) {
      where += ' AND QUARTER(p.publication_date) = ?';
      params.push(Number(query.quarter));
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(query.date_from)) {
      where += ' AND p.publication_date >= ?';
      params.push(query.date_from);
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(query.date_to)) {
      where += ' AND p.publication_date <= ?';
      params.push(query.date_to);
    }
    if (query.publication_id !== undefined) {
      const publicationId = Number(query.publication_id);
      if (!Number.isInteger(publicationId) || publicationId <= 0) {
        throw new BadRequestError('Invalid publication_id.');
      }
      where += ' AND p.id = ?';
      params.push(publicationId);
    }

    const total = await publications.count(where, params);
    const rows  = await publications.findPage(where, params, pagination);

    return { data: rows, meta: buildMeta(total, pagination) };
  },

  async create(body, user, { conn, importedYear, importFacultyId } = {}) {
    const { title, publication_type, index_type, utilization, publication_date, url, co_authors } = body;

    if (!title || !title.trim()) throw new BadRequestError('Title is required.');

    const pubType = publication_type || 'journal_article';
    if (!VALID_PUBLICATION_TYPES.includes(pubType)) throw new BadRequestError('Invalid publication_type.');

    const indexTypes = normalizeIndexTypes(index_type ?? []);
    if (indexTypes === null) throw new BadRequestError('Invalid index_type.');

    const pubUse = utilization === undefined ? UTILIZATION_NONE : utilization;
    if (!VALID_UTILIZATIONS.includes(pubUse)) throw new BadRequestError('Invalid utilization.');

    const pubStatus = body.publication_status || PUBLISHED;
    if (!PUBLICATION_STATUSES.includes(pubStatus)) throw new BadRequestError('Invalid publication status.');

    // The exact day, not the year: a paper has one date of publication, and the
    // year the yearly reports group by is read back off it. A paper not yet
    // published has no such date, so it is only required once it is.
    const hasDate = publication_date !== undefined && publication_date !== null && publication_date !== '';
    const pubDate = hasDate ? parsePublicationDate(publication_date) : null;
    if ((hasDate || (pubStatus === PUBLISHED && !importedYear)) && !pubDate) {
      throw new BadRequestError('Publication date must be a real date between 1900 and today.');
    }

    const ownerInstructorId = importFacultyId ?? resolveOwnerInstructorId(user, body);
    if (isManager(user)) await OrgScopeService.assertCovers(user, ownerInstructorId);
    if (body.proposal_id) {
      await assertOwnsProposal(user, body.proposal_id, 'The publication and research must belong to the same researcher.', ownerInstructorId);
    }
    const coAuthorIds = await resolveCoAuthorIds(body.co_author_ids ?? [], ownerInstructorId);

    const id = await publications.create({
      instructorId:    ownerInstructorId,
      coAuthors:       coAuthorText(co_authors) ?? null,
      title:           title.trim(),
      publicationType: pubType,
      typeFields:      typeFieldValues(pubType, body),
      indexTypes,
      status:            statusColumnFor(pubStatus),
      publicationStatus: pubStatus,
      utilization:     pubUse,
      publicationYear: pubDate ? yearOf(pubDate) : (importedYear ?? null),
      publicationDate: pubDate,
      url:             safeExternalUrl(url, 'Publication URL'),
      proposalId:      body.proposal_id ? Number(body.proposal_id) : null,
    }, conn);

    if (!conn || coAuthorIds.length) await publications.setCoAuthors(id, coAuthorIds, conn);

    return {
      id,
      audit: {
        title, publication_type: pubType, index_type: indexTypes,
        publication_status: pubStatus, utilization: pubUse, publication_date: pubDate,
      },
    };
  },

  async update(pubId, body, user) {
    const { title, publication_type, index_type, utilization, publication_date, url, co_authors } = body;

    const pub = await publications.findLiveOwner(pubId);
    if (!pub) throw new NotFoundError('Publication not found.');

    const isOwner = pub.instructor_id === user.instructor_id;
    if (!isOwner && !isManager(user)) throw new ForbiddenError('You can only edit your own publications.');
    if (!isOwner) await OrgScopeService.assertCovers(user, pub.instructor_id);
    if (body.proposal_id) {
      await assertOwnsProposal(user, body.proposal_id, 'The publication and research must belong to the same researcher.', pub.instructor_id);
    }

    if (title !== undefined && (typeof title !== 'string' || !title.trim())) {
      throw new BadRequestError('Title cannot be empty.');
    }
    if (publication_type !== undefined && !VALID_PUBLICATION_TYPES.includes(publication_type)) {
      throw new BadRequestError('Invalid publication_type.');
    }

    const indexTypes = index_type === undefined ? undefined : normalizeIndexTypes(index_type);
    if (indexTypes === null) throw new BadRequestError('Invalid index_type.');

    if (utilization !== undefined && !VALID_UTILIZATIONS.includes(utilization)) {
      throw new BadRequestError('Invalid utilization.');
    }

    const pubStatus = body.publication_status;
    if (pubStatus !== undefined && !PUBLICATION_STATUSES.includes(pubStatus)) {
      throw new BadRequestError('Invalid publication status.');
    }

    // An omitted date leaves the row's date alone; a supplied one has to be
    // real, and drags publication_year along with it so the two never disagree.
    // Before publication the date may be cleared.
    const clearsDate = publication_date === '' || publication_date === null;
    const pubDate = publication_date === undefined || clearsDate ? undefined : parsePublicationDate(publication_date);
    if (pubDate === null) {
      throw new BadRequestError('Publication date must be a real date between 1900 and today.');
    }
    const current = await publications.findByIdWithCoAuthors(pubId);
    const willBePublished = (pubStatus ?? current.publication_status) === PUBLISHED;
    const willHaveDate = pubDate !== undefined || (!clearsDate && current.publication_date);
    const keepsExistingYear = publication_date === undefined && current.publication_status === PUBLISHED && current.publication_year;
    if (willBePublished && !willHaveDate && !keepsExistingYear) {
      throw new BadRequestError('A published paper needs its date of publication.');
    }

    const coAuthorIds = await resolveCoAuthorIds(body.co_author_ids, pub.instructor_id);

    const assignments = {
      title:            title !== undefined ? title.trim() : undefined,
      index_type:       indexTypes,
      utilization,
      publication_date: clearsDate && !willBePublished ? raw('publication_date = NULL') : pubDate,
      publication_year: clearsDate && !willBePublished ? raw('publication_year = NULL') : (pubDate === undefined ? undefined : yearOf(pubDate)),
      publication_status: pubStatus,
      status:           pubStatus === undefined ? undefined : statusColumnFor(pubStatus),
      // A cleared box arrives as '' — store the absence as NULL, not as a
      // zero-length string that renders as a dead link.
      url:              safeExternalUrl(url, 'Publication URL'),
      co_authors:       co_authors !== undefined ? coAuthorText(co_authors) : undefined,
      proposal_id:      body.proposal_id !== undefined ? (body.proposal_id ? Number(body.proposal_id) : null) : undefined,
    };

    // The type-specific columns move as a set: whichever type the row ends up
    // as owns its own fields, and every field belonging to the other two is
    // cleared in the same statement.
    if (publication_type !== undefined) {
      const typeFields = typeFieldValues(publication_type, body);
      assignments.publication_type = publication_type;
      for (const field of ALL_TYPE_FIELDS) assignments[field] = typeFields[field];
    }

    await publications.patch(pubId, buildPatch(assignments));

    if (coAuthorIds !== undefined) await publications.setCoAuthors(pubId, coAuthorIds);
    await verificationService.afterEdit('publication', pubId, user);

    return { title, publication_type, index_type: indexTypes, publication_status: pubStatus, utilization, publication_date: pubDate, url };
  },

  /**
   * Files the uploaded PDF against a publication. Whoever may edit the row may
   * attach to it, and a second upload replaces the first — the stored file of
   * the old one is deleted, since nothing else points at it.
   */
  async attachDocument(pubId, file, user) {
    if (!file) throw new BadRequestError('No file was uploaded.');

    try {
      const pub = await publications.findLiveOwner(pubId);
      if (!pub) throw new NotFoundError('Publication not found.');

      const isOwner = pub.instructor_id === user.instructor_id;
      if (!isOwner && !isManager(user)) {
        throw new ForbiddenError('You can only attach files to your own publications.');
      }
      if (!isOwner) await OrgScopeService.assertCovers(user, pub.instructor_id);

      // Multer has already written the file, so the content check happens here,
      // before the path reaches the database — the same check the proposal,
      // policy and presentation uploads make.
      if (!validateMagicBytes(file.path, file.mimetype)) {
        throw new BadRequestError('The uploaded file is not a valid PDF.');
      }
      if (file.size > MAX_BYTES) {
        throw new BadRequestError(`The file exceeds ${Math.round(MAX_BYTES / (1024 * 1024))} MB.`);
      }

      const previous = await publications.findFile(pubId);

      await publications.setFile(pubId, {
        fileName: file.originalname,
        filePath: storedPathFor(file.filename),
        fileSize: file.size,
      });

      if (previous?.file_path) removeStored(previous.file_path);
      await verificationService.afterEdit('publication', pubId, user);

      return { file_name: file.originalname, file_size: file.size };
    } catch (err) {
      // A request rejected after multer wrote to disk has to clean up after
      // itself, or the folder fills with files no row refers to.
      removeStored(file.path);
      throw err;
    }
  },

  /** Detaches and deletes the PDF, leaving the publication itself in place. */
  async removeDocument(pubId, user) {
    const pub = await publications.findLiveOwner(pubId);
    if (!pub) throw new NotFoundError('Publication not found.');

    const isOwner = pub.instructor_id === user.instructor_id;
    if (!isOwner && !isManager(user)) {
      throw new ForbiddenError('You can only remove files from your own publications.');
    }
    if (!isOwner) await OrgScopeService.assertCovers(user, pub.instructor_id);

    const existing = await publications.findFile(pubId);
    if (!existing?.file_path) throw new NotFoundError('This publication has no file.');

    await publications.setFile(pubId, { fileName: null, filePath: null, fileSize: null });
    removeStored(existing.file_path);
    await verificationService.afterEdit('publication', pubId, user);
  },

  async remove(pubId, user) {
    const pub = await publications.findOwner(pubId);
    if (!pub) throw new NotFoundError('Publication not found.');

    const isOwner = pub.instructor_id === user.instructor_id;
    if (!isOwner && !isManager(user)) throw new ForbiddenError('You can only delete your own publications.');
    if (!isOwner) await OrgScopeService.assertCovers(user, pub.instructor_id);

    await publications.softDelete(pubId);
  },
};

module.exports = PublicationService;
