const router = require('express').Router();
const db = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { isScoped, scopedInstructorId } = require('../utils/scope');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const { parseId } = require('../utils/parseId');
const { isManager } = require('../utils/scope');
const NotificationService = require('../services/notificationService');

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
    res.status(403).json({ error: 'You can only manage the budget for your own proposals.' });
    return false;
  }
  return true;
}

// GET /api/budget/lines?proposal_id= — list (scoped by role)
router.get('/lines', async (req, res, next) => {
  try {
    const proposal_id = req.query.proposal_id || null;

    let where = 'WHERE bl.deleted_at IS NULL';
    const params = [];

    if (proposal_id) {
      where += ' AND bl.proposal_id = ?';
      params.push(proposal_id);
    }
    if (isScoped(req.user)) {
      where += ' AND rp.instructor_id = ?';
      params.push(scopedInstructorId(req.user));
    }

    const [rows] = await db.query(
      `SELECT bl.*, rp.title AS proposal_title
       FROM proposal_budget_lines bl
       JOIN research_proposals rp ON bl.proposal_id = rp.id
       ${where}
       ORDER BY bl.created_at DESC`,
      params
    );
    res.json({ data: rows });
  } catch (err) { next(err); }
});

// POST /api/budget/lines — create (admin/coordinator only — allocation is an oversight action)
router.post('/lines', requireRole('admin', 'coordinator'), auditLog('create', 'budget_line'), async (req, res, next) => {
  try {
    const { proposal_id, category, allocated_amount, notes } = req.body;
    if (!proposal_id || !category || !category.trim() || allocated_amount === undefined)
      return res.status(400).json({ error: 'proposal_id, category, and allocated_amount are required.' });

    const [result] = await db.query(
      `INSERT INTO proposal_budget_lines (proposal_id, category, allocated_amount, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, NOW(), NOW())`,
      [proposal_id, category.trim(), allocated_amount, notes || null]
    );

    res.locals.auditEntityId = result.insertId;
    res.locals.auditNewValues = { proposal_id, category, allocated_amount };
    res.status(201).json({ message: 'Budget line created.', id: result.insertId });
  } catch (err) { next(err); }
});

// PATCH /api/budget/lines/:id — update (admin/coordinator only)
router.patch('/lines/:id', requireRole('admin', 'coordinator'), auditLog('update', 'budget_line'), async (req, res, next) => {
  try {
    const lineId = parseId(req, res);
    if (lineId === null) return;

    const [rows] = await db.query('SELECT id FROM proposal_budget_lines WHERE id = ? AND deleted_at IS NULL', [lineId]);
    if (!rows.length) return res.status(404).json({ error: 'Budget line not found.' });

    const { category, allocated_amount, notes } = req.body;
    const updates = ['updated_at = NOW()'];
    const params = [];

    if (category !== undefined)         { updates.push('category = ?');         params.push(category.trim()); }
    if (allocated_amount !== undefined) { updates.push('allocated_amount = ?'); params.push(allocated_amount); }
    if (notes !== undefined)            { updates.push('notes = ?');            params.push(notes); }

    params.push(lineId);
    await db.query(`UPDATE proposal_budget_lines SET ${updates.join(', ')} WHERE id = ?`, params);

    res.locals.auditNewValues = req.body;
    res.json({ message: 'Budget line updated.' });
  } catch (err) { next(err); }
});

// DELETE /api/budget/lines/:id — soft delete (admin/coordinator only)
router.delete('/lines/:id', requireRole('admin', 'coordinator'), auditLog('delete', 'budget_line'), async (req, res, next) => {
  try {
    const lineId = parseId(req, res);
    if (lineId === null) return;

    const [rows] = await db.query('SELECT id FROM proposal_budget_lines WHERE id = ?', [lineId]);
    if (!rows.length) return res.status(404).json({ error: 'Budget line not found.' });

    await db.query('UPDATE proposal_budget_lines SET deleted_at = NOW(), updated_at = NOW() WHERE id = ?', [lineId]);
    res.json({ message: 'Budget line deleted.' });
  } catch (err) { next(err); }
});

// GET /api/budget/expenditures?proposal_id= — list (scoped by role)
router.get('/expenditures', async (req, res, next) => {
  try {
    const proposal_id = req.query.proposal_id || null;

    let where = 'WHERE pe.deleted_at IS NULL';
    const params = [];

    if (proposal_id) {
      where += ' AND pe.proposal_id = ?';
      params.push(proposal_id);
    }
    if (isScoped(req.user)) {
      where += ' AND rp.instructor_id = ?';
      params.push(scopedInstructorId(req.user));
    }

    const [rows] = await db.query(
      `SELECT pe.*, rp.title AS proposal_title, bl.category AS budget_line_category
       FROM proposal_expenditures pe
       JOIN research_proposals rp ON pe.proposal_id = rp.id
       LEFT JOIN proposal_budget_lines bl ON pe.budget_line_id = bl.id
       ${where}
       ORDER BY pe.expense_date DESC`,
      params
    );
    res.json({ data: rows });
  } catch (err) { next(err); }
});

// POST /api/budget/expenditures — create (faculty owner or admin/coordinator)
router.post('/expenditures', requireRole('faculty', 'admin', 'coordinator'), auditLog('create', 'expenditure'), async (req, res, next) => {
  try {
    const { proposal_id, budget_line_id, amount, expense_date, description } = req.body;
    if (!proposal_id || amount === undefined || !expense_date || !description || !description.trim())
      return res.status(400).json({ error: 'proposal_id, amount, expense_date, and description are required.' });

    if (!(await assertOwnsProposal(req, res, proposal_id))) return;

    // approval_status is always forced to 'pending' server-side — never trust the client for this.
    const [result] = await db.query(
      `INSERT INTO proposal_expenditures
         (proposal_id, budget_line_id, amount, expense_date, description, recorded_by, approval_status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', NOW(), NOW())`,
      [proposal_id, budget_line_id || null, amount, expense_date, description.trim(), req.user.id]
    );

    res.locals.auditEntityId = result.insertId;
    res.locals.auditNewValues = { proposal_id, amount, expense_date };
    res.status(201).json({ message: 'Expenditure recorded.', id: result.insertId });
  } catch (err) { next(err); }
});

// PATCH /api/budget/expenditures/:id/approve — admin/coordinator decision
router.patch('/expenditures/:id/approve', requireRole('admin', 'coordinator'), auditLog('update', 'expenditure'), async (req, res, next) => {
  try {
    const expenditureId = parseId(req, res);
    if (expenditureId === null) return;

    const { decision } = req.body;
    if (!['approved', 'rejected'].includes(decision))
      return res.status(400).json({ error: 'decision must be "approved" or "rejected".' });

    const [rows] = await db.query(
      `SELECT pe.proposal_id, pe.description, rp.title, i.user_id
       FROM proposal_expenditures pe
       JOIN research_proposals rp ON pe.proposal_id = rp.id
       JOIN faculty i ON rp.instructor_id = i.id
       WHERE pe.id = ? AND pe.deleted_at IS NULL`,
      [expenditureId]
    );
    if (!rows.length) return res.status(404).json({ error: 'Expenditure not found.' });

    await db.query(
      'UPDATE proposal_expenditures SET approval_status = ?, approved_by = ?, approved_at = NOW(), updated_at = NOW() WHERE id = ?',
      [decision, req.user.id, expenditureId]
    );

    res.locals.auditNewValues = { decision };

    await NotificationService.notify({
      userId: rows[0].user_id,
      title: decision === 'approved' ? 'Expenditure Approved' : 'Expenditure Rejected',
      message: `Your expenditure "${rows[0].description}" on "${rows[0].title}" was ${decision}.`,
      icon: 'fa-receipt',
      link: `/research/${rows[0].proposal_id}`,
      category: 'proposal_updates',
    });

    res.json({ message: `Expenditure ${decision}.` });
  } catch (err) { next(err); }
});

// DELETE /api/budget/expenditures/:id — owner may delete only while pending; admin/coordinator always
router.delete('/expenditures/:id', requireRole('faculty', 'admin', 'coordinator'), auditLog('delete', 'expenditure'), async (req, res, next) => {
  try {
    const expenditureId = parseId(req, res);
    if (expenditureId === null) return;

    const [rows] = await db.query(
      `SELECT pe.approval_status, rp.instructor_id
       FROM proposal_expenditures pe
       JOIN research_proposals rp ON pe.proposal_id = rp.id
       WHERE pe.id = ?`,
      [expenditureId]
    );
    if (!rows.length) return res.status(404).json({ error: 'Expenditure not found.' });

    const isOwner = rows[0].instructor_id === req.user.instructor_id;
    const isReviewer = ['admin', 'coordinator'].includes(req.user.role);

    if (isReviewer) {
      // always allowed
    } else if (isOwner && rows[0].approval_status === 'pending') {
      // faculty may delete their own expenditure while it's still pending
    } else {
      return res.status(403).json({ error: 'You can only delete your own pending expenditures.' });
    }

    await db.query('UPDATE proposal_expenditures SET deleted_at = NOW(), updated_at = NOW() WHERE id = ?', [expenditureId]);
    res.json({ message: 'Expenditure deleted.' });
  } catch (err) { next(err); }
});

// GET /api/budget/summary?proposal_id= — allocated/spent/pending totals + utilization %
router.get('/summary', async (req, res, next) => {
  try {
    const { proposal_id } = req.query;
    if (!proposal_id) return res.status(400).json({ error: 'proposal_id is required.' });

    if (!(await assertOwnsProposal(req, res, proposal_id))) return;

    const [[{ allocated_total }]] = await db.query(
      "SELECT COALESCE(SUM(allocated_amount), 0) AS allocated_total FROM proposal_budget_lines WHERE proposal_id = ? AND deleted_at IS NULL",
      [proposal_id]
    );
    const [[{ spent_total }]] = await db.query(
      "SELECT COALESCE(SUM(amount), 0) AS spent_total FROM proposal_expenditures WHERE proposal_id = ? AND approval_status = 'approved' AND deleted_at IS NULL",
      [proposal_id]
    );
    const [[{ pending_total }]] = await db.query(
      "SELECT COALESCE(SUM(amount), 0) AS pending_total FROM proposal_expenditures WHERE proposal_id = ? AND approval_status = 'pending' AND deleted_at IS NULL",
      [proposal_id]
    );

    const utilization_pct = allocated_total > 0 ? Math.round((spent_total / allocated_total) * 10000) / 100 : 0;

    res.json({ allocated_total, spent_total, pending_total, utilization_pct });
  } catch (err) { next(err); }
});

module.exports = router;
