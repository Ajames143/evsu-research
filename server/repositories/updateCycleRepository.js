const { BaseRepository } = require('../data/BaseRepository');

/**
 * Faculty Update Cycle data (migration 080).
 *
 * A faculty member's active records are the same three sets everywhere, so the
 * UNION lives in one place. Dates come back as YYYY-MM-DD strings.
 */
const ACTIVE_RECORDS = `
  SELECT 'proposal' AS record_type, rp.id AS record_id, rp.title,
         rp.stage AS state, rp.submission_type AS subtype, rp.updated_at, rp.created_at
    FROM research_proposals rp
   WHERE rp.deleted_at IS NULL
     AND (rp.instructor_id = ? OR EXISTS (
           SELECT 1 FROM submission_authors sa
            WHERE sa.proposal_id = rp.id AND sa.instructor_id = ?))
     AND (rp.stage IN ('approved', 'ongoing')
          OR (rp.submission_type = 'complete_paper' AND rp.stage = 'completed'
              AND COALESCE(rp.is_published_study, 0) = 0
              AND NOT EXISTS (SELECT 1 FROM publications p
                               WHERE p.deleted_at IS NULL AND p.status = 'completed' AND p.proposal_id IN (rp.id, rp.parent_proposal_id))))
  UNION ALL
  SELECT 'tech_transfer', tt.id, tt.title, tt.stage, NULL, tt.updated_at, tt.created_at
    FROM tech_transfers tt
   WHERE tt.deleted_at IS NULL AND tt.instructor_id = ? AND tt.status = 'active'
  UNION ALL
  SELECT 'commercialization', c.id, c.product_name, c.stage, NULL, c.updated_at, c.created_at
    FROM commercialization_records c
   WHERE c.deleted_at IS NULL AND c.instructor_id = ? AND c.stage <> 'discontinued'`;

const RECORDS_WITH_CHANGES = `
  WITH cycle_start AS (
    SELECT GREATEST(CAST(opens_on AS DATETIME), created_at) AS starts_at
      FROM update_cycles WHERE id = ?
  ), active_records AS (${ACTIVE_RECORDS})
  SELECT r.record_type, r.record_id, r.title, r.state, r.subtype, r.updated_at,
         (r.created_at >= cycle.starts_at
          OR COALESCE(
            (SELECT ch.before_content FROM update_cycle_record_changes ch
              WHERE ch.record_type = r.record_type AND ch.record_id = r.record_id
                AND ch.changed_at >= cycle.starts_at
              ORDER BY ch.changed_at, ch.id LIMIT 1)
            <>
            (SELECT ch.after_content FROM update_cycle_record_changes ch
              WHERE ch.record_type = r.record_type AND ch.record_id = r.record_id
                AND ch.changed_at >= cycle.starts_at
              ORDER BY ch.changed_at DESC, ch.id DESC LIMIT 1), 0)
          OR (r.record_type = 'proposal' AND (
            EXISTS (SELECT 1 FROM progress_updates pu WHERE pu.proposal_id = r.record_id
                      AND pu.created_at >= cycle.starts_at)
            OR EXISTS (SELECT 1 FROM proposal_documents pd WHERE pd.proposal_id = r.record_id
                         AND pd.created_at >= cycle.starts_at)
          ))) AS has_saved_change
    FROM active_records r CROSS JOIN cycle_start cycle`;

const CYCLE_COLUMNS = `id, name, period_id, DATE_FORMAT(opens_on, '%Y-%m-%d') AS opens_on,
  DATE_FORMAT(due_on, '%Y-%m-%d') AS due_on, closed_at, created_at`;

/** Faculty who hold a live faculty account — the people a cycle asks. */
const ROSTER_FROM = `
  FROM faculty f
  JOIN users u ON u.id = f.user_id AND u.role = 'faculty' AND u.is_active = 1 AND u.deleted_at IS NULL
  LEFT JOIN departments d ON d.id = f.department_id`;

class UpdateCycleRepository extends BaseRepository {
  constructor() {
    super('update_cycles');
  }

  today() {
    return this.value("SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today");
  }

  findAll() {
    return this.rows(`SELECT ${CYCLE_COLUMNS} FROM update_cycles ORDER BY opens_on DESC, id DESC`);
  }

  find(id) {
    return this.row(`SELECT ${CYCLE_COLUMNS} FROM update_cycles WHERE id = ?`, [id]);
  }

  /** The unclosed cycle, whether or not it has opened yet. */
  findUnclosed() {
    return this.row(`SELECT ${CYCLE_COLUMNS} FROM update_cycles WHERE closed_at IS NULL ORDER BY opens_on DESC LIMIT 1`);
  }

  /** The cycle faculty are answering right now. */
  findCurrent() {
    return this.row(
      `SELECT ${CYCLE_COLUMNS} FROM update_cycles
        WHERE closed_at IS NULL AND opens_on <= CURDATE()
        ORDER BY opens_on DESC LIMIT 1`
    );
  }

  async create({ name, periodId, opensOn, dueOn, userId }) {
    const result = await this.run(
      'INSERT INTO update_cycles (name, period_id, opens_on, due_on, created_by) VALUES (?, ?, ?, ?, ?)',
      [name, periodId ?? null, opensOn, dueOn, userId]
    );
    return result.insertId;
  }

  update(id, { name, opensOn, dueOn }) {
    return this.run(
      'UPDATE update_cycles SET name = ?, opens_on = ?, due_on = ? WHERE id = ?',
      [name, opensOn, dueOn, id]
    );
  }

  close(id) {
    return this.run('UPDATE update_cycles SET closed_at = NOW() WHERE id = ? AND closed_at IS NULL', [id]);
  }

  // ── One faculty member ──────────────────────────────────────────────

  findActiveRecords(facultyId, cycleId) {
    return this.rows(
      `${RECORDS_WITH_CHANGES} ORDER BY r.record_type, r.title`,
      [cycleId, facultyId, facultyId, facultyId, facultyId]
    );
  }

  findActiveRecord(facultyId, type, id, cycleId) {
    return this.row(
      `${RECORDS_WITH_CHANGES} WHERE r.record_type = ? AND r.record_id = ?`,
      [cycleId, facultyId, facultyId, facultyId, facultyId, type, id]
    );
  }

  findConfirmations(cycleId, facultyId) {
    return this.rows(
      `SELECT record_type, record_id, response, note, confirmed_at
         FROM update_cycle_confirmations WHERE cycle_id = ? AND faculty_id = ?`,
      [cycleId, facultyId]
    );
  }

  upsertConfirmation({ cycleId, facultyId, type, id, response, note, userId }) {
    return this.run(
      `INSERT INTO update_cycle_confirmations
         (cycle_id, faculty_id, record_type, record_id, response, note, confirmed_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE response = VALUES(response), note = VALUES(note),
         confirmed_by = VALUES(confirmed_by), confirmed_at = NOW()`,
      [cycleId, facultyId, type, id, response, note, userId]
    );
  }

  findSubmission(cycleId, facultyId) {
    return this.row(
      'SELECT note, submitted_at FROM update_cycle_submissions WHERE cycle_id = ? AND faculty_id = ?',
      [cycleId, facultyId]
    );
  }

  createSubmission({ cycleId, facultyId, note, userId }) {
    return this.run(
      `INSERT INTO update_cycle_submissions (cycle_id, faculty_id, note, submitted_by)
       VALUES (?, ?, ?, ?)`,
      [cycleId, facultyId, note, userId]
    );
  }

  lastConfirmed(facultyId) {
    return this.value(
      'SELECT MAX(submitted_at) AS last FROM update_cycle_submissions WHERE faculty_id = ?',
      [facultyId]
    );
  }

  // ── The roster ──────────────────────────────────────────────────────

  /**
   * Every faculty member with their submission for this cycle and their last
   * confirmation from any cycle. The status is derived in the service.
   */
  findRoster(cycleId) {
    return this.rows(
      `SELECT f.id AS faculty_id, f.first_name, f.last_name, f.academic_rank, f.campus,
              d.name AS department, u.id AS user_id,
              s.submitted_at, s.note,
              (SELECT MAX(s2.submitted_at) FROM update_cycle_submissions s2 WHERE s2.faculty_id = f.id) AS last_confirmed_at,
              (SELECT COUNT(*) FROM update_cycle_confirmations c
                WHERE c.cycle_id = ? AND c.faculty_id = f.id AND c.response = 'updated') AS updated_records
       ${ROSTER_FROM}
       LEFT JOIN update_cycle_submissions s ON s.cycle_id = ? AND s.faculty_id = f.id
       ORDER BY f.last_name, f.first_name`,
      [cycleId, cycleId]
    );
  }

  findRosterUserIds() {
    return this.rows(`SELECT u.id ${ROSTER_FROM}`).then(rows => rows.map(r => r.id));
  }
}

module.exports = new UpdateCycleRepository();
