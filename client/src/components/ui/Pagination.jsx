export default function Pagination({ meta, onPageChange }) {
  if (!meta || meta.last_page <= 1) return null;
  const { page, last_page } = meta;

  const pages = Array.from({ length: last_page }, (_, i) => i + 1)
    .filter(p => p === 1 || p === last_page || Math.abs(p - page) <= 2);

  let prev = null;
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 'var(--space-1)', marginTop: 'var(--space-6)' }}>
      <button className="btn btn--ghost btn--sm" disabled={page === 1} onClick={() => onPageChange(page - 1)} aria-label="Previous page" title="Previous page">
        <i className="fas fa-chevron-left" />
      </button>

      {pages.map(p => {
        const showDots = prev !== null && p - prev > 1;
        const el = (
          <>
            {showDots && <span style={{ padding: '0 var(--space-2)', color: 'var(--text-muted)' }}>…</span>}
            <button
              key={p}
              className={`btn btn--sm${p === page ? ' btn--primary' : ' btn--ghost'}`}
              onClick={() => onPageChange(p)}
              style={{ minWidth: 36 }}
            >
              {p}
            </button>
          </>
        );
        prev = p;
        return <span key={p}>{el}</span>;
      })}

      <button className="btn btn--ghost btn--sm" disabled={page === last_page} onClick={() => onPageChange(page + 1)} aria-label="Next page" title="Next page">
        <i className="fas fa-chevron-right" />
      </button>
    </div>
  );
}
