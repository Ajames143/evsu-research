import { Link } from 'react-router-dom';

const STAGE_LABELS = {
  draft:            { label: 'Draft',          color: 'var(--text-muted)' },
  submitted:        { label: 'Submitted',       color: '#d97706' },
  research_hearing: { label: 'In Hearing',      color: '#d97706' },
  in_house_review:  { label: 'In Review',       color: '#d97706' },
  review_completed: { label: 'Review Done',     color: '#2563eb' },
  approved:         { label: 'Approved',        color: '#16a34a' },
  ongoing:          { label: 'Ongoing',         color: '#16a34a' },
  completed:        { label: 'Completed',       color: '#16a34a' },
  rejected:         { label: 'Rejected',        color: 'var(--color-danger)' },
  deferred:         { label: 'Deferred',        color: '#7c3aed' },
};

const TYPE_LABELS = {
  proposal:       'Research Proposal',
  complete_paper: 'Complete Paper',
};

/**
 * Amber warning panel shown when the title checker finds similar submissions.
 * Blocks the Submit action (draft-save is still allowed).
 *
 * Props:
 *   duplicates  – array from useDuplicateCheck
 *   checking    – bool, shows a spinner while the request is in-flight
 *   onDismiss   – called when the user clicks "Continue anyway" (sets dismissed)
 *   dismissed   – if true, hides the block but keeps a small reminder
 */
export default function DuplicateWarning({ duplicates, checking, onDismiss, dismissed }) {
  if (checking) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '10px 14px', borderRadius: 'var(--radius-md)',
        background: 'var(--bg-surface, #f9fafb)',
        border: '1px solid var(--border-color)',
        fontSize: '0.82rem', color: 'var(--text-muted)',
        marginTop: 8,
      }}>
        <div className="spinner spinner--sm" />
        Checking for similar titles…
      </div>
    );
  }

  if (!duplicates.length) return null;

  // When the user has already dismissed the block — show a minimal reminder
  if (dismissed) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8,
        padding: '8px 12px', borderRadius: 'var(--radius-md)',
        background: '#fffbeb',
        border: '1px solid #fbbf24',
        fontSize: '0.8rem', color: '#92400e',
        marginTop: 8,
      }}>
        <i className="fas fa-triangle-exclamation" style={{ color: '#d97706', flexShrink: 0 }} />
        <span>
          {duplicates.length} similar title{duplicates.length > 1 ? 's' : ''} found — please ensure this is a distinct submission.
        </span>
      </div>
    );
  }

  return (
    <div
      role="alert"
      style={{
        marginTop: 10,
        borderRadius: 'var(--radius-lg)',
        border: '1.5px solid #f59e0b',
        background: '#fffbeb',
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '11px 16px',
        background: '#fef3c7',
        borderBottom: '1px solid #fde68a',
      }}>
        <i className="fas fa-triangle-exclamation" style={{ color: '#d97706', fontSize: '1rem' }} />
        <div style={{ flex: 1 }}>
          <span style={{ fontWeight: 700, color: '#92400e', fontSize: '0.88rem' }}>
            Potential Duplicate Detected
          </span>
          <span style={{ fontSize: '0.8rem', color: '#b45309', marginLeft: 8 }}>
            {duplicates.length} similar submission{duplicates.length > 1 ? 's' : ''} found
          </span>
        </div>
      </div>

      {/* Matches */}
      <div style={{ padding: '10px 16px 4px' }}>
        <p style={{ fontSize: '0.82rem', color: '#78350f', margin: '0 0 8px' }}>
          The following existing submission{duplicates.length > 1 ? 's share' : ' shares'} significant words with this title.
          Review them before submitting to avoid duplicates.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {duplicates.map(d => {
            const stageMeta = STAGE_LABELS[d.stage] || { label: d.stage, color: 'var(--text-muted)' };
            return (
              <div key={d.id} style={{
                display: 'flex', alignItems: 'flex-start', gap: 10,
                padding: '8px 12px', borderRadius: 'var(--radius-md)',
                background: '#fff', border: '1px solid #fde68a',
                fontSize: '0.82rem',
              }}>
                <i className="fas fa-file-lines" style={{ color: '#d97706', marginTop: 2, flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Link
                    to={`/research/${d.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      fontWeight: 600, color: '#92400e',
                      textDecoration: 'underline', textDecorationColor: '#fbbf24',
                      wordBreak: 'break-word',
                    }}
                  >
                    {d.title}
                  </Link>
                  <div style={{ marginTop: 3, display: 'flex', flexWrap: 'wrap', gap: '4px 10px', fontSize: '0.75rem', color: '#a16207' }}>
                    <span>
                      <i className="fas fa-user" style={{ marginRight: 4, opacity: 0.7 }} />
                      {d.is_own ? 'Your submission' : d.author_name}
                    </span>
                    <span>
                      <i className="fas fa-tag" style={{ marginRight: 4, opacity: 0.7 }} />
                      {TYPE_LABELS[d.submission_type] || d.submission_type}
                    </span>
                    <span style={{ color: stageMeta.color, fontWeight: 600 }}>
                      <i className="fas fa-circle-dot" style={{ marginRight: 4, fontSize: '0.65rem' }} />
                      {stageMeta.label}
                    </span>
                    {d.cycle_year && (
                      <span>
                        <i className="fas fa-calendar" style={{ marginRight: 4, opacity: 0.7 }} />
                        {d.cycle_year} Q{d.quarter}
                      </span>
                    )}
                  </div>
                </div>
                <Link
                  to={`/research/${d.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Open in new tab"
                  style={{ color: '#d97706', flexShrink: 0 }}
                >
                  <i className="fas fa-arrow-up-right-from-square" />
                </Link>
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer — block message + dismiss */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        flexWrap: 'wrap', gap: 8,
        padding: '10px 16px 12px',
        borderTop: '1px solid #fde68a',
        marginTop: 8,
      }}>
        <span style={{ fontSize: '0.8rem', color: '#92400e', fontWeight: 600 }}>
          <i className="fas fa-ban" style={{ marginRight: 6 }} />
          Submission is blocked. Review the matches above or dismiss to continue anyway.
        </span>
        <button
          type="button"
          onClick={onDismiss}
          style={{
            background: 'none', border: '1px solid #d97706', borderRadius: 'var(--radius-full)',
            padding: '4px 14px', fontSize: '0.78rem', fontWeight: 600,
            color: '#92400e', cursor: 'pointer',
          }}
          onMouseEnter={e => { e.currentTarget.style.background = '#fde68a'; }}
          onMouseLeave={e => { e.currentTarget.style.background = 'none'; }}
        >
          <i className="fas fa-check" style={{ marginRight: 5 }} />
          Continue anyway
        </button>
      </div>
    </div>
  );
}
