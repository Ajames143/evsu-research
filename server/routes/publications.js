const router = require('express').Router();
const db = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const { parseId } = require('../utils/parseId');

router.use(verifyToken);

const VALID_INDEX_TYPES = ['web_of_science', 'scopus', 'aci', 'non_indexed'];
const VALID_STATUSES = ['ongoing', 'completed'];

// GET /api/publications — list (scoped by role)
router.get('/', async (req, res, next) => {
  try {
    const { role, instructor_id } = req.user;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const perPage = Math.min(parseInt(req.query.per_page) || 20, 100);
    const offset = (page - 1) * perPage;
    const status = req.query.status || null;
    const search = req.query.search || null;

    let where = 'WHERE p.deleted_at IS NULL';
    const params = [];

    if (role === 'faculty' && instructor_id) {
      where += ' AND p.instructor_id = ?';
      params.push(instructor_id);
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
       JOIN instructors i ON p.instructor_id = i.id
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
    const { title, index_type, status, publication_year, url } = req.body;

    if (!title || !title.trim())
      return res.status(400).json({ error: 'Title is required.' });

    if (!VALID_INDEX_TYPES.includes(index_type))
      return res.status(400).json({ error: 'Invalid index_type.' });

    if (!VALID_STATUSES.includes(status))
      return res.status(400).json({ error: 'Invalid status.' });

    if (publication_year && (publication_year < 1900 || publication_year > new Date().getFullYear()))
      return res.status(400).json({ error: 'Publication year must be between 1900 and current year.' });

    const [result] = await db.query(
      `INSERT INTO publications (instructor_id, title, index_type, status, publication_year, url, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [req.user.instructor_id, title.trim(), index_type, status, publication_year || null, url || null]
    );

    res.locals.auditEntityId = result.insertId;
    res.locals.auditNewValues = { title, index_type, status, publication_year };
    res.status(201).json({ message: 'Publication created.', id: result.insertId });
  } catch (err) { next(err); }
});

// PATCH /api/publications/:id — update
router.patch('/:id', auditLog('update', 'publication'), async (req, res, next) => {
  try {
    const pubId = parseId(req, res);
    if (pubId === null) return;

    const { title, index_type, status, publication_year, url } = req.body;

    const [pub] = await db.query('SELECT instructor_id FROM publications WHERE id = ? AND deleted_at IS NULL', [pubId]);
    if (!pub.length)
      return res.status(404).json({ error: 'Publication not found.' });

    const isOwner = pub[0].instructor_id === req.user.instructor_id;
    const isReviewer = ['admin', 'coordinator'].includes(req.user.role);

    if (!isOwner && !isReviewer)
      return res.status(403).json({ error: 'You can only edit your own publications.' });

    if (title && !title.trim())
      return res.status(400).json({ error: 'Title cannot be empty.' });

    if (index_type && !VALID_INDEX_TYPES.includes(index_type))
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
    if (index_type !== undefined) {
      updates.push('index_type = ?');
      updateParams.push(index_type);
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

    updateParams.push(pubId);
    await db.query(`UPDATE publications SET ${updates.join(', ')} WHERE id = ?`, updateParams);

    res.locals.auditNewValues = { title, index_type, status, publication_year, url };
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
