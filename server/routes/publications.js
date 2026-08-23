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

// GET /api/publications — list (scoped by role)
router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const perPage = Math.min(parseInt(req.query.per_page) || 20, 100);
    const offset = (page - 1) * perPage;
    const status = req.query.status || null;
    const search = req.query.search || null;

    let where = 'WHERE p.deleted_at IS NULL';
    const params = [];

    if (isScoped(req.user)) {
      where += ' AND p.instructor_id = ?';
      params.push(scopedInstructorId(req.user));
    }

    if (status && VALID_STATUSES.includes(status)) {
      where += ' AND p.status = ?';
      params.push(status);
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
      `SELECT p.*, i.first_name, i.last_name, d.name AS department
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
    const { title, index_type, status, publication_year, url, co_authors } = req.body;

    if (!title || !title.trim())
      return res.status(400).json({ error: 'Title is required.' });

    const indexTypes = normalizeIndexTypes(index_type ?? []);
    if (indexTypes === null)
      return res.status(400).json({ error: 'Invalid index_type.' });

    if (!VALID_STATUSES.includes(status))
      return res.status(400).json({ error: 'Invalid status.' });

    if (publication_year && (publication_year < 1900 || publication_year > new Date().getFullYear()))
      return res.status(400).json({ error: 'Publication year must be between 1900 and current year.' });

    const [result] = await db.query(
      `INSERT INTO publications (instructor_id, co_authors, title, index_type, status, publication_year, url, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [req.user.instructor_id, co_authors?.trim().substring(0, 500) || null, title.trim(), indexTypes, status, publication_year || null, url || null]
    );

    res.locals.auditEntityId = result.insertId;
    res.locals.auditNewValues = { title, index_type: indexTypes, status, publication_year };
    res.status(201).json({ message: 'Publication created.', id: result.insertId });
  } catch (err) { next(err); }
});

// PATCH /api/publications/:id — update
router.patch('/:id', auditLog('update', 'publication'), async (req, res, next) => {
  try {
    const pubId = parseId(req, res);
    if (pubId === null) return;

    const { title, index_type, status, publication_year, url, co_authors } = req.body;

    const [pub] = await db.query('SELECT instructor_id FROM publications WHERE id = ? AND deleted_at IS NULL', [pubId]);
    if (!pub.length)
      return res.status(404).json({ error: 'Publication not found.' });

    const isOwner = pub[0].instructor_id === req.user.instructor_id;
    const isReviewer = ['admin', 'coordinator'].includes(req.user.role);

    if (!isOwner && !isReviewer)
      return res.status(403).json({ error: 'You can only edit your own publications.' });

    if (title && !title.trim())
      return res.status(400).json({ error: 'Title cannot be empty.' });

    const indexTypes = index_type === undefined ? undefined : normalizeIndexTypes(index_type);
    if (indexTypes === null)
      return res.status(400).json({ error: 'Invalid index_type.' });

    if (status && !VALID_STATUSES.includes(status))
      return res.status(400).json({ error: 'Invalid status.' });

    if (publication_year && (publication_year < 1900 || publication_year > new Date().getFullYear()))
      return res.status(400).json({ error: 'Publication year must be between 1900 and current year.' });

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
      updates.push('url = ?');
      updateParams.push(url);
    }
    if (co_authors !== undefined) {
      updates.push('co_authors = ?');
      updateParams.push(co_authors?.trim().substring(0, 500) || null);
    }

    updateParams.push(pubId);
    await db.query(`UPDATE publications SET ${updates.join(', ')} WHERE id = ?`, updateParams);

    res.locals.auditNewValues = { title, index_type: indexTypes, status, publication_year, url };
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
