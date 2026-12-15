const { buildLifecycle } = require('../domain/lifecycle');

const TODAY = '2026-09-17';
const stateOf = (result, key) => result.tracks.find(t => t.key === key);

describe('research lifecycle profile', () => {
  it('reads the hearing and implementation from the proposal', () => {
    const ongoing = buildLifecycle({ proposal: { id: 1, stage: 'ongoing', progress_percent: 70, end_date: '2026-12-31' } }, TODAY);
    expect(stateOf(ongoing, 'hearing')).toMatchObject({ state: 'done', label: 'Proposal Hearing', text: 'Accepted' });
    expect(stateOf(ongoing, 'implementation')).toMatchObject({ state: 'in_progress', text: 'Ongoing – On Schedule — 70%' });

    const overdue = buildLifecycle({ proposal: { id: 1, stage: 'ongoing', end_date: '2026-01-31' } }, TODAY);
    expect(stateOf(overdue, 'implementation')).toMatchObject({ state: 'attention', text: 'Past Due' });

    const suspended = buildLifecycle({ proposal: { id: 1, stage: 'suspended' } }, TODAY);
    expect(stateOf(suspended, 'implementation')).toMatchObject({ state: 'attention', text: 'Suspended' });

    const hearing = buildLifecycle({ proposal: { id: 1, stage: 'research_hearing' } }, TODAY);
    expect(stateOf(hearing, 'hearing')).toMatchObject({ state: 'in_progress', text: 'Proposal Hearing' });
  });

  it('starts a paper with no proposal at In-House Review, reading Completed, then its outputs', () => {
    const r = buildLifecycle({ papers: [{ id: 5, stage: 'completed' }] }, TODAY);
    expect(r.tracks.map(t => t.key)).toEqual([
      'in_house_review', 'conference', 'publication', 'ip', 'tech_transfer', 'commercialization', 'policy',
    ]);
    expect(stateOf(r, 'in_house_review')).toMatchObject({ state: 'done', text: 'Completed' });
    // The project still counts as complete for the follow-up prompt.
    expect(r.follow_ups).toEqual(['Conference Presentation', 'Publication', 'Intellectual Property', 'Technology Transfer', 'Policy Utilization']);
  });

  it('reads an accepted complete paper as Completed on a project with a proposal too', () => {
    const r = buildLifecycle({ proposal: { id: 1, stage: 'ongoing' }, papers: [{ id: 5, stage: 'approved' }] }, TODAY);
    expect(r.tracks.map(t => t.key).slice(0, 3)).toEqual(['hearing', 'implementation', 'in_house_review']);
    expect(stateOf(r, 'in_house_review')).toMatchObject({ state: 'done', text: 'Completed' });
  });

  it('treats a filed complete paper as finished implementation even if the proposal was left behind', () => {
    const r = buildLifecycle({ proposal: { id: 1, stage: 'draft' }, papers: [{ id: 2, stage: 'in_house_review' }] }, TODAY);
    expect(stateOf(r, 'implementation').state).toBe('done');
    expect(stateOf(r, 'in_house_review').text).toBe('For In-House Review');
  });

  it('keeps a draft paper from marking implementation complete', () => {
    const result = buildLifecycle({ papers: [{ id: 5, stage: 'draft' }] }, TODAY);
    expect(stateOf(result, 'implementation')).toBeUndefined();
    expect(stateOf(result, 'in_house_review')).toMatchObject({ state: 'not_started', text: 'Complete Paper draft — not submitted' });
    expect(result.follow_ups).toEqual([]);
  });

  it('shows reported ongoing work separately from a draft paper or proposal', () => {
    const paper = buildLifecycle({ papers: [{ id: 5, stage: 'draft', is_ongoing_study: 1 }] }, TODAY);
    expect(stateOf(paper, 'implementation').state).toBe('in_progress');
    expect(stateOf(paper, 'in_house_review').state).toBe('not_started');

    const proposal = buildLifecycle({ proposal: { id: 1, stage: 'draft' } }, TODAY);
    expect(stateOf(proposal, 'hearing')).toMatchObject({ state: 'not_started', text: 'Draft - not Submitted' });
  });

  it('keeps filed ongoing studies in progress and respects a recorded suspension', () => {
    const papers = [{ id: 5, stage: 'submitted', is_ongoing_study: 1 }];
    expect(stateOf(buildLifecycle({ papers }, TODAY), 'implementation').state).toBe('in_progress');
    const proposal = { id: 1, stage: 'suspended' };
    expect(stateOf(buildLifecycle({ proposal, papers }, TODAY), 'implementation'))
      .toMatchObject({ state: 'attention', text: 'Suspended' });
  });

  it('uses the paper currently in review ahead of an older rejected paper', () => {
    const papers = [{ id: 2, stage: 'rejected' }, { id: 3, stage: 'in_house_review' }];
    expect(stateOf(buildLifecycle({ papers }, TODAY), 'in_house_review'))
      .toMatchObject({ state: 'in_progress', record_id: 3 });
  });

  it('counts evidenced outputs as done only once verified', () => {
    const reported = buildLifecycle({ publications: [{ id: 1, verification_status: 'for_verification' }] }, TODAY);
    expect(stateOf(reported, 'publication')).toMatchObject({ state: 'in_progress', text: 'Reported — awaiting verification' });

    const returned = buildLifecycle({ conferences: [{ id: 1, verification_status: 'returned' }] }, TODAY);
    expect(stateOf(returned, 'conference').state).toBe('attention');

    const verified = buildLifecycle({ publications: [{ id: 1, verification_status: 'verified' }, { id: 2, verification_status: 'verified' }] }, TODAY);
    expect(stateOf(verified, 'publication')).toMatchObject({ state: 'done', text: 'Published (2)' });
  });

  it('follows publications and conference papers before they count', () => {
    const r = buildLifecycle({
      publications: [{ id: 1, publication_status: 'under_review' }, { id: 2, publication_status: 'submitted' }],
      conferences: [{ id: 3, conference_status: 'accepted' }],
    }, TODAY);
    expect(stateOf(r, 'publication')).toMatchObject({ state: 'in_progress', text: 'Under Review' });
    expect(stateOf(r, 'conference')).toMatchObject({ state: 'in_progress', text: 'Accepted' });

    const done = buildLifecycle({ conferences: [{ id: 3, conference_status: 'published_in_proceedings', verification_status: 'verified' }] }, TODAY);
    expect(stateOf(done, 'conference')).toMatchObject({ state: 'done', text: 'Published in Proceedings' });
  });

  it('reads policy utilization from its own pipeline, verified once adopted', () => {
    const r = buildLifecycle({ policyUtilizations: [{ id: 1, stage: 'submitted_to_stakeholder' }] }, TODAY);
    expect(stateOf(r, 'policy')).toMatchObject({ state: 'in_progress', text: 'Submitted to Stakeholder' });

    const adopted = buildLifecycle({ policyUtilizations: [{ id: 1, stage: 'implemented', verification_status: 'verified' }] }, TODAY);
    expect(stateOf(adopted, 'policy')).toMatchObject({ state: 'done', text: 'Implemented' });

    const waiting = buildLifecycle({ policyUtilizations: [{ id: 1, stage: 'adopted', verification_status: 'for_verification' }] }, TODAY);
    expect(stateOf(waiting, 'policy').text).toBe('Reported — awaiting verification');
  });

  it('separates IP from technology transfer', () => {
    const r = buildLifecycle({ transfers: [{ id: 1, stage: 'for_assessment', ip_status: 'filed', ip_type: 'patent', status: 'active' }] }, TODAY);
    expect(stateOf(r, 'ip')).toMatchObject({ state: 'in_progress', text: 'Filed' });
    expect(stateOf(r, 'tech_transfer')).toMatchObject({ state: 'in_progress', text: 'For Assessment' });

    const transferred = buildLifecycle({ transfers: [{ id: 1, stage: 'transferred', ip_status: 'none', status: 'active', verification_status: 'verified' }] }, TODAY);
    expect(stateOf(transferred, 'tech_transfer')).toMatchObject({ state: 'done', text: 'Transferred' });
    expect(stateOf(transferred, 'ip').state).toBe('not_started');

    const granted = buildLifecycle({ transfers: [{ id: 1, stage: 'utilized', ip_status: 'granted', status: 'active', verification_status: 'verified' }] }, TODAY);
    expect(stateOf(granted, 'ip')).toMatchObject({ state: 'done', text: 'Registered/Granted' });
  });

  it('tags returned outputs as needing attention and unsubmitted outputs as not started', () => {
    const result = buildLifecycle({
      publications: [{ publication_status: 'not_submitted' }],
      conferences: [{ conference_status: 'submitted', verification_status: 'returned' }],
      transfers: [{ stage: 'for_assessment', ip_status: 'granted', status: 'active', verification_status: 'returned' }],
      commercialization: [{ stage: 'commercialized', verification_status: 'returned' }],
      policyUtilizations: [{ stage: 'submitted_to_stakeholder', verification_status: 'returned' }],
    }, TODAY);
    expect(stateOf(result, 'publication')).toMatchObject({ state: 'not_started', text: 'Not Submitted' });
    for (const key of ['conference', 'ip', 'tech_transfer', 'commercialization', 'policy']) {
      expect(stateOf(result, key)).toMatchObject({ state: 'attention', text: 'Returned for correction' });
    }
  });

  it('lists what finished research has not progressed to', () => {
    const r = buildLifecycle({
      proposal: { id: 1, stage: 'completed' },
      publications: [{ id: 1, verification_status: 'verified' }],
      policies: [{ id: 1, status: 'active', title: 'Memo 12' }],
    }, TODAY);
    expect(r.follow_ups).toEqual(['Conference Presentation', 'Intellectual Property', 'Technology Transfer']);
    expect(stateOf(r, 'policy')).toMatchObject({ state: 'done', text: 'Adopted: Memo 12' });

    expect(buildLifecycle({ proposal: { id: 1, stage: 'ongoing' } }, TODAY).follow_ups).toEqual([]);
  });
});

describe('proposal track', () => {
  const proposalText = stage => stateOf(buildLifecycle({ proposal: { id: 1, stage } }, TODAY), 'hearing');

  it.each([
    ['draft', 'not_started', 'Draft - not Submitted'],
    ['submitted', 'in_progress', 'Submitted'],
    ['research_hearing', 'in_progress', 'Proposal Hearing'],
    ['review_completed', 'in_progress', 'Proposal Hearing'],
    ['deferred', 'in_progress', 'Proposal Hearing'],
    ['revision', 'attention', 'Revision'],
    ['approved', 'done', 'Accepted'],
    ['ongoing', 'done', 'Accepted'],
    ['completed', 'done', 'Accepted'],
    ['rejected', 'attention', 'Not Approved'],
  ])('reads %s as %s "%s"', (stage, state, text) => {
    expect(proposalText(stage)).toMatchObject({ label: 'Proposal Hearing', state, text });
  });
});

describe('proposal track: presented draft', () => {
  it('reads a draft proposal already presented as Ongoing', () => {
    const r = buildLifecycle({ proposal: { id: 1, stage: 'draft', is_presented_draft: 1 } }, TODAY);
    expect(stateOf(r, 'hearing')).toMatchObject({ state: 'in_progress', text: 'Ongoing' });
  });

  it('keeps an approved proposal under way on Accepted', () => {
    const r = buildLifecycle({ proposal: { id: 1, stage: 'ongoing', is_presented_draft: 0 } }, TODAY);
    expect(stateOf(r, 'hearing')).toMatchObject({ state: 'done', text: 'Accepted' });
  });
});
