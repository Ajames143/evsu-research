const mockQueries = [];
jest.mock('../config/db', () => ({
  query: jest.fn((sql) => { mockQueries.push(sql); return Promise.resolve([[{ total: 0 }]]); }),
  execute: jest.fn((sql) => { mockQueries.push(sql); return Promise.resolve([[{ total: 0 }]]); }),
  getConnection: jest.fn(),
}));
const dashboard = require('../repositories/dashboardRepository');

describe('dashboard counts one study once', () => {
  beforeEach(() => { mockQueries.length = 0; });

  it.each([
    ['countByStage', () => dashboard.countByStage('WHERE rp.deleted_at IS NULL', [])],
    ['countProposals', () => dashboard.countProposals('WHERE rp.deleted_at IS NULL', [])],
    ['funnel (Analytics)', () => dashboard.funnel()],
    ['departmentScoreboard (Analytics)', () => dashboard.departmentScoreboard()],
    ['topResearchers (Analytics)', () => dashboard.topResearchers()],
  ])('%s leaves out a proposal whose complete paper was accepted', async (_name, run) => {
    await run();
    const sql = mockQueries.join('\n');
    expect(sql).toMatch(/AND NOT \(COALESCE\(rp\.submission_type, 'proposal'\) = 'proposal' AND/);
    expect(sql).toMatch(/cp\.parent_proposal_id = rp\.id/);
  });
});
