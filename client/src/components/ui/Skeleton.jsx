/**
 * Skeleton loading components for shimmer/placeholder states.
 * Uses CSS classes from index.css (.skeleton, .skeleton--*).
 */

export function SkeletonText({ lines = 3, width }) {
  return (
    <div style={width ? { width } : undefined}>
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="skeleton skeleton--text" />
      ))}
    </div>
  );
}

export function SkeletonTitle({ width = '40%' }) {
  return <div className="skeleton skeleton--title" style={{ width }} />;
}

export function SkeletonAvatar({ size = 40 }) {
  return <div className="skeleton skeleton--avatar" style={{ width: size, height: size }} />;
}

export function SkeletonCard({ children, style }) {
  return (
    <div className="skeleton--card" style={style}>
      {children || (
        <>
          <SkeletonTitle />
          <SkeletonText lines={2} />
        </>
      )}
    </div>
  );
}

export function SkeletonStat() {
  return <div className="skeleton skeleton--stat" />;
}

export function SkeletonChart() {
  return <div className="skeleton skeleton--chart" />;
}

export function SkeletonRow() {
  return (
    <div className="skeleton--row">
      <div className="skeleton skeleton--avatar" />
      <div style={{ flex: 1 }}>
        <div className="skeleton skeleton--text" style={{ width: '60%' }} />
        <div className="skeleton skeleton--text" style={{ width: '40%' }} />
      </div>
      <div className="skeleton skeleton--btn" />
    </div>
  );
}

/**
 * SkeletonTable — renders multiple skeleton rows inside a card.
 */
export function SkeletonTable({ rows = 5 }) {
  return (
    <div style={{ border: '1px solid var(--border-color)', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
      {Array.from({ length: rows }, (_, i) => (
        <SkeletonRow key={i} />
      ))}
    </div>
  );
}

/**
 * DashboardSkeleton — full dashboard loading state.
 */
export function DashboardSkeleton() {
  return (
    <div className="content animate-in">
      {/* Stat cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        {Array.from({ length: 4 }, (_, i) => <SkeletonStat key={i} />)}
      </div>
      {/* Charts */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        <SkeletonChart />
        <SkeletonChart />
      </div>
      {/* Table */}
      <SkeletonTable rows={5} />
    </div>
  );
}
