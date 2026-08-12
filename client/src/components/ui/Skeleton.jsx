/**
 * Skeleton loading components for shimmer/placeholder states.
 * Uses CSS classes from components.css (.skeleton, .skeleton--*).
 *
 * Primitives  — SkeletonText, SkeletonTitle, SkeletonAvatar, SkeletonBtn,
 *               SkeletonStat, SkeletonChart
 * Composites  — SkeletonCard, SkeletonRow, SkeletonTable
 * Page-level  — DashboardSkeleton, NotificationsSkeleton,
 *               ProgressSkeleton, ReviewsSkeleton
 * Chat        — SkeletonConvItem, ChatConversationSkeleton,
 *               ChatMessagesSkeleton, ChatInfoSkeleton
 */

/* ─── Primitives ───────────────────────────────────────────────────────── */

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

export function SkeletonBtn({ width = 100, height = 36 }) {
  return <div className="skeleton skeleton--btn" style={{ width, height }} />;
}

export function SkeletonStat() {
  return <div className="skeleton skeleton--stat" />;
}

export function SkeletonChart() {
  return <div className="skeleton skeleton--chart" />;
}

/* ─── Composites ───────────────────────────────────────────────────────── */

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

export function SkeletonTable({ rows = 5 }) {
  return (
    <div style={{ border: '1px solid var(--border-color)', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
      {Array.from({ length: rows }, (_, i) => (
        <SkeletonRow key={i} />
      ))}
    </div>
  );
}

/* ─── Dashboard ────────────────────────────────────────────────────────── */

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

/* ─── Notifications ────────────────────────────────────────────────────── */

function SkeletonNotifItem() {
  return (
    <div className="skeleton--notif-item">
      <div className="skeleton skeleton--avatar" style={{ width: 36, height: 36, borderRadius: 'var(--radius-md)', flexShrink: 0 }} />
      <div style={{ flex: 1 }}>
        <div className="skeleton skeleton--text" style={{ width: '45%', marginBottom: 6 }} />
        <div className="skeleton skeleton--text" style={{ width: '80%', marginBottom: 6 }} />
        <div className="skeleton skeleton--text" style={{ width: '25%', height: 11 }} />
      </div>
      <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
        <div className="skeleton skeleton--btn" style={{ width: 34, height: 34 }} />
        <div className="skeleton skeleton--btn" style={{ width: 34, height: 34 }} />
      </div>
    </div>
  );
}

export function NotificationsSkeleton({ items = 6 }) {
  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <div className="skeleton skeleton--title" style={{ width: 200, marginBottom: 8 }} />
          <div className="skeleton skeleton--text" style={{ width: 160, height: 13 }} />
        </div>
      </div>
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {Array.from({ length: items }, (_, i) => <SkeletonNotifItem key={i} />)}
      </div>
    </div>
  );
}

/* ─── Progress ─────────────────────────────────────────────────────────── */

function SkeletonProgressCard() {
  return (
    <div className="card" style={{ padding: 'var(--space-5)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 'var(--space-3)' }}>
        <div style={{ flex: 1, marginRight: 'var(--space-4)' }}>
          <div className="skeleton skeleton--text" style={{ width: '60%', marginBottom: 6 }} />
          <div className="skeleton skeleton--text" style={{ width: '40%', height: 11 }} />
        </div>
        <div className="skeleton" style={{ width: 56, height: 32, borderRadius: 'var(--radius-sm)' }} />
      </div>
      <div className="skeleton" style={{ height: 8, width: '100%', borderRadius: 'var(--radius-full)' }} />
    </div>
  );
}

export function ProgressSkeleton({ items = 4 }) {
  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <div className="skeleton skeleton--title" style={{ width: 220, marginBottom: 8 }} />
          <div className="skeleton skeleton--text" style={{ width: 300, height: 13 }} />
        </div>
        <div className="content__actions">
          <div className="skeleton skeleton--btn" style={{ width: 120 }} />
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        {Array.from({ length: items }, (_, i) => <SkeletonProgressCard key={i} />)}
      </div>
    </div>
  );
}

/* ─── Reviews ──────────────────────────────────────────────────────────── */

function SkeletonReviewCard() {
  return (
    <div className="card" style={{ padding: 'var(--space-5)', display: 'flex', alignItems: 'center', gap: 'var(--space-4)' }}>
      <div style={{ flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', marginBottom: 'var(--space-2)' }}>
          <div className="skeleton skeleton--text" style={{ width: '55%', height: 16 }} />
          <div className="skeleton" style={{ width: 80, height: 22, borderRadius: 'var(--radius-full)' }} />
        </div>
        <div className="skeleton skeleton--text" style={{ width: '70%', height: 13 }} />
      </div>
      <div style={{ display: 'flex', gap: 'var(--space-2)', flexShrink: 0 }}>
        <div className="skeleton skeleton--btn" style={{ width: 110, height: 34 }} />
        <div className="skeleton skeleton--btn" style={{ width: 82, height: 34 }} />
      </div>
    </div>
  );
}

export function ReviewsSkeleton({ items = 5 }) {
  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <div className="skeleton skeleton--title" style={{ width: 180, marginBottom: 8 }} />
          <div className="skeleton skeleton--text" style={{ width: 280, height: 13 }} />
        </div>
      </div>
      <div className="filter-chips">
        {[90, 110, 130].map((w, i) => (
          <div key={i} className="skeleton" style={{ width: w, height: 34, borderRadius: 'var(--radius-full)' }} />
        ))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        {Array.from({ length: items }, (_, i) => <SkeletonReviewCard key={i} />)}
      </div>
    </div>
  );
}

/* ─── Chat ─────────────────────────────────────────────────────────────── */

/** Mimics one sidebar conversation item */
export function SkeletonConvItem() {
  return (
    <div className="skeleton--conv-item">
      <div style={{ position: 'relative', flexShrink: 0 }}>
        <div className="skeleton skeleton--avatar" style={{ width: 44, height: 44 }} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="skeleton skeleton--text" style={{ width: '65%', height: 14, marginBottom: 6 }} />
        <div className="skeleton skeleton--text" style={{ width: '85%', height: 12 }} />
      </div>
      <div className="skeleton skeleton--text" style={{ width: 36, height: 11, flexShrink: 0 }} />
    </div>
  );
}

/** Full sidebar conversation list skeleton */
export function ChatConversationSkeleton({ items = 7 }) {
  return (
    <>
      {Array.from({ length: items }, (_, i) => <SkeletonConvItem key={i} />)}
    </>
  );
}

/** One chat bubble placeholder */
function SkeletonBubble({ mine = false, widths = ['70%', '55%'] }) {
  return (
    <div className={`skeleton--bubble-wrap${mine ? ' skeleton--bubble-wrap--mine' : ''}`}>
      {!mine && (
        <div className="skeleton skeleton--avatar" style={{ width: 32, height: 32, alignSelf: 'flex-end', flexShrink: 0 }} />
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: mine ? 'flex-end' : 'flex-start' }}>
        {widths.map((w, i) => (
          <div
            key={i}
            className="skeleton"
            style={{
              width: w,
              height: 38,
              borderRadius: mine ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
            }}
          />
        ))}
      </div>
    </div>
  );
}

/** Chat message area skeleton — realistic alternating bubbles */
export function ChatMessagesSkeleton() {
  return (
    <div className="skeleton--messages">
      <div className="skeleton--date-sep">
        <div className="skeleton" style={{ width: 80, height: 13, borderRadius: 'var(--radius-full)', margin: '0 auto' }} />
      </div>
      <SkeletonBubble mine={false} widths={['60%', '45%']} />
      <SkeletonBubble mine={true}  widths={['50%']} />
      <SkeletonBubble mine={false} widths={['75%']} />
      <SkeletonBubble mine={true}  widths={['40%', '55%']} />
      <div className="skeleton--date-sep">
        <div className="skeleton" style={{ width: 50, height: 13, borderRadius: 'var(--radius-full)', margin: '0 auto' }} />
      </div>
      <SkeletonBubble mine={false} widths={['65%']} />
      <SkeletonBubble mine={true}  widths={['55%', '30%']} />
      <SkeletonBubble mine={false} widths={['80%', '50%']} />
    </div>
  );
}

/** Chat info panel participants skeleton */
export function ChatInfoSkeleton({ participants = 3 }) {
  return (
    <div style={{ padding: 'var(--space-4)' }}>
      <div className="skeleton skeleton--text" style={{ width: '55%', marginBottom: 'var(--space-4)' }} />
      {Array.from({ length: participants }, (_, i) => (
        <div key={i} className="skeleton--row" style={{ border: 'none', paddingLeft: 0, paddingRight: 0 }}>
          <div className="skeleton skeleton--avatar" style={{ width: 38, height: 38 }} />
          <div style={{ flex: 1 }}>
            <div className="skeleton skeleton--text" style={{ width: '60%', marginBottom: 4 }} />
            <div className="skeleton skeleton--text" style={{ width: '35%', height: 11 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ─── Proposal Detail ──────────────────────────────────────────────────── */

/** Mirrors the two-column proposal detail layout: header + metadata card + sections */
export function ProposalDetailSkeleton() {
  return (
    <div className="content animate-in">
      {/* Back link */}
      <div style={{ marginBottom: 'var(--space-5)' }}>
        <div className="skeleton skeleton--btn" style={{ width: 160, height: 30 }} />
      </div>

      {/* Header */}
      <div className="content__header" style={{ marginBottom: 'var(--space-6)' }}>
        <div style={{ flex: 1 }}>
          <div className="skeleton skeleton--title" style={{ width: '55%', height: 28, marginBottom: 10 }} />
          <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
            <div className="skeleton" style={{ width: 90, height: 22, borderRadius: 'var(--radius-full)' }} />
            <div className="skeleton skeleton--text" style={{ width: 120, height: 13 }} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <div className="skeleton skeleton--btn" style={{ width: 110 }} />
          <div className="skeleton skeleton--btn" style={{ width: 90 }} />
        </div>
      </div>

      {/* Two-column grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 'var(--space-5)', alignItems: 'start' }}>
        {/* Main content */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          {/* Abstract card */}
          <div className="card" style={{ padding: 'var(--space-6)' }}>
            <div className="skeleton skeleton--title" style={{ width: 120, marginBottom: 'var(--space-4)' }} />
            <div className="skeleton skeleton--text" />
            <div className="skeleton skeleton--text" />
            <div className="skeleton skeleton--text" style={{ width: '75%' }} />
          </div>
          {/* Documents / reviews card */}
          <div className="card" style={{ padding: 'var(--space-6)' }}>
            <div className="skeleton skeleton--title" style={{ width: 150, marginBottom: 'var(--space-4)' }} />
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="skeleton--row" style={{ paddingLeft: 0, paddingRight: 0 }}>
                <div className="skeleton skeleton--avatar" style={{ width: 32, height: 32, borderRadius: 'var(--radius-sm)' }} />
                <div style={{ flex: 1 }}>
                  <div className="skeleton skeleton--text" style={{ width: '50%', marginBottom: 4 }} />
                  <div className="skeleton skeleton--text" style={{ width: '30%', height: 11 }} />
                </div>
                <div className="skeleton skeleton--btn" style={{ width: 70, height: 30 }} />
              </div>
            ))}
          </div>
        </div>

        {/* Sidebar metadata */}
        <div className="card" style={{ padding: 'var(--space-6)' }}>
          <div className="skeleton skeleton--title" style={{ width: '60%', marginBottom: 'var(--space-5)' }} />
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} style={{ marginBottom: 'var(--space-4)' }}>
              <div className="skeleton skeleton--text" style={{ width: '40%', height: 11, marginBottom: 4 }} />
              <div className="skeleton skeleton--text" style={{ width: '70%', height: 14 }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ─── Instructor Profile ───────────────────────────────────────────────── */

/** Mirrors the two-column instructor profile: avatar card + proposals list */
export function InstructorProfileSkeleton() {
  return (
    <div className="content animate-in">
      {/* Back link */}
      <div style={{ marginBottom: 'var(--space-5)' }}>
        <div className="skeleton skeleton--btn" style={{ width: 160, height: 30 }} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: 'var(--space-5)', alignItems: 'start' }}>
        {/* Profile card */}
        <div className="card" style={{ padding: 'var(--space-6)', textAlign: 'center' }}>
          {/* Avatar circle */}
          <div className="skeleton skeleton--avatar" style={{ width: 80, height: 80, margin: '0 auto var(--space-4)' }} />
          {/* Name */}
          <div className="skeleton skeleton--title" style={{ width: '70%', margin: '0 auto 6px' }} />
          <div className="skeleton skeleton--text" style={{ width: '45%', height: 13, margin: '0 auto var(--space-5)' }} />
          {/* Stats row */}
          <div style={{ display: 'flex', gap: 'var(--space-4)', justifyContent: 'center', marginBottom: 'var(--space-5)' }}>
            {[0, 1, 2].map(i => (
              <div key={i} style={{ textAlign: 'center' }}>
                <div className="skeleton" style={{ width: 36, height: 28, borderRadius: 'var(--radius-sm)', margin: '0 auto 4px' }} />
                <div className="skeleton skeleton--text" style={{ width: 54, height: 11 }} />
              </div>
            ))}
          </div>
          {/* Info rows */}
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', padding: 'var(--space-2) 0', borderBottom: '1px solid var(--border-color-subtle)' }}>
              <div className="skeleton" style={{ width: 16, height: 14, borderRadius: 'var(--radius-sm)' }} />
              <div className="skeleton skeleton--text" style={{ width: '65%', height: 13 }} />
            </div>
          ))}
        </div>

        {/* Proposals list card */}
        <div className="card" style={{ padding: 'var(--space-6)' }}>
          <div className="skeleton skeleton--title" style={{ width: 200, marginBottom: 'var(--space-5)' }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} style={{ padding: 'var(--space-4)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: 'var(--space-4)' }}>
                <div style={{ flex: 1 }}>
                  <div className="skeleton skeleton--text" style={{ width: '70%', height: 14, marginBottom: 4 }} />
                  <div className="skeleton skeleton--text" style={{ width: '30%', height: 11 }} />
                </div>
                <div className="skeleton" style={{ width: 80, height: 22, borderRadius: 'var(--radius-full)' }} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

