import { WAYS_FORWARD_OPTIONS } from '../../utils/constants.js';

export default function WaysForwardFields({ selected, details, onSelectedChange, onDetailsChange }) {
  const selectedSet = new Set(selected || []);
  const toggle = (value) => {
    const next = selectedSet.has(value)
      ? (selected || []).filter(item => item !== value)
      : [...(selected || []), value];
    onSelectedChange(next);
  };

  return (
    <div className="card" style={{ padding: 'var(--space-6)' }}>
      <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>Ways Forward / Future Plans</h3>
      <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', margin: '0 0 var(--space-4)' }}>
        Select all intended pathways for this research. These are plans only and do not create completed output records.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 'var(--space-3)' }}>
        {WAYS_FORWARD_OPTIONS.map(option => (
          <label key={option.value} style={{
            display: 'flex', alignItems: 'flex-start', gap: 'var(--space-3)', cursor: 'pointer',
            padding: 'var(--space-3)', border: `1px solid ${selectedSet.has(option.value) ? 'var(--color-primary)' : 'var(--border-color)'}`,
            borderRadius: 'var(--radius-md)', background: selectedSet.has(option.value) ? 'var(--color-primary-light)' : 'var(--bg-input)',
          }}>
            <input type="checkbox" checked={selectedSet.has(option.value)} onChange={() => toggle(option.value)} style={{ marginTop: 3 }} />
            <span>
              <span style={{ display: 'block', fontSize: 'var(--text-sm)', fontWeight: 700, color: 'var(--text-primary)' }}>
                <i className={`fas ${option.icon}`} style={{ width: 18, color: 'var(--color-primary)', marginRight: 6 }} />
                {option.label}
              </span>
              <span style={{ display: 'block', marginTop: 2, fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                {option.description}
              </span>
            </span>
          </label>
        ))}
      </div>
      <div className="form-group" style={{ marginTop: 'var(--space-4)', marginBottom: 0 }}>
        <label className="form-label" htmlFor="future-plans-details">Plan details <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span></label>
        <textarea
          id="future-plans-details"
          className="form-input form-textarea"
          rows={3}
          maxLength={2000}
          value={details || ''}
          onChange={event => onDetailsChange(event.target.value)}
          placeholder="Describe the target journal, policy recommendation, intended partner, funding call, or next activity."
        />
      </div>
    </div>
  );
}
