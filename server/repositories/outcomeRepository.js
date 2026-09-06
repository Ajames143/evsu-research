const { BaseRepository } = require('../data/BaseRepository');

/** Outcome indicators, their readings, and delivery milestones. */
class OutcomeRepository extends BaseRepository {
  constructor() {
    super('proposal_indicators');
  }

  // ── Indicators ────────────────────────────────────────────────────────────

  countIndicators(where, params) {
    return this.value(
      `SELECT COUNT(*) AS total
       FROM proposal_indicators pi
       JOIN research_proposals rp ON pi.proposal_id = rp.id
       ${where}`,
      params
    );
  }

  findIndicatorPage(where, params, { perPage, offset }) {
    return this.rows(
      `SELECT pi.*, rp.title AS proposal_title,
              (SELECT ir.actual_value FROM indicator_readings ir
                WHERE ir.indicator_id = pi.id ORDER BY ir.as_of_date DESC, ir.id DESC LIMIT 1) AS latest_actual
       FROM proposal_indicators pi
       JOIN research_proposals rp ON pi.proposal_id = rp.id
       ${where}
       ORDER BY pi.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );
  }

  async createIndicator({ proposalId, name, unit, baselineValue, targetValue, targetDate }) {
    const result = await this.run(
      `INSERT INTO proposal_indicators (proposal_id, name, unit, baseline_value, target_value, target_date, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [proposalId, name, unit, baselineValue, targetValue, targetDate]
    );
    return result.insertId;
  }

  findLiveIndicator(indicatorId) {
    return this.row('SELECT proposal_id FROM proposal_indicators WHERE id = ? AND deleted_at IS NULL', [indicatorId]);
  }

  findIndicator(indicatorId) {
    return this.row('SELECT proposal_id FROM proposal_indicators WHERE id = ?', [indicatorId]);
  }

  patchIndicator(indicatorId, { clause, params }) {
    return this.run(`UPDATE proposal_indicators SET ${clause} WHERE id = ?`, [...params, indicatorId]);
  }

  softDeleteIndicator(indicatorId) {
    return this.run(
      'UPDATE proposal_indicators SET deleted_at = NOW(), updated_at = NOW() WHERE id = ?',
      [indicatorId]
    );
  }

  async createReading({ indicatorId, actualValue, asOfDate, remarks, recordedBy }) {
    const result = await this.run(
      'INSERT INTO indicator_readings (indicator_id, actual_value, as_of_date, remarks, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, NOW())',
      [indicatorId, actualValue, asOfDate, remarks, recordedBy]
    );
    return result.insertId;
  }

  // ── Milestones ────────────────────────────────────────────────────────────

  countMilestones(where, params) {
    return this.value(
      `SELECT COUNT(*) AS total
       FROM proposal_milestones pm
       JOIN research_proposals rp ON pm.proposal_id = rp.id
       ${where}`,
      params
    );
  }

  findMilestonePage(where, params, { perPage, offset }) {
    return this.rows(
      `SELECT pm.*, rp.title AS proposal_title
       FROM proposal_milestones pm
       JOIN research_proposals rp ON pm.proposal_id = rp.id
       ${where}
       ORDER BY pm.due_date ASC
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );
  }

  async createMilestone({ proposalId, title, dueDate }) {
    const result = await this.run(
      `INSERT INTO proposal_milestones (proposal_id, title, due_date, created_at, updated_at)
       VALUES (?, ?, ?, NOW(), NOW())`,
      [proposalId, title, dueDate]
    );
    return result.insertId;
  }

  findLiveMilestone(milestoneId) {
    return this.row('SELECT proposal_id FROM proposal_milestones WHERE id = ? AND deleted_at IS NULL', [milestoneId]);
  }

  findMilestone(milestoneId) {
    return this.row('SELECT proposal_id FROM proposal_milestones WHERE id = ?', [milestoneId]);
  }

  patchMilestone(milestoneId, { clause, params }) {
    return this.run(`UPDATE proposal_milestones SET ${clause} WHERE id = ?`, [...params, milestoneId]);
  }

  softDeleteMilestone(milestoneId) {
    return this.run(
      'UPDATE proposal_milestones SET deleted_at = NOW(), updated_at = NOW() WHERE id = ?',
      [milestoneId]
    );
  }
}

module.exports = new OutcomeRepository();
