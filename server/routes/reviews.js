const router = require('express').Router();
const db     = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { requireRole }  = require('../middleware/roles');
const { parseId } = require('../utils/parseId');
const { auditLog } = require('../middleware/auditLog');
const NotificationService = require('../services/notificationService');
const { STAGE_STATUS, resolveTarget, canTransition } = require('../constants/workflow');

router.use(verifyToken, requireRole('admin', 'coordinator'));

// GET /api/reviews — pending proposals panel (both Research Hearing and
// In-House Review queues, since both surface here for admins/coordinators)
router.get('/', async (req, res, next) => {
  try {
    const filter = req.query.filter || 'all';
    let statusWhere = "rp.stage IN ('submitted','research_hearing','in_house_review')";
    if (filter === 'submitted')    statusWhere = "rp.stage = 'submitted'";
    if (filter === 'under_review') statusWhere = "rp.stage IN ('research_hearing','in_house_review')";

    const [proposals] = await db.query(
      `SELECT rp.*, i.first_name, i.last_name, d.name AS department
       FROM research_proposals rp
       JOIN faculty i ON rp.instructor_id = i.id
       JOIN departments d ON i.department_id  = d.id
       WHERE ${statusWhere} AND rp.deleted_at IS NULL
       ORDER BY rp.submitted_at ASC`
    );

    const [[counts]] = await db.query(
      `SELECT
         SUM(stage IN ('submitted','research_hearing','in_house_review')) AS all_count,
         SUM(stage = 'submitted')                                        AS submitted_count,
         SUM(stage IN ('research_hearing','in_house_review'))             AS under_review_count
       FROM research_proposals WHERE deleted_at IS NULL`
    );

    res.json({ proposals, counts });
  } catch (err) { next(err); }
});

// POST /api/reviews — submit a Research Hearing / In-House Review decision
router.post('/', auditLog('review_decision', 'proposal'), async (req, res, next) => {
  try {
    const { proposal_id, decision, comments } = req.body;
    if (!proposal_id || !decision || !comments)
      return res.status(400).json({ error: 'proposal_id, decision, and comments are required.' });

    const valid = ['approve','revise','reject'];
    if (!valid.includes(decision))
      return res.status(400).json({ error: 'Invalid decision.' });

    const conn = await db.getConnection();
    await conn.beginTransaction();
    try {
      const [[prop]] = await conn.query(
        `SELECT rp.title, rp.submission_type, rp.stage, i.user_id FROM research_proposals rp
         JOIN faculty i ON rp.instructor_id=i.id WHERE rp.id=?`, [proposal_id]
      );
      if (!prop) { await conn.rollback(); conn.release(); return res.status(404).json({ error: 'Proposal not found.' }); }

      const targetStage = resolveTarget(decision, prop.submission_type);
      if (!canTransition(prop.submission_type, prop.stage, targetStage)) {
        await conn.rollback(); conn.release();
        return res.status(409).json({ error: `Cannot move from "${prop.stage}" to "${targetStage}".` });
      }
      const newStatus   = STAGE_STATUS[targetStage];
      const approvedAt  = decision === 'approve' ? new Date() : null;

      await conn.query(
        'INSERT INTO reviews(proposal_id,reviewer_id,decision,stage,comments,created_at) VALUES(?,?,?,?,?,NOW())',
        [proposal_id, req.user.id, decision, prop.stage, comments]
      );
      await conn.query(
        `UPDATE research_proposals SET status=?, stage=?, stage_changed_at=NOW(),
         approved_at=COALESCE(?,approved_at), updated_at=NOW() WHERE id=?`,
        [newStatus, targetStage, approvedAt, proposal_id]
      );

      await conn.commit(); conn.release();

      res.locals.auditEntityId  = proposal_id;
      res.locals.auditNewValues = { decision, stage: targetStage, status: newStatus, comments };

      // In-app notification (respects the instructor's notification prefs,
      // pushes live over the socket) — shared with the proposals.js status
      // route so both code paths send identical wording.
      await NotificationService.notifyProposalStatusChange(proposal_id, decision);

      res.json({ message: { approve:'Proposal approved!', revise:'Revision requested.', reject:'Proposal rejected.' }[decision] });
    } catch (e) { await conn.rollback(); conn.release(); throw e; }
  } catch (err) { next(err); }
});

// PATCH /api/reviews/:proposalId/mark — start the type-specific review track
// (Research Hearing for proposals, In-House Review for complete papers).
router.patch('/:proposalId/mark', auditLog('start_review', 'proposal'), async (req, res, next) => {
  try {
    const proposalId = parseId(req, res, 'proposalId');
    if (proposalId === null) return;

    const [[prop]] = await db.query(
      'SELECT submission_type, stage FROM research_proposals WHERE id=? AND deleted_at IS NULL',
      [proposalId]
    );
    if (!prop) return res.status(404).json({ error: 'Proposal not found.' });

    const targetStage = resolveTarget('start_review', prop.submission_type);
    if (!canTransition(prop.submission_type, prop.stage, targetStage))
      return res.status(409).json({ error: `Cannot move from "${prop.stage}" to "${targetStage}".` });

    await db.query(
      "UPDATE research_proposals SET status='under_review', stage=?, stage_changed_at=NOW(), updated_at=NOW() WHERE id=? AND deleted_at IS NULL",
      [targetStage, proposalId]
    );
    res.json({ success: true, stage: targetStage });
  } catch (err) { next(err); }
});

module.exports = router;
