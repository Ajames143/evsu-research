/**
 * Where a reviewer goes after recording a decision, and what they are told.
 *
 * A decision moves the record out of the review queue or keeps it there, so
 * the reviewer follows it: an approved proposal to Research › Proposals, an
 * accepted paper to Research › Complete Papers, and a record sent back,
 * deferred or not approved to Hearing & In-House, where the next one waits.
 * Steps that are not a decision (Mark Hearing Completed, or managing a
 * running project) return null: the reviewer stays on the record.
 *
 * @param {string} action          the decision key (STATUS_ACTIONS / review decisions)
 * @param {string} submissionType  'proposal' | 'complete_paper'
 * @returns {{ to: string, message: string } | null}
 */
export function decisionDestination(action, submissionType) {
  const isPaper = submissionType === 'complete_paper';
  switch (action) {
    case 'approve':
      return isPaper
        ? { to: '/research?type=complete_paper', message: 'Paper accepted as completed research. It is now under Complete Papers.' }
        : { to: '/research?type=proposal', message: 'Proposal approved. It is now under Proposals.' };
    case 'revise':
      return { to: '/reviews', message: 'Returned for revision. The author can now revise and resubmit.' };
    case 'defer':
      return { to: '/reviews', message: 'Decision deferred. It stays in the Hearing & In-House queue.' };
    case 'reject':
      return { to: '/reviews', message: isPaper ? 'Paper marked Not Accepted.' : 'Proposal marked Not Approved.' };
    default:
      return null;
  }
}
