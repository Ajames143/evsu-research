const cycles = require('../repositories/updateCycleRepository');
const notificationService = require('./notificationService');
const ReportingPeriodService = require('./reportingPeriodService');
const { parsePagination, buildMeta } = require('../core/pagination');
const { BadRequestError, ForbiddenError, NotFoundError, ConflictError } = require('../core/AppError');
const {
  VALID_RESPONSES,
  FACULTY_STATUS,
  CYCLE_RECORD_TYPES,
  NOTE_MAX,
  isCycleRecordType,
  validateCycle,
  facultyStatus,
} = require('../domain/updateCycle');

function noteText(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length > NOTE_MAX) throw new BadRequestError(`Notes must be ${NOTE_MAX} characters or fewer.`);
  return text || null;
}

/** The faculty profile a request acts for; only faculty take part in a cycle. */
function requireFaculty(user) {
  if (user?.role !== 'faculty' || !user.instructor_id) {
    throw new ForbiddenError('Only faculty members confirm research updates.');
  }
  return user.instructor_id;
}

async function requireCurrent() {
  const cycle = await cycles.findCurrent();
  if (!cycle) throw new NotFoundError('No update cycle is open right now.');
  return cycle;
}

/** Records joined with this cycle's answers, each with where to update it. */
function withAnswers(records, confirmations, submitted = false) {
  const byKey = new Map(confirmations.map(c => [`${c.record_type}:${c.record_id}`, c]));
  return records.map(r => {
    const savedAnswer = byKey.get(`${r.record_type}:${r.record_id}`);
    const hasSavedChange = Boolean(r.has_saved_change);
    const answer = savedAnswer?.response === 'updated' && !submitted && !hasSavedChange
      ? undefined : savedAnswer;
    return {
      ...r,
      has_saved_change: hasSavedChange,
      type_label: CYCLE_RECORD_TYPES[r.record_type].label,
      link: CYCLE_RECORD_TYPES[r.record_type].link(r.record_id),
      response: answer?.response || null,
      note: answer?.note || null,
      confirmed_at: answer?.confirmed_at || null,
    };
  });
}

const UpdateCycleService = {
  // ── ORME ────────────────────────────────────────────────────────────

  async list() {
    return { data: await cycles.findAll(), today: await cycles.today() };
  },

  /** Opens a cycle and tells every faculty member. One cycle runs at a time. */
  async create(body, user) {
    const errors = validateCycle(body);
    if (errors.length) throw new BadRequestError(errors.join(' '));
    if (await cycles.findUnclosed()) {
      throw new ConflictError('Close the current update cycle before opening another.');
    }

    let periodId = null;
    if (body.period_id) {
      const period = await ReportingPeriodService.find(Number(body.period_id));
      if (!period) throw new BadRequestError('That reporting period does not exist.');
      periodId = period.id;
    }

    const name = body.name.trim();
    const id = await cycles.create({ name, periodId, opensOn: body.opens_on, dueOn: body.due_on, userId: user.id });

    const today = await cycles.today();
    if (body.opens_on <= today) await UpdateCycleService.notifyFaculty({ id, name, due_on: body.due_on });

    return { id, audit: { name, opens_on: body.opens_on, due_on: body.due_on } };
  },

  async update(id, body) {
    const cycle = await cycles.find(id);
    if (!cycle) throw new NotFoundError('Update cycle not found.');
    if (cycle.closed_at) throw new ConflictError('A closed cycle cannot be changed.');

    const merged = {
      name: body.name ?? cycle.name,
      opens_on: body.opens_on ?? cycle.opens_on,
      due_on: body.due_on ?? cycle.due_on,
    };
    const errors = validateCycle(merged);
    if (errors.length) throw new BadRequestError(errors.join(' '));

    await cycles.update(id, { name: merged.name.trim(), opensOn: merged.opens_on, dueOn: merged.due_on });
    return { oldValues: cycle, newValues: merged };
  },

  async close(id) {
    const cycle = await cycles.find(id);
    if (!cycle) throw new NotFoundError('Update cycle not found.');
    if (cycle.closed_at) throw new ConflictError('This cycle is already closed.');
    await cycles.close(id);
  },

  async notifyFaculty(cycle) {
    const userIds = await cycles.findRosterUserIds();
    await notificationService.notifyBulk(userIds, {
      title:   'Research update requested',
      message: `Please update the status of your research activities for ${cycle.name} by ${cycle.due_on}.`,
      icon:    'fa-clipboard-check',
      link:    '/my-update',
      category: 'progress_reminders',
    });
  },

  /** Who has updated, who has not, and who is overdue. */
  async roster(id, query) {
    const cycle = await cycles.find(id);
    if (!cycle) throw new NotFoundError('Update cycle not found.');

    const today = await cycles.today();
    const all = (await cycles.findRoster(id)).map(r => ({
      ...r,
      updated_records: Number(r.updated_records) || 0,
      status: facultyStatus(r, cycle.due_on, today),
    }));

    const counts = Object.fromEntries(Object.values(FACULTY_STATUS).map(s => [s, 0]));
    for (const r of all) counts[r.status] += 1;

    const search = typeof query.search === 'string' ? query.search.trim().toLowerCase() : '';
    const filtered = all.filter(r =>
      (!Object.values(FACULTY_STATUS).includes(query.status) || r.status === query.status)
      && (!search || `${r.first_name} ${r.last_name} ${r.department || ''}`.toLowerCase().includes(search)));

    const pagination = parsePagination(query, { defaultPerPage: 25, maxPerPage: 100 });
    return {
      cycle,
      counts: { ...counts, total: all.length },
      data: filtered.slice(pagination.offset, pagination.offset + pagination.perPage),
      meta: buildMeta(filtered.length, pagination),
    };
  },

  // ── Faculty ─────────────────────────────────────────────────────────

  /** The open cycle, this faculty member's active records and their answers. */
  async mine(user) {
    const facultyId = requireFaculty(user);
    const lastConfirmedAt = await cycles.lastConfirmed(facultyId);
    const cycle = await cycles.findCurrent();
    if (!cycle) return { cycle: null, last_confirmed_at: lastConfirmedAt || null };

    const [records, confirmations, submission] = await Promise.all([
      cycles.findActiveRecords(facultyId, cycle.id),
      cycles.findConfirmations(cycle.id, facultyId),
      cycles.findSubmission(cycle.id, facultyId),
    ]);
    const items = withAnswers(records, confirmations, Boolean(submission));

    return {
      cycle,
      today: await cycles.today(),
      records: items,
      pending: items.filter(r => !r.response).length,
      submission: submission || null,
      last_confirmed_at: lastConfirmedAt || null,
    };
  },

  async confirm(type, id, body, user) {
    const facultyId = requireFaculty(user);
    if (!isCycleRecordType(type)) throw new BadRequestError('Unknown record type.');
    if (!VALID_RESPONSES.includes(body.response)) {
      throw new BadRequestError('Answer "No change" or "Updated".');
    }

    const cycle = await requireCurrent();
    if (await cycles.findSubmission(cycle.id, facultyId)) {
      throw new ConflictError('You already submitted your update for this cycle.');
    }
    const record = await cycles.findActiveRecord(facultyId, type, id, cycle.id);
    if (!record) throw new NotFoundError('That record is not one of your active research records.');
    if (body.response === 'updated' && !record.has_saved_change) {
      throw new ConflictError('No saved changes were found for this cycle. Save a change to the record or select "No change".');
    }

    await cycles.upsertConfirmation({
      cycleId: cycle.id, facultyId, type, id,
      response: body.response, note: noteText(body.note), userId: user.id,
    });
    return { cycle_id: cycle.id, record_type: type, response: body.response };
  },

  /** Signs off the cycle once every active record has an answer. */
  async submit(body, user) {
    const facultyId = requireFaculty(user);
    const cycle = await requireCurrent();
    if (await cycles.findSubmission(cycle.id, facultyId)) {
      throw new ConflictError('You already submitted your update for this cycle.');
    }

    const [records, confirmations] = await Promise.all([
      cycles.findActiveRecords(facultyId, cycle.id),
      cycles.findConfirmations(cycle.id, facultyId),
    ]);
    const pending = withAnswers(records, confirmations).filter(r => !r.response).length;
    if (pending > 0) {
      throw new BadRequestError(`Answer every record first — ${pending} still need${pending === 1 ? 's' : ''} "No change" or "Updated".`);
    }

    await cycles.createSubmission({ cycleId: cycle.id, facultyId, note: noteText(body.note), userId: user.id });
    return { cycle_id: cycle.id, records: records.length };
  },
};

module.exports = UpdateCycleService;
