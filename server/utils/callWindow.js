const db = require('../config/db');

const SUBMISSION_TYPE_LABELS = { proposal: 'R&D Proposal Hearing', complete_paper: 'In-House Review' };
const QUARTER_LABELS = { 1: '1st Quarter', 2: '2nd Quarter', 3: '3rd Quarter', 4: '4th Quarter' };

function windowLabel(cycleYear, quarter, submissionType) {
  const type = SUBMISSION_TYPE_LABELS[submissionType] || submissionType;
  // A quarter outside 1..4 is rejected upstream, but the message still has to
  // read as a sentence if one ever reaches here.
  const when = [QUARTER_LABELS[quarter], cycleYear].filter(Boolean).join(' ');
  return when ? `${when} ${type}` : type;
}

/**
 * Why a submission window is not accepting entries, or null when it is.
 *
 * A window is *active* only when the RMEC has actually published a call for it
 * and that call's deadline has not passed. Both halves matter: faculty may not
 * start or hand in an entry for a quarter nobody has called for, and may not
 * hand one in after the published cut-off.
 *
 * "Closed" is measured against the deadline in call_schedules using the
 * database's CURDATE(), never a date sent by the client — the whole point is
 * that the cut-off is the same for everyone. The deadline day itself counts as
 * open; only the day *after* it closes the window. A published call with no
 * deadline set stays open indefinitely.
 *
 * @param {number|null} cycleYear
 * @param {number|null} quarter
 * @param {string} submissionType
 * @param {object} [conn] - connection to use (so it can run inside a transaction)
 * @returns {Promise<{reason: string, deadline_date: string|null, message: string}|null>} null when active
 */
async function findInactiveWindow(cycleYear, quarter, submissionType, conn = db) {
  if (!cycleYear || !quarter) {
    return {
      reason: 'no_window',
      deadline_date: null,
      message: 'Select the cycle year and quarter this entry belongs to.',
    };
  }

  const [rows] = await conn.query(
    `SELECT DATE_FORMAT(deadline_date, '%Y-%m-%d') AS deadline_date,
            DATEDIFF(CURDATE(), deadline_date) AS days_past
     FROM call_schedules
     WHERE cycle_year = ? AND quarter = ? AND submission_type = ?
       AND is_published = 1`,
    [cycleYear, quarter, submissionType]
  );

  const label = windowLabel(cycleYear, quarter, submissionType);

  if (!rows.length) {
    return {
      reason: 'no_call',
      deadline_date: null,
      message: `There is no open call for the ${label}. Wait for the RMEC to publish this window before submitting.`,
    };
  }

  const { deadline_date, days_past } = rows[0];
  if (deadline_date && days_past > 0) {
    return {
      reason: 'closed',
      deadline_date,
      message: `Submissions for the ${label} closed on ${deadline_date}. Contact the RMEC if you need this window reopened.`,
    };
  }

  return null;
}

/**
 * Every window currently accepting entries — a published call whose deadline
 * has not passed. Used to decide whether the submission form opens at all,
 * and which (year, quarter, type) combinations it may offer.
 *
 * @param {object} [conn]
 * @returns {Promise<Array>} one row per open window, soonest deadline first
 */
async function listOpenWindows(conn = db) {
  const [rows] = await conn.query(
    `SELECT id, cycle_year, quarter, submission_type,
            DATE_FORMAT(activity_start, '%Y-%m-%d') AS activity_start,
            DATE_FORMAT(activity_end,   '%Y-%m-%d') AS activity_end,
            DATE_FORMAT(deadline_date,  '%Y-%m-%d') AS deadline_date,
            host, host_institutions, host_campuses, notes
       FROM call_schedules
      WHERE is_published = 1
        AND (deadline_date IS NULL OR DATEDIFF(CURDATE(), deadline_date) <= 0)
      ORDER BY deadline_date IS NULL, deadline_date ASC, cycle_year ASC, quarter ASC`
  );
  return rows;
}

module.exports = { findInactiveWindow, listOpenWindows };
