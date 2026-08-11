const router = require('express').Router();
const db     = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { requireRole }  = require('../middleware/roles');
const { parseId } = require('../utils/parseId');

router.use(verifyToken, requireRole('admin', 'coordinator'));

// GET /api/reviews — pending proposals panel
router.get('/', async (req, res, next) => {
  try {
    const filter = req.query.filter || 'all';
    let statusWhere = "rp.status IN ('submitted','under_review')";
    if (filter === 'submitted')    statusWhere = "rp.status = 'submitted'";
    if (filter === 'under_review') statusWhere = "rp.status = 'under_review'";

    const [proposals] = await db.query(
      `SELECT rp.*, i.first_name, i.last_name, d.name AS department
       FROM research_proposals rp
       JOIN instructors i ON rp.instructor_id = i.id
       JOIN departments d ON i.department_id  = d.id
       WHERE ${statusWhere} AND rp.deleted_at IS NULL
       ORDER BY rp.submitted_at ASC`
    );

    const [[counts]] = await db.query(
      `SELECT
         SUM(status IN ('submitted','under_review')) AS all_count,
         SUM(status = 'submitted')                  AS submitted_count,
         SUM(status = 'under_review')               AS under_review_count
       FROM research_proposals WHERE deleted_at IS NULL`
    );

    res.json({ proposals, counts });
  } catch (err) { next(err); }
});

// POST /api/reviews — submit review decision
router.post('/', async (req, res, next) => {
  try {
    const { proposal_id, decision, comments } = req.body;
    if (!proposal_id || !decision || !comments)
      return res.status(400).json({ error: 'proposal_id, decision, and comments are required.' });

    const valid = ['approve','revise','reject'];
    if (!valid.includes(decision))
      return res.status(400).json({ error: 'Invalid decision.' });

    const statusMap  = { approve:'approved', revise:'revision', reject:'rejected' };
    const newStatus  = statusMap[decision];
    const approvedAt = decision === 'approve' ? new Date() : null;

    const conn = await db.getConnection();
    await conn.beginTransaction();
    try {
      // Fetch proposal + instructor user_id
      const [[prop]] = await conn.query(
        `SELECT rp.title, i.user_id FROM research_proposals rp
         JOIN instructors i ON rp.instructor_id=i.id WHERE rp.id=?`, [proposal_id]
      );
      if (!prop) { await conn.rollback(); conn.release(); return res.status(404).json({ error: 'Proposal not found.' }); }

      await conn.query(
        'INSERT INTO reviews(proposal_id,reviewer_id,decision,comments,created_at) VALUES(?,?,?,?,NOW())',
        [proposal_id, req.user.id, decision, comments]
      );
      await conn.query(
        `UPDATE research_proposals SET status=?,
         approved_at=COALESCE(?,approved_at), updated_at=NOW() WHERE id=?`,
        [newStatus, approvedAt, proposal_id]
      );

      // Notification
      const notifMsgs = {
        approve: { title:'Proposal Approved!',     icon:'fa-check-circle' },
        revise:  { title:'Revision Requested',     icon:'fa-exclamation-triangle' },
        reject:  { title:'Proposal Rejected',      icon:'fa-times-circle' },
      };
      await conn.query(
        'INSERT INTO notifications(user_id,title,message,icon,link,created_at) VALUES(?,?,?,?,?,NOW())',
        [prop.user_id, notifMsgs[decision].title,
         `Your proposal "${prop.title.substring(0,60)}" — ${notifMsgs[decision].title.toLowerCase()}.`,
         notifMsgs[decision].icon,
         `/proposals/${proposal_id}`]
      );

      await conn.commit(); conn.release();
      res.json({ message: { approve:'Proposal approved!', revise:'Revision requested.', reject:'Proposal rejected.' }[decision] });
    } catch (e) { await conn.rollback(); conn.release(); throw e; }
  } catch (err) { next(err); }
});

// PATCH /api/reviews/:proposalId/mark — mark as under_review
router.patch('/:proposalId/mark', async (req, res, next) => {
  try {
    const proposalId = parseId(req, res, 'proposalId');
    if (proposalId === null) return;
    await db.query(
      "UPDATE research_proposals SET status='under_review', updated_at=NOW() WHERE id=? AND status='submitted' AND deleted_at IS NULL",
      [proposalId]
    );
    res.json({ success: true });
  } catch (err) { next(err); }
});

module.exports = router;
