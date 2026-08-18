const router = require('express').Router();
const bcrypt = require('bcrypt');
const db     = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { requireRole }  = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const { parseId } = require('../utils/parseId');
const EmailService = require('../services/emailService');
const { ROLES, ADMIN_POSITIONS } = require('../constants/roles');

router.use(verifyToken, requireRole('admin'));

// GET /api/users — paginated + filtered list with stats
router.get('/', async (req, res, next) => {
  try {
    const page     = Math.max(1, parseInt(req.query.page) || 1);
    const perPage  = Math.min(parseInt(req.query.per_page) || 20, 100);
    const offset   = (page - 1) * perPage;
    const search   = req.query.search || null;
    const role     = req.query.role   || null;
    const isActive = req.query.status === 'active'   ? 1
                   : req.query.status === 'inactive' ? 0
                   : null;

    let conds  = ['u.deleted_at IS NULL'];
    const params = [];
    if (search) {
      conds.push('(u.email LIKE ? OR i.first_name LIKE ? OR i.last_name LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (role)             { conds.push('u.role = ?');      params.push(role); }
    if (isActive !== null){ conds.push('u.is_active = ?'); params.push(isActive); }

    const where = 'WHERE ' + conds.join(' AND ');

    const [[{ total }]] = await db.query(
      `SELECT COUNT(*) AS total FROM users u
       LEFT JOIN instructors i ON u.id = i.user_id ${where}`, params
    );
    const [rows] = await db.query(
      `SELECT u.id, u.email, u.role, u.position, u.is_active, u.last_login, u.created_at,
              i.first_name, i.last_name, i.photo, i.department_id, i.is_mentor, d.name AS department
       FROM users u
       LEFT JOIN instructors i ON u.id = i.user_id
       LEFT JOIN departments d ON i.department_id = d.id
       ${where} ORDER BY u.created_at DESC LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );

    // Global stats (unfiltered)
    const [[stats]] = await db.query(`
      SELECT COUNT(*) AS total,
             SUM(is_active = 1) AS active,
             SUM(is_active = 0) AS inactive
      FROM users WHERE deleted_at IS NULL
    `);

    res.json({
      data: rows,
      meta:  { total, page, per_page: perPage, last_page: Math.ceil(total / perPage) },
      stats: { total: Number(stats.total), active: Number(stats.active), inactive: Number(stats.inactive) },
    });
  } catch (err) { next(err); }
});

// POST /api/users — create user
router.post('/', auditLog('create', 'user'), async (req, res, next) => {
  try {
    const { email, password, password_confirm, role, position, is_mentor, first_name, last_name, department_id } = req.body;
    if (!email || !password || !role)
      return res.status(400).json({ error: 'Email, password, and role are required.' });
    if (!ROLES.includes(role))
      return res.status(400).json({ error: 'Invalid role.' });
    if (password.length < 8)
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    if (password !== password_confirm)
      return res.status(400).json({ error: 'Passwords do not match.' });
    if (role === 'faculty' && (!first_name || !last_name || !department_id)) {
      return res.status(400).json({ error: 'First name, last name, and department are required for faculty.' });
    }
    if (position && (role !== 'admin' || !ADMIN_POSITIONS.includes(position)))
      return res.status(400).json({ error: 'Invalid position.' });

    const [dup] = await db.query('SELECT id FROM users WHERE email = ?', [email]);
    if (dup.length) return res.status(409).json({ error: 'Email already in use.' });

    const hashed = await bcrypt.hash(password, 12);
    const [ur]   = await db.query(
      'INSERT INTO users(email,password,role,position,is_active,created_at,updated_at) VALUES(?,?,?,?,1,NOW(),NOW())',
      [email, hashed, role, role === 'admin' ? (position || null) : null]
    );
    if (role === 'faculty' && first_name && last_name && department_id) {
      await db.query(
        'INSERT INTO instructors(user_id,department_id,first_name,last_name,is_mentor,created_at,updated_at) VALUES(?,?,?,?,?,NOW(),NOW())',
        [ur.insertId, department_id, first_name, last_name, is_mentor ? 1 : 0]
      );
    }
    res.locals.auditEntityId = ur.insertId;
    res.locals.auditNewValues = { email, role, department_id };
    // Send welcome email (non-blocking)
    EmailService.welcomeUser({
      toEmail: email,
      toName:  [first_name, last_name].filter(Boolean).join(' ') || email,
      role,
    }).catch(() => {});
    res.status(201).json({ message: 'User created.', id: ur.insertId });
  } catch (err) { next(err); }
});

// PATCH /api/users/:id — update user and optional instructor profile
router.patch('/:id', auditLog('update', 'user'), async (req, res, next) => {
  try {
    const userId = parseId(req, res);
    if (userId === null) return;
    if (userId === req.user.id)
      return res.status(400).json({ error: 'Cannot update your own account from this screen.' });

    const { email, role, position, is_mentor, first_name, last_name, department_id, password, password_confirm } = req.body;
    if (!email || !role)
      return res.status(400).json({ error: 'Email and role are required.' });
    if (!ROLES.includes(role))
      return res.status(400).json({ error: 'Invalid role.' });
    if (position && (role !== 'admin' || !ADMIN_POSITIONS.includes(position)))
      return res.status(400).json({ error: 'Invalid position.' });
    if (password && password.length < 8)
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    if (password && password !== password_confirm)
      return res.status(400).json({ error: 'Passwords do not match.' });

    const [existing] = await db.query('SELECT id FROM users WHERE email = ? AND id != ?', [email, userId]);
    if (existing.length)
      return res.status(409).json({ error: 'Email already in use.' });

    const updates = ['email = ?', 'role = ?', 'position = ?', 'updated_at = NOW()'];
    const params = [email, role, role === 'admin' ? (position || null) : null];

    if (password) {
      const hashed = await bcrypt.hash(password, 12);
      updates.push('password = ?');
      params.push(hashed);
    }

    params.push(userId);
    await db.query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);

    if (role === 'faculty') {
      const [instr] = await db.query('SELECT user_id FROM instructors WHERE user_id = ?', [userId]);
      if (instr.length) {
        await db.query(
          `UPDATE instructors SET first_name = ?, last_name = ?, department_id = ?, is_mentor = ?, updated_at = NOW()
           WHERE user_id = ?`,
          [first_name || null, last_name || null, department_id || null, is_mentor ? 1 : 0, userId]
        );
      } else {
        await db.query(
          `INSERT INTO instructors(user_id, department_id, first_name, last_name, is_mentor, created_at, updated_at)
           VALUES(?,?,?,?,?,NOW(),NOW())`,
          [userId, department_id || null, first_name || null, last_name || null, is_mentor ? 1 : 0]
        );
      }
    } else {
      await db.query('DELETE FROM instructors WHERE user_id = ?', [userId]);
    }

    res.locals.auditNewValues = { email, role, department_id };
    res.json({ message: 'User updated.' });
  } catch (err) { next(err); }
});

// PATCH /api/users/:id/toggle — activate / deactivate
router.patch('/:id/toggle', auditLog('toggle_active', 'user'), async (req, res, next) => {
  try {
    const userId = parseId(req, res);
    if (userId === null) return;
    if (userId === req.user.id)
      return res.status(400).json({ error: 'Cannot deactivate your own account.' });
    await db.query(
      'UPDATE users SET is_active = NOT is_active, updated_at=NOW() WHERE id=?',
      [userId]
    );
    res.json({ message: 'User status toggled.' });
  } catch (err) { next(err); }
});

// DELETE /api/users/:id — soft delete
router.delete('/:id', auditLog('delete', 'user'), async (req, res, next) => {
  try {
    const userId = parseId(req, res);
    if (userId === null) return;
    if (userId === req.user.id)
      return res.status(400).json({ error: 'Cannot delete your own account.' });
    await db.query('UPDATE users SET deleted_at=NOW(), updated_at=NOW() WHERE id=?', [userId]);
    res.json({ message: 'User deleted.' });
  } catch (err) { next(err); }
});

module.exports = router;
