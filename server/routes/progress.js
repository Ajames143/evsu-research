const router = require('express').Router();
const db     = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { isScoped, scopedInstructorId } = require('../utils/scope');
const { strictLimiter } = require('../middleware/rateLimiter');
const { requireRole } = require('../middleware/roles');

router.use(verifyToken);

// GET /api/progress — progress updates (scoped by role)
router.get('/', async (req, res, next) => {
  try {
    const proposal_id = req.query.proposal_id;
    const page      = Math.max(1, parseInt(req.query.page) || 1);
    const perPage   = Math.min(parseInt(req.query.per_page) || 20, 100);
    const offset    = (page - 1) * perPage;

    let where  = '';
    const params = [];
    if (proposal_id) {
      if (isScoped(req.user)) {
        // Faculty may only view progress for a proposal they own, even
        // when filtering by a specific proposal_id.
        where = 'WHERE pu.proposal_id = ? AND rp.instructor_id = ?';
        params.push(proposal_id, scopedInstructorId(req.user));
      } else {
        where = 'WHERE pu.proposal_id = ?';
        params.push(proposal_id);
      }
    } else if (isScoped(req.user)) {
      where = 'WHERE rp.instructor_id = ?';
      params.push(scopedInstructorId(req.user));
    }

    const [[{ total }]] = await db.query(
      `SELECT COUNT(*) AS total
       FROM progress_updates pu
       JOIN research_proposals rp ON pu.proposal_id = rp.id
       JOIN faculty i ON rp.instructor_id = i.id
       ${where}`,
      params
    );
    const [rows] = await db.query(
      `SELECT pu.*, rp.title AS proposal_title, i.first_name, i.last_name
       FROM progress_updates pu
       JOIN research_proposals rp ON pu.proposal_id = rp.id
       JOIN faculty i ON rp.instructor_id = i.id
       ${where}
       ORDER BY pu.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );
    res.json({
      data: rows,
      meta: { total, page, per_page: perPage, last_page: Math.ceil(total / perPage) },
    });
  } catch (err) { next(err); }
});

// POST /api/progress — add progress update
router.post('/', requireRole('faculty', 'admin', 'coordinator'), strictLimiter, async (req, res, next) => {
  try {
    const { proposal_id, milestone, percentage, remarks } = req.body;
    if (!proposal_id || !milestone || percentage === undefined)
      return res.status(400).json({ error: 'proposal_id, milestone, and percentage are required.' });

    // Ownership check for faculty
    if (req.user.role === 'faculty') {
      const [own] = await db.query(
        'SELECT id FROM research_proposals WHERE id = ? AND instructor_id = ? AND deleted_at IS NULL',
        [proposal_id, req.user.instructor_id]
      );
      if (!own.length) return res.status(403).json({ error: 'You can only add progress updates to your own proposals.' });
    }

    const pct = Math.min(100, Math.max(0, parseInt(percentage)));

    const conn = await db.getConnection();
    await conn.beginTransaction();
    try {
      await conn.query(
        'INSERT INTO progress_updates(proposal_id,milestone,percentage,remarks,created_at) VALUES(?,?,?,?,NOW())',
        [proposal_id, milestone, pct, remarks||null]
      );
      // Take the highest reported figure rather than the most recent one: a
      // progress bar that jumps backwards because someone logged an earlier
      // milestone late reads as data loss to the researcher.
      await conn.query(
        'UPDATE research_proposals SET progress_percent=GREATEST(COALESCE(progress_percent,0), ?), updated_at=NOW() WHERE id=?',
        [pct, proposal_id]
      );
      await conn.commit(); conn.release();
      res.status(201).json({ message: 'Progress update saved.' });
    } catch (e) { await conn.rollback(); conn.release(); throw e; }
  } catch (err) { next(err); }
});

module.exports = router;
