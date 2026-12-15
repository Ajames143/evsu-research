const { yesNo } = require('../domain/proposal');

describe('proposal value normalization', () => {
  it.each([
    ['Yes', 1],
    [true, 1],
    [1, 1],
    ['1', 1],
    ['No', 0],
    [false, 0],
    [0, 0],
    ['0', 0],
  ])('normalizes %p to %i', (input, expected) => {
    expect(yesNo(input)).toBe(expected);
  });
});

describe('presented draft proposal', () => {
  const { DISPLAY_STAGE_EXPR, PRESENTED_DRAFT_PROPOSAL, proposalConditions } = require('../domain/proposalFilters');

  it('reads as Ongoing research, not Presented', () => {
    expect(DISPLAY_STAGE_EXPR).toContain(`WHEN ${PRESENTED_DRAFT_PROPOSAL} THEN 'ongoing'`);
  });

  it('leaves an approved proposal out of Ongoing until it is marked Ongoing', () => {
    const track = proposalConditions({ role: 'admin' }, { track: 'ongoing' }).conditions.join(' ');
    expect(track).toContain('rp.stage = "ongoing"');
    expect(track).not.toMatch(/"approved"/);
  });

  it('is found by the ongoing track filter', () => {
    const { conditions } = proposalConditions({ role: 'admin' }, { track: 'ongoing' });
    expect(conditions.join(' ')).toContain(PRESENTED_DRAFT_PROPOSAL);
  });
});

describe('complete paper Status', () => {
  const { RESEARCH_STATUS_EXPR, DISPLAY_STAGE_EXPR } = require('../domain/proposalFilters');

  it('reads its own stage until accepted, then Completed, Presented or Published, Published first', () => {
    const paper = RESEARCH_STATUS_EXPR.split(`ELSE ${DISPLAY_STAGE_EXPR}`)[0];
    // A saved (draft) or in-review paper is not finished research until ORME accepts it.
    expect(paper).toContain("WHEN rp.stage <> 'completed' THEN rp.stage");
    expect(paper.indexOf("rp.stage <> 'completed'")).toBeLessThan(paper.indexOf("THEN 'published'"));
    expect(paper.indexOf("THEN 'published'")).toBeLessThan(paper.indexOf("THEN 'presented'"));
    expect(paper).toContain("ELSE 'completed'");
  });

  it('leaves a proposal on its display stage', () => {
    expect(RESEARCH_STATUS_EXPR).toContain(`ELSE ${DISPLAY_STAGE_EXPR}`);
  });
});

describe('a finished proposal with its own accepted paper', () => {
  const { HAS_ACCEPTED_PAPER, proposalConditions } = require('../domain/proposalFilters');

  it('looks for an accepted, live complete paper linked to the proposal', () => {
    expect(HAS_ACCEPTED_PAPER).toContain('cp.parent_proposal_id = rp.id');
    expect(HAS_ACCEPTED_PAPER).toContain("cp.submission_type = 'complete_paper'");
    expect(HAS_ACCEPTED_PAPER).toContain('cp.deleted_at IS NULL');
    expect(HAS_ACCEPTED_PAPER).toMatch(/cp\.stage = 'completed' OR cp\.status = 'completed'/);
  });

  it('is never a complete paper itself: only its accepted paper completes it', () => {
    const { conditions, params } = proposalConditions({ role: 'admin' }, { submission_type: 'complete_paper' });
    const sql = conditions.join(' ');
    expect(sql).toContain("COALESCE(rp.submission_type, 'proposal') IN (?)");
    expect(params).toEqual(['complete_paper']);
    expect(sql).not.toMatch(/progress_percent/);
  });
});

describe('a proposal whose own paper is accepted', () => {
  const { HAS_ACCEPTED_PAPER, proposalConditions } = require('../domain/proposalFilters');

  it('leaves the Proposals filter and the Ongoing track', () => {
    const proposals = proposalConditions({ role: 'admin' }, { submission_type: 'proposal' }).conditions.join(' ');
    expect(proposals).toContain(`= 'proposal' AND ${HAS_ACCEPTED_PAPER})`);
    // A finished proposal without an accepted paper is still a proposal.
    expect(proposals).not.toMatch(/rp\.stage = 'completed'/);
    const ongoing = proposalConditions({ role: 'admin' }, { track: 'ongoing' }).conditions.join(' ');
    expect(ongoing).toContain(`AND NOT ${HAS_ACCEPTED_PAPER}`);
  });
});
