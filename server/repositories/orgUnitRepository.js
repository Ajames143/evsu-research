const { BaseRepository } = require('../data/BaseRepository');

/**
 * Every statement touching `campuses` and `schools`.
 *
 * Table and column names are interpolated from the KINDS map in
 * domain/orgUnit.js — never from request data — and the service resolves the
 * kind before calling in, so no caller can steer these identifiers. All
 * values stay parameterized.
 */
class OrgUnitRepository extends BaseRepository {
  constructor() {
    // No single owning table; each method takes its kind config instead.
    super('campuses');
  }

  /** All rows of one kind, newest sort order first. Schools carry their campus name. */
  findAll(cfg, includeInactive = false) {
    const where = includeInactive ? '' : 'WHERE u.is_active = 1';
    const extraCols = cfg.table === 'schools'
      ? `, c.name AS campus_name,
           TRIM(CONCAT(h.first_name, ' ', h.last_name)) AS head_name,
           h.academic_rank AS head_academic_rank`
      : '';
    const join = cfg.table === 'schools'
      ? `LEFT JOIN campuses c ON c.id = u.campus_id
         LEFT JOIN faculty  h ON h.id = u.head_faculty_id`
      : '';
    return this.rows(
      `SELECT u.*${extraCols}
         FROM ${cfg.table} u ${join}
        ${where}
        ORDER BY u.sort_order, u.name`
    );
  }

  findById(cfg, id) {
    return this.row(`SELECT * FROM ${cfg.table} WHERE id = ?`, [id]);
  }

  findByName(cfg, name) {
    return this.row(`SELECT * FROM ${cfg.table} WHERE name = ?`, [name]);
  }

  async create(cfg, fields) {
    const columns = Object.keys(fields);
    const result = await this.run(
      `INSERT INTO ${cfg.table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
      Object.values(fields)
    );
    return result.insertId;
  }

  /** Partial update — only the columns the caller actually supplied. */
  update(cfg, id, fields, conn) {
    const columns = Object.keys(fields);
    if (!columns.length) return Promise.resolve({ affectedRows: 0 });
    return this.run(
      `UPDATE ${cfg.table} SET ${columns.map(c => `${c} = ?`).join(', ')} WHERE id = ?`,
      [...Object.values(fields), id],
      conn
    );
  }

  /** Soft-retire: the name stays resolvable for records that reference it. */
  setActive(cfg, id, isActive) {
    return this.run(`UPDATE ${cfg.table} SET is_active = ? WHERE id = ?`, [isActive ? 1 : 0, id]);
  }

  remove(cfg, id) {
    return this.run(`DELETE FROM ${cfg.table} WHERE id = ?`, [id]);
  }

  /** How many rows of `target` still carry this unit's display name. */
  countReferences(target, name) {
    return this.value(
      `SELECT COUNT(*) FROM ${target.table} WHERE ${target.column} = ?`,
      [name]
    );
  }

  /** Rewrite a renamed unit's display string wherever it is stored live. */
  rewriteReference(target, oldName, newName, conn) {
    return this.run(
      `UPDATE ${target.table} SET ${target.column} = ? WHERE ${target.column} = ?`,
      [newName, oldName],
      conn
    );
  }
}

module.exports = new OrgUnitRepository();
