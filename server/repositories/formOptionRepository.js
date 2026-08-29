const { BaseRepository } = require('../data/BaseRepository');

/** The editable option catalogue behind the submission form (form_options). */
class FormOptionRepository extends BaseRepository {
  constructor() {
    super('form_options');
  }

  findAll(where, params) {
    return this.rows(
      `SELECT id, list_key, form_type, code, label, parent_id, sort_order, is_active
         FROM form_options
        ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY list_key, sort_order, id`,
      params
    );
  }

  findListKey(id) {
    return this.row('SELECT list_key, form_type FROM form_options WHERE id = ?', [id]);
  }

  find(id) {
    return this.row('SELECT * FROM form_options WHERE id = ?', [id]);
  }

  findLabel(id) {
    return this.row('SELECT list_key, label FROM form_options WHERE id = ?', [id]);
  }

  /** The next free position in a list, so a new option joins the end of it. */
  async nextSortOrder(listKey, formType, parentId) {
    const row = await this.row(
      `SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM form_options
        WHERE list_key = ? AND form_type = ? AND parent_id <=> ?`,
      [listKey, formType, parentId]
    );
    return row.next;
  }

  async create({ listKey, formType, code, label, parentId, sortOrder }) {
    const result = await this.run(
      `INSERT INTO form_options (list_key, form_type, code, label, parent_id, sort_order)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [listKey, formType, code, label, parentId, sortOrder]
    );
    return result.insertId;
  }

  update(id, { code, label, parentId, sortOrder, isActive }) {
    return this.run(
      `UPDATE form_options SET code = ?, label = ?, parent_id = ?, sort_order = ?, is_active = ?
        WHERE id = ?`,
      [code, label, parentId, sortOrder, isActive, id]
    );
  }

  /**
   * Deactivating an SDG goal has to take its targets and indicators with it, or
   * the drill-down would offer children of a hidden parent.
   */
  deactivateWithDescendants(id) {
    return this.run(
      `UPDATE form_options SET is_active = 0
        WHERE id = ?
           OR parent_id = ?
           OR parent_id IN (SELECT id FROM (SELECT id FROM form_options WHERE parent_id = ?) AS children)`,
      [id, id, id]
    );
  }

  /**
   * How many proposals have this option (or, for a goal/target, one of its
   * descendants) selected — a permanent delete is refused when this is above
   * zero, since form_options' FK is ON DELETE CASCADE and would silently
   * erase that selection from whatever already picked it.
   */
  async countUsage(id) {
    const row = await this.row(
      `SELECT COUNT(*) AS c FROM proposal_form_options
        WHERE option_id = ?
           OR option_id IN (SELECT id FROM (SELECT id FROM form_options WHERE parent_id = ?) AS children)
           OR option_id IN (SELECT id FROM (
                SELECT id FROM form_options WHERE parent_id IN (SELECT id FROM (SELECT id FROM form_options WHERE parent_id = ?) AS goalChildren)
              ) AS grandchildren)`,
      [id, id, id]
    );
    return row.c;
  }

  /** Irreversible — the option and any descendants (FK ON DELETE CASCADE) are gone. */
  hardDelete(id) {
    return this.run('DELETE FROM form_options WHERE id = ?', [id]);
  }
}

module.exports = new FormOptionRepository();
