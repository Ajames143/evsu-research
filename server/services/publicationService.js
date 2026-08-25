const publications = require('../repositories/publicationRepository');
const { parsePagination, buildMeta } = require('../core/pagination');
const { buildPatch } = require('../core/sqlPatch');
const { BadRequestError, ForbiddenError, NotFoundError } = require('../core/AppError');
const { isScoped, scopedInstructorId, isManager } = require('../utils/scope');
const {
  VALID_STATUSES,
  VALID_PUBLICATION_TYPES,
  ALL_TYPE_FIELDS,
  normalizeIndexTypes,
  typeFieldValues,
  normalizeCoAuthorIds,
  isValidPublicationYear,
} = require('../domain/publication');

/** Free-text co-author line, as stored. */
const coAuthorText = (value) => value?.trim().substring(0, 500) || null;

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

    if (query.status && VALID_STATUSES.includes(query.status)) {
      where += ' AND p.status = ?';
      params.push(query.status);
    }
    if (query.type && VALID_PUBLICATION_TYPES.includes(query.type)) {
      where += ' AND p.publication_type = ?';
      params.push(query.type);
    }
    if (query.search) {
      where += ' AND p.title LIKE ?';
      params.push(`%${query.search}%`);
    }

    const total = await publications.count(where, params);
    const rows  = await publications.findPage(where, params, pagination);

    return { data: rows, meta: buildMeta(total, pagination) };
  },

  async create(body, user) {
    const { title, publication_type, index_type, status, publication_year, url, co_authors } = body;

    if (!title || !title.trim()) throw new BadRequestError('Title is required.');

    const pubType = publication_type || 'journal_article';
    if (!VALID_PUBLICATION_TYPES.includes(pubType)) throw new BadRequestError('Invalid publication_type.');

    const indexTypes = normalizeIndexTypes(index_type ?? []);
    if (indexTypes === null) throw new BadRequestError('Invalid index_type.');

    if (!VALID_STATUSES.includes(status)) throw new BadRequestError('Invalid status.');
    if (!isValidPublicationYear(publication_year)) {
      throw new BadRequestError('Publication year must be between 1900 and current year.');
    }

    const coAuthorIds = await resolveCoAuthorIds(body.co_author_ids ?? [], user.instructor_id);

    const id = await publications.create({
      instructorId:    user.instructor_id,
      coAuthors:       coAuthorText(co_authors),
      title:           title.trim(),
      publicationType: pubType,
      typeFields:      typeFieldValues(pubType, body),
      indexTypes,
      status,
      publicationYear: publication_year || null,
      url:             url?.trim() || null,
    });

    await publications.setCoAuthors(id, coAuthorIds);

    return {
      id,
      audit: { title, publication_type: pubType, index_type: indexTypes, status, publication_year },
    };
  },

  async update(pubId, body, user) {
    const { title, publication_type, index_type, status, publication_year, url, co_authors } = body;

    const pub = await publications.findLiveOwner(pubId);
    if (!pub) throw new NotFoundError('Publication not found.');

    const isOwner = pub.instructor_id === user.instructor_id;
    if (!isOwner && !isManager(user)) throw new ForbiddenError('You can only edit your own publications.');

    if (title && !title.trim()) throw new BadRequestError('Title cannot be empty.');
    if (publication_type !== undefined && !VALID_PUBLICATION_TYPES.includes(publication_type)) {
      throw new BadRequestError('Invalid publication_type.');
    }

    const indexTypes = index_type === undefined ? undefined : normalizeIndexTypes(index_type);
    if (indexTypes === null) throw new BadRequestError('Invalid index_type.');

    if (status && !VALID_STATUSES.includes(status)) throw new BadRequestError('Invalid status.');
    if (!isValidPublicationYear(publication_year)) {
      throw new BadRequestError('Publication year must be between 1900 and current year.');
    }

    const coAuthorIds = await resolveCoAuthorIds(body.co_author_ids, pub.instructor_id);

    const assignments = {
      title:            title !== undefined ? title.trim() : undefined,
      index_type:       indexTypes,
      status,
      publication_year: publication_year,
      // A cleared box arrives as '' — store the absence as NULL, not as a
      // zero-length string that renders as a dead link.
      url:              url !== undefined ? (url?.trim() || null) : undefined,
      co_authors:       co_authors !== undefined ? coAuthorText(co_authors) : undefined,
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

    return { title, publication_type, index_type: indexTypes, status, publication_year, url };
  },

  async remove(pubId, user) {
    const pub = await publications.findOwner(pubId);
    if (!pub) throw new NotFoundError('Publication not found.');

    const isOwner = pub.instructor_id === user.instructor_id;
    if (!isOwner && !isManager(user)) throw new ForbiddenError('You can only delete your own publications.');

    await publications.softDelete(pubId);
  },
};

module.exports = PublicationService;
