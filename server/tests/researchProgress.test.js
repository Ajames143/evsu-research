const { HEARING_REACHED_STAGES, paperOfProposalSql, acceptedPaperOfProposalSql, summarizeResearchProgress } = require('../domain/researchProgress');
const { STAGE_STATUS } = require('../constants/workflow');

describe('research progress', () => {
  it('computes both percentages against the proposals presented at the Hearing', () => {
    expect(summarizeResearchProgress({ presented_at_hearing: 8, completed: '3', presented_at_conference: '2' })).toEqual({
      presented_at_hearing: 8,
      completed: 3,
      completed_percent: 37.5,
      presented_at_conference: 2,
      conference_percent: 25,
    });
  });

  it('reports no percentage, not 0%, when nothing has been presented yet', () => {
    expect(summarizeResearchProgress({ presented_at_hearing: 0, completed: 0, presented_at_conference: 0 }))
      .toMatchObject({ completed_percent: null, conference_percent: null });
    expect(summarizeResearchProgress()).toMatchObject({ presented_at_hearing: 0, completed_percent: null });
  });

  it('counts the Hearing and every stage after it, but nothing before it', () => {
    for (const stage of HEARING_REACHED_STAGES) expect(STAGE_STATUS).toHaveProperty(stage);
    for (const stage of ['draft', 'submitted', 'in_house_review', 'revision']) {
      expect(HEARING_REACHED_STAGES).not.toContain(stage);
    }
  });

  it('matches a paper by its explicit link, falling back to the presenter only when unlinked', () => {
    const sql = paperOfProposalSql('rp', 'h');
    expect(sql).toContain('rp.parent_proposal_id = h.id');
    expect(sql).toMatch(/rp\.parent_proposal_id IS NULL[\s\S]*TRIM\(rp\.presenter_name\) = TRIM\(h\.presenter_name\)/);
    // A proposal with a blank presenter must not match every paper with a blank presenter.
    expect(sql).toContain("NULLIF(TRIM(h.presenter_name), '') IS NOT NULL");
  });

  it('counts only a complete paper ORME accepted, not one still saved or in review', () => {
    const sql = acceptedPaperOfProposalSql('rp', 'h');
    expect(sql).toContain("rp.submission_type = 'complete_paper'");
    expect(sql).toContain("(rp.stage = 'completed' OR rp.status = 'completed')");
    expect(sql).toContain(paperOfProposalSql('rp', 'h'));
  });
});
