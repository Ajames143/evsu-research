const TERMINAL_STAGES = new Set(['completed', 'rejected', 'terminated']);

/**
 * Active proposals enter the deadline-warning window three calendar months
 * before their target end date. Complete papers and terminal records are not
 * actionable deadlines, so they never receive the warning treatment.
 */
export function isProposalEndingSoon(proposal, now = new Date()) {
  if (!proposal?.end_date || proposal.submission_type === 'complete_paper') return false;

  const stage = proposal.stage || proposal.status || 'draft';
  if (stage === 'draft' || TERMINAL_STAGES.has(stage) || Number(proposal.progress_percent) >= 100) {
    return false;
  }

  const endDate = new Date(proposal.end_date);
  const today = new Date(now);
  if (Number.isNaN(endDate.getTime()) || Number.isNaN(today.getTime())) return false;

  endDate.setHours(23, 59, 59, 999);
  today.setHours(0, 0, 0, 0);

  const warningStarts = new Date(endDate);
  warningStarts.setMonth(warningStarts.getMonth() - 3);

  return today >= warningStarts && today <= endDate;
}

