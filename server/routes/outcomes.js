const router = require('express').Router();
const db = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { isScoped, scopedInstructorId } = require('../utils/scope');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const { parseId } = require('../utils/parseId');
const { isManager } = require('../utils/scope');

router.use(verifyToken);

async function assertOwnsProposal(req, res, proposalId) {
  // Managers act on any proposal. Everyone else — including the Staff and
  // Director oversight roles — must own it. Testing "not faculty" here let
  // read-only roles through (audit finding A-5).
  if (isManager(req.user)) return true;
  const [own] = await db.query(
    'SELECT id FROM research_proposals WHERE id = ? AND instructor_id = ? AND deleted_at IS NULL',
    [proposalId, req.user.instructor_id]
  );
  if (!own.length) {
    res.status(403).json({ error: 'You can only manage outcomes for your own proposals.' });
    return false;
  }
  return true;
}

// GET /api/outcomes/indicators?proposal_id= — list (scoped by role)
router.get('/indicators', async (req, res, next) => {
  try {
    const proposal_id = req.query.proposal_id || null;

    let where = 'WHERE pi.deleted_at IS NULL';
    const params = [];

    if (proposal_id) {
      where += ' AND pi.proposal_id = ?';
      params.push(proposal_id);
    }
    if (isScoped(req.user)) {
      where += ' AND rp.instructor_id = ?';
      params.push(scopedInstructorId(req.user));
    }

    const [rows] = await db.query(
      `SELECT pi.*, rp.title AS proposal_title,
              (SELECT ir.actual_value FROM indicator_readings ir
                WHERE ir.indicator_id = pi.id ORDER BY ir.as_of_date DESC, ir.id DESC LIMIT 1) AS latest_actual
       FROM proposal_indicators pi
       JOIN research_proposals rp ON pi.proposal_id = rp.id
       ${where}
       ORDER BY pi.created_at DESC`,
      params
    );
    res.json({ data: rows });
  } catch (err) { next(err); }
});

// POST /api/outcomes/indicators — create
router.post('/indicators', requireRole('faculty', 'admin', 'coordinator'), auditLog('create', 'indicator'), async (req, res, next) => {
  try {
    const { proposal_id, name, unit, baseline_value, target_value, target_date } = req.body;
    if (!proposal_id || !name || !name.trim() || target_value === undefined)
      return res.status(400).json({ error: 'proposal_id, name, and target_value are required.' });

    if (!(await assertOwnsProposal(req, res, proposal_id))) return;

    const [result] = await db.query(
      `INSERT INTO proposal_indicators (proposal_id, name, unit, baseline_value, target_value, target_date, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [proposal_id, name.trim(), unit || null, baseline_value ?? null, target_value, target_date || null]
    );

    res.locals.auditEntityId = result.insertId;
    res.locals.auditNewValues = { proposal_id, name, target_value };
    res.status(201).json({ message: 'Indicator created.', id: result.insertId });
  } catch (err) { next(err); }
});

// PATCH /api/outcomes/indicators/:id — update
router.patch('/indicators/:id', requireRole('faculty', 'admin', 'coordinator'), auditLog('update', 'indicator'), async (req, res, next) => {
  try {
    const indicatorId = parseId(req, res);
    if (indicatorId === null) return;

    const [rows] = await db.query('SELECT proposal_id FROM proposal_indicators WHERE id = ? AND deleted_at IS NULL', [indicatorId]);
    if (!rows.length) return res.status(404).json({ error: 'Indicator not found.' });

    const isReviewer = ['admin', 'coordinator'].includes(req.user.role);
    if (!isReviewer && !(await assertOwnsProposal(req, res, rows[0].proposal_id))) return;

    const { name, unit, baseline_value, target_value, target_date } = req.body;
    const updates = ['updated_at = NOW()'];
    const params = [];

    if (name !== undefined)           { updates.push('name = ?');           params.push(name.trim()); }
    if (unit !== undefined)           { updates.push('unit = ?');           params.push(unit); }
    if (baseline_value !== undefined) { updates.push('baseline_value = ?'); params.push(baseline_value); }
    if (target_value !== undefined)   { updates.push('target_value = ?');   params.push(target_value); }
    if (target_date !== undefined)    { updates.push('target_date = ?');    params.push(target_date); }

    params.push(indicatorId);
    await db.query(`UPDATE proposal_indicators SET ${updates.join(', ')} WHERE id = ?`, params);

    res.locals.auditNewValues = req.body;
    res.json({ message: 'Indicator updated.' });
  } catch (err) { next(err); }
});

// DELETE /api/outcomes/indicators/:id — soft delete
router.delete('/indicators/:id', requireRole('faculty', 'admin', 'coordinator'), auditLog('delete', 'indicator'), async (req, res, next) => {
  try {
    const indicatorId = parseId(req, res);
    if (indicatorId === null) return;

    const [rows] = await db.query('SELECT proposal_id FROM proposal_indicators WHERE id = ?', [indicatorId]);
    if (!rows.length) return res.status(404).json({ error: 'Indicator not found.' });

    const isReviewer = ['admin', 'coordinator'].includes(req.user.role);
    if (!isReviewer && !(await assertOwnsProposal(req, res, rows[0].proposal_id))) return;

    await db.query('UPDATE proposal_indicators SET deleted_at = NOW(), updated_at = NOW() WHERE id = ?', [indicatorId]);
    res.json({ message: 'Indicator deleted.' });
  } catch (err) { next(err); }
});

// POST /api/outcomes/indicators/:id/readings — log an actual value
router.post('/indicators/:id/readings', requireRole('faculty', 'admin', 'coordinator'), auditLog('create', 'indicator_reading'), async (req, res, next) => {
  try {
    const indicatorId = parseId(req, res);
    if (indicatorId === null) return;

    const { actual_value, as_of_date, remarks } = req.body;
    if (actual_value === undefined || !as_of_date)
      return res.status(400).json({ error: 'actual_value and as_of_date are required.' });

    const [rows] = await db.query('SELECT proposal_id FROM proposal_indicators WHERE id = ? AND deleted_at IS NULL', [indicatorId]);
    if (!rows.length) return res.status(404).json({ error: 'Indicator not found.' });

    const isReviewer = ['admin', 'coordinator'].includes(req.user.role);
    if (!isReviewer && !(await assertOwnsProposal(req, res, rows[0].proposal_id))) return;

    const [result] = await db.query(
      'INSERT INTO indicator_readings (indicator_id, actual_value, as_of_date, remarks, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, NOW())',
      [indicatorId, actual_value, as_of_date, remarks || null, req.user.id]
    );

    res.locals.auditEntityId = result.insertId;
    res.locals.auditNewValues = { indicator_id: indicatorId, actual_value, as_of_date };
    res.status(201).json({ message: 'Reading recorded.', id: result.insertId });
  } catch (err) { next(err); }
});

// GET /api/outcomes/milestones?proposal_id= — list (scoped by role)
router.get('/milestones', async (req, res, next) => {
  try {
    const proposal_id = req.query.proposal_id || null;

    let where = 'WHERE pm.deleted_at IS NULL';
    const params = [];

    if (proposal_id) {
      where += ' AND pm.proposal_id = ?';
      params.push(proposal_id);
    }
    if (isScoped(req.user)) {
      where += ' AND rp.instructor_id = ?';
      params.push(scopedInstructorId(req.user));
    }

    const [rows] = await db.query(
      `SELECT pm.*, rp.title AS proposal_title
       FROM proposal_milestones pm
       JOIN research_proposals rp ON pm.proposal_id = rp.id
       ${where}
       ORDER BY pm.due_date ASC`,
      params
    );
    res.json({ data: rows });
  } catch (err) { next(err); }
});

// POST /api/outcomes/milestones — create
router.post('/milestones', requireRole('faculty', 'admin', 'coordinator'), auditLog('create', 'milestone'), async (req, res, next) => {
  try {
    const { proposal_id, title, due_date } = req.body;
    if (!proposal_id || !title || !title.trim() || !due_date)
      return res.status(400).json({ error: 'proposal_id, title, and due_date are required.' });

    if (!(await assertOwnsProposal(req, res, proposal_id))) return;

    const [result] = await db.query(
      `INSERT INTO proposal_milestones (proposal_id, title, due_date, created_at, updated_at)
       VALUES (?, ?, ?, NOW(), NOW())`,
      [proposal_id, title.trim(), due_date]
    );

    res.locals.auditEntityId = result.insertId;
    res.locals.auditNewValues = { proposal_id, title, due_date };
    res.status(201).json({ message: 'Milestone created.', id: result.insertId });
  } catch (err) { next(err); }
});

// PATCH /api/outcomes/milestones/:id — update (status/due_date/title)
router.patch('/milestones/:id', requireRole('faculty', 'admin', 'coordinator'), auditLog('update', 'milestone'), async (req, res, next) => {
  try {
    const milestoneId = parseId(req, res);
    if (milestoneId === null) return;

    const [rows] = await db.query('SELECT proposal_id FROM proposal_milestones WHERE id = ? AND deleted_at IS NULL', [milestoneId]);
    if (!rows.length) return res.status(404).json({ error: 'Milestone not found.' });

    const isReviewer = ['admin', 'coordinator'].includes(req.user.role);
    if (!isReviewer && !(await assertOwnsProposal(req, res, rows[0].proposal_id))) return;

    const { title, due_date, status } = req.body;
    if (status && !['pending', 'in_progress', 'done'].includes(status))
      return res.status(400).json({ error: 'Invalid status.' });

    const updates = ['updated_at = NOW()'];
    const params = [];

    if (title !== undefined)    { updates.push('title = ?');    params.push(title.trim()); }
    if (due_date !== undefined) { updates.push('due_date = ?'); params.push(due_date); }
    if (status !== undefined) {
      updates.push('status = ?');
      params.push(status);
      updates.push("completed_at = CASE WHEN ? = 'done' THEN NOW() ELSE completed_at END");
      params.push(status);
    }

    params.push(milestoneId);
    await db.query(`UPDATE proposal_milestones SET ${updates.join(', ')} WHERE id = ?`, params);

    res.locals.auditNewValues = req.body;
    res.json({ message: 'Milestone updated.' });
  } catch (err) { next(err); }
});

// DELETE /api/outcomes/milestones/:id — soft delete
router.delete('/milestones/:id', requireRole('faculty', 'admin', 'coordinator'), auditLog('delete', 'milestone'), async (req, res, next) => {
  try {
    const milestoneId = parseId(req, res);
    if (milestoneId === null) return;

    const [rows] = await db.query('SELECT proposal_id FROM proposal_milestones WHERE id = ?', [milestoneId]);
    if (!rows.length) return res.status(404).json({ error: 'Milestone not found.' });

    const isReviewer = ['admin', 'coordinator'].includes(req.user.role);
    if (!isReviewer && !(await assertOwnsProposal(req, res, rows[0].proposal_id))) return;

    await db.query('UPDATE proposal_milestones SET deleted_at = NOW(), updated_at = NOW() WHERE id = ?', [milestoneId]);
    res.json({ message: 'Milestone deleted.' });
  } catch (err) { next(err); }
});

module.exports = router;
