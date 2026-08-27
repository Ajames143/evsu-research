const { BaseRepository } = require('../data/BaseRepository');

/** Scoring rubrics and their criteria. */
class RubricRepository extends BaseRepository {
  constructor() {
    super('review_rubrics');
  }

  findAll(where, params) {
    return this.rows(
      `SELECT id, name, submission_type, version, is_active, created_at, updated_at
         FROM review_rubrics ${where}
        ORDER BY submission_type, version DESC`,
      params
    );
  }

  /** The live instrument for a submission type, highest version wins. */
  findActiveFor(submissionType, conn) {
    return this.row(
      `SELECT id, name, submission_type, version
       FROM review_rubrics
      WHERE submission_type = ? AND is_active = 1
      ORDER BY version DESC LIMIT 1`,
      [submissionType],
      conn
    );
  }

  /** One rubric's criteria, in display order. */
  findCriteria(rubricId, conn) {
    return this.rows(
      `SELECT id, sort_order, label, description, weight, max_score
       FROM review_criteria WHERE rubric_id = ? ORDER BY sort_order, id`,
      [rubricId],
      conn
    );
  }

  findCriteriaFor(rubricIds) {
    return this.rows(
      `SELECT id, rubric_id, sort_order, label, description, weight, max_score
         FROM review_criteria WHERE rubric_id IN (?) ORDER BY rubric_id, sort_order, id`,
      [rubricIds]
    );
  }

  findWeights(rubricId) {
    return this.rows('SELECT weight FROM review_criteria WHERE rubric_id = ?', [rubricId]);
  }

  /** How many scores each rubric already carries — drives edit-vs-clone. */
  countScoresFor(rubricIds) {
    return this.rows(
      'SELECT rubric_id, COUNT(*) AS n FROM reviews WHERE rubric_id IN (?) GROUP BY rubric_id',
      [rubricIds]
    );
  }

  async countScores(rubricId, conn) {
    const row = await this.row('SELECT COUNT(*) AS n FROM reviews WHERE rubric_id = ?', [rubricId], conn);
    return Number(row.n);
  }

  find(rubricId) {
    return this.row('SELECT id, name FROM review_rubrics WHERE id = ?', [rubricId]);
  }

  findSource(rubricId) {
    return this.row('SELECT name, submission_type FROM review_rubrics WHERE id = ?', [rubricId]);
  }

  findActivationTarget(rubricId) {
    return this.row('SELECT id, submission_type, is_active FROM review_rubrics WHERE id = ?', [rubricId]);
  }

  async nextVersion(submissionType, conn) {
    const row = await this.row(
      'SELECT COALESCE(MAX(version), 0) + 1 AS nextVersion FROM review_rubrics WHERE submission_type = ?',
      [submissionType],
      conn
    );
    return row.nextVersion;
  }

  /** Always created stood down — activation is its own deliberate step. */
  async createDraft({ name, submissionType, version, createdBy }, conn) {
    const result = await this.run(
      'INSERT INTO review_rubrics (name, submission_type, version, is_active, created_by) VALUES (?,?,?,0,?)',
      [name, submissionType, version, createdBy],
      conn
    );
    return result.insertId;
  }

  rename(rubricId, name, conn) {
    return this.run(
      'UPDATE review_rubrics SET name = ?, updated_at = NOW() WHERE id = ?',
      [name, rubricId],
      conn
    );
  }

  clearCriteria(rubricId, conn) {
    return this.run('DELETE FROM review_criteria WHERE rubric_id = ?', [rubricId], conn);
  }

  insertCriterion(rubricId, { sortOrder, label, description, weight, maxScore }, conn) {
    return this.run(
      `INSERT INTO review_criteria (rubric_id, sort_order, label, description, weight, max_score)
       VALUES (?,?,?,?,?,?)`,
      [rubricId, sortOrder, label, description, weight, maxScore],
      conn
    );
  }

  copyCriteria(fromRubricId, toRubricId, conn) {
    return this.run(
      `INSERT INTO review_criteria (rubric_id, sort_order, label, description, weight, max_score)
       SELECT ?, sort_order, label, description, weight, max_score
         FROM review_criteria WHERE rubric_id = ?`,
      [toRubricId, fromRubricId],
      conn
    );
  }

  /** At most one active rubric per submission type. */
  deactivateOthers(submissionType, keepRubricId, conn) {
    return this.run(
      'UPDATE review_rubrics SET is_active = 0, updated_at = NOW() WHERE submission_type = ? AND id <> ?',
      [submissionType, keepRubricId],
      conn
    );
  }

  activate(rubricId, conn) {
    return this.run('UPDATE review_rubrics SET is_active = 1, updated_at = NOW() WHERE id = ?', [rubricId], conn);
  }

  deactivate(rubricId) {
    return this.run('UPDATE review_rubrics SET is_active = 0, updated_at = NOW() WHERE id = ?', [rubricId]);
  }
}

module.exports = new RubricRepository();
