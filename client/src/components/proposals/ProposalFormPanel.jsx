import { CARD, GRID, PanelHeader, Field, LongField } from './submissionPanelUi.jsx';

/**
 * The EVSU R&D Proposal Submission form's own answers, read back.
 *
 * The counterpart to InHouseReviewPanel: a proposal answers a different set of
 * questions from a complete paper, so the detail page replays the questions the
 * Proposal form actually asked, in the order it asked them — the call the entry
 * was filed against, the R&D Proposal and Endorsement files, the Presenter
 * block, the Sustainable Development Goal drill-down, then Cluster, Priority
 * Agenda and Socioeconomic Objective from the form_options catalogue.
 *
 * Complete papers answer none of these, so this panel is for proposals only.
 */

const QUARTER_LABELS = { 1: 'Q1', 2: 'Q2', 3: 'Q3', 4: 'Q4' };

/**
 * One classification answer set, drawn from the admin-editable form_options
 * catalogue. Short answers read as chips; a full SDG target or indicator
 * sentence is too long for one, so those stack instead.
 */
function OptionChips({ options, asChips, prefix = '' }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', flexDirection: asChips ? 'row' : 'column', gap: asChips ? 6 : 'var(--space-2)' }}>
      {options.map(o => asChips ? (
        <span key={o.id} style={{
          fontSize: 'var(--text-xs)', fontWeight: 600, padding: '4px 12px',
          borderRadius: 'var(--radius-full)', background: 'var(--color-primary-light)',
          color: 'var(--color-primary)', border: '1px solid var(--color-primary-border)',
        }}>
          {o.code ? `${prefix}${o.code} · ` : ''}{o.label}
        </span>
      ) : (
        <div key={o.id} style={{
          fontSize: 'var(--text-sm)', color: 'var(--text-secondary)',
          padding: 'var(--space-2) var(--space-3)', borderRadius: 'var(--radius-sm)',
          background: 'var(--bg-input)', borderLeft: '3px solid var(--color-accent)',
        }}>
          {o.code && <strong style={{ color: 'var(--text-primary)', marginRight: 6 }}>{o.code}</strong>}
          {o.label}
        </div>
      ))}
    </div>
  );
}

/** A submitted file, linked the same way the Documents tab links its own. */
function FileLink({ doc }) {
  return (
    <a
      href={`/${doc.file_path}`}
      target="_blank"
      rel="noreferrer"
      style={{
        display: 'flex', alignItems: 'center', gap: 'var(--space-3)',
        padding: 'var(--space-3) var(--space-4)', borderRadius: 'var(--radius-md)',
        border: '1px solid var(--border-color)', textDecoration: 'none',
        color: 'var(--text-primary)', background: 'var(--bg-input)',
      }}
    >
      <i className="fas fa-file-pdf" style={{ color: 'var(--color-danger)', fontSize: '1.1rem', flexShrink: 0 }} />
      <span style={{ flex: 1, fontSize: 'var(--text-sm)', fontWeight: 500 }}>{doc.file_name}</span>
      <i className="fas fa-arrow-up-right-from-square" style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }} />
    </a>
  );
}

// Cluster, Priority Agenda and Socioeconomic Objective — the last three
// sections of the form, each one list_key in the form_options catalogue.
const CLASSIFICATION_LISTS = [
  { listKey: 'cluster',                 title: 'Cluster' },
  { listKey: 'priority_agenda',         title: 'Priority Agenda' },
  { listKey: 'socioeconomic_objective', title: 'Socioeconomic Objective' },
];

export default function ProposalFormPanel({ proposal, documents = [], formOptions = [], section = 'overview' }) {
  if (proposal.submission_type !== 'proposal') return null;

  const optionsFor = (listKey) => formOptions.filter(o => o.list_key === listKey);

  const proposalDocs    = documents.filter(d => d.doc_type === 'proposal');
  const endorsementDocs = documents.filter(d => d.doc_type === 'endorsement');

  const sdgGoals      = optionsFor('sdg_goal');
  const sdgTargets    = optionsFor('sdg_target');
  const sdgIndicators = optionsFor('sdg_indicator');
  const hasSdg = proposal.urdea_agenda || proposal.urdea_target || proposal.urdea_indicator
    || sdgGoals.length || sdgTargets.length || sdgIndicators.length;
  const showClassification = section === 'overview' || section === 'classification';

  return (
    <>
      {(section === 'overview' || section === 'study') && <>
        <div className="card" style={CARD}>
          <PanelHeader title="Submitted To" subtitle="The call this entry was filed against" />
          <div style={GRID}>
            <Field label="Cycle Year" value={proposal.cycle_year} />
            <Field label="Quarter" value={QUARTER_LABELS[proposal.quarter]} />
          </div>
        </div>

        {/* The two file questions the form asks, kept apart — the Documents tab
            lists every attachment flat, which does not say which is which. */}
        {(proposalDocs.length > 0 || endorsementDocs.length > 0) && (
          <div className="card" style={CARD}>
            <PanelHeader title="Submitted Files" subtitle="R&D Proposal and college endorsement" />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              {proposalDocs.length > 0 && (
                <div>
                  <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 4 }}>R&D Proposal</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                    {proposalDocs.map(d => <FileLink key={d.id} doc={d} />)}
                  </div>
                </div>
              )}
              {endorsementDocs.length > 0 && (
                <div>
                  <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 4 }}>
                    Endorsement from College Dean / External Campus Director
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                    {endorsementDocs.map(d => <FileLink key={d.id} doc={d} />)}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="card" style={CARD}>
          <PanelHeader title="Presenter" subtitle="Who presents this proposal, and for whom" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            <div style={GRID}>
              <Field label="Name of Presenter" value={proposal.presenter_name} />
              <Field label="Campus of Presenter" value={proposal.presenter_campus} />
              <Field label="College of Presenter" value={proposal.presenter_college} />
            </div>
            <LongField label="Proponents" value={proposal.proponents} />
          </div>
        </div>

      </>}

      {showClassification && hasSdg && (
        <div className="card" style={CARD}>
          <PanelHeader title="Sustainable Development Goal" subtitle="Goal, target and indicator" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            {proposal.urdea_agenda && <Field label="Sustainable Development Goal" value={proposal.urdea_agenda} />}
            <LongField label="Target" value={proposal.urdea_target} />
            <LongField label="Indicator" value={proposal.urdea_indicator} />
            {/* Entries filed before the agenda drill-down answered the same
                questions through the form_options catalogue instead. */}
            {sdgGoals.length > 0 && <OptionChips options={sdgGoals} asChips prefix="SDG " />}
            {sdgTargets.length > 0 && <OptionChips options={sdgTargets} asChips={false} />}
            {sdgIndicators.length > 0 && <OptionChips options={sdgIndicators} asChips={false} />}
          </div>
        </div>
      )}

      {showClassification && CLASSIFICATION_LISTS.map(({ listKey, title }) => {
        const selected = optionsFor(listKey);
        if (!selected.length) return null;
        return (
          <div key={listKey} className="card" style={CARD}>
            <PanelHeader title={title} />
            <OptionChips options={selected} asChips />
          </div>
        );
      })}
      {section === 'classification' && !hasSdg && !CLASSIFICATION_LISTS.some(({ listKey }) => optionsFor(listKey).length) && (
        <div className="card" style={CARD}>
          <PanelHeader title="Classification" />
          <p className="form-hint">No classification answers have been recorded.</p>
        </div>
      )}
    </>
  );
}
