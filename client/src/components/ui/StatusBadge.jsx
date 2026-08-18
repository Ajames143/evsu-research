const STATUS_MAP = {
  draft:             { label: 'Draft',             color: 'var(--text-muted)',    bg: 'var(--border-color-subtle)' },
  submitted:         { label: 'Submitted',         color: 'var(--color-info)',    bg: 'var(--color-info-light)' },
  under_review:      { label: 'Under Review',      color: 'var(--color-accent)',  bg: 'var(--color-accent-light)' },
  research_hearing:  { label: 'Research Hearing',  color: 'var(--color-accent)',  bg: 'var(--color-accent-light)' },
  in_house_review:   { label: 'In-House Review',   color: 'var(--color-accent)',  bg: 'var(--color-accent-light)' },
  approved:          { label: 'Approved',          color: 'var(--color-success)', bg: 'var(--color-success-light)' },
  revision:          { label: 'Needs Revision',    color: 'var(--color-warning)', bg: 'var(--color-warning-light)' },
  rejected:          { label: 'Rejected',          color: 'var(--color-danger)',  bg: 'var(--color-danger-light)' },
  ongoing:           { label: 'Ongoing',           color: 'var(--color-secondary-vivid)', bg: 'var(--color-secondary-light)' },
  completed:         { label: 'Completed',         color: 'var(--color-success)', bg: 'var(--color-success-light)' },
};

export default function StatusBadge({ status }) {
  const cfg = STATUS_MAP[status] || { label: status, color: 'var(--text-muted)', bg: 'var(--border-color-subtle)' };
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      padding: '3px 10px', borderRadius: 'var(--radius-full)',
      fontSize: 'var(--text-xs)', fontWeight: 600,
      color: cfg.color, background: cfg.bg,
    }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: cfg.color, flexShrink: 0 }} />
      {cfg.label}
    </span>
  );
}
