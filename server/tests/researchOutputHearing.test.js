jest.mock('../config/db', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../repositories/researchOutputRepository', () => ({
  list: jest.fn().mockResolvedValue({ counts: {}, data: [] }),
}));

const outputs = require('../repositories/researchOutputRepository');
const ResearchOutputService = require('../services/researchOutputService');

describe('notPaperInReview', () => {
  const { notPaperInReview, PAPER_IN_REVIEW_STAGES } = require('../domain/proposalFilters');

  it('excludes complete papers still with ORME from the Presented and Published pathways', () => {
    const sql = notPaperInReview();
    expect(sql).toMatch(/^NOT \(COALESCE\(rp\.submission_type, 'proposal'\) = 'complete_paper' AND rp\.stage IN \(/);
    for (const stage of PAPER_IN_REVIEW_STAGES) expect(sql).toContain(`'${stage}'`);
    expect(PAPER_IN_REVIEW_STAGES).not.toContain('draft');
    expect(PAPER_IN_REVIEW_STAGES).not.toContain('completed');
  });
});

describe('ResearchOutputService.list — presentation track', () => {
  it('leaves out presentations linked to an unfinished proposal (its own hearing)', async () => {
    await ResearchOutputService.list({ id: 1, role: 'admin' }, { track: 'presentation' });
    const [sources] = outputs.list.mock.calls[0];
    const presentation = sources.find(sql => sql.includes("'presentation' AS track"));
    expect(presentation).toMatch(/NOT EXISTS \(SELECT 1 FROM research_proposals hp/);
    expect(presentation).toMatch(/COALESCE\(hp\.submission_type, 'proposal'\) = 'proposal'/);
    expect(presentation).toMatch(/COALESCE\(hp\.progress_percent, 0\) < 100/);
  });
});
