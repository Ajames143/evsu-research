const router = require('express').Router();
const db = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { isScoped, scopedInstructorId } = require('../utils/scope');
const { auditLog } = require('../middleware/auditLog');
const { parseId } = require('../utils/parseId');
const { requireRole } = require('../middleware/roles');

router.use(verifyToken);

const VALID_TYPES = ['conference_presentation', 'patent', 'citation', 'media_coverage'];

// GET /api/dissemination — list (scoped by role)
router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const perPage = Math.min(parseInt(req.query.per_page) || 20, 100);
    const offset = (page - 1) * perPage;
    const proposal_id = req.query.proposal_id || null;
    const type = req.query.type || null;
    const search = req.query.search || null;

    let where = 'WHERE d.deleted_at IS NULL';
    const params = [];

    if (isScoped(req.user)) {
      where += ' AND d.instructor_id = ?';
      params.push(scopedInstructorId(req.user));
    }
    if (proposal_id) {
      where += ' AND d.proposal_id = ?';
      params.push(proposal_id);
    }
    if (type && VALID_TYPES.includes(type)) {
      where += ' AND d.type = ?';
      params.push(type);
    }
    if (search) {
      where += ' AND d.title LIKE ?';
      params.push(`%${search}%`);
    }

    const [[{ total }]] = await db.query(
      `SELECT COUNT(*) AS total FROM dissemination_records d ${where}`,
      params
    );

    const [rows] = await db.query(
      `SELECT d.*, i.first_name, i.last_name
       FROM dissemination_records d
       JOIN faculty i ON d.instructor_id = i.id
       ${where}
       ORDER BY d.event_date DESC, d.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );

    res.json({
      data: rows,
      meta: { total, page, per_page: perPage, last_page: Math.ceil(total / perPage) },
    });
  } catch (err) { next(err); }
});

// POST /api/dissemination — create
router.post('/', requireRole('faculty', 'admin', 'coordinator'), auditLog('create', 'dissemination_record'), async (req, res, next) => {
  try {
    const { proposal_id, publication_id, type, title, venue_or_outlet, event_date, url, description } = req.body;

    if (!title || !title.trim())
      return res.status(400).json({ error: 'Title is required.' });

    if (!VALID_TYPES.includes(type))
      return res.status(400).json({ error: 'Invalid type.' });

    const [result] = await db.query(
      `INSERT INTO dissemination_records
         (proposal_id, publication_id, instructor_id, type, title, venue_or_outlet, event_date, url, description, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [proposal_id || null, publication_id || null, req.user.instructor_id, type, title.trim(), venue_or_outlet || null, event_date || null, url || null, description || null]
    );

    res.locals.auditEntityId = result.insertId;
    res.locals.auditNewValues = { type, title };
    res.status(201).json({ message: 'Dissemination record created.', id: result.insertId });
  } catch (err) { next(err); }
});

// PATCH /api/dissemination/:id — update
router.patch('/:id', requireRole('faculty', 'admin', 'coordinator'), auditLog('update', 'dissemination_record'), async (req, res, next) => {
  try {
    const recordId = parseId(req, res);
    if (recordId === null) return;

    const { proposal_id, publication_id, type, title, venue_or_outlet, event_date, url, description } = req.body;

    const [rec] = await db.query('SELECT instructor_id FROM dissemination_records WHERE id = ? AND deleted_at IS NULL', [recordId]);
    if (!rec.length) return res.status(404).json({ error: 'Dissemination record not found.' });

    const isOwner = rec[0].instructor_id === req.user.instructor_id;
    const isReviewer = ['admin', 'coordinator'].includes(req.user.role);
    if (!isOwner && !isReviewer)
      return res.status(403).json({ error: 'You can only edit your own dissemination records.' });

    if (title !== undefined && !title.trim())
      return res.status(400).json({ error: 'Title cannot be empty.' });

    if (type !== undefined && !VALID_TYPES.includes(type))
      return res.status(400).json({ error: 'Invalid type.' });

    const updates = ['updated_at = NOW()'];
    const params = [];

    if (proposal_id !== undefined)     { updates.push('proposal_id = ?');     params.push(proposal_id); }
    if (publication_id !== undefined)  { updates.push('publication_id = ?');  params.push(publication_id); }
    if (type !== undefined)            { updates.push('type = ?');            params.push(type); }
    if (title !== undefined)           { updates.push('title = ?');           params.push(title.trim()); }
    if (venue_or_outlet !== undefined) { updates.push('venue_or_outlet = ?'); params.push(venue_or_outlet); }
    if (event_date !== undefined)      { updates.push('event_date = ?');      params.push(event_date); }
    if (url !== undefined)             { updates.push('url = ?');             params.push(url); }
    if (description !== undefined)     { updates.push('description = ?');     params.push(description); }

    params.push(recordId);
    await db.query(`UPDATE dissemination_records SET ${updates.join(', ')} WHERE id = ?`, params);

    res.locals.auditNewValues = req.body;
    res.json({ message: 'Dissemination record updated.' });
  } catch (err) { next(err); }
});

// DELETE /api/dissemination/:id — soft delete
router.delete('/:id', requireRole('faculty', 'admin', 'coordinator'), auditLog('delete', 'dissemination_record'), async (req, res, next) => {
  try {
    const recordId = parseId(req, res);
    if (recordId === null) return;

    const [rec] = await db.query('SELECT instructor_id FROM dissemination_records WHERE id = ?', [recordId]);
    if (!rec.length) return res.status(404).json({ error: 'Dissemination record not found.' });

    const isOwner = rec[0].instructor_id === req.user.instructor_id;
    const isReviewer = ['admin', 'coordinator'].includes(req.user.role);
    if (!isOwner && !isReviewer)
      return res.status(403).json({ error: 'You can only delete your own dissemination records.' });

    await db.query('UPDATE dissemination_records SET deleted_at = NOW(), updated_at = NOW() WHERE id = ?', [recordId]);
    res.json({ message: 'Dissemination record deleted.' });
  } catch (err) { next(err); }
});

module.exports = router;
