/**
 * An empty list. When `filtered` is true the list is empty because of the
 * user's search or filters rather than because nothing exists, so it says so
 * and offers a way out instead of a "create the first one" prompt.
 *
 *   <EmptyState icon="fa-gavel" title="No policies yet" body="…" action={<button …/>}
 *               filtered={!!search || !!status} onClearFilters={clearFilters} />
 */
export default function EmptyState({
  icon = 'fa-inbox',
  title,
  body,
  action,
  filtered = false,
  onClearFilters,
  compact = false,
}) {
  return (
    <div className="empty-state" style={compact ? { padding: 'var(--space-8) var(--space-4)' } : undefined}>
      <i className={`fas ${filtered ? 'fa-filter-circle-xmark' : icon} empty-state__icon`} aria-hidden="true" />
      <h3 className="empty-state__title">{filtered ? 'No matches' : title}</h3>
      <p className="empty-state__body">
        {filtered ? 'Nothing matches your current search or filters.' : body}
      </p>
      {filtered && onClearFilters ? (
        <button type="button" className="btn btn--ghost btn--sm" style={{ marginTop: 'var(--space-4)' }} onClick={onClearFilters}>
          <i className="fas fa-xmark" /> Clear search &amp; filters
        </button>
      ) : action && (
        <div style={{ marginTop: 'var(--space-4)' }}>{action}</div>
      )}
    </div>
  );
}
