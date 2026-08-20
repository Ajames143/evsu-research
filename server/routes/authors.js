const express = require('express');
const router  = express.Router();
const db      = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { sendSuccess, sendError } = require('../utils/response');
const { logger }  = require('../utils/logger');
const { body, validationResult } = require('express-validator');
const { parseId } = require('../utils/parseId');
const { auditLog } = require('../middleware/auditLog');

router.use(authenticate);

// Loads the proposal owner's user_id for ownership checks, or null if the
// proposal doesn't exist.
async function getProposalOwnerUserId(proposalId) {
  const [[row]] = await db.query(
    `SELECT i.user_id FROM research_proposals rp
       JOIN faculty i ON rp.instructor_id = i.id
      WHERE rp.id = ?`,
    [proposalId]
  );
  return row ? row.user_id : null;
}

/* ─────────────────────────────────────────────
   GET /authors/proposal/:proposalId
   ───────────────────────────────────────────── */
router.get('/proposal/:proposalId', async (req, res) => {
  try {
    const proposalId = parseId(req, res, 'proposalId');
    if (proposalId === null) return;
    const [rows] = await db.query(
      `SELECT sa.*,
              i.first_name AS instr_first, i.last_name AS instr_last,
              d.name AS department
         FROM submission_authors sa
         LEFT JOIN faculty i ON sa.instructor_id = i.id
         LEFT JOIN departments d ON i.department_id = d.id
        WHERE sa.proposal_id = ?
        ORDER BY sa.sort_order, sa.id`,
      [proposalId]
    );
    return sendSuccess(res, { authors: rows });
  } catch (err) {
    logger.error('GET /authors failed', { error: err.message });
    return sendError(res, 500, 'Failed to fetch authors');
  }
});

/* ─────────────────────────────────────────────
   POST /authors/proposal/:proposalId
   Add a co-author (lead is set at proposal creation; use PATCH to promote)
   ───────────────────────────────────────────── */
const addValidator = [
  body('name').trim().notEmpty().withMessage('Name is required').isLength({ max: 150 }),
  body('email').optional({ checkFalsy: true }).isEmail().normalizeEmail(),
  body('affiliation').optional().trim().isLength({ max: 150 }),
];

router.post('/proposal/:proposalId', addValidator, auditLog('create', 'submission_author'), async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return sendError(res, 400, errors.array()[0].msg);

  const proposalId = parseId(req, res, 'proposalId');
  if (proposalId === null) return;
  const { name, email, affiliation, instructor_id } = req.body;

  const ownerUserId = await getProposalOwnerUserId(proposalId);
  if (ownerUserId === null) return sendError(res, 404, 'Proposal not found');
  const isManager = ['admin', 'coordinator'].includes(req.user.role);
  if (ownerUserId !== req.user.id && !isManager) return sendError(res, 403, 'Forbidden');

  // Cap check + insert run inside a transaction that locks the parent
  // proposal row, so two concurrent adds for the same proposal can't both
  // read count=9 and both insert, pushing the total past 10.
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('SELECT id FROM research_proposals WHERE id = ? FOR UPDATE', [proposalId]);

    const [[{ cnt, maxOrder }]] = await conn.query(
      'SELECT COUNT(*) AS cnt, COALESCE(MAX(sort_order), -1) AS maxOrder FROM submission_authors WHERE proposal_id = ?',
      [proposalId]
    );
    if (cnt >= 10) {
      await conn.rollback();
      return sendError(res, 400, 'Maximum of 10 authors per proposal');
    }

    const is_external = instructor_id ? 0 : 1;
    const [result] = await conn.query(
      `INSERT INTO submission_authors (proposal_id, instructor_id, name, email, author_role, affiliation, sort_order, is_external)
       VALUES (?, ?, ?, ?, 'co', ?, ?, ?)`,
      [proposalId, instructor_id || null, name, email || null, affiliation || null, maxOrder + 1, is_external]
    );
    await conn.commit();
    return sendSuccess(res, { id: result.insertId, name, email, author_role: 'co' }, { message: 'Author added', status: 201 });
  } catch (err) {
    await conn.rollback();
    logger.error('POST /authors failed', { error: err.message });
    return sendError(res, 500, 'Failed to add author');
  } finally {
    conn.release();
  }
});

/* ─────────────────────────────────────────────
   PATCH /authors/:id
   Change author_role and/or sort_order. Promoting an author to 'lead'
   demotes the current lead in the same transaction — a proposal always
   has exactly one lead.
   ───────────────────────────────────────────── */
router.patch('/:id', auditLog('update', 'submission_author'), async (req, res) => {
  const authorId = parseId(req, res);
  if (authorId === null) return;
  const { author_role, sort_order } = req.body;
  if (author_role !== undefined && !['lead', 'co'].includes(author_role))
    return sendError(res, 400, 'author_role must be "lead" or "co"');

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [[author]] = await conn.query('SELECT proposal_id FROM submission_authors WHERE id = ? FOR UPDATE', [authorId]);
    if (!author) { await conn.rollback(); return sendError(res, 404, 'Author not found'); }

    const ownerUserId = await getProposalOwnerUserId(author.proposal_id);
    const isManager = ['admin', 'coordinator'].includes(req.user.role);
    if (ownerUserId !== req.user.id && !isManager) { await conn.rollback(); return sendError(res, 403, 'Forbidden'); }

    if (author_role === 'lead') {
      await conn.query(
        `UPDATE submission_authors SET author_role='co' WHERE proposal_id = ? AND id <> ? AND author_role='lead'`,
        [author.proposal_id, authorId]
      );
    }

    const sets = [];
    const params = [];
    if (author_role !== undefined) { sets.push('author_role=?'); params.push(author_role); }
    if (sort_order !== undefined)  { sets.push('sort_order=?');  params.push(sort_order); }
    if (sets.length) {
      params.push(authorId);
      await conn.query(`UPDATE submission_authors SET ${sets.join(',')} WHERE id=?`, params);
    }

    await conn.commit();
    return sendSuccess(res, {}, { message: 'Author updated' });
  } catch (err) {
    await conn.rollback();
    logger.error('PATCH /authors/:id failed', { error: err.message });
    return sendError(res, 500, 'Failed to update author');
  } finally {
    conn.release();
  }
});

/* ─────────────────────────────────────────────
   PUT /authors/proposal/:proposalId/order
   Bulk reorder — body: { order: [authorId, authorId, ...] }
   ───────────────────────────────────────────── */
router.put('/proposal/:proposalId/order', async (req, res) => {
  const proposalId = parseId(req, res, 'proposalId');
  if (proposalId === null) return;
  const { order } = req.body;
  if (!Array.isArray(order) || order.length === 0) return sendError(res, 400, 'order must be a non-empty array of author ids');

  const ownerUserId = await getProposalOwnerUserId(proposalId);
  if (ownerUserId === null) return sendError(res, 404, 'Proposal not found');
  const isManager = ['admin', 'coordinator'].includes(req.user.role);
  if (ownerUserId !== req.user.id && !isManager) return sendError(res, 403, 'Forbidden');

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    for (let i = 0; i < order.length; i++) {
      await conn.query(
        'UPDATE submission_authors SET sort_order=? WHERE id=? AND proposal_id=?',
        [i, order[i], proposalId]
      );
    }
    await conn.commit();
    return sendSuccess(res, {}, { message: 'Order updated' });
  } catch (err) {
    await conn.rollback();
    logger.error('PUT /authors/order failed', { error: err.message });
    return sendError(res, 500, 'Failed to reorder authors');
  } finally {
    conn.release();
  }
});

/* ─────────────────────────────────────────────
   DELETE /authors/:id
   ───────────────────────────────────────────── */
router.delete('/:id', auditLog('delete', 'submission_author'), async (req, res) => {
  try {
    const authorId = parseId(req, res);
    if (authorId === null) return;

    const isManager = ['admin', 'coordinator'].includes(req.user.role);

    const [[author]] = await db.query(
      `SELECT sa.id, sa.author_role, i.user_id AS lead_user_id
         FROM submission_authors sa
         JOIN research_proposals rp ON sa.proposal_id = rp.id
         JOIN faculty i ON rp.instructor_id = i.id
        WHERE sa.id = ?`,
      [authorId]
    );
    if (!author) return sendError(res, 404, 'Not found');
    if (!isManager && author.lead_user_id !== req.user.id)
      return sendError(res, 403, 'Forbidden');
    if (author.author_role === 'lead')
      return sendError(res, 400, 'Cannot remove the lead author — promote another author to lead first.');

    await db.query('DELETE FROM submission_authors WHERE id = ?', [authorId]);
    return sendSuccess(res, {}, { message: 'Author removed' });
  } catch (err) {
    logger.error('DELETE /authors/:id failed', { error: err.message });
    return sendError(res, 500, 'Failed to remove author');
  }
});

module.exports = router;
