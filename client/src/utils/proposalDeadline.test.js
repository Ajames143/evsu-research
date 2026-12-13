import { describe, expect, it } from 'vitest';
import { isProposalEndingSoon } from './proposalDeadline.js';

const active = (end_date, extra = {}) => ({
  end_date,
  submission_type: 'proposal',
  stage: 'ongoing',
  progress_percent: 60,
  ...extra,
});

describe('isProposalEndingSoon', () => {
  it('warns during the final three months before the end date', () => {
    expect(isProposalEndingSoon(active('2026-12-31'), new Date('2026-10-11'))).toBe(true);
    expect(isProposalEndingSoon(active('2026-12-31'), new Date('2026-09-29'))).toBe(false);
  });

  it('stops warning after the end date', () => {
    expect(isProposalEndingSoon(active('2026-10-10'), new Date('2026-10-11'))).toBe(false);
  });

  it('does not warn for non-actionable records', () => {
    expect(isProposalEndingSoon(active('2026-12-31', { stage: 'completed' }), new Date('2026-10-11'))).toBe(false);
    expect(isProposalEndingSoon(active('2026-12-31', { stage: 'draft' }), new Date('2026-10-11'))).toBe(false);
    expect(isProposalEndingSoon(active('2026-12-31', { submission_type: 'complete_paper' }), new Date('2026-10-11'))).toBe(false);
  });
});
