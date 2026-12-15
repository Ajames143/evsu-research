import { Link } from 'react-router-dom';
import { QUARTERS } from '../../utils/constants.js';
import { formatDate } from '../../utils/helpers.js';
import { CARD, GRID, Field, PanelHeader } from './submissionPanelUi.jsx';

const SUBMISSION_LABELS = {
  proposal: 'Proposal (Research Hearing)',
  complete_paper: 'Complete Paper (In-House Review)',
};

export default function ResearchSummaryPanel({ proposal, authors, documents, editTo, showMissingFields = true }) {
  const leadAuthor = authors.find(author => author.author_role === 'lead');
  const coAuthors = authors
    .filter(author => author.author_role === 'co' && author.name?.trim())
    .map(author => [author.name.trim(), author.affiliation?.trim()].filter(Boolean).join(' · '));
  const files = documents
    .filter(doc => doc.doc_type === proposal.submission_type || doc.doc_type === 'attachment')
    .map(doc => doc.file_name);
  const fields = [
    { label: 'Submission type', value: SUBMISSION_LABELS[proposal.submission_type] },
    { label: 'Cycle Year', value: proposal.cycle_year ? String(proposal.cycle_year) : null },
    { label: 'Quarter', value: QUARTERS[proposal.quarter] },
    { label: 'Title', value: proposal.title?.trim() },
    { label: 'Author', value: leadAuthor?.name?.trim() || [proposal.first_name, proposal.last_name].filter(Boolean).join(' ').trim() },
    { label: 'Co-Author(s)', value: coAuthors.join(', ') },
    { label: 'Start Date', value: proposal.start_date && formatDate(proposal.start_date) },
    { label: 'End Date', value: proposal.end_date && formatDate(proposal.end_date) },
    { label: 'Venue', value: proposal.venue?.trim() },
    { label: 'Host', value: proposal.host?.trim() },
    { label: 'Files', value: files.join(', ') },
  ];
  const emptyFields = fields.filter(field => !field.value).map(field => field.label);

  return (
    <section className="card" style={CARD} aria-label="Short Form">
      <PanelHeader title="Short Form" />
      {showMissingFields && emptyFields.length > 0 && (
        <p className="alert alert--warning" style={{ color: 'var(--text-primary)', marginBottom: 'var(--space-4)' }}>
          <span><strong>Fields left blank</strong> · {emptyFields.join(', ')}</span>
        </p>
      )}
      <div style={{ ...GRID, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 11rem), 1fr))', overflowWrap: 'anywhere' }}>
        {fields.map(({ label, value }) => (
          <Field key={label} label={label} value={value || <span className="text-muted">Not filled in</span>} />
        ))}
      </div>
      {editTo && (
        <Link className="btn btn--secondary btn--sm" to={editTo} style={{ marginTop: 'var(--space-4)' }}>
          Complete submission form
        </Link>
      )}
    </section>
  );
}
