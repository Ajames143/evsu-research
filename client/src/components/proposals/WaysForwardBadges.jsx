import { WAYS_FORWARD_OPTIONS } from '../../utils/constants.js';

export const parseWaysForward = (value) => {
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export default function WaysForwardBadges({ value }) {
  const selected = new Set(parseWaysForward(value));
  const options = WAYS_FORWARD_OPTIONS.filter(option => selected.has(option.value));
  if (!options.length) return <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem', fontStyle: 'italic' }}>None declared</span>;

  return (
    <div aria-label="Planned ways forward" style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
      {options.map(option => (
        <span key={option.value} style={{
          display: 'inline-flex', alignItems: 'center', padding: '2px 7px',
          borderRadius: 5, fontSize: '0.68rem', fontWeight: 600,
          background: 'var(--color-primary-light)', color: 'var(--color-primary)',
        }} title={option.description}>
          {option.label}
        </span>
      ))}
    </div>
  );
}
