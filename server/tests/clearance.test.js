jest.mock('../config/db', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../repositories/clearanceRepository', () => ({
  findPeriods:      jest.fn(),
  findPeriod:       jest.fn(),
  findOpenPeriod:   jest.fn(),
  createPeriod:     jest.fn(),
  updatePeriod:     jest.fn(),
  clearanceRows:    jest.fn(),
  upsertVerdict:    jest.fn(),
  setOverride:      jest.fn(),
  findVerdict:      jest.fn(),
}));
jest.mock('../data/transaction', () => ({ withTransaction: (fn) => fn() }));

const clearance = require('../repositories/clearanceRepository');
const ClearanceService = require('../services/clearanceService');

beforeEach(() => jest.clearAllMocks());

const PERIOD = { id: 1, name: 'June 2026 Clearance', cycle_year: 2026, counts_from: null, cutoff_on: '2026-06-30', is_open: 1 };

/** One roster row as the repository returns it. */
const row = (over = {}) => ({
  faculty_id: 7, name: 'A Member', academic_rank: 'Instructor I',
  department: 'CS', college: 'CoE', campus: 'Tacloban',
  min_proposals: 0, min_publications: 1, min_completed_papers: 0,
  actual_proposals: 0, actual_publications: 1, actual_completed: 0,
  recorded_status: null, override_status: null, override_reason: null,
  override_at: null, computed_at: null,
  ...over,
});

describe('computeStatus', () => {
  const { computeStatus } = ClearanceService;

  it('clears when every set threshold is met', () => {
    expect(computeStatus({
      min_proposals: 1, min_publications: 1, min_completed_papers: 0,
      actual_proposals: 2, actual_publications: 1, actual_completed: 0,
    })).toBe('cleared');
  });

  it('does not clear when one threshold falls short', () => {
    expect(computeStatus({
      min_proposals: 1, min_publications: 2, min_completed_papers: 0,
      actual_proposals: 1, actual_publications: 1, actual_completed: 0,
    })).toBe('not_cleared');
  });

  it('clears a rank with no thresholds set at all', () => {
    // A rank the RMEO never configured has nothing to fail against; refusing
    // it would block the very people no requirement was written for.
    expect(computeStatus({
      min_proposals: 0, min_publications: 0, min_completed_papers: 0,
      actual_proposals: 0, actual_publications: 0, actual_completed: 0,
    })).toBe('cleared');
  });

  it('ignores a metric whose threshold is zero even with no output', () => {
    expect(computeStatus({
      min_proposals: 0, min_publications: 1, min_completed_papers: 0,
      actual_proposals: 0, actual_publications: 1, actual_completed: 0,
    })).toBe('cleared');
  });
});

describe('effectiveStatus', () => {
  it('prefers a recorded override over the computed verdict', () => {
    expect(ClearanceService.effectiveStatus({ status: 'not_cleared', override_status: 'cleared' })).toBe('cleared');
  });

  it('falls back to the computed verdict when nothing was overridden', () => {
    expect(ClearanceService.effectiveStatus({ status: 'not_cleared', override_status: null })).toBe('not_cleared');
  });
});

describe('createPeriod', () => {
  const user = { id: 3 };

  it('refuses a period with no name', async () => {
    await expect(ClearanceService.createPeriod({ cutoff_on: '2026-06-30' }, user))
      .rejects.toThrow('A period name is required.');
  });

  it('refuses a missing cutoff', async () => {
    await expect(ClearanceService.createPeriod({ name: 'June' }, user))
      .rejects.toThrow('cutoff_on is required.');
  });

  it('refuses a malformed date', async () => {
    await expect(ClearanceService.createPeriod({ name: 'June', cutoff_on: '30/06/2026' }, user))
      .rejects.toThrow('cutoff_on must be a date in YYYY-MM-DD format.');
  });

  it('refuses a window that ends before it starts', async () => {
    await expect(ClearanceService.createPeriod(
      { name: 'June', cutoff_on: '2026-06-30', counts_from: '2026-07-01' }, user
    )).rejects.toThrow('counts_from must not be later than cutoff_on.');
  });

  it('defaults the cycle year to the cutoff\'s year', async () => {
    clearance.createPeriod.mockResolvedValue(9);
    const p = await ClearanceService.createPeriod({ name: 'June', cutoff_on: '2026-06-30' }, user);
    expect(p.cycle_year).toBe(2026);
    expect(clearance.createPeriod).toHaveBeenCalledWith(
      expect.objectContaining({ cycleYear: 2026, cutoffOn: '2026-06-30', createdBy: 3 })
    );
  });
});

describe('roster', () => {
  it('summarises the verdicts, counting an override as the effective one', async () => {
    clearance.findPeriod.mockResolvedValue(PERIOD);
    clearance.clearanceRows.mockResolvedValue([
      row({ faculty_id: 1, actual_publications: 1 }),                                     // cleared
      row({ faculty_id: 2, actual_publications: 0 }),                                     // not cleared
      row({ faculty_id: 3, actual_publications: 0, override_status: 'cleared', recorded_status: 'not_cleared' }),
    ]);

    const result = await ClearanceService.roster(1);
    expect(result.summary).toMatchObject({ total: 3, cleared: 2, not_cleared: 1, overridden: 1 });
  });

  it('flags a row whose live verdict has drifted from the snapshot', async () => {
    // Output recorded after the period was last run.
    clearance.findPeriod.mockResolvedValue(PERIOD);
    clearance.clearanceRows.mockResolvedValue([
      row({ actual_publications: 1, recorded_status: 'not_cleared' }),
    ]);

    const [r] = (await ClearanceService.roster(1)).rows;
    expect(r.status).toBe('cleared');
    expect(r.stale).toBe(true);
  });

  it('does not flag an unrun row as stale', async () => {
    clearance.findPeriod.mockResolvedValue(PERIOD);
    clearance.clearanceRows.mockResolvedValue([row({ recorded_status: null })]);
    expect((await ClearanceService.roster(1)).rows[0].stale).toBe(false);
  });

  it('refuses an unknown period', async () => {
    clearance.findPeriod.mockResolvedValue(undefined);
    await expect(ClearanceService.roster(999)).rejects.toThrow('Clearance period not found.');
  });

  it('refuses an invalid rank filter', async () => {
    clearance.findPeriod.mockResolvedValue(PERIOD);
    await expect(ClearanceService.roster(1, { rank: 'Supreme Instructor' }))
      .rejects.toThrow('Invalid academic rank.');
  });
});

describe('run', () => {
  it('snapshots a verdict for every faculty member', async () => {
    clearance.findPeriod.mockResolvedValue(PERIOD);
    clearance.clearanceRows.mockResolvedValue([
      row({ faculty_id: 1, actual_publications: 1 }),
      row({ faculty_id: 2, actual_publications: 0 }),
    ]);

    const result = await ClearanceService.run(1);
    expect(result).toEqual({ period_id: 1, recorded: 2 });
    expect(clearance.upsertVerdict).toHaveBeenCalledTimes(2);
    expect(clearance.upsertVerdict).toHaveBeenNthCalledWith(1,
      expect.objectContaining({ facultyId: 1, status: 'cleared' }), undefined);
    expect(clearance.upsertVerdict).toHaveBeenNthCalledWith(2,
      expect.objectContaining({ facultyId: 2, status: 'not_cleared' }), undefined);
  });
});

describe('override', () => {
  const user = { id: 3 };

  it('refuses an override before the period has been run', async () => {
    // There is no computed verdict to correct yet.
    clearance.findPeriod.mockResolvedValue(PERIOD);
    clearance.findVerdict.mockResolvedValue(undefined);
    await expect(ClearanceService.override(1, 7, { status: 'cleared', reason: 'Late entry' }, user))
      .rejects.toThrow('Run the clearance period before overriding a verdict.');
  });

  it('requires a reason when overriding', async () => {
    clearance.findPeriod.mockResolvedValue(PERIOD);
    await expect(ClearanceService.override(1, 7, { status: 'cleared' }, user))
      .rejects.toThrow('Give a reason for overriding the computed verdict.');
  });

  it('refuses a status that is not a clearance verdict', async () => {
    clearance.findPeriod.mockResolvedValue(PERIOD);
    await expect(ClearanceService.override(1, 7, { status: 'maybe', reason: 'x' }, user))
      .rejects.toThrow('"maybe" is not a clearance status.');
  });

  it('records an override with its reason', async () => {
    clearance.findPeriod.mockResolvedValue(PERIOD);
    clearance.findVerdict.mockResolvedValue({ id: 5, status: 'not_cleared' });

    await ClearanceService.override(1, 7, { status: 'cleared', reason: 'Journal proof accepted late' }, user);
    expect(clearance.setOverride).toHaveBeenCalledWith(expect.objectContaining({
      periodId: 1, facultyId: 7, status: 'cleared',
      reason: 'Journal proof accepted late', userId: 3,
    }));
  });

  it('lifts an override without needing a reason', async () => {
    clearance.findPeriod.mockResolvedValue(PERIOD);
    clearance.findVerdict.mockResolvedValue({ id: 5, status: 'not_cleared' });

    const result = await ClearanceService.override(1, 7, { status: null }, user);
    expect(result.override_status).toBeNull();
    expect(clearance.setOverride).toHaveBeenCalledWith(expect.objectContaining({ status: null, reason: null }));
  });
});

describe('forFaculty', () => {
  it('returns nothing to show when no period is open', async () => {
    // Not an error: clearance simply has not been opened yet.
    clearance.findOpenPeriod.mockResolvedValue(undefined);
    expect(await ClearanceService.forFaculty(7)).toEqual({ period: null, clearance: null });
  });

  it('refuses a caller with no linked faculty record', async () => {
    await expect(ClearanceService.forFaculty(null)).rejects.toThrow('No linked faculty record.');
  });

  it('returns the member\'s own verdict for the open period', async () => {
    clearance.findOpenPeriod.mockResolvedValue(PERIOD);
    clearance.clearanceRows.mockResolvedValue([row({ actual_publications: 1 })]);

    const result = await ClearanceService.forFaculty(7);
    expect(result.period.name).toBe('June 2026 Clearance');
    expect(result.clearance).toMatchObject({ faculty_id: 7, effective_status: 'cleared' });
  });
});
