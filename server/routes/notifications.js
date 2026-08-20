const router = require('express').Router();
const db     = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { parseId } = require('../utils/parseId');

router.use(verifyToken);

// GET /api/notifications
router.get('/', async (req, res, next) => {
  try {
    const page    = Math.max(1, parseInt(req.query.page, 10) || 1);
    const perPage = Math.min(parseInt(req.query.per_page, 10) || 50, 100);
    const offset  = (page - 1) * perPage;

    const [[{ total }]] = await db.query(
      'SELECT COUNT(*) AS total FROM notifications WHERE user_id = ?',
      [req.user.id]
    );
    const [rows] = await db.query(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?',
      [req.user.id, perPage, offset]
    );
    const [[{ unread }]] = await db.query(
      'SELECT COUNT(*) AS unread FROM notifications WHERE user_id = ? AND is_read = 0',
      [req.user.id]
    );
    res.json({
      notifications: rows,
      unread,
      meta: { total, page, per_page: perPage, last_page: Math.ceil(total / perPage) },
    });
  } catch (err) { next(err); }
});

// PATCH /api/notifications/read-all  ← MUST be before /:id
router.patch('/read-all', async (req, res, next) => {
  try {
    await db.query('UPDATE notifications SET is_read=1 WHERE user_id=?', [req.user.id]);
    res.json({ success: true });
  } catch (err) { next(err); }
});

// PATCH /api/notifications/:id/read
router.patch('/:id/read', async (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;
    await db.query(
      'UPDATE notifications SET is_read=1 WHERE id=? AND user_id=?',
      [id, req.user.id]
    );
    res.json({ success: true });
  } catch (err) { next(err); }
});

// DELETE /api/notifications/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;
    await db.query('DELETE FROM notifications WHERE id=? AND user_id=?', [id, req.user.id]);
    res.json({ success: true });
  } catch (err) { next(err); }
});

module.exports = router;
