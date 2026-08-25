const router = require('express').Router();
const db = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { isScoped, scopedInstructorId } = require('../utils/scope');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const { parseId } = require('../utils/parseId');

router.use(verifyToken);

const VALID_INDEX_TYPES = ['web_of_science', 'scopus', 'aci', 'non_indexed'];
const VALID_STATUSES = ['ongoing', 'completed'];

/**
 * The three kinds of output faculty report, and the bibliographic columns
 * that belong to each. Anything outside a type's list is written as NULL, so
 * a row retyped from article to book does not keep a stale volume number.
 * Title, indexing, year, URL and co-authors are common to all three and are
 * handled separately.
 */
const VALID_PUBLICATION_TYPES = ['journal_article', 'book_chapter', 'book'];
const TYPE_FIELDS = {
  journal_article: ['journal_name', 'volume_no', 'issue_no'],
  book_chapter: ['publisher'],
  book: ['publisher', 'isbn'],
};
const ALL_TYPE_FIELDS = ['journal_name', 'volume_no', 'issue_no', 'publisher', 'isbn'];

/**
 * A publication can sit in several indexes at once (Scopus + Web of Science
 * is the usual pair), so `index_type` is stored as a comma-separated list.
 *
 * Accepts either an array (what the form sends) or a comma-separated string
 * (what older clients send, and what comes back out of the column), and
 * returns the canonical string: de-duplicated, ordered as VALID_INDEX_TYPES,
 * with `non_indexed` dropped whenever a real index is present — "non-indexed
 * and also in Scopus" is a contradiction, not a combination.
 *
 * Returns null when the input names anything that isn't a known index, so
 * callers can reject it; an empty selection falls back to 'non_indexed'.
 */
function normalizeIndexTypes(value) {
  const list = (Array.isArray(value) ? value : String(value).split(','))
    .map(v => String(v).trim())
    .filter(Boolean);

  if (list.some(v => !VALID_INDEX_TYPES.includes(v))) return null;

  const picked = VALID_INDEX_TYPES.filter(v => list.includes(v));
  const indexed = picked.filter(v => v !== 'non_indexed');
  return (indexed.length ? indexed : ['non_indexed']).join(',');
}

/**
 * Build the per-type column values for an INSERT/UPDATE: the fields the type
 * owns take the trimmed request value, every other field is nulled out.
 */
function typeFieldValues(type, body) {
  const owned = TYPE_FIELDS[type] || [];
  const out = {};
  for (const f of ALL_TYPE_FIELDS) {
    const raw = owned.includes(f) ? body[f] : null;
    out[f] = raw == null ? null : (String(raw).trim().substring(0, 255) || null);
  }
  return out;
}

/**
 * Co-authors who hold a faculty account are linked by id rather than typed as
 * text, so the paper is reachable from their record too. Returns null for
 * anything that isn't a list of positive integers; the owning author is
 * dropped (they are the author, not their own co-author).
 */
function normalizeCoAuthorIds(value, ownerId) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) return null;
  const ids = [];
  for (const v of value) {
    const id = Number(v);
    if (!Number.isInteger(id) || id < 1) return null;
    if (id !== ownerId && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/** Reject ids that name no faculty rather than surfacing an FK error as a 500. */
async function allFacultyExist(ids) {
  if (!ids.length) return true;
  const [rows] = await db.query(
    `SELECT id FROM faculty WHERE id IN (${ids.map(() => '?').join(',')})`, ids
  );
  return rows.length === ids.length;
}

/** Replace a publication's linked co-authors with exactly `ids`. */
async function setCoAuthors(pubId, ids) {
  await db.query('DELETE FROM publication_co_authors WHERE publication_id = ?', [pubId]);
  if (ids.length) {
    await db.query(
      `INSERT INTO publication_co_authors (publication_id, faculty_id)
       VALUES ${ids.map(() => '(?, ?)').join(', ')}`,
      ids.flatMap(id => [pubId, id])
    );
  }
}

/* Linked co-authors, joined onto every row that goes out to the client. */
const CO_AUTHOR_SELECT = `
  (SELECT GROUP_CONCAT(CONCAT(cf.first_name, ' ', cf.last_name)
                       ORDER BY cf.last_name, cf.first_name SEPARATOR ', ')
     FROM publication_co_authors pca JOIN faculty cf ON cf.id = pca.faculty_id
    WHERE pca.publication_id = p.id) AS co_author_names,
  (SELECT GROUP_CONCAT(pca.faculty_id ORDER BY cf.last_name, cf.first_name)
     FROM publication_co_authors pca JOIN faculty cf ON cf.id = pca.faculty_id
    WHERE pca.publication_id = p.id) AS co_author_ids`;

// GET /api/publications — list (scoped by role)
router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const perPage = Math.min(parseInt(req.query.per_page) || 20, 100);
    const offset = (page - 1) * perPage;
    const status = req.query.status || null;
    const type = req.query.type || null;
    const search = req.query.search || null;

    let where = 'WHERE p.deleted_at IS NULL';
    const params = [];

    if (isScoped(req.user)) {
      // A linked co-author sees the paper too — that is the point of linking
      // them to their account rather than typing their name as free text.
      where += ` AND (p.instructor_id = ?
                      OR EXISTS (SELECT 1 FROM publication_co_authors pca
                                  WHERE pca.publication_id = p.id AND pca.faculty_id = ?))`;
      params.push(scopedInstructorId(req.user), scopedInstructorId(req.user));
    }

    if (status && VALID_STATUSES.includes(status)) {
      where += ' AND p.status = ?';
      params.push(status);
    }

    if (type && VALID_PUBLICATION_TYPES.includes(type)) {
      where += ' AND p.publication_type = ?';
      params.push(type);
    }

    if (search) {
      where += ' AND p.title LIKE ?';
      params.push(`%${search}%`);
    }

    const [[{ total }]] = await db.query(
      `SELECT COUNT(*) AS total FROM publications p ${where}`,
      params
    );

    const [rows] = await db.query(
      `SELECT p.*, i.first_name, i.last_name, d.name AS department,
              ${CO_AUTHOR_SELECT}
       FROM publications p
       JOIN faculty i ON p.instructor_id = i.id
       JOIN departments d ON i.department_id = d.id
       ${where}
       ORDER BY p.publication_year DESC, p.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );

    res.json({
      data: rows,
      meta: { total, page, per_page: perPage, last_page: Math.ceil(total / perPage) },
    });
  } catch (err) { next(err); }
});

// POST /api/publications — create
router.post('/', requireRole('faculty'), auditLog('create', 'publication'), async (req, res, next) => {
  try {
    const { title, publication_type, index_type, status, publication_year, url, co_authors } = req.body;

    if (!title || !title.trim())
      return res.status(400).json({ error: 'Title is required.' });

    const pubType = publication_type || 'journal_article';
    if (!VALID_PUBLICATION_TYPES.includes(pubType))
      return res.status(400).json({ error: 'Invalid publication_type.' });

    const indexTypes = normalizeIndexTypes(index_type ?? []);
    if (indexTypes === null)
      return res.status(400).json({ error: 'Invalid index_type.' });

    if (!VALID_STATUSES.includes(status))
      return res.status(400).json({ error: 'Invalid status.' });

    if (publication_year && (publication_year < 1900 || publication_year > new Date().getFullYear()))
      return res.status(400).json({ error: 'Publication year must be between 1900 and current year.' });

    const coAuthorIds = normalizeCoAuthorIds(req.body.co_author_ids ?? [], req.user.instructor_id);
    if (coAuthorIds === null)
      return res.status(400).json({ error: 'Invalid co_author_ids.' });
    if (!await allFacultyExist(coAuthorIds))
      return res.status(400).json({ error: 'One or more co-authors are not faculty members.' });

    const tf = typeFieldValues(pubType, req.body);

    const [result] = await db.query(
      `INSERT INTO publications
         (instructor_id, co_authors, title, publication_type, journal_name, volume_no, issue_no,
          publisher, isbn, index_type, status, publication_year, url, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [req.user.instructor_id, co_authors?.trim().substring(0, 500) || null, title.trim(), pubType,
        tf.journal_name, tf.volume_no, tf.issue_no, tf.publisher, tf.isbn,
        indexTypes, status, publication_year || null, url?.trim() || null]
    );

    await setCoAuthors(result.insertId, coAuthorIds);

    res.locals.auditEntityId = result.insertId;
    res.locals.auditNewValues = { title, publication_type: pubType, index_type: indexTypes, status, publication_year };
    res.status(201).json({ message: 'Publication created.', id: result.insertId });
  } catch (err) { next(err); }
});

// PATCH /api/publications/:id — update
router.patch('/:id', auditLog('update', 'publication'), async (req, res, next) => {
  try {
    const pubId = parseId(req, res);
    if (pubId === null) return;

    const { title, publication_type, index_type, status, publication_year, url, co_authors } = req.body;

    const [pub] = await db.query(
      'SELECT instructor_id FROM publications WHERE id = ? AND deleted_at IS NULL', [pubId]
    );
    if (!pub.length)
      return res.status(404).json({ error: 'Publication not found.' });

    const isOwner = pub[0].instructor_id === req.user.instructor_id;
    const isReviewer = ['admin', 'coordinator'].includes(req.user.role);

    if (!isOwner && !isReviewer)
      return res.status(403).json({ error: 'You can only edit your own publications.' });

    if (title && !title.trim())
      return res.status(400).json({ error: 'Title cannot be empty.' });

    if (publication_type !== undefined && !VALID_PUBLICATION_TYPES.includes(publication_type))
      return res.status(400).json({ error: 'Invalid publication_type.' });

    const indexTypes = index_type === undefined ? undefined : normalizeIndexTypes(index_type);
    if (indexTypes === null)
      return res.status(400).json({ error: 'Invalid index_type.' });

    if (status && !VALID_STATUSES.includes(status))
      return res.status(400).json({ error: 'Invalid status.' });

    if (publication_year && (publication_year < 1900 || publication_year > new Date().getFullYear()))
      return res.status(400).json({ error: 'Publication year must be between 1900 and current year.' });

    const coAuthorIds = normalizeCoAuthorIds(req.body.co_author_ids, pub[0].instructor_id);
    if (coAuthorIds === null)
      return res.status(400).json({ error: 'Invalid co_author_ids.' });
    if (coAuthorIds !== undefined && !await allFacultyExist(coAuthorIds))
      return res.status(400).json({ error: 'One or more co-authors are not faculty members.' });

    const updates = ['updated_at = NOW()'];
    const updateParams = [];

    if (title !== undefined) {
      updates.push('title = ?');
      updateParams.push(title.trim());
    }
    if (indexTypes !== undefined) {
      updates.push('index_type = ?');
      updateParams.push(indexTypes);
    }
    if (status !== undefined) {
      updates.push('status = ?');
      updateParams.push(status);
    }
    if (publication_year !== undefined) {
      updates.push('publication_year = ?');
      updateParams.push(publication_year);
    }
    if (url !== undefined) {
      // A cleared box arrives as '' — store the absence as NULL, not as a
      // zero-length string that renders as a dead link.
      updates.push('url = ?');
      updateParams.push(url?.trim() || null);
    }
    if (co_authors !== undefined) {
      updates.push('co_authors = ?');
      updateParams.push(co_authors?.trim().substring(0, 500) || null);
    }
    // The type-specific columns move as a set: whichever type the row ends up
    // as owns its own fields, and every field belonging to the other two is
    // cleared in the same statement.
    if (publication_type !== undefined) {
      const tf = typeFieldValues(publication_type, req.body);
      updates.push('publication_type = ?');
      updateParams.push(publication_type);
      for (const f of ALL_TYPE_FIELDS) {
        updates.push(`${f} = ?`);
        updateParams.push(tf[f]);
      }
    }

    updateParams.push(pubId);
    await db.query(`UPDATE publications SET ${updates.join(', ')} WHERE id = ?`, updateParams);

    if (coAuthorIds !== undefined) await setCoAuthors(pubId, coAuthorIds);

    res.locals.auditNewValues = { title, publication_type, index_type: indexTypes, status, publication_year, url };
    res.json({ message: 'Publication updated.' });
  } catch (err) { next(err); }
});

// DELETE /api/publications/:id — soft delete
router.delete('/:id', auditLog('delete', 'publication'), async (req, res, next) => {
  try {
    const pubId = parseId(req, res);
    if (pubId === null) return;

    const [pub] = await db.query('SELECT instructor_id FROM publications WHERE id = ?', [pubId]);
    if (!pub.length)
      return res.status(404).json({ error: 'Publication not found.' });

    const isOwner = pub[0].instructor_id === req.user.instructor_id;
    const isReviewer = ['admin', 'coordinator'].includes(req.user.role);

    if (!isOwner && !isReviewer)
      return res.status(403).json({ error: 'You can only delete your own publications.' });

    await db.query('UPDATE publications SET deleted_at = NOW(), updated_at = NOW() WHERE id = ?', [pubId]);
    res.json({ message: 'Publication deleted.' });
  } catch (err) { next(err); }
});

module.exports = router;
