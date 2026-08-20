const router  = require('express').Router();
const ExcelJS = require('exceljs');
const db      = require('../config/db');
const { verifyToken }  = require('../middleware/auth');
const { requireRole }  = require('../middleware/roles');

const STALLED_THRESHOLD_DAYS = 14;

/**
 * Neutralise spreadsheet formula injection.
 *
 * Excel and LibreOffice evaluate any cell whose text starts with =, +, - or @
 * as a formula. Proposal titles, instructor names, departments and funding
 * sources are user-controlled free text, so a title of
 * `=HYPERLINK("http://evil","Click")` (or a DDE payload) became live content
 * the moment a coordinator opened the export. Prefixing an apostrophe forces
 * the cell to text; Excel does not display it.
 */
function safeCell(value) {
  if (typeof value !== 'string') return value;
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

router.use(verifyToken, requireRole('admin', 'coordinator', 'staff', 'director'));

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
      JOIN faculty i ON rp.instructor_id = i.id
      JOIN departments d ON i.department_id  = d.id
      WHERE ${w}
    `, p);

    const [[faculty]] = await db.query('SELECT COUNT(*) AS total FROM faculty');
    const [[depts]]       = await db.query('SELECT COUNT(*) AS total FROM departments');

    // Available years for dropdown
    const [years] = await db.query(
      'SELECT DISTINCT YEAR(created_at) AS yr FROM research_proposals WHERE deleted_at IS NULL ORDER BY yr DESC'
    );

    // Available departments
    const [departments] = await db.query('SELECT name FROM departments ORDER BY name');

    res.json({
      proposals: stats,
      total_faculty: faculty.total,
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
      LEFT JOIN faculty i  ON i.department_id = d.id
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

// GET /api/reports/turnaround
router.get('/turnaround', async (req, res, next) => {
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

    const [[durations]] = await db.query(`
      SELECT
        ROUND(AVG(
          CASE WHEN rp.submitted_at IS NOT NULL AND rp.approved_at IS NOT NULL
               THEN DATEDIFF(rp.approved_at, rp.submitted_at) END
        )) AS avg_review_days,
        ROUND(AVG(
          CASE WHEN rp.approved_at IS NOT NULL AND rp.end_date IS NOT NULL
               THEN DATEDIFF(rp.end_date, rp.approved_at) END
        )) AS avg_completion_days
      FROM research_proposals rp
      JOIN faculty i ON rp.instructor_id = i.id
      JOIN departments d ON i.department_id  = d.id
      WHERE ${w}
    `, p);

    const stalledConds = [...conds, "rp.status IN ('submitted','under_review')", 'rp.submitted_at IS NOT NULL'];
    const stalledWhere = stalledConds.join(' AND ');
    const [stalled] = await db.query(`
      SELECT
        rp.id, rp.title, rp.status,
        i.first_name, i.last_name,
        d.name AS department,
        DATEDIFF(NOW(), rp.submitted_at) AS days_pending
      FROM research_proposals rp
      JOIN faculty i ON rp.instructor_id = i.id
      JOIN departments d ON i.department_id = d.id
      WHERE ${stalledWhere} AND DATEDIFF(NOW(), rp.submitted_at) > ?
      ORDER BY days_pending DESC
      LIMIT 20
    `, [...p, STALLED_THRESHOLD_DAYS]);

    res.json({
      avg_review_days: durations.avg_review_days,
      avg_completion_days: durations.avg_completion_days,
      stalled_threshold_days: STALLED_THRESHOLD_DAYS,
      stalled: stalled.map(r => ({
        id: r.id,
        title: r.title,
        status: r.status,
        instructor: [r.first_name, r.last_name].filter(Boolean).join(' '),
        department: r.department,
        days_pending: Number(r.days_pending),
      })),
    });
  } catch (err) { next(err); }
});

// GET /api/reports/export-excel
router.get('/export-excel', async (req, res, next) => {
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

    const [[summary]] = await db.query(`
      SELECT
        COUNT(*)                        AS total,
        ROUND(
          100.0 * SUM(rp.status IN('approved','completed','ongoing'))
          / NULLIF(COUNT(*),0), 1
        ) AS approval_rate,
        ROUND(AVG(NULLIF(rp.budget,0))) AS avg_budget,
        ROUND(AVG(
          CASE WHEN rp.start_date IS NOT NULL AND rp.end_date IS NOT NULL
               THEN DATEDIFF(rp.end_date, rp.start_date) END
        )) AS avg_duration_days,
        ROUND(AVG(
          CASE WHEN rp.submitted_at IS NOT NULL AND rp.approved_at IS NOT NULL
               THEN DATEDIFF(rp.approved_at, rp.submitted_at) END
        )) AS avg_review_days,
        ROUND(AVG(
          CASE WHEN rp.approved_at IS NOT NULL AND rp.end_date IS NOT NULL
               THEN DATEDIFF(rp.end_date, rp.approved_at) END
        )) AS avg_completion_days
      FROM research_proposals rp
      JOIN faculty i ON rp.instructor_id = i.id
      JOIN departments d ON i.department_id  = d.id
      WHERE ${w}
    `, p);

    const deptExtra = 'AND ' + conds.join(' AND ');
    const [byDepartment] = await db.query(`
      SELECT d.name AS department,
             COUNT(rp.id)                                   AS total,
             SUM(rp.status='completed')                     AS completed,
             SUM(rp.status='approved')                       AS approved,
             SUM(rp.status IN('submitted','under_review'))  AS pending,
             ROUND(100.0 * SUM(rp.status='completed') / NULLIF(COUNT(rp.id),0), 1) AS rate,
             SUM(NULLIF(rp.budget,0))                       AS total_budget
      FROM departments d
      LEFT JOIN faculty i  ON i.department_id = d.id
      LEFT JOIN research_proposals rp ON rp.instructor_id = i.id ${deptExtra}
      GROUP BY d.id ORDER BY total DESC
    `, p);

    const [proposals] = await db.query(`
      SELECT
        rp.title, rp.status, rp.budget, rp.funding_source,
        rp.start_date, rp.end_date, rp.created_at, rp.submitted_at, rp.approved_at,
        i.first_name, i.last_name,
        d.name AS department
      FROM research_proposals rp
      JOIN faculty i ON rp.instructor_id = i.id
      JOIN departments d ON i.department_id = d.id
      WHERE ${w}
      ORDER BY rp.created_at DESC
    `, p);

    const fmtDate = (v) => v ? new Date(v).toISOString().split('T')[0] : '';

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'EVSU RMEIMS';
    workbook.created = new Date();

    const summarySheet = workbook.addWorksheet('Summary');
    summarySheet.columns = [
      { header: 'Metric', key: 'metric', width: 28 },
      { header: 'Value', key: 'value', width: 18 },
    ];
    summarySheet.addRows([
      { metric: 'Total Proposals', value: summary.total },
      { metric: 'Approval Rate (%)', value: summary.approval_rate },
      { metric: 'Avg. Budget', value: summary.avg_budget },
      { metric: 'Avg. Duration (days)', value: summary.avg_duration_days },
      { metric: 'Avg. Review Time (days)', value: summary.avg_review_days },
      { metric: 'Avg. Completion Time (days)', value: summary.avg_completion_days },
    ]);
    summarySheet.getRow(1).font = { bold: true };

    const deptSheet = workbook.addWorksheet('By Department');
    deptSheet.columns = [
      { header: 'Department', key: 'department', width: 28 },
      { header: 'Total', key: 'total', width: 10 },
      { header: 'Completed', key: 'completed', width: 12 },
      { header: 'Approved', key: 'approved', width: 12 },
      { header: 'Pending', key: 'pending', width: 10 },
      { header: 'Completion Rate (%)', key: 'rate', width: 18 },
      { header: 'Total Budget', key: 'total_budget', width: 16 },
    ];
    deptSheet.addRows(byDepartment.map(r => ({ ...r, department: safeCell(r.department) })));
    deptSheet.getRow(1).font = { bold: true };

    const proposalsSheet = workbook.addWorksheet('Proposals');
    proposalsSheet.columns = [
      { header: 'Title', key: 'title', width: 40 },
      { header: 'Instructor', key: 'instructor', width: 22 },
      { header: 'Department', key: 'department', width: 24 },
      { header: 'Status', key: 'status', width: 14 },
      { header: 'Budget', key: 'budget', width: 14 },
      { header: 'Funding Source', key: 'funding_source', width: 18 },
      { header: 'Created At', key: 'created_at', width: 14 },
      { header: 'Submitted At', key: 'submitted_at', width: 14 },
      { header: 'Approved At', key: 'approved_at', width: 14 },
      { header: 'Start Date', key: 'start_date', width: 14 },
      { header: 'End Date', key: 'end_date', width: 14 },
    ];
    proposalsSheet.addRows(proposals.map(r => ({
      title: safeCell(r.title),
      instructor: safeCell([r.first_name, r.last_name].filter(Boolean).join(' ')),
      department: safeCell(r.department),
      status: r.status,
      budget: r.budget,
      funding_source: safeCell(r.funding_source),
      created_at: fmtDate(r.created_at),
      submitted_at: fmtDate(r.submitted_at),
      approved_at: fmtDate(r.approved_at),
      start_date: fmtDate(r.start_date),
      end_date: fmtDate(r.end_date),
    })));
    proposalsSheet.getRow(1).font = { bold: true };

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="proposals-report.xlsx"');
    await workbook.xlsx.write(res);
    res.end();
  } catch (err) { next(err); }
});

module.exports = router;
