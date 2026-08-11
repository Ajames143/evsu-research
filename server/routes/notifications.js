const router = require('express').Router();
const db     = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { parseId } = require('../utils/parseId');

router.use(verifyToken);

// GET /api/notifications
router.get('/', async (req, res, next) => {
  try {
    const [rows] = await db.query(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50',
      [req.user.id]
    );
    const [[{ unread }]] = await db.query(
      'SELECT COUNT(*) AS unread FROM notifications WHERE user_id = ? AND is_read = 0',
      [req.user.id]
    );
    res.json({ notifications: rows, unread });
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
