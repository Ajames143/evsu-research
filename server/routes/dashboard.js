const router = require('express').Router();
const db     = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { isScoped, scopedInstructorId, OVERSIGHT_ROLES } = require('../utils/scope');
const { requireRole } = require('../middleware/roles');

// A proposal sitting in submitted/under_review longer than this is flagged as
// stalled — the same threshold the Reports turnaround view uses.
const STALLED_THRESHOLD_DAYS = 14;

router.use(verifyToken);

// GET /api/dashboard/stats
router.get('/stats', async (req, res, next) => {
  try {
    // Oversight roles see institution-wide figures; everyone else sees their own.
    // Scoping fails closed: a faculty user with no profile matches nothing
    // rather than everything (see utils/scope.js).
    const isFaculty = isScoped(req.user);

    const scopeParams = [];
    let scopeWhere = 'WHERE rp.deleted_at IS NULL';
    if (isFaculty) {
      scopeWhere += ' AND rp.instructor_id = ?';
      scopeParams.push(scopedInstructorId(req.user));
    }

    // Core counts
    const [[totRow]]   = await db.query(`SELECT COUNT(*) AS total FROM research_proposals rp ${scopeWhere}`, scopeParams);
    const [stageRows] = await db.query(`SELECT stage, COUNT(*) AS count FROM research_proposals rp ${scopeWhere} GROUP BY stage`, scopeParams);

    // Recent proposals with instructor avatar initials
    const [recentRows] = await db.query(`
      SELECT rp.id, rp.title, rp.stage, rp.submitted_at, rp.created_at,
             i.id AS instructor_id, i.first_name, i.last_name, i.photo,
             d.name AS department
      FROM research_proposals rp
      JOIN faculty i ON rp.instructor_id = i.id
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
    if (isFaculty) {
      monthScope = 'AND rp.instructor_id = ?';
      monthParams.push(scopedInstructorId(req.user));
    }

    const [monthlyRows] = await db.query(`
      SELECT
        MONTH(rp.created_at) AS month,
        SUM(CASE WHEN rp.stage <> 'draft' THEN 1 ELSE 0 END) AS submitted,
        SUM(CASE WHEN rp.stage = 'completed' THEN 1 ELSE 0 END) AS completed
      FROM research_proposals rp
      WHERE YEAR(rp.created_at) = ? AND rp.deleted_at IS NULL ${monthScope}
      GROUP BY MONTH(rp.created_at)
      ORDER BY month
    `, monthParams);


    let pendingReviews = 0, totalFaculty = 0;
    if (!isFaculty) {
      const [[{ pending }]] = await db.query(
        "SELECT COUNT(*) AS pending FROM research_proposals WHERE stage IN ('submitted','research_hearing','in_house_review') AND deleted_at IS NULL"
      );
      pendingReviews = pending;
      const [[{ count }]] = await db.query('SELECT COUNT(*) AS count FROM faculty');
      totalFaculty = count;
    }

    const stageMap = Object.fromEntries(stageRows.map(r => [r.stage, Number(r.count)]));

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
        total_faculty: totalFaculty,
        approved:  stageMap.approved  || 0,
        ongoing:   stageMap.ongoing   || 0,
        completed: stageMap.completed || 0,
        submitted: stageMap.submitted || 0,
        revision:  stageMap.revision  || 0,
        rejected:  stageMap.rejected  || 0,
        draft:     stageMap.draft     || 0,
        // The two review tracks, kept apart — 'under_review' could never tell
        // a Research Hearing from an In-House Review.
        research_hearing: stageMap.research_hearing || 0,
        in_house_review:  stageMap.in_house_review  || 0,
      },
      stage_chart:      stageRows.map(r => ({ ...r, count: Number(r.count) })),
      recent_proposals: recentRows,
      monthly_trend,
      year,
    });
  } catch (err) { next(err); }
});


/**
 * GET /api/dashboard/analytics
 *
 * Institution-wide operational analytics for the admin dashboard. Everything
 * here answers "what needs attention right now", which is deliberately
 * different from /api/reports (historical, filterable, exportable).
 *
 * Oversight roles only — the figures are unscoped by design, so a faculty user
 * must never reach this route.
 */
router.get('/analytics', requireRole(...OVERSIGHT_ROLES), async (req, res, next) => {
  try {
    const currentYear = new Date().getFullYear();
    const rawYear = parseInt(req.query.year, 10);
    const year = (!isNaN(rawYear) && rawYear >= 2000 && rawYear <= currentYear + 1)
      ? rawYear
      : currentYear;

    const [
      [[funnel]],
      [[turnaround]],
      [[budget]],
      [[participation]],
      [[outputs]],
      [deptRows],
      [budgetCatRows],
      [pubIndexRows],
      [topRows],
      [reviewerRows],
      [stalledRows],
      [milestoneRows],
      [ethicsRows],
    ] = await Promise.all([
      // Pipeline funnel — every proposal that has *reached* each phase, so the
      // stages read as a funnel instead of a snapshot of current status.
      db.query(`
        SELECT
          COUNT(*) AS total,
          SUM(stage <> 'draft') AS submitted,
          SUM(stage IN ('research_hearing','in_house_review','revision','approved','ongoing','completed')) AS reviewed,
          SUM(stage IN ('approved','ongoing','completed')) AS approved,
          SUM(stage IN ('ongoing','completed')) AS ongoing,
          SUM(stage = 'completed') AS completed,
          SUM(stage = 'rejected') AS rejected
        FROM research_proposals
        WHERE deleted_at IS NULL
      `),

      // Turnaround: decision speed, and length of the full research cycle.
      db.query(`
        SELECT
          ROUND(AVG(CASE WHEN submitted_at IS NOT NULL AND approved_at IS NOT NULL
                         THEN DATEDIFF(approved_at, submitted_at) END)) AS avg_decision_days,
          ROUND(AVG(CASE WHEN submitted_at IS NOT NULL AND completed_at IS NOT NULL
                         THEN DATEDIFF(completed_at, submitted_at) END)) AS avg_cycle_days
        FROM research_proposals
        WHERE deleted_at IS NULL
      `),

      // Budget utilisation. Only approved expenditures count as spent —
      // pending claims would overstate the burn rate.
      db.query(`
        SELECT
          (SELECT COALESCE(SUM(bl.allocated_amount), 0)
             FROM proposal_budget_lines bl
             JOIN research_proposals rp ON rp.id = bl.proposal_id
            WHERE bl.deleted_at IS NULL AND rp.deleted_at IS NULL) AS allocated,
          (SELECT COALESCE(SUM(e.amount), 0)
             FROM proposal_expenditures e
             JOIN research_proposals rp ON rp.id = e.proposal_id
            WHERE e.deleted_at IS NULL AND rp.deleted_at IS NULL
              AND e.approval_status = 'approved') AS spent,
          (SELECT COALESCE(SUM(e.amount), 0)
             FROM proposal_expenditures e
             JOIN research_proposals rp ON rp.id = e.proposal_id
            WHERE e.deleted_at IS NULL AND rp.deleted_at IS NULL
              AND e.approval_status = 'pending') AS pending
      `),

      // Faculty participation: how much of the roster is actually researching.
      db.query(`
        SELECT
          (SELECT COUNT(*) FROM faculty) AS total_faculty,
          (SELECT COUNT(DISTINCT instructor_id)
             FROM research_proposals
            WHERE deleted_at IS NULL AND stage <> 'draft') AS active_faculty
      `),

      // Research output for the selected year.
      db.query(`
        SELECT
          (SELECT COUNT(*) FROM publications
            WHERE deleted_at IS NULL AND publication_year = ?) AS publications,
          (SELECT COUNT(*) FROM dissemination_records
            WHERE deleted_at IS NULL AND YEAR(event_date) = ?) AS disseminations
      `, [year, year]),

      // Department scoreboard — output per department, not just raw volume.
      db.query(`
        SELECT
          d.id, d.name, d.code,
          COUNT(DISTINCT f.id) AS faculty,
          COUNT(rp.id) AS proposals,
          SUM(rp.stage IN ('approved','ongoing','completed')) AS approved,
          SUM(rp.stage = 'completed') AS completed,
          COALESCE(SUM(rp.budget), 0) AS budget
        FROM departments d
        JOIN faculty f ON f.department_id = d.id
        LEFT JOIN research_proposals rp
               ON rp.instructor_id = f.id AND rp.deleted_at IS NULL AND rp.stage <> 'draft'
        GROUP BY d.id, d.name, d.code
        HAVING proposals > 0
        ORDER BY proposals DESC
        LIMIT 8
      `),

      // Where the money is committed versus actually drawn down.
      db.query(`
        SELECT
          bl.category,
          bl.allocated_amount AS allocated,
          COALESCE((SELECT SUM(e.amount)
                      FROM proposal_expenditures e
                     WHERE e.budget_line_id = bl.id
                       AND e.deleted_at IS NULL
                       AND e.approval_status = 'approved'), 0) AS spent
        FROM proposal_budget_lines bl
        JOIN research_proposals rp ON rp.id = bl.proposal_id
        WHERE bl.deleted_at IS NULL AND rp.deleted_at IS NULL
      `),

      // index_type is a comma-separated list (a paper can be Scopus + WoS), so
      // these rows are split and tallied in JS below.
      db.query(`
        SELECT index_type, COUNT(*) AS count
        FROM publications
        WHERE deleted_at IS NULL AND publication_year = ?
        GROUP BY index_type
      `, [year]),

      // Most productive researchers.
      db.query(`
        SELECT
          f.id, f.first_name, f.last_name, f.photo,
          d.name AS department,
          COUNT(DISTINCT rp.id) AS proposals,
          COUNT(DISTINCT CASE WHEN rp.stage = 'completed' THEN rp.id END) AS completed,
          (SELECT COUNT(*) FROM publications pb
            WHERE pb.instructor_id = f.id AND pb.deleted_at IS NULL) AS publications
        FROM faculty f
        JOIN departments d ON d.id = f.department_id
        LEFT JOIN research_proposals rp
               ON rp.instructor_id = f.id AND rp.deleted_at IS NULL AND rp.stage <> 'draft'
        GROUP BY f.id, f.first_name, f.last_name, f.photo, d.name
        HAVING proposals > 0 OR publications > 0
        ORDER BY (
          COUNT(DISTINCT CASE WHEN rp.stage = 'completed' THEN rp.id END) * 3
          + COUNT(DISTINCT rp.id)
          + (SELECT COUNT(*) FROM publications pb
              WHERE pb.instructor_id = f.id AND pb.deleted_at IS NULL) * 2
        ) DESC
        LIMIT 6
      `),

      // Reviewer throughput over the last 90 days.
      db.query(`
        SELECT
          u.id, u.email,
          f.first_name, f.last_name,
          COUNT(*) AS decisions,
          SUM(r.decision IN ('approved','approve')) AS approvals,
          SUM(r.decision IN ('rejected','reject')) AS rejections,
          SUM(r.decision IN ('revision','revise','revision_required')) AS revisions
        FROM reviews r
        JOIN users u ON u.id = r.reviewer_id
        LEFT JOIN faculty f ON f.user_id = u.id
        WHERE r.created_at >= DATE_SUB(NOW(), INTERVAL 90 DAY)
        GROUP BY u.id, u.email, f.first_name, f.last_name
        ORDER BY decisions DESC
        LIMIT 6
      `),

      // ── Needs attention ──
      db.query(`
        SELECT rp.id, rp.title, rp.stage,
               f.first_name, f.last_name,
               DATEDIFF(NOW(), rp.submitted_at) AS days_pending
        FROM research_proposals rp
        JOIN faculty f ON f.id = rp.instructor_id
        WHERE rp.deleted_at IS NULL
          AND rp.stage IN ('submitted','research_hearing','in_house_review')
          AND rp.submitted_at IS NOT NULL
          AND DATEDIFF(NOW(), rp.submitted_at) > ?
        ORDER BY days_pending DESC
        LIMIT 5
      `, [STALLED_THRESHOLD_DAYS]),

      db.query(`
        SELECT m.id, m.title, m.due_date,
               rp.id AS proposal_id, rp.title AS proposal_title,
               DATEDIFF(NOW(), m.due_date) AS days_overdue
        FROM proposal_milestones m
        JOIN research_proposals rp ON rp.id = m.proposal_id
        WHERE m.deleted_at IS NULL AND rp.deleted_at IS NULL
          AND m.status <> 'completed'
          AND m.due_date IS NOT NULL AND m.due_date < CURDATE()
        ORDER BY m.due_date ASC
        LIMIT 5
      `),

      db.query(`
        SELECT er.id, er.protocol_number, er.status, er.submission_date,
               rp.id AS proposal_id, rp.title AS proposal_title,
               DATEDIFF(NOW(), er.submission_date) AS days_waiting
        FROM proposal_ethics_reviews er
        JOIN research_proposals rp ON rp.id = er.proposal_id
        WHERE rp.deleted_at IS NULL
          AND er.status IN ('pending','submitted','under_review','revision_required')
        ORDER BY er.submission_date ASC
        LIMIT 5
      `),
    ]);

    const num = (v) => Number(v || 0);
    const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);

    const decided   = num(funnel.approved) + num(funnel.rejected);
    const allocated = num(budget.allocated);
    const spent     = num(budget.spent);

    // Fold the comma-separated index_type lists into per-index totals.
    const indexTotals = {};
    for (const row of pubIndexRows) {
      const types = String(row.index_type || '').split(',').map(t => t.trim()).filter(Boolean);
      for (const t of (types.length ? types : ['non_indexed'])) {
        indexTotals[t] = (indexTotals[t] || 0) + num(row.count);
      }
    }

    // Budget lines are per-proposal rows, so the same category appears many
    // times across the institution — merge them into one bar per category.
    const catTotals = new Map();
    for (const row of budgetCatRows) {
      const key = row.category || 'Uncategorised';
      const acc = catTotals.get(key) || { category: key, allocated: 0, spent: 0 };
      acc.allocated += num(row.allocated);
      acc.spent     += num(row.spent);
      catTotals.set(key, acc);
    }

    res.json({
      year,
      kpis: {
        approval_rate:      pct(num(funnel.approved), decided),
        decided_proposals:  decided,
        completion_rate:    pct(num(funnel.completed), num(funnel.approved)),
        avg_decision_days:  turnaround.avg_decision_days === null ? null : Number(turnaround.avg_decision_days),
        avg_cycle_days:     turnaround.avg_cycle_days === null ? null : Number(turnaround.avg_cycle_days),
        budget_allocated:   allocated,
        budget_spent:       spent,
        budget_pending:     num(budget.pending),
        budget_utilization: pct(spent, allocated),
        total_faculty:      num(participation.total_faculty),
        active_faculty:     num(participation.active_faculty),
        participation_rate: pct(num(participation.active_faculty), num(participation.total_faculty)),
        publications:       num(outputs.publications),
        disseminations:     num(outputs.disseminations),
        stalled_count:      stalledRows.length,
        stalled_threshold_days: STALLED_THRESHOLD_DAYS,
      },
      funnel: [
        { key: 'submitted', label: 'Submitted', count: num(funnel.submitted) },
        { key: 'reviewed',  label: 'Reviewed',  count: num(funnel.reviewed)  },
        { key: 'approved',  label: 'Approved',  count: num(funnel.approved)  },
        { key: 'ongoing',   label: 'Ongoing',   count: num(funnel.ongoing)   },
        { key: 'completed', label: 'Completed', count: num(funnel.completed) },
      ],
      departments: deptRows.map(r => ({
        id: r.id,
        name: r.name,
        code: r.code,
        faculty:   num(r.faculty),
        proposals: num(r.proposals),
        approved:  num(r.approved),
        completed: num(r.completed),
        budget:    num(r.budget),
        completion_rate: pct(num(r.completed), num(r.proposals)),
      })),
      budget_by_category: [...catTotals.values()]
        .sort((a, b) => b.allocated - a.allocated)
        .slice(0, 6)
        .map(c => ({ ...c, utilization: pct(c.spent, c.allocated) })),
      publications_by_index: Object.entries(indexTotals)
        .map(([index_type, count]) => ({ index_type, count }))
        .sort((a, b) => b.count - a.count),
      top_researchers: topRows.map(r => ({
        id: r.id,
        first_name: r.first_name,
        last_name: r.last_name,
        photo: r.photo,
        department: r.department,
        proposals:    num(r.proposals),
        completed:    num(r.completed),
        publications: num(r.publications),
      })),
      reviewer_activity: reviewerRows.map(r => ({
        id: r.id,
        name: [r.first_name, r.last_name].filter(Boolean).join(' ') || r.email,
        decisions:  num(r.decisions),
        approvals:  num(r.approvals),
        rejections: num(r.rejections),
        revisions:  num(r.revisions),
      })),
      attention: {
        stalled: stalledRows.map(r => ({
          id: r.id,
          title: r.title,
          stage: r.stage,
          instructor: [r.first_name, r.last_name].filter(Boolean).join(' '),
          days_pending: num(r.days_pending),
        })),
        overdue_milestones: milestoneRows.map(r => ({
          id: r.id,
          title: r.title,
          due_date: r.due_date,
          proposal_id: r.proposal_id,
          proposal_title: r.proposal_title,
          days_overdue: num(r.days_overdue),
        })),
        ethics_pending: ethicsRows.map(r => ({
          id: r.id,
          protocol_number: r.protocol_number,
          status: r.status,
          proposal_id: r.proposal_id,
          proposal_title: r.proposal_title,
          days_waiting: r.days_waiting === null ? null : num(r.days_waiting),
        })),
      },
    });
  } catch (err) { next(err); }
});

module.exports = router;
