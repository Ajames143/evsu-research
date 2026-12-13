const { BaseRepository } = require('../data/BaseRepository');
const { CREDITED_PUBLICATION } = require('../domain/publicationCredit');

/**
 * Clearance periods and the per-faculty verdicts computed for them (076).
 *
 * What each kind of output is dated by for clearance.
 *
 * Deliberately different from researchRequirementRepository's DATED_BY, which
 * measures output by when it was *published*. Clearance asks a different
 * question — "was this in the system before the deadline?" — so it counts by
 * when the record was created. On this install 8 of 9 publications carry only
 * a year, which the compliance dashboard resolves to 1 January; that would
 * make a paper entered on 20 May indistinguishable from one entered on
 * 2 January, and the cutoff meaningless.
 *
 * Completed papers fall back through completed_at -> stage_changed_at ->
 * created_at: a paper's completion is what earns the credit, not the day its
 * proposal was first drafted, and completed_at is not populated on this
 * install while stage_changed_at is.
 */
const RECORDED_BY = {
  proposal:    'rp.created_at',
  completed:   'COALESCE(rp.completed_at, rp.stage_changed_at, rp.created_at)',
  publication: 'p.created_at',
};

/**
 * What counts for a period: output of the period's own cycle year that was on
 * record by its cutoff. Both halves are needed, and they answer different
 * questions.
 *
 * The cutoff answers "was it filed in time?". The cycle year answers "is this
 * the year's work?" — without it a paper published in 2019 and entered today
 * would clear 2026, because entering it is all the date window can see. That
 * is not hypothetical here: this install's publications span 2023–2026 but
 * were all bulk-loaded on the same August afternoon, so the cutoff alone
 * credited every one of them to the current period.
 *
 * `counts_from` may be absent — "everything on record by the cutoff" is the
 * common case — and the upper bound covers the whole of the cutoff day, so
 * output entered at 4pm on the deadline counts.
 *
 * Clause and argument order are built together so the placeholders stay in
 * step with the SQL they are spliced into.
 */
function window(expr, yearExpr, { counts_from: from, cutoff_on: to, cycle_year: year }) {
  const clauses = [];
  const args = [];

  if (year) {
    clauses.push(`${yearExpr} = ?`);
    args.push(year);
  }
  if (from) {
    clauses.push(`${expr} >= ?`);
    args.push(from);
  }
  clauses.push(`${expr} < DATE_ADD(?, INTERVAL 1 DAY)`);
  args.push(to);

  return { clause: clauses.join(' AND '), args };
}

class ClearanceRepository extends BaseRepository {
  constructor() {
    super('faculty_clearances');
  }

  // ── Periods ──────────────────────────────────────────────────────────────

  findPeriods(conn) {
    return this.rows(
      `SELECT p.*,
              (SELECT COUNT(*) FROM faculty_clearances fc WHERE fc.period_id = p.id) AS recorded_count
         FROM clearance_periods p
        ORDER BY p.cutoff_on DESC, p.id DESC`,
      undefined,
      conn
    );
  }

  findPeriod(id, conn) {
    return this.row('SELECT * FROM clearance_periods WHERE id = ?', [id], conn);
  }

  /** The period a faculty member would be cleared under right now. */
  findOpenPeriod(conn) {
    return this.row(
      `SELECT * FROM clearance_periods
        WHERE is_open = 1
        ORDER BY cutoff_on DESC, id DESC
        LIMIT 1`,
      undefined,
      conn
    );
  }

  async createPeriod({ name, cycleYear, countsFrom, cutoffOn, createdBy }, conn) {
    const result = await this.run(
      `INSERT INTO clearance_periods (name, cycle_year, counts_from, cutoff_on, created_by)
       VALUES (?, ?, ?, ?, ?)`,
      [name, cycleYear, countsFrom, cutoffOn, createdBy],
      conn
    );
    return result.insertId;
  }

  updatePeriod(id, { name, cycleYear, countsFrom, cutoffOn, isOpen }, conn) {
    return this.run(
      `UPDATE clearance_periods
          SET name = ?, cycle_year = ?, counts_from = ?, cutoff_on = ?, is_open = ?
        WHERE id = ?`,
      [name, cycleYear, countsFrom, cutoffOn, isOpen, id],
      conn
    );
  }

  // ── Verdicts ─────────────────────────────────────────────────────────────

  /**
   * One row per faculty member: their rank's threshold, the output they had on
   * record inside the period's window, and whatever verdict is already stored.
   *
   * Counts are computed live so the roster is current until the period is run;
   * `recorded_*` columns are what was snapshotted the last time it was.
   */
  clearanceRows(period, extraWhere = '', params = [], conn) {
    // Proposals carry the cycle year outright; publications are dated by the
    // year they were published, which is the same column the compliance
    // dashboard measures a year by — so the two screens now agree.
    const proposals    = window(RECORDED_BY.proposal,    'rp.cycle_year',       period);
    const completed    = window(RECORDED_BY.completed,   'rp.cycle_year',       period);
    const publications = window(RECORDED_BY.publication, 'p.publication_year',  period);

    return this.rows(
      `SELECT
         f.id AS faculty_id,
         CONCAT(f.first_name, ' ', f.last_name) AS name,
         f.academic_rank,
         d.name AS department,
         d.college,
         f.campus,
         COALESCE(rr.min_proposals, 0)        AS min_proposals,
         COALESCE(rr.min_publications, 0)     AS min_publications,
         COALESCE(rr.min_completed_papers, 0) AS min_completed_papers,
         COUNT(DISTINCT CASE WHEN ${proposals.clause} THEN rp.id END) AS actual_proposals,
         COUNT(DISTINCT CASE WHEN rp.stage = 'completed' AND ${completed.clause} THEN rp.id END) AS actual_completed,
         (SELECT COUNT(*) FROM publications p
           WHERE ${CREDITED_PUBLICATION} AND p.status = 'completed' AND p.deleted_at IS NULL AND p.verification_status = 'verified'
             AND ${publications.clause}) AS actual_publications,
         fc.status          AS recorded_status,
         fc.override_status AS override_status,
         fc.override_reason AS override_reason,
         fc.override_at     AS override_at,
         fc.computed_at     AS computed_at
       FROM faculty f
       LEFT JOIN departments d ON d.id = f.department_id
       LEFT JOIN research_requirements rr ON rr.academic_rank = f.academic_rank
       LEFT JOIN research_proposals rp ON rp.instructor_id = f.id AND rp.deleted_at IS NULL
       LEFT JOIN faculty_clearances fc ON fc.faculty_id = f.id AND fc.period_id = ?
       ${extraWhere}
       GROUP BY f.id
       ORDER BY name ASC`,
      [...proposals.args, ...completed.args, ...publications.args, period.id, ...params],
      conn
    );
  }

  /** Snapshot one verdict, leaving any override in place. */
  upsertVerdict(row, conn) {
    return this.run(
      `INSERT INTO faculty_clearances
         (period_id, faculty_id, status, academic_rank,
          min_proposals, min_publications, min_completed_papers,
          actual_proposals, actual_publications, actual_completed, computed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE
         status = VALUES(status),
         academic_rank = VALUES(academic_rank),
         min_proposals = VALUES(min_proposals),
         min_publications = VALUES(min_publications),
         min_completed_papers = VALUES(min_completed_papers),
         actual_proposals = VALUES(actual_proposals),
         actual_publications = VALUES(actual_publications),
         actual_completed = VALUES(actual_completed),
         computed_at = NOW()`,
      [
        row.periodId, row.facultyId, row.status, row.academicRank,
        row.minProposals, row.minPublications, row.minCompletedPapers,
        row.actualProposals, row.actualPublications, row.actualCompleted,
      ],
      conn
    );
  }

  /**
   * Record a human decision over the computed one.
   *
   * The row must already exist — an override is a correction of a verdict, so
   * the period has to have been run first. Passing null clears the override
   * and lets the computed status stand again.
   */
  setOverride({ periodId, facultyId, status, reason, userId }, conn) {
    return this.run(
      `UPDATE faculty_clearances
          SET override_status = ?,
              override_reason = ?,
              override_by = ?,
              override_at = ${status ? 'NOW()' : 'NULL'}
        WHERE period_id = ? AND faculty_id = ?`,
      [status, reason, status ? userId : null, periodId, facultyId],
      conn
    );
  }

  findVerdict(periodId, facultyId, conn) {
    return this.row(
      'SELECT * FROM faculty_clearances WHERE period_id = ? AND faculty_id = ?',
      [periodId, facultyId],
      conn
    );
  }
}

module.exports = new ClearanceRepository();
