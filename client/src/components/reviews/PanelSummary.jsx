import { REVIEW_RECOMMENDATIONS, ASSIGNMENT_STATUS } from '../../utils/constants.js';

/**
 * PanelSummary
 * Read-only view of a review panel: who is on it, who has filed, and what the
 * scores come to. Reused in the chair's decision modal and on ProposalDetail.
 *
 * The API decides what this can show. Reviewer names are only present for a
 * chair, so the absence of `reviewer_name` is what renders a row anonymously —
 * this component never has identities to leak.
 *
 * Props:
 *   panel   – the /reviews/:id/panel payload
 *   compact – drop the header row, for use inside a modal that has its own
 */
export default function PanelSummary({ panel, compact = false }) {
  if (!panel) return null;

  const {
    reviewers = [], panel_score: panelScore, submitted_count: submitted = 0,
    assigned_count: assigned = 0, min_reviewers: minReviewers, quorum_met: quorumMet,
  } = panel;

  if (assigned === 0) {
    return (
      <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
        <i className="fas fa-users-slash" /> No panel has been seated for this round yet.
      </p>
    );
  }

  const scoreColor = panelScore == null ? 'var(--text-muted)'
    : panelScore >= 80 ? 'var(--color-success)'
    : panelScore >= 60 ? 'var(--color-warning)'
    : 'var(--color-danger)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>

      {!compact && (
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--space-4)' }}>
          <div>
            <div style={{ fontSize: 'var(--text-xs)', fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
              Panel score
            </div>
            <div style={{ fontSize: 'var(--text-2xl)', fontWeight: 700, color: scoreColor, fontVariantNumeric: 'tabular-nums' }}>
              {panelScore == null ? '—' : `${panelScore}%`}
            </div>
          </div>
          <div style={{ flex: 1, minWidth: '10rem' }}>
            <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 4 }}>
              {submitted} of {assigned} reviews filed
              {minReviewers != null && ` · ${minReviewers} required`}
            </div>
            <div style={{ height: 6, background: 'var(--border-color)', borderRadius: 'var(--radius-full)', overflow: 'hidden' }}>
              <div style={{
                height: '100%',
                width: `${assigned ? Math.round((submitted / assigned) * 100) : 0}%`,
                background: quorumMet === false ? 'var(--color-warning)' : 'var(--color-success)',
                borderRadius: 'var(--radius-full)',
              }} />
            </div>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        {reviewers.map(r => {
          const rec = r.recommendation ? REVIEW_RECOMMENDATIONS[r.recommendation] : null;
          const status = ASSIGNMENT_STATUS[r.status] || { label: r.status, color: 'var(--text-muted)' };
          return (
            <div key={r.assignment_id} style={{
              display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap',
              padding: 'var(--space-3)', borderRadius: 'var(--radius-md)',
              background: 'var(--bg-card-hover)',
            }}>
              <div style={{ flex: 1, minWidth: '9rem' }}>
                <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                  {/* No name means the viewer is not entitled to identities. */}
                  {r.reviewer_name || 'Reviewer'}
                </div>
                <div style={{ fontSize: 'var(--text-xs)', color: status.color, fontWeight: 600 }}>
                  {status.label}
                  {r.coi_declared && ' · conflict declared'}
                </div>
              </div>

              {rec && (
                <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: rec.color, whiteSpace: 'nowrap' }}>
                  <i className={`fas ${rec.icon}`} /> {rec.label}
                </span>
              )}

              <span style={{
                fontWeight: 700, fontSize: 'var(--text-sm)', fontVariantNumeric: 'tabular-nums',
                minWidth: '3.5rem', textAlign: 'right',
                color: r.total_score == null ? 'var(--text-muted)' : 'var(--text-primary)',
              }}>
                {r.total_score == null ? '—' : `${r.total_score}%`}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
