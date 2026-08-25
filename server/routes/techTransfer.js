const router = require('express').Router();
const db = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { isScoped, scopedInstructorId } = require('../utils/scope');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const { parseId } = require('../utils/parseId');

router.use(verifyToken);

const VALID_STAGES = ['disclosure', 'ip_filed', 'ip_granted', 'licensed', 'deployed', 'adopted'];
const VALID_IP_TYPES = ['patent', 'utility_model', 'industrial_design', 'copyright', 'trademark', 'trade_secret'];
const VALID_MODES = ['license', 'assignment', 'joint_venture', 'mou', 'non_commercial_adoption'];
const VALID_PARTNER_TYPES = ['industry', 'lgu', 'ngo', 'academic', 'government', 'cooperative'];
const VALID_STATUSES = ['active', 'completed', 'terminated'];

// Every column a client may write, with the check each one has to pass. Driving
// both the INSERT and the PATCH off one table keeps the two from drifting.
const ENUM_FIELDS = {
  stage:        VALID_STAGES,
  ip_type:      VALID_IP_TYPES,
  transfer_mode: VALID_MODES,
  partner_type: VALID_PARTNER_TYPES,
  status:       VALID_STATUSES,
};

const TEXT_FIELDS = [
  'title', 'description', 'ip_application_no', 'ip_registration_no',
  'partner_name', 'agreement_ref', 'remarks',
];

const DATE_FIELDS = ['ip_filing_date', 'ip_grant_date', 'agreement_date', 'agreement_end_date'];

const WRITABLE = [...TEXT_FIELDS, ...DATE_FIELDS, ...Object.keys(ENUM_FIELDS), 'proposal_id'];

/** null unless the value is a real YYYY-MM-DD date. */
function cleanDate(v) {
  if (!v) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

/**
 * Normalises one field for storage, or returns an Error describing why it was
 * rejected. Enum fields fail loudly rather than falling back to a default —
 * silently storing 'disclosure' when the client asked for 'licensed' would be
 * worse than a 400.
 */
function normalizeField(key, value) {
  if (key in ENUM_FIELDS) {
    if (value === null || value === '') return null;
    if (!ENUM_FIELDS[key].includes(value)) return new Error(`Invalid ${key}.`);
    return value;
  }
  if (DATE_FIELDS.includes(key)) return cleanDate(value);
  if (key === 'proposal_id') {
    const id = parseInt(value, 10);
    return Number.isInteger(id) && id > 0 ? id : null;
  }
  const s = value === null || value === undefined ? '' : String(value).trim();
  return s === '' ? null : s;
}

/** True when this user may edit or delete the given case. */
function mayModify(user, row) {
  return ['admin', 'coordinator'].includes(user.role) || row.instructor_id === user.instructor_id;
}

// GET /api/tech-transfers — list (scoped by role)
router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const perPage = Math.min(parseInt(req.query.per_page) || 20, 100);
    const offset = (page - 1) * perPage;

    let where = 'WHERE t.deleted_at IS NULL';
    const params = [];

    if (isScoped(req.user)) {
      where += ' AND t.instructor_id = ?';
      params.push(scopedInstructorId(req.user));
    }
    if (req.query.proposal_id) {
      where += ' AND t.proposal_id = ?';
      params.push(req.query.proposal_id);
    }
    if (req.query.stage && VALID_STAGES.includes(req.query.stage)) {
      where += ' AND t.stage = ?';
      params.push(req.query.stage);
    }
    if (req.query.status && VALID_STATUSES.includes(req.query.status)) {
      where += ' AND t.status = ?';
      params.push(req.query.status);
    }
    if (req.query.search) {
      where += ' AND (t.title LIKE ? OR t.partner_name LIKE ?)';
      params.push(`%${req.query.search}%`, `%${req.query.search}%`);
    }

    const [[{ total }]] = await db.query(
      `SELECT COUNT(*) AS total FROM tech_transfers t ${where}`, params
    );

    const [rows] = await db.query(
      `SELECT t.*, i.first_name, i.last_name, rp.title AS proposal_title
       FROM tech_transfers t
       JOIN faculty i ON t.instructor_id = i.id
       LEFT JOIN research_proposals rp ON t.proposal_id = rp.id
       ${where}
       ORDER BY t.updated_at DESC, t.id DESC
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );

    res.json({
      data: rows,
      meta: { total, page, per_page: perPage, last_page: Math.ceil(total / perPage) },
    });
  } catch (err) { next(err); }
});

// GET /api/tech-transfers/:id
router.get('/:id', async (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;

    const [[row]] = await db.query(
      `SELECT t.*, i.first_name, i.last_name, rp.title AS proposal_title
       FROM tech_transfers t
       JOIN faculty i ON t.instructor_id = i.id
       LEFT JOIN research_proposals rp ON t.proposal_id = rp.id
       WHERE t.id = ? AND t.deleted_at IS NULL`,
      [id]
    );
    if (!row) return res.status(404).json({ error: 'Technology transfer record not found.' });
    if (isScoped(req.user) && row.instructor_id !== scopedInstructorId(req.user))
      return res.status(403).json({ error: 'Access denied.' });

    res.json(row);
  } catch (err) { next(err); }
});

// POST /api/tech-transfers — create
router.post('/', requireRole('faculty', 'admin', 'coordinator'),
  auditLog('create', 'tech_transfer'), async (req, res, next) => {
    try {
      if (!req.body.title || !String(req.body.title).trim())
        return res.status(400).json({ error: 'Title is required.' });

      // Admin/coordinator record a case on a researcher's behalf; a faculty
      // member's own profile is the only owner they can name.
      let instructorId = req.user.instructor_id;
      if (['admin', 'coordinator'].includes(req.user.role) && req.body.instructor_id) {
        instructorId = parseInt(req.body.instructor_id, 10);
      }
      if (!Number.isInteger(instructorId) || instructorId <= 0)
        return res.status(400).json({ error: 'A faculty profile is required to own this record.' });

      const values = {};
      for (const key of WRITABLE) {
        const normalized = normalizeField(key, req.body[key]);
        if (normalized instanceof Error) return res.status(400).json({ error: normalized.message });
        values[key] = normalized;
      }
      values.stage  = values.stage  || 'disclosure';
      values.status = values.status || 'active';

      const columns = ['instructor_id', ...WRITABLE];
      const [result] = await db.query(
        `INSERT INTO tech_transfers (${columns.join(', ')})
         VALUES (${columns.map(() => '?').join(', ')})`,
        [instructorId, ...WRITABLE.map(k => values[k])]
      );

      res.locals.auditEntityId = result.insertId;
      res.locals.auditNewValues = { title: values.title, stage: values.stage };
      res.status(201).json({ message: 'Technology transfer record created.', id: result.insertId });
    } catch (err) { next(err); }
  });

// PATCH /api/tech-transfers/:id — partial update
router.patch('/:id', requireRole('faculty', 'admin', 'coordinator'),
  auditLog('update', 'tech_transfer'), async (req, res, next) => {
    try {
      const id = parseId(req, res);
      if (id === null) return;

      const [[row]] = await db.query(
        'SELECT instructor_id, stage FROM tech_transfers WHERE id = ? AND deleted_at IS NULL', [id]
      );
      if (!row) return res.status(404).json({ error: 'Technology transfer record not found.' });
      if (!mayModify(req.user, row))
        return res.status(403).json({ error: 'You can only edit your own technology transfer records.' });

      if (req.body.title !== undefined && !String(req.body.title).trim())
        return res.status(400).json({ error: 'Title cannot be empty.' });

      const updates = ['updated_at = NOW()'];
      const params = [];
      for (const key of WRITABLE) {
        if (req.body[key] === undefined) continue;
        const normalized = normalizeField(key, req.body[key]);
        if (normalized instanceof Error) return res.status(400).json({ error: normalized.message });
        updates.push(`${key} = ?`);
        params.push(normalized);
      }
      if (params.length === 0) return res.status(400).json({ error: 'Nothing to update.' });

      params.push(id);
      await db.query(`UPDATE tech_transfers SET ${updates.join(', ')} WHERE id = ?`, params);

      res.locals.auditOldValues = { stage: row.stage };
      res.locals.auditNewValues = req.body;
      res.json({ message: 'Technology transfer record updated.' });
    } catch (err) { next(err); }
  });

// DELETE /api/tech-transfers/:id — soft delete
router.delete('/:id', requireRole('faculty', 'admin', 'coordinator'),
  auditLog('delete', 'tech_transfer'), async (req, res, next) => {
    try {
      const id = parseId(req, res);
      if (id === null) return;

      const [[row]] = await db.query(
        'SELECT instructor_id FROM tech_transfers WHERE id = ? AND deleted_at IS NULL', [id]
      );
      if (!row) return res.status(404).json({ error: 'Technology transfer record not found.' });
      if (!mayModify(req.user, row))
        return res.status(403).json({ error: 'You can only delete your own technology transfer records.' });

      await db.query('UPDATE tech_transfers SET deleted_at = NOW(), updated_at = NOW() WHERE id = ?', [id]);
      res.json({ message: 'Technology transfer record deleted.' });
    } catch (err) { next(err); }
  });

module.exports = router;
