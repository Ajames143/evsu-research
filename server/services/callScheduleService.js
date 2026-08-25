const schedules = require('../repositories/callScheduleRepository');
const NotificationService = require('./notificationService');
const { listOpenWindows } = require('../utils/callWindow');
const { BadRequestError, NotFoundError } = require('../core/AppError');
const { isManager } = require('../utils/scope');
const { SUBMISSION_TYPES } = require('../constants/workflow');
const {
  hostList, composeHost, parseRow, validate, nullable, findStaleDate, describeWindow,
} = require('../domain/callSchedule');

/**
 * Announce a call to faculty.
 *
 * A draft stays silent, and an edit that only touches the host or notes doesn't
 * re-ping everyone — faculty are told when a window first goes live, and when
 * the dates they plan around actually move.
 */
async function announce(before, after) {
  if (!after.is_published) return;

  const wasPublished = !!(before && before.is_published);
  const datesMoved = before && ['activity_start', 'activity_end', 'deadline_date']
    .some(f => (before[f] || null) !== (after[f] || null));
  if (wasPublished && !datesMoved) return;

  const window = describeWindow(after);
  const deadline = after.deadline_date
    ? `Deadline of submission: ${after.deadline_date}.`
    : 'No submission deadline has been set yet.';

  const faculty = await schedules.findFacultyUserIds();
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

    const campuses     = hostList(body.host_campuses);
    const institutions = hostList(body.host_institutions);

    const values = {
      activity_start:    body.activity_start,
      activity_end:      nullable(body.activity_end),
      deadline_date:     nullable(body.deadline_date),
      host:              composeHost(campuses, institutions),
      host_campuses:     JSON.stringify(campuses),
      host_institutions: JSON.stringify(institutions),
      notes:             nullable(body.notes),
      is_published:      body.is_published === undefined ? 1 : (body.is_published ? 1 : 0),
    };

    const existing = await schedules.findWindow(key.cycle_year, key.quarter, key.submission_type);
    const today    = await schedules.today();

    const stale = findStaleDate(values, existing || null, today);
    if (stale) {
      throw new BadRequestError(`${stale[1]} (${values[stale[0]]}) has already passed. Pick ${today} or later.`);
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

    return { saved, existing: existing || null, audit: { action, entityId, oldValues: existing || undefined } };
  },

  /** Fan out the announcement for a saved window. */
  announce,

  async remove(id) {
    const existing = await schedules.findById(id);
    if (!existing) throw new NotFoundError('Schedule not found.');
    await schedules.remove(id);
    return existing;
  },
};

module.exports = CallScheduleService;
