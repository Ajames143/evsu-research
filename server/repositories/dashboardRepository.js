const { BaseRepository } = require('../data/BaseRepository');
const { countsAsDisseminated } = require('../domain/dissemination');
const { PRESENTED_DRAFT_PROPOSAL, notHearingPresentation, HAS_ACCEPTED_PAPER, COUNTED_ONCE } = require('../domain/proposalFilters');
const { HEARING_REACHED_STAGES, acceptedPaperOfProposalSql } = require('../domain/researchProgress');

/**
 * `scope` is (facultyIdExpr) => ({ sql, params }) from utils/scope orgScopeSql,
 * limiting a coordinator or executive to their campus or college (migration 085).
 */
const UNSCOPED = () => ({ sql: '1 = 1', params: [] });

/**
 * A faculty profile still on the roster: no login, or a login not deleted.
 * The same rule as the Faculty list (facultyService) and User Management, so
 * the dashboard's headcount matches both. Research rankings deliberately keep
 * a deleted account's past work, so they do not use this.
 */
const ON_ROSTER = `NOT EXISTS (SELECT 1 FROM users u WHERE u.id = f.user_id AND u.deleted_at IS NOT NULL)`;

/**
 * Dashboard reads.
 *
 * Deliberately separate from reportRepository: this answers "what needs
 * attention right now", where reports are historical, filterable and
 * exportable.
 */
class DashboardRepository extends BaseRepository {
  constructor() {
    super('research_proposals');
  }

  // ── Personal / scoped stats ───────────────────────────────────────────────

  countProposals(scopeWhere, params) {
    // One study, counted once: a proposal whose paper is accepted counts as that paper.
    return this.value(`SELECT COUNT(*) AS total FROM research_proposals rp ${scopeWhere} AND ${COUNTED_ONCE}`, params);
  }

  /**
   * Research Progress counts (domain/researchProgress.js), scoped like the rest
   * of the dashboard. The hearing proposals are gathered first as `h`, so the
   * paper subqueries can use the usual `rp` alias.
   */
  researchProgress(scopeWhere, params) {
    const stages = HEARING_REACHED_STAGES.map(() => '?').join(', ');
    // Only papers ORME accepted count, as on the Complete Papers tab.
    const paperOfHearing = acceptedPaperOfProposalSql('rp', 'h');
    return this.row(`
      SELECT
        COUNT(*) AS presented_at_hearing,
        COALESCE(SUM(EXISTS (
          SELECT 1 FROM research_proposals rp
           WHERE rp.deleted_at IS NULL AND ${paperOfHearing}
        )), 0) AS completed,
        COALESCE(SUM(EXISTS (
          SELECT 1 FROM dissemination_records dr
           WHERE dr.type = 'conference_presentation' AND dr.deleted_at IS NULL
             AND ${countsAsDisseminated('dr')}
             AND ${notHearingPresentation('dr')}
             AND (dr.proposal_id = h.id OR dr.proposal_id IN (
               SELECT rp.id FROM research_proposals rp
                WHERE rp.deleted_at IS NULL AND ${paperOfHearing}
             ))
        )), 0) AS presented_at_conference
      FROM (
        SELECT rp.id, rp.presenter_name FROM research_proposals rp
        ${scopeWhere}
          AND COALESCE(rp.submission_type, 'proposal') = 'proposal'
          AND rp.stage IN (${stages})
      ) h
    `, [...params, ...HEARING_REACHED_STAGES]);
  }

  /**
   * Proposals vs complete papers, split the way the Research list's type tabs
   * split them (client OngoingResearch.jsx): a proposal that is finished counts
   * as a complete paper, so each dashboard tile matches the tab it opens. A
   * complete paper counts once ORME accepts it; until then it is in neither
   * tile (it waits under Hearing & In-House Submissions).
   */
  countBySubmissionType(scopeWhere, params) {
    const accepted = "(rp.stage = 'completed' OR rp.status = 'completed')";
    const isPaper = "COALESCE(rp.submission_type, 'proposal') = 'complete_paper'";
    // A proposal is not complete until its In-House Review is finished: it stays
    // a proposal until its paper is accepted, and then that paper stands for it.
    return this.row(`
      SELECT COALESCE(SUM(${isPaper} AND ${accepted}), 0) AS complete_papers,
             COALESCE(SUM(NOT ${isPaper} AND NOT ${HAS_ACCEPTED_PAPER}), 0) AS proposals
        FROM research_proposals rp ${scopeWhere}
    `, params);
  }

  countByStage(scopeWhere, params) {
    return this.rows(
      // A presented draft proposal is ongoing research (domain/proposalFilters.js).
      // A proposal whose own paper is accepted is one study with that paper:
      // counted once, as the paper, like the Research list (HAS_ACCEPTED_PAPER).
      `SELECT CASE WHEN ${PRESENTED_DRAFT_PROPOSAL} THEN 'ongoing' ELSE rp.stage END AS stage, COUNT(*) AS count
         FROM research_proposals rp ${scopeWhere}
          AND ${COUNTED_ONCE}
        GROUP BY 1`,
      params
    );
  }

  findRecent(scopeWhere, params) {
    return this.rows(`
      SELECT rp.id, rp.title, rp.stage, rp.submitted_at, rp.created_at,
             i.id AS instructor_id, i.first_name, i.last_name, i.photo,
             d.name AS department,
             (SELECT GROUP_CONCAT(sa.name ORDER BY sa.sort_order, sa.id SEPARATOR ', ')
                FROM submission_authors sa
               WHERE sa.proposal_id = rp.id AND sa.author_role = 'co') AS co_authors
      FROM research_proposals rp
      JOIN faculty i ON rp.instructor_id = i.id
      JOIN departments d ON i.department_id  = d.id
      ${scopeWhere} ORDER BY rp.created_at DESC LIMIT 10
    `, params);
  }

  /** Submitted vs completed per month, for one year. */
  monthlyTrend(monthScope, params) {
    return this.rows(`
      SELECT
        MONTH(rp.created_at) AS month,
        SUM(CASE WHEN rp.stage <> 'draft' THEN 1 ELSE 0 END) AS submitted,
        SUM(CASE WHEN rp.stage = 'completed' THEN 1 ELSE 0 END) AS completed
      FROM research_proposals rp
      WHERE YEAR(rp.created_at) = ? AND rp.deleted_at IS NULL ${monthScope}
      GROUP BY MONTH(rp.created_at)
      ORDER BY month
    `, params);
  }

  countPendingReviews(scope = UNSCOPED) {
    const s = scope('rp.instructor_id');
    return this.value(
      `SELECT COUNT(*) AS pending FROM research_proposals rp
        WHERE rp.stage IN ('submitted','research_hearing','in_house_review', 'review_completed', 'deferred') AND rp.deleted_at IS NULL AND ${s.sql}`,
      s.params
    );
  }

  countFaculty(scope = UNSCOPED) {
    const s = scope('f.id');
    return this.value(`SELECT COUNT(*) AS count FROM faculty f WHERE ${ON_ROSTER} AND ${s.sql}`, s.params);
  }

  // ── Institution-wide analytics ────────────────────────────────────────────

  /**
   * Pipeline funnel — every proposal that has *reached* each phase, so the
   * stages read as a funnel instead of a snapshot of current status.
   */
  funnel(scope = UNSCOPED) {
    const s = scope('instructor_id');
    return this.row(`
      SELECT
        COUNT(*) AS total,
        SUM(stage <> 'draft') AS submitted,
        SUM(stage IN ('research_hearing','in_house_review','review_completed','deferred','revision','approved','ongoing','completed','rejected')) AS reviewed,
        SUM(stage IN ('approved','ongoing','completed')) AS approved,
        SUM(stage IN ('ongoing','completed')) AS ongoing,
        SUM(stage = 'completed') AS completed,
        SUM(stage = 'rejected') AS rejected
      FROM research_proposals rp
      WHERE deleted_at IS NULL AND ${COUNTED_ONCE} AND ${s.sql}
    `, s.params);
  }

  /** Decision speed, and the length of the full research cycle. */
  turnaround(scope = UNSCOPED) {
    const s = scope('instructor_id');
    return this.row(`
      SELECT
        ROUND(AVG(CASE WHEN submitted_at IS NOT NULL AND approved_at IS NOT NULL
                       THEN DATEDIFF(approved_at, submitted_at) END)) AS avg_decision_days,
        ROUND(AVG(CASE WHEN submitted_at IS NOT NULL AND completed_at IS NOT NULL
                       THEN DATEDIFF(completed_at, submitted_at) END)) AS avg_cycle_days
      FROM research_proposals
      WHERE deleted_at IS NULL AND ${s.sql}
    `, s.params);
  }

  /**
   * Budget utilisation. Only approved expenditures count as spent — pending
   * claims would overstate the burn rate.
   */
  budgetTotals(scope = UNSCOPED) {
    const s = scope('rp.instructor_id');
    return this.row(`
      SELECT
        (SELECT COALESCE(SUM(bl.allocated_amount), 0)
           FROM proposal_budget_lines bl
           JOIN research_proposals rp ON rp.id = bl.proposal_id
          WHERE bl.deleted_at IS NULL AND rp.deleted_at IS NULL AND ${s.sql}) AS allocated,
        (SELECT COALESCE(SUM(e.amount), 0)
           FROM proposal_expenditures e
           JOIN research_proposals rp ON rp.id = e.proposal_id
          WHERE e.deleted_at IS NULL AND rp.deleted_at IS NULL
            AND e.approval_status = 'approved' AND ${s.sql}) AS spent,
        (SELECT COALESCE(SUM(e.amount), 0)
           FROM proposal_expenditures e
           JOIN research_proposals rp ON rp.id = e.proposal_id
          WHERE e.deleted_at IS NULL AND rp.deleted_at IS NULL
            AND e.approval_status = 'pending' AND ${s.sql}) AS pending
    `, [...s.params, ...s.params, ...s.params]);
  }

  /** How much of the roster is actually researching. */
  participation(scope = UNSCOPED) {
    const sf = scope('f.id');
    const sr = scope('instructor_id');
    return this.row(`
      SELECT
        (SELECT COUNT(*) FROM faculty f WHERE ${ON_ROSTER} AND ${sf.sql}) AS total_faculty,
        (SELECT COUNT(DISTINCT instructor_id)
           FROM research_proposals
          WHERE deleted_at IS NULL AND stage <> 'draft' AND ${sr.sql}) AS active_faculty
    `, [...sf.params, ...sr.params]);
  }

  /** Research output for one year. */
  outputs(year, scope = UNSCOPED) {
    const s = scope('instructor_id');
    return this.row(`
      SELECT
        (SELECT COUNT(*) FROM publications
          WHERE deleted_at IS NULL AND status = 'completed' AND verification_status = 'verified' AND publication_year = ? AND ${s.sql}) AS publications,
        (SELECT COUNT(*) FROM dissemination_records
          WHERE deleted_at IS NULL AND verification_status = 'verified' AND ${countsAsDisseminated()} AND YEAR(event_date) = ? AND ${s.sql}) AS disseminations
    `, [year, ...s.params, year, ...s.params]);
  }

  /** Department scoreboard — output per department, not just raw volume. */
  departmentScoreboard(scope = UNSCOPED) {
    const s = scope('f.id');
    return this.rows(`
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
             ON rp.instructor_id = f.id AND rp.deleted_at IS NULL AND rp.stage <> 'draft' AND ${COUNTED_ONCE}
      WHERE ${s.sql}
      GROUP BY d.id, d.name, d.code
      HAVING proposals > 0
      ORDER BY proposals DESC
      LIMIT 8
    `, s.params);
  }

  /** Where the money is committed versus actually drawn down. */
  budgetByCategory(scope = UNSCOPED) {
    const s = scope('rp.instructor_id');
    return this.rows(`
      SELECT
        bl.category,
        bl.allocated_amount AS allocated,
        COALESCE((SELECT SUM(e.amount)
                    FROM proposal_expenditures e
                   WHERE e.budget_line_id = bl.id
                     AND e.proposal_id = bl.proposal_id
                     AND e.deleted_at IS NULL
                     AND e.approval_status = 'approved'), 0) AS spent
      FROM proposal_budget_lines bl
      JOIN research_proposals rp ON rp.id = bl.proposal_id
      WHERE bl.deleted_at IS NULL AND rp.deleted_at IS NULL AND ${s.sql}
    `, s.params);
  }

  /**
   * index_type is a comma-separated list (a paper can be Scopus + WoS), so
   * these rows are split and tallied by the service.
   */
  publicationsByIndex(year, scope = UNSCOPED) {
    const s = scope('instructor_id');
    return this.rows(`
      SELECT index_type, COUNT(*) AS count
      FROM publications
      WHERE deleted_at IS NULL AND status = 'completed' AND verification_status = 'verified' AND publication_year = ? AND ${s.sql}
      GROUP BY index_type
    `, [year, ...s.params]);
  }

  topResearchers(scope = UNSCOPED) {
    const s = scope('f.id');
    return this.rows(`
      SELECT
        f.id, f.first_name, f.last_name, f.photo,
        d.name AS department,
        COUNT(DISTINCT rp.id) AS proposals,
        COUNT(DISTINCT CASE WHEN rp.stage = 'completed' THEN rp.id END) AS completed,
        (SELECT COUNT(*) FROM publications pb
          WHERE pb.instructor_id = f.id AND pb.deleted_at IS NULL AND pb.status = 'completed' AND pb.verification_status = 'verified') AS publications
      FROM faculty f
      JOIN departments d ON d.id = f.department_id
      LEFT JOIN research_proposals rp
             ON rp.instructor_id = f.id AND rp.deleted_at IS NULL AND rp.stage <> 'draft' AND ${COUNTED_ONCE}
      WHERE ${s.sql}
      GROUP BY f.id, f.first_name, f.last_name, f.photo, d.name
      HAVING proposals > 0 OR publications > 0
      ORDER BY (
        COUNT(DISTINCT CASE WHEN rp.stage = 'completed' THEN rp.id END) * 3
        + COUNT(DISTINCT rp.id)
        + (SELECT COUNT(*) FROM publications pb
            WHERE pb.instructor_id = f.id AND pb.deleted_at IS NULL AND pb.status = 'completed' AND pb.verification_status = 'verified') * 2
      ) DESC
      LIMIT 6
    `, s.params);
  }

  /** Reviewer throughput over the last 90 days. */
  reviewerActivity() {
    return this.rows(`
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
    `);
  }

  // ── Needs attention ───────────────────────────────────────────────────────

  stalledProposals(thresholdDays, scope = UNSCOPED) {
    const s = scope('rp.instructor_id');
    return this.rows(`
      SELECT rp.id, rp.title, rp.stage,
             f.first_name, f.last_name,
             DATEDIFF(NOW(), rp.submitted_at) AS days_pending
      FROM research_proposals rp
      JOIN faculty f ON f.id = rp.instructor_id
      WHERE rp.deleted_at IS NULL
        AND rp.stage IN ('submitted','research_hearing','in_house_review', 'review_completed', 'deferred')
        AND rp.submitted_at IS NOT NULL
        AND DATEDIFF(NOW(), rp.submitted_at) > ? AND ${s.sql}
      ORDER BY days_pending DESC
      LIMIT 5
    `, [thresholdDays, ...s.params]);
  }

  overdueMilestones(scope = UNSCOPED) {
    const s = scope('rp.instructor_id');
    return this.rows(`
      SELECT m.id, m.title, m.due_date,
             rp.id AS proposal_id, rp.title AS proposal_title,
             DATEDIFF(NOW(), m.due_date) AS days_overdue
      FROM proposal_milestones m
      JOIN research_proposals rp ON rp.id = m.proposal_id
      WHERE m.deleted_at IS NULL AND rp.deleted_at IS NULL
        AND m.status <> 'completed'
        AND m.due_date IS NOT NULL AND m.due_date < CURDATE() AND ${s.sql}
      ORDER BY m.due_date ASC
      LIMIT 5
    `, s.params);
  }

  pendingEthics(scope = UNSCOPED) {
    const s = scope('rp.instructor_id');
    return this.rows(`
      SELECT er.id, er.protocol_number, er.status, er.submission_date,
             rp.id AS proposal_id, rp.title AS proposal_title,
             DATEDIFF(NOW(), er.submission_date) AS days_waiting
      FROM proposal_ethics_reviews er
      JOIN research_proposals rp ON rp.id = er.proposal_id
      WHERE rp.deleted_at IS NULL
        AND er.status IN ('pending','submitted','under_review','revision_required')
        AND ${s.sql}
      ORDER BY er.submission_date ASC
      LIMIT 5
    `, s.params);
  }

  /**
   * Faculty members who have publications published from January to June (Mid-Year)
   * or a custom date range / quarter.
   */
  facultyPublicationsMidYear(filterOrYear, scope = UNSCOPED) {
    const s = scope('p.instructor_id');
    const opts = typeof filterOrYear === 'object' && filterOrYear !== null
      ? filterOrYear
      : { year: filterOrYear };

    const { year, dateFrom, dateTo, quarter } = opts;
    const conditions = ["p.deleted_at IS NULL", "p.status = 'completed'", s.sql];
    const params = [];

    if (dateFrom) {
      conditions.push('COALESCE(p.publication_date, p.created_at) >= ?');
      params.push(dateFrom);
    }
    if (dateTo) {
      conditions.push('COALESCE(p.publication_date, p.created_at) <= ?');
      params.push(dateTo);
    }

    if (quarter && quarter !== 'all') {
      if (quarter === 'midyear') {
        conditions.push('MONTH(COALESCE(p.publication_date, p.created_at)) BETWEEN 1 AND 6');
      } else if (quarter === '1') {
        conditions.push('MONTH(COALESCE(p.publication_date, p.created_at)) BETWEEN 1 AND 3');
      } else if (quarter === '2') {
        conditions.push('MONTH(COALESCE(p.publication_date, p.created_at)) BETWEEN 4 AND 6');
      } else if (quarter === '3') {
        conditions.push('MONTH(COALESCE(p.publication_date, p.created_at)) BETWEEN 7 AND 9');
      } else if (quarter === '4') {
        conditions.push('MONTH(COALESCE(p.publication_date, p.created_at)) BETWEEN 10 AND 12');
      }
    } else if (!dateFrom && !dateTo) {
      // Default: January to June (Mid-Year)
      conditions.push('MONTH(COALESCE(p.publication_date, p.created_at)) BETWEEN 1 AND 6');
    }

    if (year && year !== 'all') {
      conditions.push('(p.publication_year = ? OR YEAR(COALESCE(p.publication_date, p.created_at)) = ?)');
      params.push(Number(year), Number(year));
    }

    return this.rows(`
      SELECT
        p.id AS publication_id,
        p.title,
        p.publication_type,
        p.journal_name,
        p.volume_no,
        p.issue_no,
        p.publisher,
        p.index_type,
        p.status,
        p.publication_status,
        p.verification_status,
        p.publication_year,
        p.publication_date,
        p.url,
        COALESCE(p.publication_date, p.created_at) AS effective_date,
        MONTH(COALESCE(p.publication_date, p.created_at)) AS publication_month,
        f.id AS instructor_id,
        f.first_name,
        f.last_name,
        f.photo,
        f.campus,
        f.academic_rank,
        d.id AS department_id,
        d.name AS department,
        d.code AS department_code,
        d.college
      FROM publications p
      JOIN faculty f ON f.id = p.instructor_id
      LEFT JOIN departments d ON d.id = f.department_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY COALESCE(p.publication_date, p.created_at) DESC, f.last_name ASC, f.first_name ASC
    `, [...params, ...s.params]);
  }
}

module.exports = new DashboardRepository();
