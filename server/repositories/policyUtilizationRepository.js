const { BaseRepository } = require('../data/BaseRepository');

const COLUMNS = `u.id, u.proposal_id, u.instructor_id, u.title, u.stage, u.stakeholder, u.policy_id,
  DATE_FORMAT(u.stage_date, '%Y-%m-%d') AS stage_date, u.description, u.updated_at,
  u.verification_status, u.verification_remarks, u.verified_at,
  p.title AS policy_title, p.policy_number`;

/** Research policy utilization records (migration 091). */
class PolicyUtilizationRepository extends BaseRepository {
  constructor() {
    super('research_policy_utilizations');
  }

  findForResearch(ids) {
    if (!ids.length) return Promise.resolve([]);
    return this.rows(
      `SELECT ${COLUMNS}
         FROM research_policy_utilizations u
         LEFT JOIN policies p ON p.id = u.policy_id
        WHERE u.deleted_at IS NULL AND u.proposal_id IN (${ids.map(() => '?').join(',')})
        ORDER BY u.updated_at DESC, u.id DESC`,
      ids
    );
  }

  find(id) {
    return this.row(
      `SELECT ${COLUMNS} FROM research_policy_utilizations u
         LEFT JOIN policies p ON p.id = u.policy_id
        WHERE u.id = ? AND u.deleted_at IS NULL`,
      [id]
    );
  }

  findResearchOwner(proposalId) {
    return this.row('SELECT id, instructor_id FROM research_proposals WHERE id = ? AND deleted_at IS NULL', [proposalId]);
  }

  policyExists(policyId) {
    return this.value('SELECT COUNT(*) FROM policies WHERE id = ? AND deleted_at IS NULL', [policyId]).then(n => Number(n) > 0);
  }

  /** Register entries to link an adopted policy to. */
  policyOptions() {
    return this.rows(
      `SELECT id, title, policy_number, status FROM policies
        WHERE deleted_at IS NULL AND status IN ('active', 'superseded', 'draft')
        ORDER BY updated_at DESC LIMIT 200`
    );
  }

  async create(v) {
    const result = await this.run(
      `INSERT INTO research_policy_utilizations
         (proposal_id, instructor_id, title, stage, stakeholder, policy_id, stage_date, description, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [v.proposal_id, v.instructor_id, v.title, v.stage, v.stakeholder, v.policy_id, v.stage_date, v.description, v.created_by]
    );
    return result.insertId;
  }

  update(id, values) {
    const keys = Object.keys(values);
    if (!keys.length) return Promise.resolve();
    return this.run(
      `UPDATE research_policy_utilizations SET ${keys.map(k => `${k} = ?`).join(', ')} WHERE id = ?`,
      [...keys.map(k => values[k]), id]
    );
  }

  softDelete(id) {
    return this.run('UPDATE research_policy_utilizations SET deleted_at = NOW() WHERE id = ?', [id]);
  }
}

module.exports = new PolicyUtilizationRepository();
