import { describe, expect, it } from 'vitest';
import { decisionDestination } from './reviewDecision.js';

describe('decisionDestination', () => {
  it('follows an approved record to its Research tab', () => {
    expect(decisionDestination('approve', 'proposal').to).toBe('/research?type=proposal');
    expect(decisionDestination('approve', 'complete_paper').to).toBe('/research?type=complete_paper');
  });

  it('returns a record sent back, deferred or not approved to the review queue', () => {
    for (const action of ['revise', 'defer', 'reject']) {
      expect(decisionDestination(action, 'proposal').to).toBe('/reviews');
    }
    expect(decisionDestination('reject', 'complete_paper').message).toBe('Paper marked Not Accepted.');
  });

  it('keeps the reviewer on the record for steps that are not a decision', () => {
    for (const action of ['complete_review', 'ongoing', 'suspend', 'resume', 'terminate', 'completed', 'reopen']) {
      expect(decisionDestination(action, 'proposal')).toBeNull();
    }
  });
});
