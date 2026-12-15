const { BaseRepository } = require('../data/BaseRepository');

/** Technology transfer cases (tech_transfers). */
class TechTransferRepository extends BaseRepository {
  constructor() {
    super('tech_transfers');
  }

  count(where, params) {
    return this.value(`SELECT COUNT(*) AS total FROM tech_transfers t ${where}`, params);
  }

  findPage(where, params, { perPage, offset }) {
    return this.rows(
      `SELECT t.*, i.first_name, i.last_name, rp.title AS proposal_title
       FROM tech_transfers t
       JOIN faculty i ON t.instructor_id = i.id
       LEFT JOIN research_proposals rp ON t.proposal_id = rp.id AND rp.instructor_id = t.instructor_id AND rp.deleted_at IS NULL
       ${where}
       ORDER BY t.updated_at DESC, t.id DESC
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );
  }

  findDetail(id) {
    return this.row(
      `SELECT t.*, i.first_name, i.last_name, rp.title AS proposal_title
       FROM tech_transfers t
       JOIN faculty i ON t.instructor_id = i.id
       LEFT JOIN research_proposals rp ON t.proposal_id = rp.id AND rp.instructor_id = t.instructor_id AND rp.deleted_at IS NULL
       WHERE t.id = ? AND t.deleted_at IS NULL`,
      [id]
    );
  }

  findLiveForWrite(id) {
    return this.row(
      'SELECT instructor_id, stage, proposal_id FROM tech_transfers WHERE id = ? AND deleted_at IS NULL',
      [id]
    );
  }

  /** The most recently updated tech transfer case for a given research proposal. */
  findLatestByProposal(proposalId) {
    return this.row(
      `SELECT id, stage, status
         FROM tech_transfers
        WHERE proposal_id = ? AND deleted_at IS NULL
        ORDER BY updated_at DESC
        LIMIT 1`,
      [proposalId]
    );
  }

  async create(instructorId, columns, values, conn) {
    const allColumns = ['instructor_id', ...columns];
    const result = await this.run(
      `INSERT INTO tech_transfers (${allColumns.join(', ')})
       VALUES (${allColumns.map(() => '?').join(', ')})`,
      [instructorId, ...columns.map(key => values[key])], conn
    );
    return result.insertId;
  }

  patch(id, { clause, params }) {
    return this.run(`UPDATE tech_transfers SET ${clause} WHERE id = ?`, [...params, id]);
  }

  softDelete(id) {
    return this.run('UPDATE tech_transfers SET deleted_at = NOW(), updated_at = NOW() WHERE id = ?', [id]);
  }
}

module.exports = new TechTransferRepository();
