jest.mock('../config/db', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../repositories/updateCycleRepository', () => ({
  today:              jest.fn(),
  findAll:            jest.fn(),
  find:               jest.fn(),
  findUnclosed:       jest.fn(),
  findCurrent:        jest.fn(),
  create:             jest.fn(),
  update:             jest.fn(),
  close:              jest.fn(),
  findActiveRecords:  jest.fn(),
  findActiveRecord:   jest.fn(),
  findConfirmations:  jest.fn(),
  upsertConfirmation: jest.fn(),
  findSubmission:     jest.fn(),
  createSubmission:   jest.fn(),
  lastConfirmed:      jest.fn(),
  findRoster:         jest.fn(),
  findRosterUserIds:  jest.fn(),
}));
jest.mock('../services/notificationService', () => ({ notifyBulk: jest.fn() }));
jest.mock('../services/reportingPeriodService', () => ({ find: jest.fn() }));

const cycles = require('../repositories/updateCycleRepository');
const notificationService = require('../services/notificationService');
const UpdateCycleService = require('../services/updateCycleService');
const { validateCycle, facultyStatus, parseDate } = require('../domain/updateCycle');

const ADMIN   = { id: 1, role: 'admin', instructor_id: null };
const FACULTY = { id: 3, role: 'faculty', instructor_id: 7 };
const CYCLE   = { id: 2, name: 'Semester 1, AY 2026-2027', opens_on: '2026-09-01', due_on: '2026-09-30', closed_at: null };
const RECORD  = { record_type: 'proposal', record_id: 4, title: 'Flood Risk', state: 'ongoing' };

beforeEach(() => {
  jest.clearAllMocks();
  cycles.today.mockResolvedValue('2026-09-17');
});

describe('update cycle domain', () => {
  it('validates the name and dates', () => {
    expect(validateCycle({ name: 'S1', opens_on: '2026-09-01', due_on: '2026-09-30' })).toEqual([]);
    expect(validateCycle({ name: ' ', opens_on: '2026-09-01', due_on: '2026-09-30' })).toHaveLength(1);
    expect(validateCycle({ name: 'S1', opens_on: '2026-09-30', due_on: '2026-09-01' })).toHaveLength(1);
    expect(parseDate('2026-02-30')).toBeNull();
  });

  it('derives a faculty member\'s status', () => {
    expect(facultyStatus({ submitted_at: '2026-09-10' }, '2026-09-01', '2026-09-17')).toBe('updated');
    expect(facultyStatus({ submitted_at: null }, '2026-09-30', '2026-09-17')).toBe('not_updated');
    expect(facultyStatus({ submitted_at: null }, '2026-09-10', '2026-09-17')).toBe('overdue');
  });
});

describe('UpdateCycleService.create', () => {
  const body = { name: 'Semester 1, AY 2026-2027', opens_on: '2026-09-01', due_on: '2026-09-30' };

  it('opens a cycle and notifies faculty when it has started', async () => {
    cycles.findUnclosed.mockResolvedValue(undefined);
    cycles.create.mockResolvedValue(2);
    cycles.findRosterUserIds.mockResolvedValue([10, 11]);

    const { id } = await UpdateCycleService.create(body, ADMIN);

    expect(id).toBe(2);
    expect(notificationService.notifyBulk).toHaveBeenCalledWith([10, 11], expect.objectContaining({ link: '/my-update' }));
  });

  it('waits to notify a cycle that opens later', async () => {
    cycles.findUnclosed.mockResolvedValue(undefined);
    await UpdateCycleService.create({ ...body, opens_on: '2026-10-01', due_on: '2026-10-30' }, ADMIN);
    expect(notificationService.notifyBulk).not.toHaveBeenCalled();
  });

  it('runs one cycle at a time', async () => {
    cycles.findUnclosed.mockResolvedValue(CYCLE);
    await expect(UpdateCycleService.create(body, ADMIN)).rejects.toMatchObject({ status: 409 });
  });
});

describe('UpdateCycleService.confirm', () => {
  it('saves an answer on one of the faculty member\'s active records', async () => {
    cycles.findCurrent.mockResolvedValue(CYCLE);
    cycles.findSubmission.mockResolvedValue(undefined);
    cycles.findActiveRecord.mockResolvedValue(RECORD);

    await UpdateCycleService.confirm('proposal', 4, { response: 'no_change', note: ' ' }, FACULTY);

    expect(cycles.findActiveRecord).toHaveBeenCalledWith(7, 'proposal', 4, CYCLE.id);
    expect(cycles.upsertConfirmation).toHaveBeenCalledWith(expect.objectContaining({
      cycleId: 2, facultyId: 7, type: 'proposal', id: 4, response: 'no_change', note: null,
    }));
  });

  it.each([0, 1])('requires saved change evidence (%s) to mark an update', async hasSavedChange => {
    cycles.findCurrent.mockResolvedValue(CYCLE);
    cycles.findSubmission.mockResolvedValue(undefined);
    cycles.findActiveRecord.mockResolvedValue({ ...RECORD, has_saved_change: hasSavedChange });

    const confirmation = UpdateCycleService.confirm('proposal', 4, { response: 'updated' }, FACULTY);
    if (hasSavedChange) {
      await expect(confirmation).resolves.toMatchObject({ response: 'updated' });
      expect(cycles.upsertConfirmation).toHaveBeenCalledTimes(1);
    } else {
      await expect(confirmation).rejects.toMatchObject({ status: 409 });
      expect(cycles.upsertConfirmation).not.toHaveBeenCalled();
    }
  });

  it('refuses someone else\'s record, a closed window and non-faculty', async () => {
    cycles.findCurrent.mockResolvedValue(CYCLE);
    cycles.findSubmission.mockResolvedValue(undefined);
    cycles.findActiveRecord.mockResolvedValue(undefined);
    await expect(UpdateCycleService.confirm('proposal', 99, { response: 'updated' }, FACULTY)).rejects.toMatchObject({ status: 404 });

    cycles.findCurrent.mockResolvedValue(undefined);
    await expect(UpdateCycleService.confirm('proposal', 4, { response: 'updated' }, FACULTY)).rejects.toMatchObject({ status: 404 });

    await expect(UpdateCycleService.confirm('proposal', 4, { response: 'updated' }, ADMIN)).rejects.toMatchObject({ status: 403 });
    await expect(UpdateCycleService.confirm('policy', 4, { response: 'updated' }, FACULTY)).rejects.toMatchObject({ status: 400 });
    expect(cycles.upsertConfirmation).not.toHaveBeenCalled();
  });

  it('refuses changes after submitting', async () => {
    cycles.findCurrent.mockResolvedValue(CYCLE);
    cycles.findSubmission.mockResolvedValue({ submitted_at: '2026-09-10' });
    await expect(UpdateCycleService.confirm('proposal', 4, { response: 'updated' }, FACULTY)).rejects.toMatchObject({ status: 409 });
  });
});

describe('UpdateCycleService.submit', () => {
  beforeEach(() => {
    cycles.findCurrent.mockResolvedValue(CYCLE);
    cycles.findSubmission.mockResolvedValue(undefined);
    cycles.findActiveRecords.mockResolvedValue([RECORD]);
  });

  it('needs every record answered', async () => {
    cycles.findConfirmations.mockResolvedValue([]);
    await expect(UpdateCycleService.submit({}, FACULTY)).rejects.toMatchObject({ status: 400 });
    expect(cycles.createSubmission).not.toHaveBeenCalled();
  });

  it('signs off once they are', async () => {
    cycles.findActiveRecords.mockResolvedValue([{ ...RECORD, has_saved_change: 1 }]);
    cycles.findConfirmations.mockResolvedValue([{ record_type: 'proposal', record_id: 4, response: 'updated' }]);
    await UpdateCycleService.submit({ note: 'All current.' }, FACULTY);
    expect(cycles.createSubmission).toHaveBeenCalledWith({ cycleId: 2, facultyId: 7, note: 'All current.', userId: 3 });
  });

  it('requires a new answer if an updated record has returned to its original state', async () => {
    cycles.findConfirmations.mockResolvedValue([{ record_type: 'proposal', record_id: 4, response: 'updated' }]);
    await expect(UpdateCycleService.submit({}, FACULTY)).rejects.toMatchObject({ status: 400 });
    expect(cycles.createSubmission).not.toHaveBeenCalled();
  });

  it('lets a faculty member with no active records sign off', async () => {
    cycles.findActiveRecords.mockResolvedValue([]);
    cycles.findConfirmations.mockResolvedValue([]);
    await UpdateCycleService.submit({}, FACULTY);
    expect(cycles.createSubmission).toHaveBeenCalled();
  });
});

describe('UpdateCycleService.roster', () => {
  it('counts and filters faculty by status', async () => {
    cycles.find.mockResolvedValue({ ...CYCLE, due_on: '2026-09-10' });
    cycles.findRoster.mockResolvedValue([
      { faculty_id: 1, first_name: 'Ana', last_name: 'Cruz', submitted_at: '2026-09-05', updated_records: '2' },
      { faculty_id: 2, first_name: 'Ben', last_name: 'Lim', submitted_at: null, updated_records: '0' },
    ]);

    const result = await UpdateCycleService.roster(2, { status: 'overdue' });

    expect(result.counts).toEqual({ updated: 1, not_updated: 0, overdue: 1, total: 2 });
    expect(result.data.map(r => r.faculty_id)).toEqual([2]);
  });
});

describe('UpdateCycleService.mine', () => {
  it('lists active records with answers and what is left', async () => {
    cycles.findCurrent.mockResolvedValue(CYCLE);
    cycles.lastConfirmed.mockResolvedValue(null);
    cycles.findActiveRecords.mockResolvedValue([RECORD, { ...RECORD, record_type: 'tech_transfer', record_id: 8 }]);
    cycles.findConfirmations.mockResolvedValue([{ record_type: 'proposal', record_id: 4, response: 'no_change' }]);
    cycles.findSubmission.mockResolvedValue(undefined);

    const result = await UpdateCycleService.mine(FACULTY);

    expect(result.pending).toBe(1);
    expect(result.records[0]).toMatchObject({ response: 'no_change', link: '/research/4' });
    expect(result.records[1].link).toBe('/tech-transfer');
  });

  it('says so when no cycle is open', async () => {
    cycles.findCurrent.mockResolvedValue(undefined);
    cycles.lastConfirmed.mockResolvedValue('2026-03-01');
    expect(await UpdateCycleService.mine(FACULTY)).toEqual({ cycle: null, last_confirmed_at: '2026-03-01' });
  });
});
