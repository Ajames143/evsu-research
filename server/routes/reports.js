const router = require('express').Router();
const db     = require('../config/db');
const { verifyToken }  = require('../middleware/auth');
const { requireRole }  = require('../middleware/roles');

router.use(verifyToken, requireRole('admin', 'coordinator'));

// GET /api/reports/stats
router.get('/stats', async (req, res, next) => {
  try {
    const year   = req.query.year       || null;
    const dept   = req.query.department || null;
    const status = req.query.status     || null;

    let conds = ['rp.deleted_at IS NULL'];
    const p   = [];
    if (year)   { conds.push('YEAR(rp.created_at) = ?'); p.push(year); }
    if (dept)   { conds.push('d.name = ?');              p.push(dept); }
    if (status) { conds.push('rp.status = ?');           p.push(status); }
    const w = conds.join(' AND ');

    const [[stats]] = await db.query(`
      SELECT
        COUNT(*)                        AS total,
        SUM(rp.status='approved')       AS approved,
        SUM(rp.status='completed')      AS completed,
        SUM(rp.status='ongoing')        AS ongoing,
        SUM(rp.status='submitted')      AS submitted,
        SUM(rp.status='under_review')   AS under_review,
        SUM(rp.status='rejected')       AS rejected,
        ROUND(AVG(NULLIF(rp.budget,0))) AS avg_budget,
        ROUND(
          100.0 * SUM(rp.status IN('approved','completed','ongoing'))
          / NULLIF(COUNT(*),0), 1
        ) AS approval_rate,
        ROUND(AVG(
          CASE WHEN rp.start_date IS NOT NULL AND rp.end_date IS NOT NULL
               THEN DATEDIFF(rp.end_date, rp.start_date) END
        )) AS avg_duration_days
      FROM research_proposals rp
      JOIN instructors i ON rp.instructor_id = i.id
      JOIN departments d ON i.department_id  = d.id
      WHERE ${w}
    `, p);

    const [[instructors]] = await db.query('SELECT COUNT(*) AS total FROM instructors');
    const [[depts]]       = await db.query('SELECT COUNT(*) AS total FROM departments');

    // Available years for dropdown
    const [years] = await db.query(
      'SELECT DISTINCT YEAR(created_at) AS yr FROM research_proposals WHERE deleted_at IS NULL ORDER BY yr DESC'
    );

    // Available departments
    const [departments] = await db.query('SELECT name FROM departments ORDER BY name');

    res.json({
      proposals: stats,
      total_instructors: instructors.total,
      total_departments: depts.total,
      years: years.map(r => r.yr),
      departments: departments.map(r => r.name),
    });
  } catch (err) { next(err); }
});

// GET /api/reports/by-department
router.get('/by-department', async (req, res, next) => {
  try {
    const year   = req.query.year       || null;
    const dept   = req.query.department || null;
    const status = req.query.status     || null;

    let conds = ['rp.deleted_at IS NULL'];
    const p   = [];
    if (year)   { conds.push('YEAR(rp.created_at) = ?'); p.push(year); }
    if (dept)   { conds.push('d.name = ?');              p.push(dept); }
    if (status) { conds.push('rp.status = ?');           p.push(status); }
    const extra = conds.length ? 'AND ' + conds.join(' AND ') : '';

    const [rows] = await db.query(`
      SELECT d.name AS department,
             COUNT(rp.id)                                   AS total,
             SUM(rp.status='completed')                     AS completed,
             SUM(rp.status='approved')                      AS approved,
             SUM(rp.status IN('submitted','under_review'))  AS pending,
             ROUND(100.0 * SUM(rp.status='completed') / NULLIF(COUNT(rp.id),0), 1) AS rate,
             SUM(NULLIF(rp.budget,0))                       AS total_budget
      FROM departments d
      LEFT JOIN instructors i  ON i.department_id = d.id
      LEFT JOIN research_proposals rp ON rp.instructor_id = i.id ${extra}
      GROUP BY d.id ORDER BY total DESC
    `, p);
    res.json(rows);
  } catch (err) { next(err); }
});

// GET /api/reports/by-status
router.get('/by-status', async (_req, res, next) => {
  try {
    const [rows] = await db.query(
      'SELECT status, COUNT(*) AS count FROM research_proposals WHERE deleted_at IS NULL GROUP BY status'
    );
    res.json(rows);
  } catch (err) { next(err); }
});

// GET /api/reports/monthly-trend
router.get('/monthly-trend', async (req, res, next) => {
  try {
    const year = req.query.year || new Date().getFullYear();
    const [rows] = await db.query(`
      SELECT MONTH(created_at) AS month, COUNT(*) AS submissions
      FROM research_proposals
      WHERE deleted_at IS NULL AND YEAR(created_at) = ?
      GROUP BY month ORDER BY month
    `, [year]);

    // Fill all 12 months
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const filled = months.map((label, i) => {
      const found = rows.find(r => Number(r.month) === i + 1);
      return { label, submissions: found ? Number(found.submissions) : 0 };
    });
    res.json(filled);
  } catch (err) { next(err); }
});

// GET /api/reports/budget-distribution
router.get('/budget-distribution', async (_req, res, next) => {
  try {
    const [rows] = await db.query(`
      SELECT
        SUM(budget > 0 AND budget < 100000)           AS below_100k,
        SUM(budget >= 100000 AND budget < 200000)     AS b100k_200k,
        SUM(budget >= 200000 AND budget < 500000)     AS b200k_500k,
        SUM(budget >= 500000)                         AS above_500k
      FROM research_proposals WHERE deleted_at IS NULL
    `);
    res.json(rows[0]);
  } catch (err) { next(err); }
});

// GET /api/reports/by-year
router.get('/by-year', async (_req, res, next) => {
  try {
    const [rows] = await db.query(
      'SELECT YEAR(created_at) AS year, COUNT(*) AS count FROM research_proposals WHERE deleted_at IS NULL GROUP BY year ORDER BY year DESC'
    );
    res.json(rows);
  } catch (err) { next(err); }
});

// GET /api/reports/export-csv
router.get('/export-csv', async (req, res, next) => {
  try {
    const year   = req.query.year       || null;
    const dept   = req.query.department || null;
    const status = req.query.status     || null;

    let conds = ['rp.deleted_at IS NULL'];
    const p   = [];
    if (year)   { conds.push('YEAR(rp.created_at) = ?'); p.push(year); }
    if (dept)   { conds.push('d.name = ?');              p.push(dept); }
    if (status) { conds.push('rp.status = ?');           p.push(status); }
    const w = conds.join(' AND ');

    const [rows] = await db.query(`
      SELECT
        rp.title,
        rp.status,
        rp.budget,
        rp.funding_source,
        rp.start_date,
        rp.end_date,
        rp.created_at,
        rp.submitted_at,
        rp.approved_at,
        u.first_name,
        u.last_name,
        d.name AS department
      FROM research_proposals rp
      JOIN instructors i ON rp.instructor_id = i.id
      JOIN users u ON i.user_id = u.id
      JOIN departments d ON i.department_id = d.id
      WHERE ${w}
      ORDER BY rp.created_at DESC
    `, p);

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="proposals-report.csv"');

    const headers = ['Title', 'Instructor', 'Department', 'Status', 'Budget', 'Funding Source', 'Created At', 'Submitted At', 'Approved At', 'Start Date', 'End Date'];
    const NEWLINE = String.fromCharCode(10);
    let csvStr = headers.join(',') + NEWLINE;

    const escapeCsv = (str) => {
      if (str === null || str === undefined) return '';
      const s = String(str).replace(/"/g, '""');
      return `"${s}"`;
    };

    rows.forEach(r => {
      const instructorName = [r.first_name, r.last_name].filter(Boolean).join(' ');
      const row = [
        escapeCsv(r.title),
        escapeCsv(instructorName),
        escapeCsv(r.department),
        escapeCsv(r.status),
        escapeCsv(r.budget),
        escapeCsv(r.funding_source),
        escapeCsv(r.created_at ? new Date(r.created_at).toISOString().split('T')[0] : ''),
        escapeCsv(r.submitted_at ? new Date(r.submitted_at).toISOString().split('T')[0] : ''),
        escapeCsv(r.approved_at ? new Date(r.approved_at).toISOString().split('T')[0] : ''),
        escapeCsv(r.start_date ? new Date(r.start_date).toISOString().split('T')[0] : ''),
        escapeCsv(r.end_date ? new Date(r.end_date).toISOString().split('T')[0] : ''),
      ];
      csvStr += row.join(',') + NEWLINE;
    });

    res.send(csvStr);
  } catch (err) { next(err); }
});

module.exports = router;
