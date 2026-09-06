const schedules = require('../repositories/callScheduleRepository');
const NotificationService = require('./notificationService');
const EmailService = require('./emailService');
const { listOpenWindows } = require('../utils/callWindow');
const { BadRequestError, NotFoundError } = require('../core/AppError');
const { isManager } = require('../utils/scope');
const { SUBMISSION_TYPES } = require('../constants/workflow');
const {
  hostList, composeHost, parseRow, validate, validateOverlap, nullable,
  findStaleDate, staleScheduledSend, nowDateTime, describeWindow,
} = require('../domain/callSchedule');

/**
 * Tell faculty about a window — in-app and by email. Shared by the two
 * things that trigger a send: an immediate publish (announce, below) and a
 * scheduled send coming due (sendDueScheduled, below).
 */
async function dispatch(after, { wasPublished }) {
  const window = describeWindow(after);
  const deadlineText = after.deadline_date
    ? `Deadline of submission: ${after.deadline_date}.`
    : 'No submission deadline has been set yet.';

  const faculty = await schedules.findFacultyRecipients();
  if (!faculty.length) return;

  await NotificationService.notifyBulk(faculty.map(u => u.id), {
    title:   wasPublished ? 'Call Schedule Updated' : 'New Call for Proposals',
    message: wasPublished
      ? `The schedule for ${window} has changed. ${deadlineText}`
      : `${window} is now open. ${deadlineText}`,
    icon:    wasPublished ? 'fa-calendar-day' : 'fa-bullhorn',
    link:    '/research/call',
    category: 'announcements',
  });

  await Promise.allSettled(faculty.map(u => EmailService.callScheduleAnnouncement({
    toEmail:     u.email,
    toName:      `${u.first_name} ${u.last_name}`.trim() || u.email,
    windowLabel: window,
    deadlineText,
    wasUpdate:   wasPublished,
  })));
}

/**
 * Announce a call to faculty right now.
 *
 * A draft stays silent, and an edit that only touches the host or notes doesn't
 * re-ping everyone — faculty are told when a window first goes live, and when
 * the dates they plan around actually move. A save with a future
 * scheduled_send_at never reaches here — the controller only calls this when
 * CallScheduleService.save() reports the send isn't deferred.
 */
async function announce(before, after) {
  if (!after.is_published) return;

  const wasPublished = !!(before && before.is_published);
  const datesMoved = before && ['activity_start', 'activity_end', 'deadline_date']
    .some(f => (before[f] || null) !== (after[f] || null));
  if (wasPublished && !datesMoved) return;

  await dispatch(after, { wasPublished });
}

const CallScheduleService = {
  /**
   * The windows accepting entries right now. The submission form asks this
   * before it renders: with nothing open there is no valid window to file
   * against, so the form doesn't open at all.
   */
  async openWindows() {
    const windows = await listOpenWindows();
    const today   = await schedules.today();
    return { windows, today };
  },

  /**
   * The published calendar. Everyone authenticated may read it; only managers
   * see unpublished (draft) rows they are still preparing.
   */
  async list(user, query) {
    const where  = [];
    const params = [];

    if (query.cycle_year) {
      const year = parseInt(query.cycle_year, 10);
      if (!Number.isInteger(year)) throw new BadRequestError('Invalid cycle_year.');
      where.push('cycle_year = ?');
      params.push(year);
    }
    if (query.quarter) {
      const quarter = parseInt(query.quarter, 10);
      if (!Number.isInteger(quarter) || quarter < 1 || quarter > 4) {
        throw new BadRequestError('Invalid quarter.');
      }
      where.push('quarter = ?');
      params.push(quarter);
    }
    if (query.submission_type) {
      if (!SUBMISSION_TYPES.includes(query.submission_type)) {
        throw new BadRequestError('Invalid submission_type.');
      }
      where.push('submission_type = ?');
      params.push(query.submission_type);
    }
    if (!isManager(user)) where.push('is_published = 1');

    const rows  = await schedules.findAll(where, params);
    const years = await schedules.distinctYears(!isManager(user));
    const today = await schedules.today();

    return {
      data: rows.map(parseRow),
      meta: { years: years.map(r => r.cycle_year), today },
    };
  },

  /**
   * Create or update the row for one (cycle_year, quarter, submission_type)
   * window. Returns the saved row plus what the audit trail needs to tell a
   * first publish from an edit — logging every save as an "update" would hide
   * who first opened a window.
   */
  async save(body) {
    const error = validate(body);
    if (error) throw new BadRequestError(error);

    const key = {
      cycle_year:      parseInt(body.cycle_year, 10),
      quarter:         parseInt(body.quarter, 10),
      submission_type: body.submission_type,
    };

    // Cross-quarter overlap check: fetch every window for the same
    // (cycle_year, submission_type) and confirm the incoming dates don't
    // collide with any other quarter's activity period.
    const siblings = await schedules.findSiblings(key.cycle_year, key.submission_type);
    const overlapError = validateOverlap(
      { activity_start: body.activity_start, activity_end: body.activity_end || null },
      key.quarter,
      siblings,
    );
    if (overlapError) throw new BadRequestError(overlapError);

    const campuses     = hostList(body.host_campuses);
    const institutions = hostList(body.host_institutions);
    const scheduledSendAt = nullable(body.scheduled_send_at);

    const existing = await schedules.findWindow(key.cycle_year, key.quarter, key.submission_type);
    const today    = await schedules.today();
    const now      = nowDateTime();

    // A moved send fires again; an untouched one stays however it already
    // stood — set or already sent — same rule findStaleDate applies below.
    const sendChanged = scheduledSendAt !== (existing ? existing.scheduled_send_at : null);
    const sentAt = sendChanged ? null : (existing ? existing.sent_at : null);

    const values = {
      activity_start:    body.activity_start,
      activity_end:      nullable(body.activity_end),
      deadline_date:     nullable(body.deadline_date),
      host:              composeHost(campuses, institutions),
      host_campuses:     JSON.stringify(campuses),
      host_institutions: JSON.stringify(institutions),
      notes:             nullable(body.notes),
      is_published:      body.is_published === undefined ? 1 : (body.is_published ? 1 : 0),
      scheduled_send_at: scheduledSendAt,
      sent_at:           sentAt,
    };

    const stale = findStaleDate(values, existing || null, today);
    if (stale) {
      throw new BadRequestError(`${stale[1]} (${values[stale[0]]}) has already passed. Pick ${today} or later.`);
    }
    if (staleScheduledSend(scheduledSendAt, existing ? existing.scheduled_send_at : null, now)) {
      throw new BadRequestError(`The scheduled send time has already passed. Pick a time after ${now.replace('T', ' ')}.`);
    }

    let action, entityId;
    if (existing) {
      await schedules.update(existing.id, values);
      action = 'update';
      entityId = existing.id;
    } else {
      entityId = await schedules.insert(key, values);
      action = 'create';
    }

    const saved = await schedules.findWindow(key.cycle_year, key.quarter, key.submission_type);
    // A future send is fanned out by the scheduled-send job instead of on
    // this save — the controller checks this before calling announce().
    const deferred = !!(saved.scheduled_send_at && saved.scheduled_send_at > now);

    return { saved, existing: existing || null, deferred, audit: { action, entityId, oldValues: existing || undefined } };
  },

  /** Fan out the announcement for a saved window. */
  announce,

  /**
   * Send every window whose scheduled_send_at has arrived. Called by the
   * scheduled-send cron (server/services/scheduledSendService.js).
   *
   * Each row is claimed atomically before dispatch:
   *   UPDATE … SET sent_at = NOW() WHERE id = ? AND sent_at IS NULL
   * If affectedRows = 0, a concurrent or restarted tick already owns the row
   * and dispatch is skipped — preventing the double-email that the old
   * dispatch-then-markSent pattern allowed.
   * If dispatch itself throws, unclaimSend() resets sent_at so the next tick
   * can retry rather than silently dropping the announcement.
   */
  async sendDueScheduled() {
    const due = await schedules.findDueScheduledSends();
    let sent = 0;
    for (const row of due) {
      // Atomically claim the row before touching the mailer.
      const claimed = await schedules.claimSend(row.id);
      if (claimed.affectedRows === 0) continue;  // another tick already claimed it

      try {
        await dispatch(row, { wasPublished: false });
        sent++;
      } catch (err) {
        // Un-claim so the next cron tick can retry; swallow to keep processing.
        await schedules.unclaimSend(row.id).catch(() => {});
        throw err;
      }
    }
    return sent;
  },


  async remove(id) {
    const existing = await schedules.findById(id);
    if (!existing) throw new NotFoundError('Schedule not found.');
    await schedules.remove(id);
    return existing;
  },
};

module.exports = CallScheduleService;
