export default function LoadingSpinner({ text = 'Loading...', fullPage = false }) {
  const spinner = (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--space-3)', color: 'var(--text-muted)' }}>
      <i className="fas fa-spinner fa-spin" style={{ fontSize: '1.75rem', color: 'var(--color-primary)' }} />
      {text && <span style={{ fontSize: 'var(--text-sm)' }}>{text}</span>}
    </div>
  );

  if (fullPage) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
        {spinner}
      </div>
    );
  }

  return spinner;
}
