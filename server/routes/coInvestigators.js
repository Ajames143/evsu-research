const express = require('express');
const router  = express.Router();
const db      = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { sendSuccess, sendError } = require('../utils/response');
const { logger }  = require('../utils/logger');
const { body, validationResult } = require('express-validator');

router.use(authenticate);

/* ─────────────────────────────────────────────
   GET /co-investigators/proposal/:proposalId
   ───────────────────────────────────────────── */
router.get('/proposal/:proposalId', async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT ci.*,
              i.first_name AS instr_first, i.last_name AS instr_last,
              d.name AS department
         FROM co_investigators ci
         LEFT JOIN instructors i ON ci.instructor_id = i.id
         LEFT JOIN departments d ON i.department_id = d.id
        WHERE ci.proposal_id = ?
        ORDER BY ci.id`,
      [req.params.proposalId]
    );
    return sendSuccess(res, { co_investigators: rows });
  } catch (err) {
    logger.error('GET /co-investigators failed', { error: err.message });
    return sendError(res, 'Failed to fetch co-investigators', 500);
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
  if (!errors.isEmpty()) return sendError(res, errors.array()[0].msg, 400);

  const proposalId = parseInt(req.params.proposalId, 10);
  const { name, email, role = 'Co-Investigator', instructor_id } = req.body;

  // Ownership check — proposal owner or admin/coordinator
  const [[proposal]] = await db.query(
    `SELECT rp.id FROM research_proposals rp
       JOIN instructors i ON rp.instructor_id = i.id
      WHERE rp.id = ? AND i.user_id = ?`,
    [proposalId, req.user.id]
  );
  const isManager = ['admin', 'coordinator'].includes(req.user.role);
  if (!proposal && !isManager) return sendError(res, 'Forbidden', 403);

  // Max 10 co-investigators
  const [[{ cnt }]] = await db.query(
    'SELECT COUNT(*) AS cnt FROM co_investigators WHERE proposal_id = ?',
    [proposalId]
  );
  if (cnt >= 10) return sendError(res, 'Maximum of 10 co-investigators per proposal', 400);

  try {
    const is_external = instructor_id ? 0 : 1;
    const [result] = await db.query(
      `INSERT INTO co_investigators (proposal_id, instructor_id, name, email, role, is_external)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [proposalId, instructor_id || null, name, email || null, role, is_external]
    );
    return sendSuccess(res, { id: result.insertId, name, email, role }, 'Co-investigator added', 201);
  } catch (err) {
    logger.error('POST /co-investigators failed', { error: err.message });
    return sendError(res, 'Failed to add co-investigator', 500);
  }
});

/* ─────────────────────────────────────────────
   DELETE /co-investigators/:id
   ───────────────────────────────────────────── */
router.delete('/:id', async (req, res) => {
  try {
    const isManager = ['admin', 'coordinator'].includes(req.user.role);

    // Verify ownership via proposal
    const [[ci]] = await db.query(
      `SELECT ci.id FROM co_investigators ci
         JOIN research_proposals rp ON ci.proposal_id = rp.id
         JOIN instructors i ON rp.instructor_id = i.id
        WHERE ci.id = ? AND (i.user_id = ? OR ?)`,
      [req.params.id, req.user.id, isManager]
    );
    if (!ci) return sendError(res, 'Not found or forbidden', 403);

    await db.query('DELETE FROM co_investigators WHERE id = ?', [req.params.id]);
    return sendSuccess(res, {}, 'Co-investigator removed');
  } catch (err) {
    logger.error('DELETE /co-investigators/:id failed', { error: err.message });
    return sendError(res, 'Failed to remove co-investigator', 500);
  }
});

module.exports = router;
