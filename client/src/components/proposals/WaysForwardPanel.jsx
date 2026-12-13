import { WAYS_FORWARD_OPTIONS } from '../../utils/constants.js';
import { CARD, PanelHeader, LongField } from './submissionPanelUi.jsx';

const parsePathways = (value) => {
  if (Array.isArray(value)) return value;
  try { return JSON.parse(value || '[]'); } catch { return []; }
};

export default function WaysForwardPanel({ proposal }) {
  const selected = new Set(parsePathways(proposal.future_plan_pathways));
  const options = WAYS_FORWARD_OPTIONS.filter(option => selected.has(option.value));
  if (!options.length && !proposal.future_plans) return null;

  return (
    <div className="card" style={CARD}>
      <PanelHeader title="Ways Forward / Future Plans" subtitle="Intended pathways after this research" />
      {options.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginBottom: proposal.future_plans ? 'var(--space-4)' : 0 }}>
          {options.map(option => (
            <span key={option.value} className="badge" style={{ padding: '6px 10px', background: 'var(--color-primary-light)', color: 'var(--color-primary)' }}>
              <i className={`fas ${option.icon}`} style={{ marginRight: 6 }} /> {option.label}
            </span>
          ))}
        </div>
      )}
      {proposal.future_plans && <LongField label="Plan Details" value={proposal.future_plans} />}
      <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', margin: 'var(--space-3) 0 0' }}>
        These are intended next steps and do not indicate that an output has already been completed.
      </p>
    </div>
  );
}
