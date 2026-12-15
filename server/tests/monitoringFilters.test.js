jest.mock('../repositories/monitoringRepository', () => ({
  OPEN_DEADLINE: 'open_deadline',
  PENDING_EVALUATION: 'pending_evaluation',
  count: jest.fn().mockResolvedValue(0),
  findPage: jest.fn().mockResolvedValue([]),
}));

const monitoring = require('../repositories/monitoringRepository');
const MonitoringService = require('../services/monitoringService');

/** The WHERE clause the list handed to the repository. */
async function whereFor(query) {
  monitoring.count.mockClear();
  await MonitoringService.list(query);
  return monitoring.count.mock.calls[0][0];
}

describe('monitoring Research Output filter', () => {
  it('counts only verified publications', async () => {
    const where = await whereFor({ track: 'publication' });
    expect(where).toMatch(/FROM publications pub/);
    expect(where).toMatch(/pub\.verification_status = 'verified'/);
  });

  it('leaves the other outputs to the shared track filter', async () => {
    const where = await whereFor({ track: 'presentation' });
    expect(where).toMatch(/dissemination_records/);
    expect(where).not.toMatch(/verification_status/);
  });

  it('adds no output condition when no output is chosen', async () => {
    expect(await whereFor({})).not.toMatch(/publications pub/);
  });
});

describe('monitoring counts one study once', () => {
  it('leaves out a proposal whose complete paper was accepted, with or without filters', async () => {
    const { COUNTED_ONCE } = require('../domain/proposalFilters');
    expect(await whereFor({})).toContain(COUNTED_ONCE);
    expect(await whereFor({ stage: 'ongoing', track: 'publication' })).toContain(COUNTED_ONCE);
  });
});
