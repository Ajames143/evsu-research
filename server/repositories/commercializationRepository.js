const { BaseRepository } = require('../data/BaseRepository');

/** Commercialization records (commercialization_records). */
class CommercializationRepository extends BaseRepository {
  constructor() {
    super('commercialization_records');
  }

  count(where, params) {
    return this.value(`SELECT COUNT(*) AS total FROM commercialization_records c ${where}`, params);
  }

  findPage(where, params, { perPage, offset }) {
    return this.rows(
      `SELECT c.*, i.first_name, i.last_name,
              rp.title AS proposal_title, t.title AS tech_transfer_title
       FROM commercialization_records c
       JOIN faculty i ON c.instructor_id = i.id
       LEFT JOIN research_proposals rp ON c.proposal_id = rp.id AND rp.instructor_id = c.instructor_id AND rp.deleted_at IS NULL
       LEFT JOIN tech_transfers t ON c.tech_transfer_id = t.id
       ${where}
       ORDER BY c.launch_date IS NULL, c.launch_date DESC, c.id DESC
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );
  }

  findLiveForWrite(id) {
    return this.row(
      'SELECT instructor_id, stage, proposal_id FROM commercialization_records WHERE id = ? AND deleted_at IS NULL',
      [id]
    );
  }

  /** The most recently updated commercialization record for a given research proposal. */
  findLatestByProposal(proposalId) {
    return this.row(
      `SELECT id, stage
         FROM commercialization_records
        WHERE proposal_id = ? AND deleted_at IS NULL
        ORDER BY updated_at DESC
        LIMIT 1`,
      [proposalId]
    );
  }

  async create(instructorId, columns, values) {
    const allColumns = ['instructor_id', ...columns];
    const result = await this.run(
      `INSERT INTO commercialization_records (${allColumns.join(', ')})
       VALUES (${allColumns.map(() => '?').join(', ')})`,
      [instructorId, ...columns.map(key => values[key])]
    );
    return result.insertId;
  }

  patch(id, { clause, params }) {
    return this.run(`UPDATE commercialization_records SET ${clause} WHERE id = ?`, [...params, id]);
  }

  softDelete(id) {
    return this.run(
      'UPDATE commercialization_records SET deleted_at = NOW(), updated_at = NOW() WHERE id = ?',
      [id]
    );
  }
}

module.exports = new CommercializationRepository();
