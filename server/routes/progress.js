const router = require('express').Router();
const db     = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { strictLimiter } = require('../middleware/rateLimiter');

router.use(verifyToken);

// GET /api/progress — progress updates (scoped by role)
router.get('/', async (req, res, next) => {
  try {
    const { role, instructor_id } = req.user;
    const proposal_id = req.query.proposal_id;

    let where  = '';
    const params = [];
    if (proposal_id) { where = 'WHERE pu.proposal_id = ?'; params.push(proposal_id); }
    else if (role === 'instructor' && instructor_id) {
      where = 'WHERE rp.instructor_id = ?';
      params.push(instructor_id);
    }

    const [rows] = await db.query(
      `SELECT pu.*, rp.title AS proposal_title, i.first_name, i.last_name
       FROM progress_updates pu
       JOIN research_proposals rp ON pu.proposal_id = rp.id
       JOIN instructors i ON rp.instructor_id = i.id
       ${where}
       ORDER BY pu.created_at DESC`,
      params
    );
    res.json(rows);
  } catch (err) { next(err); }
});

// POST /api/progress — add progress update
router.post('/', strictLimiter, async (req, res, next) => {
  try {
    const { proposal_id, milestone, percentage, remarks } = req.body;
    if (!proposal_id || !milestone || percentage === undefined)
      return res.status(400).json({ error: 'proposal_id, milestone, and percentage are required.' });

    // Ownership check for instructors
    if (req.user.role === 'instructor') {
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
      await conn.query(
        'UPDATE research_proposals SET progress_percent=?, updated_at=NOW() WHERE id=?',
        [pct, proposal_id]
      );
      await conn.commit(); conn.release();
      res.status(201).json({ message: 'Progress update saved.' });
    } catch (e) { await conn.rollback(); conn.release(); throw e; }
  } catch (err) { next(err); }
});

module.exports = router;
