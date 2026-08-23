const router = require('express').Router();
const db = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const { parseId } = require('../utils/parseId');
const { isManager } = require('../utils/scope');
const { SUBMISSION_TYPES } = require('../constants/workflow');

router.use(verifyToken);

// A rubric that has already been scored against is frozen: editing it in place
// would retroactively change the meaning of every score recorded under it. The
// edit path for a used rubric is /clone, which forks the next version.
async function scoreCount(rubricId, conn = db) {
  const [[row]] = await conn.query(
    'SELECT COUNT(*) AS n FROM reviews WHERE rubric_id = ?', [rubricId]
  );
  return Number(row.n);
}

// Weights are percentages of the whole instrument, so they have to sum to 100
// before it can be used. Enforced here rather than in the schema because a
// half-built draft must be allowed to exist.
function weightSum(criteria) {
  return Math.round(criteria.reduce((s, c) => s + Number(c.weight || 0), 0) * 100) / 100;
}

function validateCriteria(criteria) {
  if (!Array.isArray(criteria) || criteria.length === 0) return 'At least one criterion is required.';
  for (const c of criteria) {
    if (!String(c.label || '').trim()) return 'Every criterion needs a label.';
    const w = Number(c.weight);
    if (!Number.isFinite(w) || w <= 0) return `Weight for "${c.label}" must be greater than zero.`;
    const m = Number(c.max_score);
    if (!Number.isInteger(m) || m < 1 || m > 100) return `Max score for "${c.label}" must be between 1 and 100.`;
  }
  return null;
}

async function replaceCriteria(conn, rubricId, criteria) {
  await conn.query('DELETE FROM review_criteria WHERE rubric_id = ?', [rubricId]);
  let order = 0;
  for (const c of criteria) {
    await conn.query(
      `INSERT INTO review_criteria (rubric_id, sort_order, label, description, weight, max_score)
       VALUES (?,?,?,?,?,?)`,
      [rubricId, order++, String(c.label).trim(),
       c.description ? String(c.description).trim() : null,
       Number(c.weight), Number(c.max_score)]
    );
  }
}

// GET /api/rubrics?submission_type= — the instruments, with their criteria.
// Readable by any authenticated user: a reviewer needs the criteria to score
// against, and a proponent is entitled to know what they are judged on.
router.get('/', async (req, res, next) => {
  try {
    const conds = [];
    const params = [];
    if (req.query.submission_type) {
      if (!SUBMISSION_TYPES.includes(req.query.submission_type)) {
        return res.status(400).json({ error: 'Invalid submission_type.' });
      }
      conds.push('submission_type = ?');
      params.push(req.query.submission_type);
    }
    // Only managers see drafts they are still preparing.
    if (!isManager(req.user)) conds.push('is_active = 1');
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';

    const [rubrics] = await db.query(
      `SELECT id, name, submission_type, version, is_active, created_at, updated_at
         FROM review_rubrics ${where}
        ORDER BY submission_type, version DESC`,
      params
    );
    if (!rubrics.length) return res.json({ rubrics: [] });

    const ids = rubrics.map(r => r.id);
    const [criteria] = await db.query(
      `SELECT id, rubric_id, sort_order, label, description, weight, max_score
         FROM review_criteria WHERE rubric_id IN (?) ORDER BY rubric_id, sort_order, id`,
      [ids]
    );
    const [used] = await db.query(
      'SELECT rubric_id, COUNT(*) AS n FROM reviews WHERE rubric_id IN (?) GROUP BY rubric_id',
      [ids]
    );
    const usedBy = Object.fromEntries(used.map(u => [u.rubric_id, Number(u.n)]));

    res.json({
      rubrics: rubrics.map(r => {
        const rows = criteria.filter(c => c.rubric_id === r.id);
        return {
          ...r,
          is_active: !!r.is_active,
          criteria: rows,
          weight_sum: weightSum(rows),
          // Drives the UI's edit-vs-clone choice.
          in_use: (usedBy[r.id] || 0) > 0,
        };
      }),
    });
  } catch (err) { next(err); }
});

// POST /api/rubrics — create a draft. Never active on creation; activation is
// its own deliberate step so a half-built instrument cannot go live by accident.
router.post('/', requireRole('admin'), auditLog('create', 'rubric'), async (req, res, next) => {
  try {
    const { name, submission_type, criteria } = req.body;
    if (!String(name || '').trim()) return res.status(400).json({ error: 'Name is required.' });
    if (!SUBMISSION_TYPES.includes(submission_type)) {
      return res.status(400).json({ error: 'Invalid submission_type.' });
    }
    const invalid = validateCriteria(criteria);
    if (invalid) return res.status(400).json({ error: invalid });

    const conn = await db.getConnection();
    await conn.beginTransaction();
    try {
      const [[{ nextVersion }]] = await conn.query(
        'SELECT COALESCE(MAX(version), 0) + 1 AS nextVersion FROM review_rubrics WHERE submission_type = ?',
        [submission_type]
      );
      const [ins] = await conn.query(
        'INSERT INTO review_rubrics (name, submission_type, version, is_active, created_by) VALUES (?,?,?,0,?)',
        [String(name).trim(), submission_type, nextVersion, req.user.id]
      );
      await replaceCriteria(conn, ins.insertId, criteria);
      await conn.commit(); conn.release();

      res.locals.auditEntityId = ins.insertId;
      res.locals.auditNewValues = { name, submission_type, version: nextVersion };
      res.status(201).json({ id: ins.insertId, version: nextVersion, message: 'Draft rubric created.' });
    } catch (e) { await conn.rollback(); conn.release(); throw e; }
  } catch (err) { next(err); }
});

// PUT /api/rubrics/:id — edit a rubric that nothing has scored against yet.
router.put('/:id', requireRole('admin'), auditLog('update', 'rubric'), async (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;
    const { name, criteria } = req.body;
    const invalid = validateCriteria(criteria);
    if (invalid) return res.status(400).json({ error: invalid });

    const [[rubric]] = await db.query('SELECT id, name FROM review_rubrics WHERE id = ?', [id]);
    if (!rubric) return res.status(404).json({ error: 'Rubric not found.' });

    if (await scoreCount(id)) {
      return res.status(409).json({
        error: 'This rubric has already been scored against. Clone it to a new version instead.',
        reason: 'in_use',
      });
    }

    const conn = await db.getConnection();
    await conn.beginTransaction();
    try {
      if (String(name || '').trim()) {
        await conn.query('UPDATE review_rubrics SET name = ?, updated_at = NOW() WHERE id = ?',
          [String(name).trim(), id]);
      }
      await replaceCriteria(conn, id, criteria);
      await conn.commit(); conn.release();

      res.locals.auditEntityId = id;
      res.locals.auditOldValues = { name: rubric.name };
      res.locals.auditNewValues = { name, criteria_count: criteria.length };
      res.json({ message: 'Rubric updated.' });
    } catch (e) { await conn.rollback(); conn.release(); throw e; }
  } catch (err) { next(err); }
});

// POST /api/rubrics/:id/clone — fork to the next version. This is the edit
// path for an instrument already in use.
router.post('/:id/clone', requireRole('admin'), auditLog('create', 'rubric'), async (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;

    const [[source]] = await db.query(
      'SELECT name, submission_type FROM review_rubrics WHERE id = ?', [id]
    );
    if (!source) return res.status(404).json({ error: 'Rubric not found.' });

    const conn = await db.getConnection();
    await conn.beginTransaction();
    try {
      const [[{ nextVersion }]] = await conn.query(
        'SELECT COALESCE(MAX(version), 0) + 1 AS nextVersion FROM review_rubrics WHERE submission_type = ?',
        [source.submission_type]
      );
      const [ins] = await conn.query(
        'INSERT INTO review_rubrics (name, submission_type, version, is_active, created_by) VALUES (?,?,?,0,?)',
        [req.body.name?.trim() || source.name, source.submission_type, nextVersion, req.user.id]
      );
      await conn.query(
        `INSERT INTO review_criteria (rubric_id, sort_order, label, description, weight, max_score)
         SELECT ?, sort_order, label, description, weight, max_score
           FROM review_criteria WHERE rubric_id = ?`,
        [ins.insertId, id]
      );
      await conn.commit(); conn.release();

      res.locals.auditEntityId = ins.insertId;
      res.locals.auditNewValues = { cloned_from: id, version: nextVersion };
      res.status(201).json({ id: ins.insertId, version: nextVersion, message: `Cloned to version ${nextVersion}.` });
    } catch (e) { await conn.rollback(); conn.release(); throw e; }
  } catch (err) { next(err); }
});

// POST /api/rubrics/:id/activate — make this the instrument in use for its
// submission type. At most one active rubric per type, so the previous one is
// stood down in the same transaction.
router.post('/:id/activate', requireRole('admin'), auditLog('update', 'rubric'), async (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;

    const [[rubric]] = await db.query(
      'SELECT id, submission_type, is_active FROM review_rubrics WHERE id = ?', [id]
    );
    if (!rubric) return res.status(404).json({ error: 'Rubric not found.' });

    const [criteria] = await db.query(
      'SELECT weight FROM review_criteria WHERE rubric_id = ?', [id]
    );
    if (!criteria.length) return res.status(422).json({ error: 'Add at least one criterion before activating.' });

    const sum = weightSum(criteria);
    if (sum !== 100) {
      return res.status(422).json({
        error: `Criterion weights must total 100% — they currently total ${sum}%.`,
        weight_sum: sum,
      });
    }

    const conn = await db.getConnection();
    await conn.beginTransaction();
    try {
      await conn.query(
        'UPDATE review_rubrics SET is_active = 0, updated_at = NOW() WHERE submission_type = ? AND id <> ?',
        [rubric.submission_type, id]
      );
      await conn.query('UPDATE review_rubrics SET is_active = 1, updated_at = NOW() WHERE id = ?', [id]);
      await conn.commit(); conn.release();

      res.locals.auditEntityId = id;
      res.locals.auditNewValues = { is_active: 1, submission_type: rubric.submission_type };
      res.json({ message: 'Rubric activated.' });
    } catch (e) { await conn.rollback(); conn.release(); throw e; }
  } catch (err) { next(err); }
});

// POST /api/rubrics/:id/deactivate — stand an instrument down. The submission
// type then has no score sheet and the chair decides unaided, which is the
// state the system shipped in.
router.post('/:id/deactivate', requireRole('admin'), auditLog('update', 'rubric'), async (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;
    const [r] = await db.query('UPDATE review_rubrics SET is_active = 0, updated_at = NOW() WHERE id = ?', [id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'Rubric not found.' });
    res.locals.auditEntityId = id;
    res.locals.auditNewValues = { is_active: 0 };
    res.json({ message: 'Rubric deactivated.' });
  } catch (err) { next(err); }
});

module.exports = router;
