const router = require('express').Router();
const db     = require('../config/db');
const { verifyToken } = require('../middleware/auth');

router.use(verifyToken);

// GET /api/dashboard/stats
router.get('/stats', async (req, res, next) => {
  try {
    const { role, instructor_id } = req.user;
    const isInstructor = role === 'instructor';

    // Build scoped WHERE with parameterized queries
    const scopeParams = [];
    let scopeWhere = 'WHERE rp.deleted_at IS NULL';
    if (isInstructor && instructor_id) {
      scopeWhere += ' AND rp.instructor_id = ?';
      scopeParams.push(instructor_id);
    }

    // Core counts
    const [[totRow]]   = await db.query(`SELECT COUNT(*) AS total FROM research_proposals rp ${scopeWhere}`, scopeParams);
    const [statusRows] = await db.query(`SELECT status, COUNT(*) AS count FROM research_proposals rp ${scopeWhere} GROUP BY status`, scopeParams);

    // Recent proposals with instructor avatar initials
    const [recentRows] = await db.query(`
      SELECT rp.id, rp.title, rp.status, rp.submitted_at, rp.created_at,
             i.id AS instructor_id, i.first_name, i.last_name, i.photo,
             d.name AS department
      FROM research_proposals rp
      JOIN instructors i ON rp.instructor_id = i.id
      JOIN departments d ON i.department_id  = d.id
      ${scopeWhere} ORDER BY rp.created_at DESC LIMIT 10
    `, scopeParams);

    // Monthly trend: submitted vs completed per month for requested year
    const currentYear = new Date().getFullYear();
    const rawYear = parseInt(req.query.year, 10);
    const year = (!isNaN(rawYear) && rawYear >= 2000 && rawYear <= currentYear + 1)
      ? rawYear
      : currentYear;

    const monthParams = [year];
    let monthScope = '';
    if (isInstructor && instructor_id) {
      monthScope = 'AND rp.instructor_id = ?';
      monthParams.push(instructor_id);
    }

    const [monthlyRows] = await db.query(`
      SELECT
        MONTH(rp.created_at) AS month,
        SUM(CASE WHEN rp.status IN ('submitted','under_review','approved','ongoing','completed','revision') THEN 1 ELSE 0 END) AS submitted,
        SUM(CASE WHEN rp.status = 'completed' THEN 1 ELSE 0 END) AS completed
      FROM research_proposals rp
      WHERE YEAR(rp.created_at) = ? AND rp.deleted_at IS NULL ${monthScope}
      GROUP BY MONTH(rp.created_at)
      ORDER BY month
    `, monthParams);


    let pendingReviews = 0, totalInstructors = 0;
    if (!isInstructor) {
      const [[{ pending }]] = await db.query(
        "SELECT COUNT(*) AS pending FROM research_proposals WHERE status IN ('submitted','under_review') AND deleted_at IS NULL"
      );
      pendingReviews = pending;
      const [[{ count }]] = await db.query('SELECT COUNT(*) AS count FROM instructors');
      totalInstructors = count;
    }

    const statusMap = Object.fromEntries(statusRows.map(r => [r.status, Number(r.count)]));

    // Build full 12-month array
    const monthMap = Object.fromEntries(monthlyRows.map(r => [r.month, r]));
    const monthly_trend = Array.from({ length: 12 }, (_, i) => ({
      month: i + 1,
      submitted: Number(monthMap[i + 1]?.submitted || 0),
      completed: Number(monthMap[i + 1]?.completed || 0),
    }));

    res.json({
      stats: {
        total_proposals:   Number(totRow.total),
        pending_reviews:   pendingReviews,
        total_instructors: totalInstructors,
        approved:  statusMap.approved  || 0,
        ongoing:   statusMap.ongoing   || 0,
        completed: statusMap.completed || 0,
        submitted: statusMap.submitted || 0,
        revision:  statusMap.revision  || 0,
        rejected:  statusMap.rejected  || 0,
        draft:     statusMap.draft     || 0,
      },
      status_chart:     statusRows.map(r => ({ ...r, count: Number(r.count) })),
      recent_proposals: recentRows,
      monthly_trend,
      year,
    });
  } catch (err) { next(err); }
});

module.exports = router;
