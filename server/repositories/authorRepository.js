const { BaseRepository } = require('../data/BaseRepository');

/** The author roster on a submission (submission_authors). */
class AuthorRepository extends BaseRepository {
  constructor() {
    super('submission_authors');
  }

  findByProposal(proposalId) {
    return this.rows(
      `SELECT sa.*,
              i.first_name AS instr_first, i.last_name AS instr_last, i.photo,
              d.name AS department
         FROM submission_authors sa
         LEFT JOIN faculty i ON sa.instructor_id = i.id
         LEFT JOIN departments d ON i.department_id = d.id
        WHERE sa.proposal_id = ?
        ORDER BY sa.sort_order, sa.id`,
      [proposalId]
    );
  }

  findProposalOwner(proposalId, conn) {
    return this.row(
      `SELECT rp.id, rp.instructor_id, i.user_id FROM research_proposals rp
         JOIN faculty i ON rp.instructor_id = i.id
        WHERE rp.id = ? AND rp.deleted_at IS NULL`,
      [proposalId], conn
    );
  }

  /** Locks the parent proposal so a concurrent add cannot race the cap check. */
  lockProposal(proposalId, conn) {
    return this.row('SELECT id FROM research_proposals WHERE id = ? FOR UPDATE', [proposalId], conn);
  }

  countAndLastOrder(proposalId, conn) {
    return this.row(
      'SELECT COUNT(*) AS cnt, COALESCE(MAX(sort_order), -1) AS maxOrder FROM submission_authors WHERE proposal_id = ?',
      [proposalId],
      conn
    );
  }

  async insertCoAuthor({ proposalId, instructorId, name, email, affiliation, sortOrder, isExternal }, conn) {
    const result = await this.run(
      `INSERT INTO submission_authors (proposal_id, instructor_id, name, email, author_role, affiliation, sort_order, is_external)
       VALUES (?, ?, ?, ?, 'co', ?, ?, ?)`,
      [proposalId, instructorId, name, email, affiliation, sortOrder, isExternal],
      conn
    );
    return result.insertId;
  }

  findForUpdate(authorId, conn) {
    return this.row('SELECT proposal_id FROM submission_authors WHERE id = ? FOR UPDATE', [authorId], conn);
  }

  /** Demotes whoever currently holds the lead, so exactly one remains. */
  demoteOtherLeads(proposalId, keepAuthorId, conn) {
    return this.run(
      `UPDATE submission_authors SET author_role='co' WHERE proposal_id = ? AND id <> ? AND author_role='lead'`,
      [proposalId, keepAuthorId],
      conn
    );
  }

  patch(authorId, sets, params, conn) {
    return this.run(
      `UPDATE submission_authors SET ${sets.join(',')} WHERE id=?`,
      [...params, authorId],
      conn
    );
  }

  /** The roster in display order, locked for a renumber. */
  findOrderForUpdate(proposalId, conn) {
    return this.rows(
      'SELECT id, author_role FROM submission_authors WHERE proposal_id = ? ORDER BY sort_order, id FOR UPDATE',
      [proposalId], conn
    );
  }

  setSortOrder(authorId, proposalId, sortOrder, conn) {
    return this.run(
      'UPDATE submission_authors SET sort_order=? WHERE id=? AND proposal_id=?',
      [sortOrder, authorId, proposalId],
      conn
    );
  }

  findAuthor(authorId) {
    return this.row(
      'SELECT id, proposal_id, author_role FROM submission_authors WHERE id = ?',
      [authorId]
    );
  }

  remove(authorId) {
    return this.run('DELETE FROM submission_authors WHERE id = ?', [authorId]);
  }
  findFacultyByEmail(email, conn) {
    const trimmed = (email || '').trim().toLowerCase();
    if (!trimmed) return null;
    return this.row(
      `SELECT i.id, CONCAT(i.first_name, ' ', i.last_name) AS full_name, u.email
         FROM faculty i
         JOIN users u ON u.id = i.user_id
        WHERE LOWER(u.email) = ?
        LIMIT 1`,
      [trimmed],
      conn
    );
  }

  findFacultyByName(name, conn) {
    const trimmed = (name || '').trim();
    if (!trimmed) return null;
    return this.row(
      `SELECT i.id, CONCAT(i.first_name, ' ', i.last_name) AS full_name, u.email
         FROM faculty i
         LEFT JOIN users u ON u.id = i.user_id
        WHERE TRIM(CONCAT(i.first_name, ' ', i.last_name)) = ?
           OR TRIM(CONCAT(i.last_name, ', ', i.first_name)) = ?
           OR TRIM(CONCAT(i.last_name, ' ', i.first_name)) = ?
        LIMIT 1`,
      [trimmed, trimmed, trimmed],
      conn
    );
  }
}

module.exports = new AuthorRepository();
