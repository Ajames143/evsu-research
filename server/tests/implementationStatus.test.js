const { implementationStatus } = require('../domain/implementationStatus');

const TODAY = '2026-09-17';

describe('implementation status', () => {
  it('passes recorded stages through and ignores research not yet approved', () => {
    expect(implementationStatus({ stage: 'completed' }, TODAY)).toBe('completed');
    expect(implementationStatus({ stage: 'suspended' }, TODAY)).toBe('suspended');
    expect(implementationStatus({ stage: 'terminated' }, TODAY)).toBe('terminated');
    expect(implementationStatus({ stage: 'research_hearing' }, TODAY)).toBeNull();
  });

  it('reads not started and past due for approved research', () => {
    expect(implementationStatus({ stage: 'approved', end_date: '2027-01-01' }, TODAY)).toBe('not_started');
    expect(implementationStatus({ stage: 'approved', end_date: '2026-08-31' }, TODAY)).toBe('past_due');
  });

  it('compares the current date with the expected end date for ongoing research', () => {
    // The chat's example: expected August 31, still ongoing on September 8.
    expect(implementationStatus({ stage: 'ongoing', end_date: '2026-08-31' }, '2026-09-08')).toBe('past_due');
    expect(implementationStatus({ stage: 'ongoing', end_date: '2026-10-10' }, TODAY)).toBe('due_soon');
    expect(implementationStatus({ stage: 'ongoing' }, TODAY)).toBe('on_schedule');
  });

  it('reads delayed when progress trails the time elapsed', () => {
    const base = { stage: 'ongoing', start_date: '2026-01-01', end_date: '2027-01-01' }; // ~71% elapsed
    expect(implementationStatus({ ...base, progress_percent: 30 }, TODAY)).toBe('delayed');
    expect(implementationStatus({ ...base, progress_percent: 60 }, TODAY)).toBe('on_schedule');
  });
});
