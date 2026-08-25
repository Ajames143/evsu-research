const router = require('express').Router();
const db = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { isScoped, scopedInstructorId } = require('../utils/scope');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const { parseId } = require('../utils/parseId');

router.use(verifyToken);

const VALID_STAGES = ['prototype', 'pilot', 'market_ready', 'launched', 'scaled', 'discontinued'];
const VALID_PARTNER_TYPES = ['industry', 'lgu', 'ngo', 'academic', 'government', 'cooperative'];

const ENUM_FIELDS = {
  stage:        VALID_STAGES,
  partner_type: VALID_PARTNER_TYPES,
};

const TEXT_FIELDS  = ['product_name', 'description', 'market', 'partner_name', 'remarks'];
const DATE_FIELDS  = ['launch_date'];
const MONEY_FIELDS = ['revenue_to_date'];
const INT_FIELDS   = ['units_sold', 'readiness_level', 'proposal_id', 'tech_transfer_id'];

const WRITABLE = [...TEXT_FIELDS, ...DATE_FIELDS, ...MONEY_FIELDS, ...INT_FIELDS, ...Object.keys(ENUM_FIELDS)];

/** null unless the value is a real YYYY-MM-DD date. */
function cleanDate(v) {
  if (!v) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

/**
 * Normalises one field for storage, or returns an Error describing why it was
 * rejected. Enum and range checks fail loudly rather than falling back to a
 * default, so a typo in the client never quietly stores the wrong stage.
 */
function normalizeField(key, value) {
  if (key in ENUM_FIELDS) {
    if (value === null || value === '') return null;
    if (!ENUM_FIELDS[key].includes(value)) return new Error(`Invalid ${key}.`);
    return value;
  }
  if (DATE_FIELDS.includes(key)) return cleanDate(value);
  if (MONEY_FIELDS.includes(key)) {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return new Error(`Invalid ${key}.`);
    return n;
  }
  if (INT_FIELDS.includes(key)) {
    if (value === null || value === undefined || value === '') return null;
    const n = parseInt(value, 10);
    if (!Number.isInteger(n) || n < 0) return new Error(`Invalid ${key}.`);
    // TRL is a 1–9 scale; anything else is a data-entry slip, not a reading.
    if (key === 'readiness_level' && (n < 1 || n > 9))
      return new Error('Readiness level must be between 1 and 9.');
    return n;
  }
  const s = value === null || value === undefined ? '' : String(value).trim();
  return s === '' ? null : s;
}

/** True when this user may edit or delete the given record. */
function mayModify(user, row) {
  return ['admin', 'coordinator'].includes(user.role) || row.instructor_id === user.instructor_id;
}

// GET /api/commercialization — list (scoped by role)
router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const perPage = Math.min(parseInt(req.query.per_page) || 20, 100);
    const offset = (page - 1) * perPage;

    let where = 'WHERE c.deleted_at IS NULL';
    const params = [];

    if (isScoped(req.user)) {
      where += ' AND c.instructor_id = ?';
      params.push(scopedInstructorId(req.user));
    }
    if (req.query.proposal_id) {
      where += ' AND c.proposal_id = ?';
      params.push(req.query.proposal_id);
    }
    if (req.query.stage && VALID_STAGES.includes(req.query.stage)) {
      where += ' AND c.stage = ?';
      params.push(req.query.stage);
    }
    if (req.query.search) {
      where += ' AND (c.product_name LIKE ? OR c.partner_name LIKE ?)';
      params.push(`%${req.query.search}%`, `%${req.query.search}%`);
    }

    const [[{ total }]] = await db.query(
      `SELECT COUNT(*) AS total FROM commercialization_records c ${where}`, params
    );

    const [rows] = await db.query(
      `SELECT c.*, i.first_name, i.last_name,
              rp.title AS proposal_title, t.title AS tech_transfer_title
       FROM commercialization_records c
       JOIN faculty i ON c.instructor_id = i.id
       LEFT JOIN research_proposals rp ON c.proposal_id = rp.id
       LEFT JOIN tech_transfers t ON c.tech_transfer_id = t.id
       ${where}
       ORDER BY c.launch_date IS NULL, c.launch_date DESC, c.id DESC
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );

    res.json({
      data: rows,
      meta: { total, page, per_page: perPage, last_page: Math.ceil(total / perPage) },
    });
  } catch (err) { next(err); }
});

// POST /api/commercialization — create
router.post('/', requireRole('faculty', 'admin', 'coordinator'),
  auditLog('create', 'commercialization_record'), async (req, res, next) => {
    try {
      if (!req.body.product_name || !String(req.body.product_name).trim())
        return res.status(400).json({ error: 'Product name is required.' });

      // Admin/coordinator record on a researcher's behalf; a faculty member's
      // own profile is the only owner they can name.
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
      values.stage = values.stage || 'prototype';

      const columns = ['instructor_id', ...WRITABLE];
      const [result] = await db.query(
        `INSERT INTO commercialization_records (${columns.join(', ')})
         VALUES (${columns.map(() => '?').join(', ')})`,
        [instructorId, ...WRITABLE.map(k => values[k])]
      );

      res.locals.auditEntityId = result.insertId;
      res.locals.auditNewValues = { product_name: values.product_name, stage: values.stage };
      res.status(201).json({ message: 'Commercialization record created.', id: result.insertId });
    } catch (err) { next(err); }
  });

// PATCH /api/commercialization/:id — partial update
router.patch('/:id', requireRole('faculty', 'admin', 'coordinator'),
  auditLog('update', 'commercialization_record'), async (req, res, next) => {
    try {
      const id = parseId(req, res);
      if (id === null) return;

      const [[row]] = await db.query(
        'SELECT instructor_id, stage FROM commercialization_records WHERE id = ? AND deleted_at IS NULL', [id]
      );
      if (!row) return res.status(404).json({ error: 'Commercialization record not found.' });
      if (!mayModify(req.user, row))
        return res.status(403).json({ error: 'You can only edit your own commercialization records.' });

      if (req.body.product_name !== undefined && !String(req.body.product_name).trim())
        return res.status(400).json({ error: 'Product name cannot be empty.' });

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
      await db.query(`UPDATE commercialization_records SET ${updates.join(', ')} WHERE id = ?`, params);

      res.locals.auditOldValues = { stage: row.stage };
      res.locals.auditNewValues = req.body;
      res.json({ message: 'Commercialization record updated.' });
    } catch (err) { next(err); }
  });

// DELETE /api/commercialization/:id — soft delete
router.delete('/:id', requireRole('faculty', 'admin', 'coordinator'),
  auditLog('delete', 'commercialization_record'), async (req, res, next) => {
    try {
      const id = parseId(req, res);
      if (id === null) return;

      const [[row]] = await db.query(
        'SELECT instructor_id FROM commercialization_records WHERE id = ? AND deleted_at IS NULL', [id]
      );
      if (!row) return res.status(404).json({ error: 'Commercialization record not found.' });
      if (!mayModify(req.user, row))
        return res.status(403).json({ error: 'You can only delete your own commercialization records.' });

      await db.query('UPDATE commercialization_records SET deleted_at = NOW(), updated_at = NOW() WHERE id = ?', [id]);
      res.json({ message: 'Commercialization record deleted.' });
    } catch (err) { next(err); }
  });

module.exports = router;
