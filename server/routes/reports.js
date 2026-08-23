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
    const stage = req.query.stage       || null;

    let conds = ['rp.deleted_at IS NULL'];
    const p   = [];
    if (year)   { conds.push('YEAR(rp.created_at) = ?'); p.push(year); }
    if (dept)   { conds.push('d.name = ?');              p.push(dept); }
    if (stage)  { conds.push('rp.stage = ?');            p.push(stage); }
    const w = conds.join(' AND ');

    const [[stats]] = await db.query(`
      SELECT
        COUNT(*)                        AS total,
        SUM(rp.stage='approved')       AS approved,
        SUM(rp.stage='completed')      AS completed,
        SUM(rp.stage='ongoing')        AS ongoing,
        SUM(rp.stage='submitted')      AS submitted,
        SUM(rp.stage='research_hearing') AS research_hearing,
        SUM(rp.stage='in_house_review')  AS in_house_review,
        SUM(rp.stage='rejected')       AS rejected,
        ROUND(AVG(NULLIF(rp.budget,0))) AS avg_budget,
        ROUND(
          100.0 * SUM(rp.stage IN('approved','completed','ongoing'))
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

    // What the panel is actually producing. Scoped by the same filters via a
    // join back onto the filtered proposal set, so a year or department
    // filter narrows the review numbers too.
    const [[review]] = await db.query(`
      SELECT
        ROUND(AVG(panel.panel_score), 2) AS avg_panel_score,
        ROUND(AVG(panel.reviewer_count), 2) AS avg_reviewers_per_panel,
        ROUND(AVG(panel.turnaround_days), 1) AS avg_review_turnaround_days
      FROM (
        SELECT r.proposal_id,
               AVG(r.total_score) AS panel_score,
               COUNT(*) AS reviewer_count,
               AVG(DATEDIFF(a.submitted_at, a.assigned_at)) AS turnaround_days
          FROM reviews r
          JOIN review_assignments a ON a.id = r.assignment_id
          JOIN research_proposals rp ON rp.id = r.proposal_id
          JOIN faculty i ON rp.instructor_id = i.id
          JOIN departments d ON i.department_id = d.id
         WHERE r.is_panel_decision = 0 AND r.total_score IS NOT NULL AND ${w}
         GROUP BY r.proposal_id
      ) panel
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
      review: review,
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
    const stage = req.query.stage       || null;

    let conds = ['rp.deleted_at IS NULL'];
    const p   = [];
    if (year)   { conds.push('YEAR(rp.created_at) = ?'); p.push(year); }
    if (dept)   { conds.push('d.name = ?');              p.push(dept); }
    if (stage)  { conds.push('rp.stage = ?');            p.push(stage); }
    const extra = conds.length ? 'AND ' + conds.join(' AND ') : '';

    const [rows] = await db.query(`
      SELECT d.name AS department,
             COUNT(rp.id)                                   AS total,
             SUM(rp.stage='completed')                     AS completed,
             SUM(rp.stage='approved')                      AS approved,
             SUM(rp.stage IN('submitted','research_hearing','in_house_review'))  AS pending,
             ROUND(100.0 * SUM(rp.stage='completed') / NULLIF(COUNT(rp.id),0), 1) AS rate,
             SUM(NULLIF(rp.budget,0))                       AS total_budget
      FROM departments d
      LEFT JOIN faculty i  ON i.department_id = d.id
      LEFT JOIN research_proposals rp ON rp.instructor_id = i.id ${extra}
      GROUP BY d.id ORDER BY total DESC
    `, p);
    res.json(rows);
  } catch (err) { next(err); }
});

// GET /api/reports/by-stage
router.get('/by-stage', async (_req, res, next) => {
  try {
    const [rows] = await db.query(
      'SELECT stage, COUNT(*) AS count FROM research_proposals WHERE deleted_at IS NULL GROUP BY stage'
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
    const stage = req.query.stage       || null;

    let conds = ['rp.deleted_at IS NULL'];
    const p   = [];
    if (year)   { conds.push('YEAR(rp.created_at) = ?'); p.push(year); }
    if (dept)   { conds.push('d.name = ?');              p.push(dept); }
    if (stage)  { conds.push('rp.stage = ?');            p.push(stage); }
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

    const stalledConds = [...conds, "rp.stage IN ('submitted','research_hearing','in_house_review')", 'rp.submitted_at IS NOT NULL'];
    const stalledWhere = stalledConds.join(' AND ');
    const [stalled] = await db.query(`
      SELECT
        rp.id, rp.title, rp.stage,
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
        stage: r.stage,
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
    const stage = req.query.stage       || null;

    let conds = ['rp.deleted_at IS NULL'];
    const p   = [];
    if (year)   { conds.push('YEAR(rp.created_at) = ?'); p.push(year); }
    if (dept)   { conds.push('d.name = ?');              p.push(dept); }
    if (stage)  { conds.push('rp.stage = ?');            p.push(stage); }
    const w = conds.join(' AND ');

    const [[summary]] = await db.query(`
      SELECT
        COUNT(*)                        AS total,
        ROUND(
          100.0 * SUM(rp.stage IN('approved','completed','ongoing'))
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
             SUM(rp.stage='completed')                     AS completed,
             SUM(rp.stage='approved')                       AS approved,
             SUM(rp.stage IN('submitted','research_hearing','in_house_review'))  AS pending,
             ROUND(100.0 * SUM(rp.stage='completed') / NULLIF(COUNT(rp.id),0), 1) AS rate,
             SUM(NULLIF(rp.budget,0))                       AS total_budget
      FROM departments d
      LEFT JOIN faculty i  ON i.department_id = d.id
      LEFT JOIN research_proposals rp ON rp.instructor_id = i.id ${deptExtra}
      GROUP BY d.id ORDER BY total DESC
    `, p);

    const [proposals] = await db.query(`
      SELECT
        rp.title, rp.stage, rp.budget, rp.funding_source,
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
      { header: 'Stage', key: 'stage', width: 18 },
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
      stage: r.stage,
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

// GET /api/reports/reviewer-load — assignments per reviewer.
// Panel workload is invisible otherwise: without this a chair cannot see that
// the same two people are carrying every hearing, which is the report a
// research office actually asks for.
router.get('/reviewer-load', requireRole('admin', 'coordinator'), async (req, res, next) => {
  try {
    const [rows] = await db.query(`
      SELECT u.id AS reviewer_id,
             COALESCE(NULLIF(TRIM(CONCAT(COALESCE(f.first_name,''),' ',COALESCE(f.last_name,''))),''), u.email) AS reviewer,
             u.role,
             d.name AS department,
             COUNT(*) AS assigned,
             SUM(a.status = 'submitted') AS submitted,
             SUM(a.status = 'pending')   AS pending,
             SUM(a.status = 'declined')  AS declined,
             SUM(a.status = 'pending' AND a.due_date IS NOT NULL AND a.due_date < CURDATE()) AS overdue,
             ROUND(AVG(CASE WHEN a.status = 'submitted'
                            THEN DATEDIFF(a.submitted_at, a.assigned_at) END), 1) AS avg_turnaround_days,
             ROUND(AVG(r.total_score), 2) AS avg_score_given
        FROM review_assignments a
        JOIN users u ON u.id = a.reviewer_id
        LEFT JOIN faculty f ON f.user_id = u.id
        LEFT JOIN departments d ON d.id = f.department_id
        LEFT JOIN reviews r ON r.assignment_id = a.id
       GROUP BY u.id, reviewer, u.role, d.name
       ORDER BY assigned DESC, reviewer
    `);

    res.json({
      reviewers: rows.map(r => ({
        ...r,
        assigned:  Number(r.assigned),
        submitted: Number(r.submitted),
        pending:   Number(r.pending),
        declined:  Number(r.declined),
        overdue:   Number(r.overdue),
        avg_turnaround_days: r.avg_turnaround_days === null ? null : Number(r.avg_turnaround_days),
        avg_score_given:     r.avg_score_given === null ? null : Number(r.avg_score_given),
      })),
    });
  } catch (err) { next(err); }
});

module.exports = router;
