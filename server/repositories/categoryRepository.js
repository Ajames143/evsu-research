const { BaseRepository } = require('../data/BaseRepository');

/**
 * Every statement touching research_categories and proposal_categories.
 */
class CategoryRepository extends BaseRepository {
  constructor() {
    super('research_categories');
  }

  /** All categories, optionally including the disabled ones. */
  findAll(includeInactive = false) {
    return this.rows(
      `SELECT * FROM research_categories ${includeInactive ? '' : 'WHERE is_active = 1'} ORDER BY sort_order, name`
    );
  }

  async create({ name, slug, description, color, icon }) {
    const result = await this.run(
      'INSERT INTO research_categories (name, slug, description, color, icon) VALUES (?, ?, ?, ?, ?)',
      [name, slug, description, color, icon]
    );
    return result.insertId;
  }

  /** Partial update — a null field leaves the stored value untouched. */
  update(id, { name, description, color, icon, is_active, sort_order }) {
    return this.run(
      `UPDATE research_categories
          SET name = COALESCE(?, name),
              description = COALESCE(?, description),
              color = COALESCE(?, color),
              icon  = COALESCE(?, icon),
              is_active   = COALESCE(?, is_active),
              sort_order  = COALESCE(?, sort_order)
        WHERE id = ?`,
      [name, description, color, icon, is_active, sort_order, id]
    );
  }

  /** Soft-retire: proposal_categories cascades, so a hard delete would strip
   *  the category off every proposal that used it. */
  deactivate(id) {
    return this.run('UPDATE research_categories SET is_active = 0 WHERE id = ?', [id]);
  }

  findByProposal(proposalId) {
    return this.rows(
      `SELECT rc.* FROM research_categories rc
         JOIN proposal_categories pc ON rc.id = pc.category_id
        WHERE pc.proposal_id = ?`,
      [proposalId]
    );
  }

  clearProposalCategories(proposalId, conn) {
    return this.run('DELETE FROM proposal_categories WHERE proposal_id = ?', [proposalId], conn);
  }

  addProposalCategories(proposalId, categoryIds, conn) {
    const values = categoryIds.map(id => [proposalId, id]);
    return this.run('INSERT INTO proposal_categories (proposal_id, category_id) VALUES ?', [values], conn);
  }

  /** The proposal id, only if this user owns it. */
  findOwnedProposal(proposalId, userId) {
    return this.row(
      `SELECT rp.id FROM research_proposals rp
         JOIN faculty i ON rp.instructor_id = i.id
        WHERE rp.id = ? AND i.user_id = ?`,
      [proposalId, userId]
    );
  }
}

module.exports = new CategoryRepository();
