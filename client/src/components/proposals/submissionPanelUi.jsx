/**
 * Shared building blocks for the "read the submission form back" panels.
 *
 * Each submission track has its own form, and its own panel that replays that
 * form's answers on ProposalDetail — InHouseReviewPanel for complete papers,
 * ProposalFormPanel for proposals. Both are laid out the same way, so the card
 * chrome, the label/value pair and the long-sentence block live here rather
 * than being copied between them.
 */

export const CARD = { padding: 'var(--space-5)' };

export const GRID = {
  display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(11rem, 1fr))', gap: 'var(--space-4)',
};

/** Section heading, matching the classification panels on ProposalDetail. */
export function PanelHeader({ icon, title, subtitle }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 'var(--space-4)' }}>
      <div style={{
        width: 30, height: 30, borderRadius: 'var(--radius-sm)', background: 'var(--color-accent-light)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
      }}>
        <i className={`fas ${icon}`} style={{ color: 'var(--color-accent)', fontSize: '0.8rem' }} />
      </div>
      <div>
        <div style={{ fontWeight: 700, fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          {title}
        </div>
        {subtitle && <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>{subtitle}</div>}
      </div>
    </div>
  );
}

/** A short label/value pair. Unanswered questions render as an em dash. */
export function Field({ label, value }) {
  return (
    <div>
      <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 2 }}>{label}</div>
      <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}>{value || '—'}</div>
    </div>
  );
}

/** A full sentence of UN wording — too long for a chip, so it gets its own block. */
export function LongField({ label, value }) {
  if (!value) return null;
  return (
    <div>
      <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 4 }}>{label}</div>
      <div style={{
        fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', lineHeight: 1.6,
        padding: 'var(--space-2) var(--space-3)', borderRadius: 'var(--radius-sm)',
        background: 'var(--bg-input)', borderLeft: '3px solid var(--color-accent)',
      }}>
        {value}
      </div>
    </div>
  );
}
