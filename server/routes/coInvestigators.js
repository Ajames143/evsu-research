const express = require('express');
const router  = express.Router();
const db      = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { sendSuccess, sendError } = require('../utils/response');
const { logger }  = require('../utils/logger');
const { body, validationResult } = require('express-validator');
const { parseId } = require('../utils/parseId');

router.use(authenticate);

/* ─────────────────────────────────────────────
   GET /co-investigators/proposal/:proposalId
   ───────────────────────────────────────────── */
router.get('/proposal/:proposalId', async (req, res) => {
  try {
    const proposalId = parseId(req, res, 'proposalId');
    if (proposalId === null) return;
    const [rows] = await db.query(
      `SELECT ci.*,
              i.first_name AS instr_first, i.last_name AS instr_last,
              d.name AS department
         FROM co_investigators ci
         LEFT JOIN instructors i ON ci.instructor_id = i.id
         LEFT JOIN departments d ON i.department_id = d.id
        WHERE ci.proposal_id = ?
        ORDER BY ci.id`,
      [proposalId]
    );
    return sendSuccess(res, { co_investigators: rows });
  } catch (err) {
    logger.error('GET /co-investigators failed', { error: err.message });
    return sendError(res, 500, 'Failed to fetch co-investigators');
  }
});

/* ─────────────────────────────────────────────
   POST /co-investigators/proposal/:proposalId
   Add a co-investigator
   ───────────────────────────────────────────── */
const addValidator = [
  body('name').trim().notEmpty().withMessage('Name is required').isLength({ max: 150 }),
  body('email').optional({ checkFalsy: true }).isEmail().normalizeEmail(),
  body('role').optional().trim().isLength({ max: 100 }),
];

router.post('/proposal/:proposalId', addValidator, async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return sendError(res, 400, errors.array()[0].msg);

  const proposalId = parseId(req, res, 'proposalId');
  if (proposalId === null) return;
  const { name, email, role = 'Co-Investigator', instructor_id } = req.body;

  // Ownership check — proposal owner or admin/coordinator
  const [[proposal]] = await db.query(
    `SELECT rp.id FROM research_proposals rp
       JOIN instructors i ON rp.instructor_id = i.id
      WHERE rp.id = ? AND i.user_id = ?`,
    [proposalId, req.user.id]
  );
  const isManager = ['admin', 'coordinator'].includes(req.user.role);
  if (!proposal && !isManager) return sendError(res, 403, 'Forbidden');

  // Cap check + insert run inside a transaction that locks the parent
  // proposal row, so two concurrent adds for the same proposal can't both
  // read count=9 and both insert, pushing the total past 10.
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('SELECT id FROM research_proposals WHERE id = ? FOR UPDATE', [proposalId]);

    const [[{ cnt }]] = await conn.query(
      'SELECT COUNT(*) AS cnt FROM co_investigators WHERE proposal_id = ?',
      [proposalId]
    );
    if (cnt >= 10) {
      await conn.rollback();
      return sendError(res, 400, 'Maximum of 10 co-investigators per proposal');
    }

    const is_external = instructor_id ? 0 : 1;
    const [result] = await conn.query(
      `INSERT INTO co_investigators (proposal_id, instructor_id, name, email, role, is_external)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [proposalId, instructor_id || null, name, email || null, role, is_external]
    );
    await conn.commit();
    return sendSuccess(res, { id: result.insertId, name, email, role }, { message: 'Co-investigator added', status: 201 });
  } catch (err) {
    await conn.rollback();
    logger.error('POST /co-investigators failed', { error: err.message });
    return sendError(res, 500, 'Failed to add co-investigator');
  } finally {
    conn.release();
  }
});

/* ─────────────────────────────────────────────
   DELETE /co-investigators/:id
   ───────────────────────────────────────────── */
router.delete('/:id', async (req, res) => {
  try {
    const ciId = parseId(req, res);
    if (ciId === null) return;

    const isManager = ['admin', 'coordinator'].includes(req.user.role);

    // Two-step ownership check to avoid SQL boolean coercion issues
    const [[ci]] = await db.query(
      `SELECT ci.id, i.user_id AS lead_user_id
         FROM co_investigators ci
         JOIN research_proposals rp ON ci.proposal_id = rp.id
         JOIN instructors i ON rp.instructor_id = i.id
        WHERE ci.id = ?`,
      [ciId]
    );
    if (!ci) return sendError(res, 404, 'Not found');
    if (!isManager && ci.lead_user_id !== req.user.id)
      return sendError(res, 403, 'Forbidden');

    await db.query('DELETE FROM co_investigators WHERE id = ?', [ciId]);
    return sendSuccess(res, {}, { message: 'Co-investigator removed' });
  } catch (err) {
    logger.error('DELETE /co-investigators/:id failed', { error: err.message });
    return sendError(res, 500, 'Failed to remove co-investigator');
  }
});

module.exports = router;
