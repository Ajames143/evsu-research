import { FUNDING_SOURCE_LABELS } from '../../utils/constants.js';
import { formatDate, formatBudget } from '../../utils/helpers.js';
import { CARD, GRID, PanelHeader, Field, LongField } from './submissionPanelUi.jsx';

/**
 * The EVSU In-House Review Submission form's own answers, read back.
 *
 * Complete papers answer a set of questions the Proposal track never asks —
 * the study's dates and status, the DOST Survey per presenter and co-author,
 * Type of Research, Socioeconomic Objective, Cluster and the URDEA agenda
 * drill-down. All of it is stored on the submission but had no home on this
 * page, so reviewers could not see any of what they were reviewing against.
 *
 * Proposals answer the same three classification questions from the
 * form_options catalogue instead, and ProposalDetail renders those as its
 * own chips — so this panel is for complete papers only.
 */

/** "Yes"/"No" from the tinyint the radio group is stored as. */
const yesNo = (value) => (value === null || value === undefined ? null : (Number(value) ? 'Yes' : 'No'));

export function StudyPanel({ proposal }) {
  const isPaper = proposal.submission_type === 'complete_paper';
  return (
    <div className="card" style={CARD}>
      <PanelHeader title="Study" subtitle="Dates and status of the research" />
      <div style={GRID}>
        <Field label="Start of Study" value={formatDate(proposal.start_date)} />
        <Field label="Completion of Study" value={formatDate(proposal.end_date)} />
        {proposal.venue && <Field label="Venue" value={proposal.venue} />}
        {proposal.host && <Field label="Host" value={proposal.host} />}
        {proposal.budget > 0 && <Field label="Budget" value={formatBudget(proposal.budget)} />}
        {isPaper && <>
          <Field label="On-going?" value={yesNo(proposal.is_ongoing_study)} />
          <Field label="Published?" value={yesNo(proposal.is_published_study)} />
          {proposal.presenter_campus && <Field label="Campus" value={proposal.presenter_campus} />}
        </>}
      </div>
    </div>
  );
}

/**
 * One person's DOST Survey answers. Presenters also answer Source of Funding;
 * co-authors are not asked, so that row is simply absent for them.
 */
function PersonCard({ entry, heading }) {
  const sourceLabel = FUNDING_SOURCE_LABELS[entry.source_of_funding] || entry.source_of_funding;
  const amount = entry.source_of_funding ? entry[`funding_amount_${entry.source_of_funding}`] : null;

  return (
    <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-4)' }}>
      <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)', color: 'var(--text-primary)', marginBottom: 'var(--space-3)' }}>
        {heading}: {entry.name}
      </div>
      <div style={GRID}>
        <Field label="Highest Qualification" value={entry.qualification} />
        <Field label="Area of Specialization" value={entry.specialization} />
        <Field label="Age" value={entry.age} />
        <Field label="Sex" value={entry.sex} />
        <Field label="% of Time Spent in R&D" value={entry.time_spent_percent === null ? null : `${entry.time_spent_percent}%`} />
        {entry.source_of_funding && (
          <Field label="Source of Funding" value={`${sourceLabel} · ${formatBudget(amount)}`} />
        )}
      </div>
    </div>
  );
}

export default function InHouseReviewPanel({ proposal, presenterEntries = [], coAuthorEntries = [], section = 'overview' }) {
  if (proposal.submission_type !== 'complete_paper') return null;

  const hasAgenda = proposal.urdea_agenda || proposal.urdea_target || proposal.urdea_indicator;
  const hasClassification = proposal.type_of_research || proposal.socioeconomic_objective
    || proposal.research_cluster || hasAgenda;
  const hasSurvey = presenterEntries.length > 0 || coAuthorEntries.length > 0;

  return (
    <>
      {(section === 'overview' || section === 'study') && <StudyPanel proposal={proposal} />}

      {((section === 'overview' && hasClassification) || section === 'classification') && (
        <div className="card" style={CARD}>
          <PanelHeader title="Classification" subtitle="DOST Survey and URDEA agenda" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            <div style={GRID}>
              <Field label="Type of Research" value={proposal.type_of_research} />
              <Field label="Socioeconomic Objective" value={proposal.socioeconomic_objective} />
              <Field label="Cluster" value={proposal.research_cluster} />
              <Field label="URDEA Agenda" value={proposal.urdea_agenda} />
            </div>
            <LongField label="URDEA Target" value={proposal.urdea_target} />
            <LongField label="URDEA Indicator" value={proposal.urdea_indicator} />
          </div>
        </div>
      )}

      {((section === 'overview' && hasSurvey) || section === 'dost-survey') && (
        <div className="card" style={CARD}>
          <PanelHeader
            title="DOST Survey"
            subtitle="R&D Expenditure & Human Resources (Public Higher Education Sector)"
          />
          {!hasSurvey && <p className="form-hint">No DOST Survey answers have been recorded.</p>}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            {presenterEntries.map((entry, i) => (
              <PersonCard key={`p-${entry.id ?? i}`} entry={entry} heading={`Presenter #${i + 1}`} />
            ))}
            {coAuthorEntries.map((entry, i) => (
              <PersonCard key={`c-${entry.id ?? i}`} entry={entry} heading={`Co-Author ${i + 1}`} />
            ))}
          </div>
        </div>
      )}
    </>
  );
}
