import { FUNDING_SOURCE_LABELS } from '../../utils/constants.js';
import { formatDate, formatBudget } from '../../utils/helpers.js';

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

const CARD = { padding: 'var(--space-5)' };

/** Section heading, matching the classification panels on ProposalDetail. */
function PanelHeader({ icon, title, subtitle }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 'var(--space-4)' }}>
      <div style={{
        width: 30, height: 30, borderRadius: 'var(--radius-sm)', background: 'var(--color-accent-light)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
      }}>
        <i className={`fas ${icon}`} style={{ color: 'var(--color-accent)', fontSize: '0.8rem' }} />
      </div>
      <div>
        <div style={{ fontWeight: 700, fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          {title}
        </div>
        {subtitle && <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>{subtitle}</div>}
      </div>
    </div>
  );
}

/** A short label/value pair. Unanswered questions render as an em dash. */
function Field({ label, value }) {
  return (
    <div>
      <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 2 }}>{label}</div>
      <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}>{value || '—'}</div>
    </div>
  );
}

/** A full sentence of UN wording — too long for a chip, so it gets its own block. */
function LongField({ label, value }) {
  if (!value) return null;
  return (
    <div>
      <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 4 }}>{label}</div>
      <div style={{
        fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', lineHeight: 1.6,
        padding: 'var(--space-2) var(--space-3)', borderRadius: 'var(--radius-sm)',
        background: 'var(--bg-input)', borderLeft: '3px solid var(--color-accent)',
      }}>
        {value}
      </div>
    </div>
  );
}

const GRID = {
  display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(11rem, 1fr))', gap: 'var(--space-4)',
};

/** "Yes"/"No" from the tinyint the radio group is stored as. */
const yesNo = (value) => (value === null || value === undefined ? null : (Number(value) ? 'Yes' : 'No'));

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

export default function InHouseReviewPanel({ proposal, presenterEntries = [], coAuthorEntries = [] }) {
  if (proposal.submission_type !== 'complete_paper') return null;

  const hasAgenda = proposal.urdea_agenda || proposal.urdea_target || proposal.urdea_indicator;
  const hasClassification = proposal.type_of_research || proposal.socioeconomic_objective
    || proposal.research_cluster || hasAgenda;

  return (
    <>
      <div className="card" style={CARD}>
        <PanelHeader icon="fa-calendar-days" title="Study" subtitle="Dates and status of the research" />
        <div style={GRID}>
          <Field label="Start of Study" value={formatDate(proposal.start_date)} />
          <Field label="Completion of Study" value={formatDate(proposal.end_date)} />
          <Field label="On-going?" value={yesNo(proposal.is_ongoing_study)} />
          <Field label="Published?" value={yesNo(proposal.is_published_study)} />
        </div>
      </div>

      {hasClassification && (
        <div className="card" style={CARD}>
          <PanelHeader icon="fa-tags" title="Classification" subtitle="DOST Survey and URDEA agenda" />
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

      {(presenterEntries.length > 0 || coAuthorEntries.length > 0) && (
        <div className="card" style={CARD}>
          <PanelHeader
            icon="fa-users-rectangle"
            title="DOST Survey"
            subtitle="R&D Expenditure & Human Resources (Public Higher Education Sector)"
          />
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
