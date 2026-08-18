const router = require('express').Router();
const db     = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { requireRole }  = require('../middleware/roles');
const EmailService = require('../services/emailService');

router.use(verifyToken);

// GET /api/instructors — paginated list with search + department filter
router.get('/', async (req, res, next) => {
  try {
    const page    = Math.max(1, parseInt(req.query.page) || 1);
    const perPage = Math.min(parseInt(req.query.per_page) || 50, 100);
    const offset  = (page - 1) * perPage;
    const search  = req.query.search     || null;
    const dept    = req.query.department || null;

    let conds  = [];
    const params = [];
    if (search) {
      conds.push('(i.first_name LIKE ? OR i.last_name LIKE ? OR u.email LIKE ? OR d.name LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (dept) { conds.push('d.name = ?'); params.push(dept); }

    const where = conds.length ? 'WHERE ' + conds.join(' AND ') : '';

    const [[{ total }]] = await db.query(
      `SELECT COUNT(*) AS total FROM instructors i
       JOIN departments d ON i.department_id = d.id
       LEFT JOIN users u ON u.id = i.user_id ${where}`, params
    );
    const [rows] = await db.query(
      `SELECT i.id, i.first_name, i.last_name, i.employee_id, i.academic_rank,
              i.specialization, i.photo, i.created_at,
              d.name AS department, d.college, u.email,
              (SELECT COUNT(*) FROM research_proposals rp
               WHERE rp.instructor_id = i.id AND rp.deleted_at IS NULL) AS proposals_count,
              (SELECT COUNT(*) FROM research_proposals rp
               WHERE rp.instructor_id = i.id AND rp.status='completed'
               AND rp.deleted_at IS NULL) AS completed_count
       FROM instructors i
       JOIN departments d ON i.department_id = d.id
       LEFT JOIN users u ON u.id = i.user_id
       ${where}
       ORDER BY i.last_name, i.first_name
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );
    res.json({ data: rows, meta: { total, page, per_page: perPage, last_page: Math.ceil(total / perPage) } });
  } catch (err) { next(err); }
});

// GET /api/instructors/meta/departments  ← MUST be before /:id
router.get('/meta/departments', async (_req, res, next) => {
  try {
    const [rows] = await db.query('SELECT id, name, college, campus FROM departments ORDER BY name');
    res.json(rows);
  } catch (err) { next(err); }
});

// GET /api/instructors/:id — profile + proposals + publications
router.get('/:id', async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT i.*, d.name AS department, d.college, d.campus, u.email
       FROM instructors i
       JOIN departments d ON i.department_id = d.id
       LEFT JOIN users u ON u.id = i.user_id
       WHERE i.id = ?`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Instructor not found.' });

    const [proposals] = await db.query(
      `SELECT rp.id, rp.title, rp.status, rp.created_at
       FROM research_proposals rp
       WHERE rp.instructor_id = ? AND rp.deleted_at IS NULL
       ORDER BY rp.created_at DESC`,
      [req.params.id]
    );

    const [publications] = await db.query(
      `SELECT id, title, index_type, status, publication_year, url, created_at
       FROM publications
       WHERE instructor_id = ? AND deleted_at IS NULL
       ORDER BY publication_year DESC, created_at DESC`,
      [req.params.id]
    );

    res.json({ instructor: rows[0], proposals, publications });
  } catch (err) { next(err); }
});

// POST /api/instructors — create (admin only)
router.post('/', requireRole('admin'), async (req, res, next) => {
  try {
    const bcrypt = require('bcrypt');
    const {
      first_name, last_name, middle_name, email, password,
      department_id, employee_id, academic_rank,
      specialization, highest_degree, phone, bio,
    } = req.body;

    if (!first_name || !last_name || !email || !password || !department_id)
      return res.status(400).json({ error: 'Required fields missing.' });
    if (password.length < 8)
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });

    const [dup] = await db.query('SELECT id FROM users WHERE email = ?', [email]);
    if (dup.length) return res.status(409).json({ error: 'Email already in use.' });

    const hashed = await bcrypt.hash(password, 12);
    const conn   = await db.getConnection();
    await conn.beginTransaction();
    try {
      const [ur] = await conn.query(
        "INSERT INTO users(email,password,role,is_active,created_at,updated_at) VALUES(?,?,'faculty',1,NOW(),NOW())",
        [email, hashed]
      );
      const [ir] = await conn.query(
        `INSERT INTO instructors(user_id,department_id,employee_id,first_name,middle_name,last_name,
         academic_rank,specialization,highest_degree,phone,bio,created_at,updated_at)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,NOW(),NOW())`,
        [ur.insertId, department_id, employee_id||null, first_name, middle_name||null, last_name,
         academic_rank||null, specialization||null, highest_degree||null, phone||null, bio||null]
      );
      await conn.commit(); conn.release();
      // Send welcome email (non-blocking)
      EmailService.welcomeUser({
        toEmail: email,
        toName:  [first_name, last_name].filter(Boolean).join(' '),
        role: 'faculty',
      }).catch(() => {});
      res.status(201).json({ message: 'Instructor created.', id: ir.insertId });
    } catch (e) { await conn.rollback(); conn.release(); throw e; }
  } catch (err) { next(err); }
});

// PATCH /api/instructors/:id — update (admin only)
router.patch('/:id', requireRole('admin'), async (req, res, next) => {
  try {
    const instructorId = parseInt(req.params.id);
    if (!instructorId)
      return res.status(400).json({ error: 'Invalid instructor ID.' });

    const {
      department_id, employee_id, first_name, middle_name, last_name,
      academic_rank, specialization, highest_degree, phone, bio
    } = req.body;

    const [existing] = await db.query('SELECT id FROM instructors WHERE id = ?', [instructorId]);
    if (!existing.length)
      return res.status(404).json({ error: 'Instructor not found.' });

    const updates = ['updated_at = NOW()'];
    const params = [];

    if (first_name !== undefined) { updates.push('first_name = ?'); params.push(first_name); }
    if (middle_name !== undefined) { updates.push('middle_name = ?'); params.push(middle_name); }
    if (last_name !== undefined) { updates.push('last_name = ?'); params.push(last_name); }
    if (department_id !== undefined) { updates.push('department_id = ?'); params.push(department_id); }
    if (employee_id !== undefined) { updates.push('employee_id = ?'); params.push(employee_id); }
    if (academic_rank !== undefined) { updates.push('academic_rank = ?'); params.push(academic_rank); }
    if (specialization !== undefined) { updates.push('specialization = ?'); params.push(specialization); }
    if (highest_degree !== undefined) { updates.push('highest_degree = ?'); params.push(highest_degree); }
    if (phone !== undefined) { updates.push('phone = ?'); params.push(phone); }
    if (bio !== undefined) { updates.push('bio = ?'); params.push(bio); }

    params.push(instructorId);
    await db.query(`UPDATE instructors SET ${updates.join(', ')} WHERE id = ?`, params);

    res.json({ message: 'Instructor updated.' });
  } catch (err) { next(err); }
});

module.exports = router;
