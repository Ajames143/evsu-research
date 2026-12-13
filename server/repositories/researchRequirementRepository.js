const { BaseRepository } = require('../data/BaseRepository');
const { CREDITED_PUBLICATION } = require('../domain/publicationCredit');

/**
 * Rank-based research output thresholds and the compliance rows computed
 * against them. The thresholds themselves are decided externally by
 * university administration and entered by the RMEO Head — this repository
 * only stores and reads them back, it does not decide what they should be.
 */
/**
 * What each kind of output is dated by, when compliance is measured over a
 * date range rather than a whole cycle year.
 *
 * Each expression falls back through the dates that are actually populated:
 * `completed_at` is never written on this install, and 8 of 9 publications
 * carry only a year, so counting strictly by the ideal column would report
 * zero output for every window. An undated publication therefore counts on
 * 1 January of its year, and an unsubmitted draft on the day it was created.
 */
const DATED_BY = {
  proposal:    'COALESCE(rp.submitted_at, rp.created_at)',
  completed:   'COALESCE(rp.completed_at, rp.submitted_at, rp.created_at)',
  publication: 'COALESCE(p.publication_date, MAKEDATE(p.publication_year, 1))',
};

/**
 * An inclusive `YYYY-MM-DD` window as SQL. Either bound may be missing — "everything
 * since January" is a valid question — and the upper bound is taken as the
 * whole of that day, so a paper dated 30 June is inside a window ending on
 * 30 June.
 */
function dateWindow(expr, { from, to }) {
  const clauses = [];
  const args = [];
  if (from) { clauses.push(`${expr} >= ?`);                        args.push(from); }
  if (to)   { clauses.push(`${expr} < DATE_ADD(?, INTERVAL 1 DAY)`); args.push(to); }
  return { clause: clauses.join(' AND '), args };
}

/** Output credited to one cycle year, or all-time when year is falsy. */
function yearCounts(year) {
  if (!year) {
    return {
      select: `COUNT(DISTINCT rp.id) AS actual_proposals,
          COUNT(DISTINCT CASE WHEN rp.stage = 'completed' THEN rp.id END) AS actual_completed,
          (SELECT COUNT(*) FROM publications p
            WHERE ${CREDITED_PUBLICATION}
              AND p.status = 'completed' AND p.deleted_at IS NULL AND p.verification_status = 'verified') AS actual_publications`,
      args: [],
    };
  }
  return {
    select: `COUNT(DISTINCT CASE WHEN rp.cycle_year = ? THEN rp.id END) AS actual_proposals,
        COUNT(DISTINCT CASE WHEN rp.cycle_year = ? AND rp.stage = 'completed' THEN rp.id END) AS actual_completed,
        (SELECT COUNT(*) FROM publications p
          WHERE ${CREDITED_PUBLICATION} AND p.publication_year = ?
            AND p.status = 'completed' AND p.deleted_at IS NULL AND p.verification_status = 'verified') AS actual_publications`,
    args: [year, year, year],
  };
}

/** Output dated inside an explicit window, whatever cycle year it belongs to. */
function datedCounts(period) {
  const proposals    = dateWindow(DATED_BY.proposal, period);
  const completed    = dateWindow(DATED_BY.completed, period);
  const publications = dateWindow(DATED_BY.publication, period);

  return {
    select: `COUNT(DISTINCT CASE WHEN ${proposals.clause} THEN rp.id END) AS actual_proposals,
        COUNT(DISTINCT CASE WHEN rp.stage = 'completed' AND ${completed.clause} THEN rp.id END) AS actual_completed,
        (SELECT COUNT(*) FROM publications p
          WHERE ${CREDITED_PUBLICATION} AND p.status = 'completed' AND p.deleted_at IS NULL AND p.verification_status = 'verified'
            AND ${publications.clause}) AS actual_publications`,
    args: [...proposals.args, ...completed.args, ...publications.args],
  };
}

class ResearchRequirementRepository extends BaseRepository {
  constructor() {
    super('research_requirements');
  }

  findAll() {
    return this.rows(
      'SELECT academic_rank, min_proposals, min_publications, min_completed_papers, updated_at FROM research_requirements'
    );
  }

  /**
   * The campuses faculty are actually recorded under.
   *
   * Read from the data rather than from CAMPUS_OPTIONS because the two have
   * drifted: the roster records the main campus as "Tacloban" while the
   * constant calls it "Main". Offering the constant would hide every faculty
   * member on the main campus behind a filter value that matches no row.
   */
  distinctCampuses() {
    return this.rows(
      `SELECT DISTINCT campus FROM faculty
        WHERE campus IS NOT NULL AND campus <> ''
        ORDER BY campus`
    );
  }

  /** Upserts every row inside one transaction — either all apply or none do. */
  async upsertMany(rows, userId, conn) {
    for (const row of rows) {
      await this.run(
        `INSERT INTO research_requirements
           (academic_rank, min_proposals, min_publications, min_completed_papers, updated_by)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           min_proposals = VALUES(min_proposals),
           min_publications = VALUES(min_publications),
           min_completed_papers = VALUES(min_completed_papers),
           updated_by = VALUES(updated_by),
           updated_at = NOW()`,
        [row.academic_rank, row.min_proposals, row.min_publications, row.min_completed_papers, userId],
        conn
      );
    }
  }

  /**
   * One row per faculty member: their rank's requirement alongside their
   * actual output for `year`. `extraWhere` is an optional, already-built
   * `AND ...` clause (rank/department/college/campus/faculty-id filters);
   * `params` holds the placeholders it introduces, appended after the three
   * `year` placeholders the base query itself needs.
   *
   * Campus reads from `faculty.campus` and college from `departments.college`,
   * matching how reportRepository groups the same two dimensions — otherwise
   * the Reports page and this dashboard would disagree about who sits where.
   */
  complianceRows(period, extraWhere = '', params = [], options = {}) {
    const counted = period.from || period.to
      ? datedCounts(period)
      : yearCounts(period.year);

    const whereActive = options.onlyActive
      ? 'WHERE (actual_proposals + actual_completed + actual_publications) > 0'
      : '';

    return this.rows(`
      SELECT * FROM (
        SELECT
          f.id AS faculty_id,
          CONCAT(f.first_name, ' ', f.last_name) AS name,
          f.academic_rank,
          d.name AS department,
          d.college,
          f.campus,
          rr.min_proposals, rr.min_publications, rr.min_completed_papers,
          ${counted.select}
        FROM faculty f
        LEFT JOIN departments d ON d.id = f.department_id
        LEFT JOIN research_requirements rr ON rr.academic_rank = f.academic_rank
        LEFT JOIN research_proposals rp ON rp.instructor_id = f.id AND rp.deleted_at IS NULL
        ${extraWhere}
        GROUP BY f.id
      ) t
      ${whereActive}
      ORDER BY (actual_proposals + actual_completed + actual_publications) DESC, name ASC
    `, [...counted.args, ...params]);
  }
  /**
   * One faculty member's rank thresholds alongside how many entries they have
   * already handed in for `cycleYear` — the numbers the submit-quota gate in
   * proposalService decides on.
   *
   * Counted deliberately differently from complianceRows() above, which
   * measures *credit earned* while this measures *slots consumed*:
   *
   *  - Drafts are excluded. A saved draft has not been handed in, and counting
   *    it would let three saved drafts lock a faculty member out of submitting
   *    any of the three.
   *  - 'rejected' is excluded (a legacy tombstone stage — see TRANSITIONS). A
   *    refused entry earns no compliance credit, so it must not burn a slot
   *    either, or one rejection would end that member's year.
   *  - `excludeProposalId` drops the entry being handed in right now, so a
   *    revision coming back in never counts itself and trips its own gate.
   *
   * Split by submission_type because the two tracks carry separate thresholds.
   */
  submissionQuota(instructorId, cycleYear, excludeProposalId, conn) {
    return this.row(`
      SELECT
        f.academic_rank,
        COALESCE(rr.min_proposals, 0)        AS min_proposals,
        COALESCE(rr.min_completed_papers, 0) AS min_completed_papers,
        COUNT(DISTINCT CASE WHEN rp.submission_type = 'proposal'       THEN rp.id END) AS used_proposals,
        COUNT(DISTINCT CASE WHEN rp.submission_type = 'complete_paper' THEN rp.id END) AS used_complete_papers
      FROM faculty f
      LEFT JOIN research_requirements rr ON rr.academic_rank = f.academic_rank
      LEFT JOIN research_proposals rp
             ON rp.instructor_id = f.id
            AND rp.deleted_at IS NULL
            AND rp.cycle_year = ?
            AND rp.stage NOT IN ('draft', 'rejected')
            AND rp.id <> ?
      WHERE f.id = ?
      GROUP BY f.id
    `, [cycleYear, excludeProposalId || 0, instructorId], conn);
  }
}

module.exports = new ResearchRequirementRepository();
