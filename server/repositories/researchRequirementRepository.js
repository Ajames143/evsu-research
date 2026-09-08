const { BaseRepository } = require('../data/BaseRepository');

/**
 * Rank-based research output thresholds and the compliance rows computed
 * against them. The thresholds themselves are decided externally by
 * university administration and entered by the RMEO Head — this repository
 * only stores and reads them back, it does not decide what they should be.
 */
class ResearchRequirementRepository extends BaseRepository {
  constructor() {
    super('research_requirements');
  }

  findAll() {
    return this.rows(
      'SELECT academic_rank, min_proposals, min_publications, min_completed_papers, updated_at FROM research_requirements'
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
   * `AND ...` clause (rank/department/faculty-id filters); `params` holds the
   * placeholders it introduces, appended after the three `year` placeholders
   * the base query itself needs.
   */
  complianceRows(year, extraWhere = '', params = []) {
    return this.rows(`
      SELECT
        f.id AS faculty_id,
        CONCAT(f.first_name, ' ', f.last_name) AS name,
        f.academic_rank,
        d.name AS department,
        rr.min_proposals, rr.min_publications, rr.min_completed_papers,
        COUNT(DISTINCT CASE WHEN rp.cycle_year = ? THEN rp.id END) AS actual_proposals,
        COUNT(DISTINCT CASE WHEN rp.cycle_year = ? AND rp.stage = 'completed' THEN rp.id END) AS actual_completed,
        (SELECT COUNT(*) FROM publications p WHERE p.instructor_id = f.id AND p.publication_year = ? AND p.status = 'published' AND p.deleted_at IS NULL) AS actual_publications
      FROM faculty f
      LEFT JOIN departments d ON d.id = f.department_id
      LEFT JOIN research_requirements rr ON rr.academic_rank = f.academic_rank
      LEFT JOIN research_proposals rp ON rp.instructor_id = f.id AND rp.deleted_at IS NULL
      ${extraWhere}
      GROUP BY f.id
    `, [year, year, year, ...params]);
  }
}

module.exports = new ResearchRequirementRepository();
