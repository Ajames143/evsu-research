const db = require('../config/db');

const SUBMISSION_TYPE_LABELS = { proposal: 'R&D Proposal Hearing', complete_paper: 'In-House Review' };
const QUARTER_LABELS = { 1: '1st Quarter', 2: '2nd Quarter', 3: '3rd Quarter', 4: '4th Quarter' };

/**
 * Whether the call window a submission belongs to has already closed.
 *
 * "Closed" is measured against the published deadline in call_schedules using
 * the database's CURDATE(), never a date sent by the client — the whole point
 * is that the cut-off is the same for everyone. The deadline day itself counts
 * as open; only the day *after* it closes the window.
 *
 * A window with no published call is treated as open rather than closed:
 * quarters the RMEC has not circulated yet (1st and 2nd Quarter, next year's
 * cycle) must stay usable, and refusing them here would lock faculty out of
 * every quarter that simply has no row.
 *
 * @param {number|null} cycleYear
 * @param {number|null} quarter
 * @param {string} submissionType
 * @param {object} [conn] - connection to use (so it can run inside a transaction)
 * @returns {Promise<{deadline_date: string, message: string}|null>} null when open
 */
async function findClosedWindow(cycleYear, quarter, submissionType, conn = db) {
  if (!cycleYear || !quarter) return null;

  const [rows] = await conn.query(
    `SELECT DATE_FORMAT(deadline_date, '%Y-%m-%d') AS deadline_date,
            DATEDIFF(CURDATE(), deadline_date) AS days_past
     FROM call_schedules
     WHERE cycle_year = ? AND quarter = ? AND submission_type = ?
       AND is_published = 1 AND deadline_date IS NOT NULL`,
    [cycleYear, quarter, submissionType]
  );

  if (!rows.length || rows[0].days_past <= 0) return null;

  const window = `${QUARTER_LABELS[quarter]} ${cycleYear} ${SUBMISSION_TYPE_LABELS[submissionType] || submissionType}`;
  return {
    deadline_date: rows[0].deadline_date,
    message: `Submissions for the ${window} closed on ${rows[0].deadline_date}. Contact the RMEC if you need this window reopened.`,
  };
}

module.exports = { findClosedWindow };
