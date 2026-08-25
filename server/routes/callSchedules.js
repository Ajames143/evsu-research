const router = require('express').Router();
const db = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const { parseId } = require('../utils/parseId');
const { isManager } = require('../utils/scope');
const { SUBMISSION_TYPES } = require('../constants/workflow');
const { listOpenWindows } = require('../utils/callWindow');
const NotificationService = require('../services/notificationService');
const { logger } = require('../utils/logger');

router.use(verifyToken);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// mysql2 hands DATE columns back as JS Date objects, which JSON-serialize to a
// UTC timestamp — with the pool's +08:00 timezone that lands on the *previous*
// calendar day for the client. These are plain calendar dates (no time, no
// zone), so they are formatted as YYYY-MM-DD in SQL and stay strings end to end.
const SELECT_COLS = `
  id, cycle_year, quarter, submission_type,
  DATE_FORMAT(activity_start, '%Y-%m-%d') AS activity_start,
  DATE_FORMAT(activity_end,   '%Y-%m-%d') AS activity_end,
  DATE_FORMAT(deadline_date,  '%Y-%m-%d') AS deadline_date,
  host, host_campuses, host_institutions, notes, is_published, created_at, updated_at
`;

const MAX_HOST_ENTRIES = 10;

/**
 * A host list (campuses, or institutions) as it arrives from the editor:
 * an array of names, blanks dropped. Anything else — a string, null — becomes
 * an empty list rather than an error, so an older client can still save.
 */
function hostList(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map(v => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean)
    .slice(0, MAX_HOST_ENTRIES);
}

/**
 * The display line the calendar table shows — campuses first, then the
 * schools/colleges, exactly how the circulated call writes it. Derived from
 * the lists on every write, so `host` can never disagree with them.
 */
function composeHost(campuses, institutions) {
  const line = [...campuses, ...institutions].join(', ');
  return line || null;
}

/** Rows carry the two lists as JSON text; hand the client real arrays. */
function parseRow(row) {
  const parse = (v) => {
    if (Array.isArray(v)) return v;
    try { const out = JSON.parse(v || '[]'); return Array.isArray(out) ? out : []; } catch { return []; }
  };
  return {
    ...row,
    host_campuses:     parse(row.host_campuses),
    host_institutions: parse(row.host_institutions),
  };
}

/** Validate an upsert payload. Returns an error string, or null when valid. */
function validate(body) {
  const year = parseInt(body.cycle_year, 10);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return 'cycle_year must be a year between 2000 and 2100.';

  const quarter = parseInt(body.quarter, 10);
  if (!Number.isInteger(quarter) || quarter < 1 || quarter > 4) return 'quarter must be 1, 2, 3 or 4.';

  if (!SUBMISSION_TYPES.includes(body.submission_type)) return 'submission_type must be proposal or complete_paper.';

  if (!DATE_RE.test(body.activity_start || '')) return 'activity_start is required (YYYY-MM-DD).';
  for (const field of ['activity_end', 'deadline_date']) {
    const v = body[field];
    if (v && !DATE_RE.test(v)) return `${field} must be a date (YYYY-MM-DD).`;
  }
  if (body.activity_end && body.activity_end < body.activity_start) {
    return 'activity_end cannot be before activity_start.';
  }
  if (body.deadline_date && body.deadline_date > body.activity_start) {
    return 'The submission deadline must fall on or before the activity date.';
  }

  for (const field of ['host_campuses', 'host_institutions']) {
    if (body[field] !== undefined && !Array.isArray(body[field])) return `${field} must be a list.`;
    if (Array.isArray(body[field])) {
      if (body[field].length > MAX_HOST_ENTRIES) return `${field} allows at most ${MAX_HOST_ENTRIES} entries.`;
      if (body[field].some(v => typeof v === 'string' && v.length > 200)) return `Each ${field} entry is limited to 200 characters.`;
    }
  }
  // `host` is derived, so its column limit is enforced against what the two
  // lists will compose into rather than against a field anyone can type in.
  if ((composeHost(hostList(body.host_campuses), hostList(body.host_institutions)) || '').length > 500) {
    return 'The campus and institution list is too long (max 500 characters combined).';
  }
  if ((body.notes || '').length > 500) return 'notes is too long (max 500 characters).';

  return null;
}

// Normalize an optional text/date field: '' from a form input means "unset".
const nullable = (v) => {
  const s = typeof v === 'string' ? v.trim() : v;
  return s === '' || s === undefined ? null : s;
};

// GET /api/call-schedules/open — the windows accepting entries right now.
// The submission form asks this before it renders: with nothing open there is
// no valid window to file against, so the form doesn't open at all. Declared
// ahead of the generic list route so 'open' is never read as a filter value.
router.get('/open', async (req, res, next) => {
  try {
    const windows = await listOpenWindows();
    // The server's own date, so every client counts down from the same clock
    // the deadline is enforced against.
    const [[{ today }]] = await db.query("SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today");
    // Whether a call is open changes with the clock and with every publish, and
    // a stale hit here closes the submission form for a window that is running.
    res.set('Cache-Control', 'no-store');
    res.json({ windows, today });
  } catch (err) { next(err); }
});

// GET /api/call-schedules?cycle_year=&quarter=&submission_type=
// The published calendar. Everyone authenticated may read it; only managers
// see unpublished (draft) rows they are still preparing.
router.get('/', async (req, res, next) => {
  try {
    const where = [];
    const params = [];

    if (req.query.cycle_year) {
      const year = parseInt(req.query.cycle_year, 10);
      if (!Number.isInteger(year)) return res.status(400).json({ error: 'Invalid cycle_year.' });
      where.push('cycle_year = ?');
      params.push(year);
    }
    if (req.query.quarter) {
      const quarter = parseInt(req.query.quarter, 10);
      if (!Number.isInteger(quarter) || quarter < 1 || quarter > 4) {
        return res.status(400).json({ error: 'Invalid quarter.' });
      }
      where.push('quarter = ?');
      params.push(quarter);
    }
    if (req.query.submission_type) {
      if (!SUBMISSION_TYPES.includes(req.query.submission_type)) {
        return res.status(400).json({ error: 'Invalid submission_type.' });
      }
      where.push('submission_type = ?');
      params.push(req.query.submission_type);
    }
    if (!isManager(req.user)) where.push('is_published = 1');

    const [rows] = await db.query(
      `SELECT ${SELECT_COLS} FROM call_schedules
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY cycle_year, quarter, activity_start`,
      params
    );

    // Every year the calendar knows about — lets the page offer exactly the
    // cycles that exist instead of guessing "this year and next".
    const [years] = await db.query(
      `SELECT DISTINCT cycle_year FROM call_schedules
       ${isManager(req.user) ? '' : 'WHERE is_published = 1'}
       ORDER BY cycle_year`
    );

    // `today` comes from the database rather than the browser: the countdown
    // shown next to each deadline is only meaningful if every client measures
    // it from the same clock, and a workstation with a wrong date otherwise
    // reports a window as closed while the server still accepts entries.
    const [[{ today }]] = await db.query("SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today");

    res.json({ data: rows.map(parseRow), meta: { years: years.map(r => r.cycle_year), today } });
  } catch (err) { next(err); }
});

const TYPE_LABELS    = { proposal: 'Proposal Hearing', complete_paper: 'In-House Review' };
const QUARTER_LABELS = { 1: '1st Quarter', 2: '2nd Quarter', 3: '3rd Quarter', 4: '4th Quarter' };

/**
 * Announce a call to faculty. A draft stays silent, and an edit that only
 * touches the host or notes doesn't re-ping everyone — faculty are told when a
 * window first goes live, and when the dates they plan around actually move.
 * Notifications are best-effort: a failure here must not fail the save.
 */
async function announce(before, after) {
  if (!after.is_published) return;

  const wasPublished = !!(before && before.is_published);
  const datesMoved = before && ['activity_start', 'activity_end', 'deadline_date']
    .some(f => (before[f] || null) !== (after[f] || null));
  if (wasPublished && !datesMoved) return;

  const window = `${QUARTER_LABELS[after.quarter]} ${after.cycle_year} — ${TYPE_LABELS[after.submission_type]}`;
  const deadline = after.deadline_date
    ? `Deadline of submission: ${after.deadline_date}.`
    : 'No submission deadline has been set yet.';

  const [faculty] = await db.query(
    "SELECT id FROM users WHERE role = 'faculty' AND is_active = 1 AND deleted_at IS NULL"
  );
  if (!faculty.length) return;

  await NotificationService.notifyBulk(faculty.map(u => u.id), {
    title:   wasPublished ? 'Call Schedule Updated' : 'New Call for Proposals',
    message: wasPublished
      ? `The schedule for ${window} has changed. ${deadline}`
      : `${window} is now open. ${deadline}`,
    icon:    wasPublished ? 'fa-calendar-day' : 'fa-bullhorn',
    link:    '/research/call',
    category: 'announcements',
  });
}

// PUT /api/call-schedules — create or update the row for one
// (cycle_year, quarter, submission_type) window.
// The audit action is decided by the handler (res.locals.auditAction) because
// one endpoint covers both halves of the upsert — logging every save as an
// "update" would hide who first published a window.
router.put('/', requireRole('admin', 'coordinator'), auditLog('update', 'call_schedule'), async (req, res, next) => {
  try {
    const error = validate(req.body);
    if (error) return res.status(400).json({ error });

    const cycle_year      = parseInt(req.body.cycle_year, 10);
    const quarter         = parseInt(req.body.quarter, 10);
    const submission_type = req.body.submission_type;
    const values = {
      activity_start:  req.body.activity_start,
      activity_end:    nullable(req.body.activity_end),
      deadline_date:   nullable(req.body.deadline_date),
      host_campuses:     hostList(req.body.host_campuses),
      host_institutions: hostList(req.body.host_institutions),
      notes:           nullable(req.body.notes),
      is_published:    req.body.is_published === undefined ? 1 : (req.body.is_published ? 1 : 0),
    };

    const [existing] = await db.query(
      `SELECT ${SELECT_COLS} FROM call_schedules WHERE cycle_year = ? AND quarter = ? AND submission_type = ?`,
      [cycle_year, quarter, submission_type]
    );

    // A date that has already lapsed is a data-entry slip: the window it
    // describes can never open. A value the stored row already carries is left
    // alone, so an old window's host or notes stay editable.
    const [[{ today }]] = await db.query("SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today");
    const prev = existing[0] || null;
    const stale = [
      ['activity_start', 'The schedule start date'],
      ['activity_end',   'The schedule end date'],
      ['deadline_date',  'The submission deadline'],
    ].find(([f]) => values[f] && values[f] !== (prev ? prev[f] : null) && values[f] < today);
    if (stale) {
      return res.status(400).json({
        error: `${stale[1]} (${values[stale[0]]}) has already passed. Pick ${today} or later.`,
      });
    }

    if (existing.length) {
      await db.query(
        `UPDATE call_schedules
         SET activity_start = ?, activity_end = ?, deadline_date = ?,
             host = ?, host_campuses = ?, host_institutions = ?, notes = ?, is_published = ?
         WHERE id = ?`,
        [values.activity_start, values.activity_end, values.deadline_date,
         composeHost(values.host_campuses, values.host_institutions),
         JSON.stringify(values.host_campuses), JSON.stringify(values.host_institutions),
         values.notes, values.is_published, existing[0].id]
      );
      res.locals.auditAction    = 'update';
      res.locals.auditEntityId  = existing[0].id;
      res.locals.auditOldValues = existing[0];
    } else {
      const [result] = await db.query(
        `INSERT INTO call_schedules
           (cycle_year, quarter, submission_type, activity_start, activity_end,
            deadline_date, host, host_campuses, host_institutions, notes, is_published)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [cycle_year, quarter, submission_type, values.activity_start, values.activity_end,
         values.deadline_date, composeHost(values.host_campuses, values.host_institutions),
         JSON.stringify(values.host_campuses), JSON.stringify(values.host_institutions),
         values.notes, values.is_published]
      );
      res.locals.auditAction   = 'create';
      res.locals.auditEntityId = result.insertId;
    }

    const [rows] = await db.query(
      `SELECT ${SELECT_COLS} FROM call_schedules WHERE cycle_year = ? AND quarter = ? AND submission_type = ?`,
      [cycle_year, quarter, submission_type]
    );
    res.locals.auditNewValues = rows[0];
    res.json({ message: 'Schedule saved.', data: parseRow(rows[0]) });

    // After the response: faculty get told, but a slow fan-out never delays
    // the manager's save, and a notification failure never undoes it.
    announce(existing[0] || null, rows[0]).catch(err =>
      logger.error('Failed to announce call schedule', { id: rows[0].id, error: err.message })
    );
  } catch (err) { next(err); }
});

// DELETE /api/call-schedules/:id — drop a window from the calendar.
router.delete('/:id', requireRole('admin', 'coordinator'), auditLog('delete', 'call_schedule'), async (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;

    const [existing] = await db.query(`SELECT ${SELECT_COLS} FROM call_schedules WHERE id = ?`, [id]);
    if (!existing.length) return res.status(404).json({ error: 'Schedule not found.' });

    await db.query('DELETE FROM call_schedules WHERE id = ?', [id]);
    res.locals.auditOldValues = existing[0];
    res.json({ message: 'Schedule removed.' });
  } catch (err) { next(err); }
});

module.exports = router;
