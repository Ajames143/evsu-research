const { BaseRepository } = require('../data/BaseRepository');

// mysql2 hands DATE columns back as JS Date objects, which JSON-serialize to a
// UTC timestamp — with the pool's +08:00 timezone that lands on the *previous*
// calendar day for the client. These are plain calendar dates (no time, no
// zone), so they are formatted as YYYY-MM-DD in SQL and stay strings end to end.
const SELECT_COLS = `
  id, cycle_year, quarter, submission_type,
  DATE_FORMAT(activity_start, '%Y-%m-%d') AS activity_start,
  DATE_FORMAT(activity_end,   '%Y-%m-%d') AS activity_end,
  DATE_FORMAT(deadline_date,  '%Y-%m-%d') AS deadline_date,
  host, host_campuses, host_institutions, notes, is_published,
  DATE_FORMAT(scheduled_send_at, '%Y-%m-%dT%H:%i') AS scheduled_send_at,
  DATE_FORMAT(sent_at, '%Y-%m-%d %H:%i') AS sent_at,
  created_at, updated_at
`;

/** The call calendar (call_schedules). */
class CallScheduleRepository extends BaseRepository {
  constructor() {
    super('call_schedules');
  }

  findAll(where, params) {
    return this.rows(
      `SELECT ${SELECT_COLS} FROM call_schedules
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY cycle_year, quarter, activity_start`,
      params
    );
  }

  /**
   * Every year the calendar knows about — lets the page offer exactly the
   * cycles that exist instead of guessing "this year and next".
   */
  distinctYears(publishedOnly) {
    return this.rows(
      `SELECT DISTINCT cycle_year FROM call_schedules
       ${publishedOnly ? 'WHERE is_published = 1' : ''}
       ORDER BY cycle_year`
    );
  }

  /**
   * The database's own date. The countdown shown next to each deadline is only
   * meaningful if every client measures it from the same clock, and a
   * workstation with a wrong date otherwise reports a window as closed while
   * the server still accepts entries.
   */
  today() {
    return this.value("SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today");
  }

  /**
   * The other quarters' windows for the same (cycleYear, submissionType) —
   * the minimal columns validateOverlap() needs to detect date-range clashes.
   */
  findSiblings(cycleYear, submissionType) {
    return this.rows(
      `SELECT quarter,
              DATE_FORMAT(activity_start, '%Y-%m-%d') AS activity_start,
              DATE_FORMAT(activity_end,   '%Y-%m-%d') AS activity_end
         FROM call_schedules
        WHERE cycle_year = ? AND submission_type = ?`,
      [cycleYear, submissionType]
    );
  }

  findWindow(cycleYear, quarter, submissionType) {
    return this.row(
      `SELECT ${SELECT_COLS} FROM call_schedules WHERE cycle_year = ? AND quarter = ? AND submission_type = ?`,
      [cycleYear, quarter, submissionType]
    );
  }

  findById(id) {
    return this.row(`SELECT ${SELECT_COLS} FROM call_schedules WHERE id = ?`, [id]);
  }

  update(id, values) {
    return this.run(
      `UPDATE call_schedules
       SET activity_start = ?, activity_end = ?, deadline_date = ?,
           host = ?, host_campuses = ?, host_institutions = ?, notes = ?, is_published = ?,
           scheduled_send_at = ?, sent_at = ?
       WHERE id = ?`,
      [values.activity_start, values.activity_end, values.deadline_date,
       values.host, values.host_campuses, values.host_institutions,
       values.notes, values.is_published, values.scheduled_send_at, values.sent_at, id]
    );
  }

  async insert(key, values) {
    const result = await this.run(
      `INSERT INTO call_schedules
         (cycle_year, quarter, submission_type, activity_start, activity_end,
          deadline_date, host, host_campuses, host_institutions, notes, is_published,
          scheduled_send_at, sent_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [key.cycle_year, key.quarter, key.submission_type,
       values.activity_start, values.activity_end, values.deadline_date,
       values.host, values.host_campuses, values.host_institutions,
       values.notes, values.is_published, values.scheduled_send_at, values.sent_at]
    );
    return result.insertId;
  }

  remove(id) {
    return this.run('DELETE FROM call_schedules WHERE id = ?', [id]);
  }

  /** Published windows whose scheduled send has arrived and hasn't fired yet. */
  findDueScheduledSends() {
    return this.rows(
      `SELECT ${SELECT_COLS} FROM call_schedules
       WHERE is_published = 1 AND scheduled_send_at IS NOT NULL
         AND scheduled_send_at <= NOW() AND sent_at IS NULL`
    );
  }

  /**
   * Atomically claim a due row before dispatching its announcement.
   * Sets sent_at = NOW() only when it is still NULL, so a concurrent or
   * restarted cron tick that lost the race sees affectedRows = 0 and skips.
   * Must be called BEFORE dispatch — that makes sent_at the mutex, not a
   * post-dispatch receipt stamp.
   */
  claimSend(id) {
    return this.run(
      'UPDATE call_schedules SET sent_at = NOW() WHERE id = ? AND sent_at IS NULL',
      [id]
    );
  }

  /**
   * Roll back a claim when dispatch fails, so the next cron tick can retry
   * rather than silently dropping the announcement.
   * Only called from the catch branch of sendDueScheduled.
   */
  unclaimSend(id) {
    return this.run(
      'UPDATE call_schedules SET sent_at = NULL WHERE id = ?',
      [id]
    );
  }

  /**
   * The published call governing one (year, quarter, type) window, with how
   * far past its deadline today is. Used to decide whether a submission is
   * still allowed in.
   */
  findPublishedWindow(cycleYear, quarter, submissionType, conn) {
    return this.rows(
      `SELECT DATE_FORMAT(deadline_date, '%Y-%m-%d') AS deadline_date,
            DATEDIFF(CURDATE(), deadline_date) AS days_past
     FROM call_schedules
     WHERE cycle_year = ? AND quarter = ? AND submission_type = ?
       AND is_published = 1`,
      [cycleYear, quarter, submissionType],
      conn
    );
  }

  /** Published calls whose deadline has not passed, soonest first. */
  findOpenWindows(conn) {
    return this.rows(
      `SELECT id, cycle_year, quarter, submission_type,
            DATE_FORMAT(activity_start, '%Y-%m-%d') AS activity_start,
            DATE_FORMAT(activity_end,   '%Y-%m-%d') AS activity_end,
            DATE_FORMAT(deadline_date,  '%Y-%m-%d') AS deadline_date,
            host, host_institutions, host_campuses, notes
       FROM call_schedules
      WHERE is_published = 1
        AND (deadline_date IS NULL OR DATEDIFF(CURDATE(), deadline_date) <= 0)
      ORDER BY deadline_date IS NULL, deadline_date ASC, cycle_year ASC, quarter ASC`,
      undefined,
      conn
    );
  }

  /** Everyone a new or changed call is announced to. */
  findFacultyUserIds() {
    return this.rows(
      "SELECT id FROM users WHERE role = 'faculty' AND is_active = 1 AND deleted_at IS NULL"
    );
  }

  /** Same audience as findFacultyUserIds, with the name/email the email template needs. */
  findFacultyRecipients() {
    return this.rows(
      `SELECT u.id, u.email, f.first_name, f.last_name
       FROM users u
       JOIN faculty f ON f.user_id = u.id
       WHERE u.role = 'faculty' AND u.is_active = 1 AND u.deleted_at IS NULL`
    );
  }
}

module.exports = new CallScheduleRepository();
module.exports.SELECT_COLS = SELECT_COLS;
