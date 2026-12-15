const { BaseRepository } = require('../data/BaseRepository');

/** Where a researcher sits, for organisational-scope checks (migration 085). */
class OrgScopeRepository extends BaseRepository {
  constructor() {
    super('faculty');
  }

  /** The campus and college a faculty member's records belong to. */
  findFacultyOrg(facultyId) {
    return this.row(
      `SELECT f.id, COALESCE(NULLIF(f.campus, ''), d.campus) AS campus, d.college, f.department_id
         FROM faculty f LEFT JOIN departments d ON d.id = f.department_id
        WHERE f.id = ?`,
      [facultyId]
    );
  }

  /** A department a scope can be narrowed to. */
  findDepartment(id) {
    return this.row('SELECT id, name, college, campus FROM departments WHERE id = ?', [id]);
  }

  campusExists(name) {
    return this.value('SELECT COUNT(*) FROM campuses WHERE name = ?', [name]).then(c => Number(c) > 0);
  }

  collegeExists(name) {
    return this.value('SELECT COUNT(*) FROM departments WHERE college = ?', [name]).then(c => Number(c) > 0);
  }

  /** The colleges a scope can name — the department taxonomy. */
  colleges() {
    return this.rows(
      "SELECT DISTINCT college FROM departments WHERE college IS NOT NULL AND college <> '' AND college <> 'Unassigned' ORDER BY college"
    ).then(rows => rows.map(r => r.college));
  }
}

module.exports = new OrgScopeRepository();
