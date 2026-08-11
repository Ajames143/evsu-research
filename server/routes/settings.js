const router = require('express').Router();
const bcrypt = require('bcrypt');
const db     = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { strictLimiter } = require('../middleware/rateLimiter');

router.use(verifyToken);

// GET /api/settings — current user profile
router.get('/', async (req, res, next) => {
  try {
    const [userRows] = await db.query(
      'SELECT id, email, role FROM users WHERE id=? AND deleted_at IS NULL', [req.user.id]
    );
    const [instrRows] = await db.query(
      `SELECT i.*, d.name AS department_name FROM instructors i
       LEFT JOIN departments d ON d.id = i.department_id WHERE i.user_id=?`,
      [req.user.id]
    );
    res.json({ user: userRows[0], instructor: instrRows[0] || null });
  } catch (err) { next(err); }
});

// PATCH /api/settings/profile — update name
router.patch('/profile', async (req, res, next) => {
  try {
    const { first_name, last_name } = req.body;
    if (!first_name || !last_name)
      return res.status(400).json({ error: 'First and last name are required.' });

    await db.query(
      'UPDATE instructors SET first_name=?, last_name=?, updated_at=NOW() WHERE user_id=?',
      [first_name.trim(), last_name.trim(), req.user.id]
    );
    res.json({ message: 'Profile updated successfully.' });
  } catch (err) { next(err); }
});

// PATCH /api/settings/password — change password
router.patch('/password', strictLimiter, async (req, res, next) => {
  try {
    const { current_password, new_password, new_password_confirm } = req.body;
    if (!current_password || !new_password || !new_password_confirm)
      return res.status(400).json({ error: 'All password fields are required.' });
    if (new_password.length < 8)
      return res.status(400).json({ error: 'New password must be at least 8 characters.' });
    if (new_password !== new_password_confirm)
      return res.status(400).json({ error: 'New passwords do not match.' });

    const [[user]] = await db.query('SELECT password FROM users WHERE id=?', [req.user.id]);
    if (!user || !(await bcrypt.compare(current_password, user.password)))
      return res.status(400).json({ error: 'Current password is incorrect.' });

    const hashed = await bcrypt.hash(new_password, 12);
    await db.query('UPDATE users SET password=?, updated_at=NOW() WHERE id=?', [hashed, req.user.id]);
    res.json({ message: 'Password changed successfully.' });
  } catch (err) { next(err); }
});

module.exports = router;
