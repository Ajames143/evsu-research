const router = require('express').Router();
const bcrypt = require('bcrypt');
const db     = require('../config/db');
const { verifyToken, revokeSessions } = require('../middleware/auth');
const { requireRole }  = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const { parseId } = require('../utils/parseId');
const EmailService = require('../services/emailService');
const { ROLES, ADMIN_POSITIONS } = require('../constants/roles');
const { validatePassword } = require('../utils/password');
const { CAMPUS_OPTIONS, ACADEMIC_RANKS } = require('../constants/workflow');

/**
 * Academic rank and campus are optional, but when given they must be values
 * the pickers actually offer — this endpoint writes straight into the faculty
 * profile that reports and the DOST survey read from.
 */
function validateFacultyFields({ academic_rank, campus }) {
  if (academic_rank && !ACADEMIC_RANKS.includes(academic_rank)) return 'Invalid academic rank.';
  if (campus && !CAMPUS_OPTIONS.includes(campus)) return 'Invalid campus.';
  return null;
}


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
       LEFT JOIN faculty i ON u.id = i.user_id ${where}`, params
    );
    const [rows] = await db.query(
      `SELECT u.id, u.email, u.role, u.position, u.is_active, u.last_login, u.created_at,
              i.id AS faculty_id,
              i.first_name, i.last_name, i.photo, i.department_id, i.is_mentor,
              i.academic_rank, i.campus, d.name AS department
       FROM users u
       LEFT JOIN faculty i ON u.id = i.user_id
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
    const { email, password, password_confirm, role, position, is_mentor, first_name, last_name, department_id, academic_rank, campus } = req.body;
    if (!email || !password || !role)
      return res.status(400).json({ error: 'Email, password, and role are required.' });
    if (!ROLES.includes(role))
      return res.status(400).json({ error: 'Invalid role.' });
    const pwError = validatePassword(password);
    if (pwError) return res.status(400).json({ error: pwError });
    if (password !== password_confirm)
      return res.status(400).json({ error: 'Passwords do not match.' });
    if (role === 'faculty' && (!first_name || !last_name || !department_id)) {
      return res.status(400).json({ error: 'First name, last name, and department are required for faculty.' });
    }
    if (position && (role !== 'admin' || !ADMIN_POSITIONS.includes(position)))
      return res.status(400).json({ error: 'Invalid position.' });
    const facultyError = validateFacultyFields(req.body);
    if (facultyError) return res.status(400).json({ error: facultyError });

    const [dup] = await db.query('SELECT id FROM users WHERE email = ?', [email]);
    if (dup.length) return res.status(409).json({ error: 'Email already in use.' });

    const hashed = await bcrypt.hash(password, 12);
    const [ur]   = await db.query(
      'INSERT INTO users(email,password,role,position,is_active,created_at,updated_at) VALUES(?,?,?,?,1,NOW(),NOW())',
      [email, hashed, role, role === 'admin' ? (position || null) : null]
    );
    if (role === 'faculty' && first_name && last_name && department_id) {
      await db.query(
        'INSERT INTO faculty(user_id,department_id,first_name,last_name,is_mentor,academic_rank,campus,created_at,updated_at) VALUES(?,?,?,?,?,?,?,NOW(),NOW())',
        [ur.insertId, department_id, first_name, last_name, is_mentor ? 1 : 0, academic_rank || null, campus || null]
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

    const { email, role, position, is_mentor, first_name, last_name, department_id, academic_rank, campus, password, password_confirm } = req.body;
    if (!email || !role)
      return res.status(400).json({ error: 'Email and role are required.' });
    if (!ROLES.includes(role))
      return res.status(400).json({ error: 'Invalid role.' });
    if (position && (role !== 'admin' || !ADMIN_POSITIONS.includes(position)))
      return res.status(400).json({ error: 'Invalid position.' });
    const facultyError = validateFacultyFields(req.body);
    if (facultyError) return res.status(400).json({ error: facultyError });
    if (password) {
      const pwErr = validatePassword(password);
      if (pwErr) return res.status(400).json({ error: pwErr });
    }
    if (password && password !== password_confirm)
      return res.status(400).json({ error: 'Passwords do not match.' });

    const [existing] = await db.query('SELECT id FROM users WHERE email = ? AND id != ?', [email, userId]);
    if (existing.length)
      return res.status(409).json({ error: 'Email already in use.' });

    const [[before]] = await db.query('SELECT role, email FROM users WHERE id = ?', [userId]);
    if (!before) return res.status(404).json({ error: 'User not found.' });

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
      const [instr] = await db.query('SELECT user_id FROM faculty WHERE user_id = ?', [userId]);
      if (instr.length) {
        await db.query(
          `UPDATE faculty SET first_name = ?, last_name = ?, department_id = ?, is_mentor = ?,
                  academic_rank = ?, campus = ?, updated_at = NOW()
           WHERE user_id = ?`,
          [first_name || null, last_name || null, department_id || null, is_mentor ? 1 : 0,
           academic_rank || null, campus || null, userId]
        );
      } else {
        await db.query(
          `INSERT INTO faculty(user_id, department_id, first_name, last_name, is_mentor,
                               academic_rank, campus, created_at, updated_at)
           VALUES(?,?,?,?,?,?,?,NOW(),NOW())`,
          [userId, department_id || null, first_name || null, last_name || null, is_mentor ? 1 : 0,
           academic_rank || null, campus || null]
        );
      }
    }
    // NOTE: when a user moves off the faculty role their `faculty` row is
    // deliberately left in place. It is the anchor for every piece of research
    // they own — research_proposals, publications, submission_authors,
    // proposal_documents, progress_updates, indicators, milestones, budget
    // lines, expenditures, ethics reviews and dissemination records all
    // reference it ON DELETE CASCADE. Deleting it (as this branch used to)
    // silently destroyed a researcher's entire history the moment an admin
    // promoted them to coordinator. The row is cheap to keep and the proposals
    // remain attributable; role is read from `users.role`, not from the
    // presence of this row.

    // A role change, an email change or a password reset all invalidate the
    // claims baked into any token this user already holds.
    if (before.role !== role || before.email !== email || password) {
      await revokeSessions(userId);
    }

    res.locals.auditOldValues = { email: before.email, role: before.role };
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
    // Deactivation must take effect now, not whenever the token happens to expire.
    await revokeSessions(userId);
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
    await revokeSessions(userId);
    res.json({ message: 'User deleted.' });
  } catch (err) { next(err); }
});

module.exports = router;
