const router = require('express').Router();
const db     = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { requireRole }  = require('../middleware/roles');
const EmailService = require('../services/emailService');
const { auditLog } = require('../middleware/auditLog');
const { validatePassword } = require('../utils/password');
const { parseId } = require('../utils/parseId');
const { ACADEMIC_RANKS, CAMPUS_OPTIONS } = require('../constants/workflow');

/** Reject a department_id that does not exist rather than surfacing an FK error as a 500. */
async function departmentExists(id) {
  const [rows] = await db.query('SELECT id FROM departments WHERE id = ?', [id]);
  return rows.length > 0;
}

/**
 * Validate the roster-backed fields. settings.js already rejected off-roster
 * values; the admin-side form did not, so the same column could hold
 * "Prof I" from one screen and "Professor I" from the other.
 */
function validateRosterFields({ academic_rank, campus }) {
  if (academic_rank && !ACADEMIC_RANKS.includes(academic_rank)) return 'Invalid academic rank selection.';
  if (campus && !CAMPUS_OPTIONS.includes(campus)) return 'Invalid campus selection.';
  return null;
}

router.use(verifyToken);

// GET /api/faculty — paginated list with search + department filter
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
      conds.push('(f.first_name LIKE ? OR f.last_name LIKE ? OR u.email LIKE ? OR d.name LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (dept) { conds.push('d.name = ?'); params.push(dept); }

    const where = conds.length ? 'WHERE ' + conds.join(' AND ') : '';

    const [[{ total }]] = await db.query(
      `SELECT COUNT(*) AS total FROM faculty f
       JOIN departments d ON f.department_id = d.id
       LEFT JOIN users u ON u.id = f.user_id ${where}`, params
    );
    const [rows] = await db.query(
      `SELECT f.id, f.first_name, f.last_name, f.employee_id, f.academic_rank,
              f.specialization, f.photo, f.created_at,
              d.name AS department, d.college, u.email,
              COALESCE(f.campus, d.campus) AS campus,
              -- Account standing: active only when the linked user row is
              -- enabled and not soft-deleted (no user row ⇒ NULL ⇒ inactive)
              (u.is_active = 1 AND u.deleted_at IS NULL) AS is_active,
              (SELECT COUNT(*) FROM research_proposals rp
               WHERE rp.instructor_id = f.id AND rp.deleted_at IS NULL) AS proposals_count,
              (SELECT COUNT(*) FROM research_proposals rp
               WHERE rp.instructor_id = f.id AND rp.status='completed'
               AND rp.deleted_at IS NULL) AS completed_count
       FROM faculty f
       JOIN departments d ON f.department_id = d.id
       LEFT JOIN users u ON u.id = f.user_id
       ${where}
       ORDER BY f.last_name, f.first_name
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );
    res.json({ data: rows, meta: { total, page, per_page: perPage, last_page: Math.ceil(total / perPage) } });
  } catch (err) { next(err); }
});

// GET /api/faculty/meta/departments  ← MUST be before /:id
router.get('/meta/departments', async (_req, res, next) => {
  try {
    const [rows] = await db.query('SELECT id, name, college, campus FROM departments ORDER BY name');
    res.json(rows);
  } catch (err) { next(err); }
});

// GET /api/faculty/:id — profile + proposals + publications
router.get('/:id', async (req, res, next) => {
  try {
    const facultyId = parseId(req, res);
    if (facultyId === null) return;
    const [rows] = await db.query(
      `SELECT f.*, d.name AS department, d.college, u.email,
              -- f.campus is the faculty member's own choice; fall back to the
              -- department's campus for anyone who has not set one yet.
              COALESCE(f.campus, d.campus) AS campus
       FROM faculty f
       JOIN departments d ON f.department_id = d.id
       LEFT JOIN users u ON u.id = f.user_id
       WHERE f.id = ?`,
      [facultyId]
    );
    if (!rows.length) return res.status(404).json({ error: 'Faculty member not found.' });

    // The researcher's submissions, each carrying the in-house review activity
    // published for its own (year, quarter, submission_type) window. The join is
    // what lets the profile answer "when is this being presented?" — the
    // schedule lives on the call calendar, never on the submission itself.
    const [proposals] = await db.query(
      `SELECT rp.id, rp.title, rp.submission_type, rp.status, rp.stage,
              rp.progress_percent, rp.cycle_year, rp.quarter, rp.created_at,
              DATE_FORMAT(cs.activity_start, '%Y-%m-%d') AS review_start,
              DATE_FORMAT(cs.activity_end,   '%Y-%m-%d') AS review_end,
              DATE_FORMAT(cs.deadline_date,  '%Y-%m-%d') AS review_deadline,
              cs.host AS review_host
       FROM research_proposals rp
       LEFT JOIN call_schedules cs
              ON cs.cycle_year      = rp.cycle_year
             AND cs.quarter         = rp.quarter
             AND cs.submission_type = rp.submission_type
             AND cs.is_published    = 1
       WHERE rp.instructor_id = ? AND rp.deleted_at IS NULL
       ORDER BY rp.created_at DESC`,
      [facultyId]
    );

    const [publications] = await db.query(
      `SELECT id, title, publication_type, journal_name, volume_no, issue_no,
              publisher, isbn, index_type, status, publication_year, url, created_at
       FROM publications
       WHERE instructor_id = ? AND deleted_at IS NULL
       ORDER BY publication_year DESC, created_at DESC`,
      [facultyId]
    );

    const [completePapers] = await db.query(
      `SELECT rp.id, rp.title, rp.status, rp.cycle_year, rp.quarter,
              (SELECT GROUP_CONCAT(sa.name ORDER BY sa.sort_order SEPARATOR ', ')
                 FROM submission_authors sa
                WHERE sa.proposal_id = rp.id AND sa.author_role = 'co') AS co_authors
       FROM research_proposals rp
       WHERE rp.instructor_id = ? AND rp.deleted_at IS NULL AND rp.submission_type = 'complete_paper'
       ORDER BY rp.cycle_year DESC, rp.quarter DESC, rp.created_at DESC`,
      [facultyId]
    );

    // External dissemination: papers this researcher presented at conferences
    // outside the institution. In-house review presentations are not here —
    // those come off the call schedule joined onto `proposals` above.
    const [conferences] = await db.query(
      `SELECT d.id, d.title, d.venue_or_outlet, d.event_date, d.url, d.description,
              d.proposal_id, d.publication_id, rp.title AS proposal_title
       FROM dissemination_records d
       LEFT JOIN research_proposals rp ON rp.id = d.proposal_id
       WHERE d.instructor_id = ? AND d.type = 'conference_presentation' AND d.deleted_at IS NULL
       ORDER BY d.event_date DESC, d.created_at DESC`,
      [facultyId]
    );

    res.json({ faculty: rows[0], proposals, publications, completePapers, conferences });
  } catch (err) { next(err); }
});

// POST /api/faculty — create (admin only)
router.post('/', requireRole('admin'), auditLog('create', 'faculty'), async (req, res, next) => {
  try {
    const bcrypt = require('bcrypt');
    const {
      first_name, last_name, middle_name, email, password,
      department_id, employee_id, academic_rank,
      specialization, highest_degree, phone, bio,
    } = req.body;

    if (!first_name || !last_name || !email || !password || !department_id)
      return res.status(400).json({ error: 'Required fields missing.' });

    const rosterError = validateRosterFields(req.body);
    if (rosterError) return res.status(400).json({ error: rosterError });

    if (!(await departmentExists(department_id)))
      return res.status(400).json({ error: 'That department does not exist.' });
    const pwError = validatePassword(password);
    if (pwError) return res.status(400).json({ error: pwError });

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
      const [fr] = await conn.query(
        `INSERT INTO faculty(user_id,department_id,employee_id,first_name,middle_name,last_name,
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
      res.status(201).json({ message: 'Faculty member created.', id: fr.insertId });
    } catch (e) { await conn.rollback(); conn.release(); throw e; }
  } catch (err) { next(err); }
});

// PATCH /api/faculty/:id — update (admin only)
router.patch('/:id', requireRole('admin'), auditLog('update', 'faculty'), async (req, res, next) => {
  try {
    const facultyId = parseId(req, res);
    if (facultyId === null) return;

    const {
      department_id, employee_id, first_name, middle_name, last_name,
      academic_rank, specialization, highest_degree, phone, bio
    } = req.body;

    const [existing] = await db.query('SELECT id FROM faculty WHERE id = ?', [facultyId]);
    if (!existing.length)
      return res.status(404).json({ error: 'Faculty member not found.' });

    const rosterError = validateRosterFields(req.body);
    if (rosterError) return res.status(400).json({ error: rosterError });

    if (department_id !== undefined && department_id !== null && !(await departmentExists(department_id)))
      return res.status(400).json({ error: 'That department does not exist.' });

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

    params.push(facultyId);
    await db.query(`UPDATE faculty SET ${updates.join(', ')} WHERE id = ?`, params);

    res.json({ message: 'Faculty member updated.' });
  } catch (err) { next(err); }
});

module.exports = router;
