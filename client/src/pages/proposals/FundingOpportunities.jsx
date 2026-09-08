import ProposalList from './ProposalList.jsx';

/**
 * Thin wrapper around ProposalList, scoped to proposals flagged as candidates
 * for external funding, tech transfer, or commercialization. Deliberately
 * reuses ProposalList's table/pagination/row-rendering rather than forking a
 * second copy — only the header, default filters, and New-Proposal button
 * differ, all driven by the `mode` prop.
 */
export default function FundingOpportunities() {
  return <ProposalList mode="funding_opportunities" />;
}
