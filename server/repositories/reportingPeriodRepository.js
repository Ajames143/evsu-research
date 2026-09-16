const { BaseRepository } = require('../data/BaseRepository');

const COLUMNS = `id, name, period_type, DATE_FORMAT(starts_on, '%Y-%m-%d') AS starts_on,
  DATE_FORMAT(ends_on, '%Y-%m-%d') AS ends_on, is_active`;

/** Reporting periods (migration 084). */
class ReportingPeriodRepository extends BaseRepository {
  constructor() {
    super('reporting_periods');
  }

  findAll(includeInactive) {
    return this.rows(
      `SELECT ${COLUMNS} FROM reporting_periods ${includeInactive ? '' : 'WHERE is_active = 1'}
        ORDER BY starts_on DESC, id DESC`
    );
  }

  find(id) {
    return this.row(`SELECT ${COLUMNS} FROM reporting_periods WHERE id = ?`, [id]);
  }

  async create({ name, periodType, startsOn, endsOn, userId }) {
    const result = await this.run(
      `INSERT INTO reporting_periods (name, period_type, starts_on, ends_on, created_by)
       VALUES (?, ?, ?, ?, ?)`,
      [name, periodType, startsOn, endsOn, userId]
    );
    return result.insertId;
  }

  update(id, { name, periodType, startsOn, endsOn, isActive }) {
    return this.run(
      `UPDATE reporting_periods SET name = ?, period_type = ?, starts_on = ?, ends_on = ?, is_active = ?
        WHERE id = ?`,
      [name, periodType, startsOn, endsOn, isActive, id]
    );
  }

  countCycles(id) {
    return this.value('SELECT COUNT(*) FROM update_cycles WHERE period_id = ?', [id]).then(Number);
  }

  remove(id) {
    return this.run('DELETE FROM reporting_periods WHERE id = ?', [id]);
  }
}

module.exports = new ReportingPeriodRepository();
