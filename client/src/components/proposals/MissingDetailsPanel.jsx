import { useState } from 'react';

// Up to this many items the list opens by itself; a longer one starts folded
// to its one-line count so the pinned panel never covers the form.
const OPEN_BY_DEFAULT_MAX = 4;

/**
 * What is still needed before a submission can be sent, pinned below the top
 * bar while the form scrolls. Solid (never see-through) and compact: one line
 * with the count, expandable to the items in two columns.
 *
 * @param {string[]} items - one sentence per missing detail
 */
export default function MissingDetailsPanel({ items }) {
  // null = follow the default for the current length; a click overrides it.
  const [openChoice, setOpenChoice] = useState(null);
  if (!items.length) return null;
  const open = openChoice ?? items.length <= OPEN_BY_DEFAULT_MAX;
  const noun = items.length === 1 ? 'detail' : 'details';

  return (
    <section
      aria-label="Still needed before you can submit"
      style={{
        position: 'sticky', top: 'calc(var(--topbar-height) + var(--space-2))', zIndex: 20,
        marginBottom: 'var(--space-5)', padding: 'var(--space-3) var(--space-4)',
        background: 'var(--bg-card)', color: 'var(--text-primary)',
        border: '1px solid rgba(176, 112, 48, 0.35)', borderLeft: '4px solid var(--color-warning)',
        borderRadius: 'var(--radius-md)', boxShadow: '0 4px 12px rgba(0, 0, 0, 0.08)',
        fontSize: 'var(--text-sm)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-3)' }}>
        <div role="status" aria-live="polite" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <i className="fas fa-triangle-exclamation" style={{ color: 'var(--color-warning)' }} aria-hidden="true" />
          <strong>{items.length} {noun} still needed before you can submit</strong>
        </div>
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          aria-expanded={open}
          aria-controls="missing-details-list"
          onClick={() => setOpenChoice(!open)}
        >
          <i className={`fas ${open ? 'fa-chevron-up' : 'fa-chevron-down'}`} aria-hidden="true" />
          {open ? ' Hide list' : ' Show list'}
        </button>
      </div>
      {open && (
        <ul
          id="missing-details-list"
          style={{
            margin: 'var(--space-2) 0 0', paddingLeft: 'var(--space-5)',
            display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', columnGap: 'var(--space-6)', rowGap: 2,
            maxHeight: '30vh', overflowY: 'auto', color: 'var(--text-secondary)',
          }}
        >
          {items.map(item => <li key={item}>{item}</li>)}
        </ul>
      )}
    </section>
  );
}
