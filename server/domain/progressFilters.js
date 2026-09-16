const { pickProposalFilters } = require('./proposalFilters');

/**
 * How progress updates can be filtered.
 *
 * The Ongoing Research page groups updates into one row per project and reads
 * each project's newest update as its current state. So every filter here
 * selects whole projects — a proposal's fields, or a milestone matched across
 * any of its updates — never individual updates, which would leave a project
 * with a stale "latest" milestone.
 *
 * Aliases: pu = progress_updates, rp = research_proposals, f = faculty, d = departments.
 */
const PROGRESS_FILTERS = {
  ...pickProposalFilters(['campus', 'college', 'department', 'cycle_year', 'quarter', 'submission_type']),
  search: {
    type: 'text',
    columns: [
      'rp.title',
      'rp.reference_code',
      "CONCAT(f.first_name, ' ', f.last_name)",
      "(SELECT GROUP_CONCAT(x.milestone SEPARATOR ' | ') FROM progress_updates x WHERE x.proposal_id = rp.id)",
    ],
  },
  proposal_id: { type: 'int', column: 'pu.proposal_id', min: 1 },
};

module.exports = { PROGRESS_FILTERS };
