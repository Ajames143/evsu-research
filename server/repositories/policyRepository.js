const { BaseRepository } = require('../data/BaseRepository');

const SELECT_COLUMNS = `p.id, p.policy_number, p.title, p.doc_type, p.description,
       p.issuing_office, p.effective_date, p.review_date, p.status, p.version,
       p.supersedes_id, p.source_proposal_id, p.file_name, p.file_path, p.file_size, p.file_type,
       p.created_at, p.updated_at`;

/** The policy register. */
class PolicyRepository extends BaseRepository {
  constructor() {
    super('policies');
  }

  count(where, params) {
    return this.value(`SELECT COUNT(*) AS total FROM policies p ${where}`, params);
  }

  findPage(where, params, { perPage, offset }) {
    return this.rows(
      `SELECT ${SELECT_COLUMNS}, prev.title AS supersedes_title
         FROM policies p
         LEFT JOIN policies prev ON prev.id = p.supersedes_id
         ${where}
        ORDER BY p.effective_date IS NULL, p.effective_date DESC, p.id DESC
        LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );
  }

  findDetail(id) {
    return this.row(
      `SELECT ${SELECT_COLUMNS}, prev.title AS supersedes_title
         FROM policies p
         LEFT JOIN policies prev ON prev.id = p.supersedes_id
        WHERE p.id = ? AND p.deleted_at IS NULL`,
      [id]
    );
  }

  /** The whole row — the update path needs every current value. */
  findLive(id) {
    return this.row('SELECT * FROM policies WHERE id = ? AND deleted_at IS NULL', [id]);
  }

  findLiveId(id) {
    return this.row('SELECT id FROM policies WHERE id = ? AND deleted_at IS NULL', [id]);
  }

  async create(values) {
    const result = await this.run(
      `INSERT INTO policies
         (policy_number, title, doc_type, description, issuing_office,
          effective_date, review_date, status, supersedes_id, source_proposal_id, version,
          file_name, file_path, file_size, file_type, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        values.policyNumber, values.title, values.docType, values.description,
        values.issuingOffice, values.effectiveDate, values.reviewDate, values.status,
        values.supersedesId, values.sourceProposalId, values.version,
        values.fileName, values.filePath, values.fileSize, values.fileType,
        values.createdBy,
      ]
    );
    return result.insertId;
  }

  /** Full overwrite of the editable columns; the attachment moves only if replaced. */
  update(id, values, file) {
    return this.run(
      `UPDATE policies
          SET policy_number = ?, title = ?, doc_type = ?, description = ?,
              issuing_office = ?, effective_date = ?, review_date = ?,
              status = ?, version = ?, source_proposal_id = ?
              ${file ? ', file_name = ?, file_path = ?, file_size = ?, file_type = ?' : ''}
        WHERE id = ?`,
      [
        values.policyNumber, values.title, values.docType, values.description,
        values.issuingOffice, values.effectiveDate, values.reviewDate,
        values.status, values.version, values.sourceProposalId,
        ...(file ? [file.fileName, file.filePath, file.fileSize, file.fileType] : []),
        id,
      ]
    );
  }

  /** The one policy (if any) that resulted from a given research proposal. */
  findByProposal(proposalId) {
    return this.row(
      `SELECT id, title, status, doc_type, effective_date
         FROM policies
        WHERE source_proposal_id = ? AND deleted_at IS NULL
        ORDER BY updated_at DESC
        LIMIT 1`,
      [proposalId]
    );
  }

  /** Retires the predecessor when its replacement is published. */
  markSuperseded(id) {
    return this.run("UPDATE policies SET status = 'superseded' WHERE id = ? AND status = 'active'", [id]);
  }

  softDelete(id) {
    return this.run('UPDATE policies SET deleted_at = NOW() WHERE id = ? AND deleted_at IS NULL', [id]);
  }

  /** Everyone who should hear about a new issuance. */
  findActiveUserIds() {
    return this.rows('SELECT id FROM users WHERE is_active = 1 AND deleted_at IS NULL');
  }
}

module.exports = new PolicyRepository();
module.exports.SELECT_COLUMNS = SELECT_COLUMNS;
