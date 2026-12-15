import { useState, useRef, useEffect } from 'react';

export const TRACK_OPTIONS = [
  { key: 'all',               label: 'All Pathways',         icon: 'fa-layer-group',         color: '#64748b' },
  { key: 'ongoing',           label: 'Ongoing',              icon: 'fa-spinner',             color: '#06b6d4' },
  { key: 'publication',       label: 'Publication',          icon: 'fa-book',                color: '#10b981' },
  { key: 'policy',            label: 'Policies',             icon: 'fa-gavel',               color: '#3b82f6' },
  { key: 'tech_transfer',     label: 'Technology Transfer',  icon: 'fa-lightbulb',           color: '#8b5cf6' },
  { key: 'funding',           label: 'Funding Opportunities', icon: 'fa-hand-holding-dollar', color: '#0f766e' },
  { key: 'commercialization', label: 'Commercialization',    icon: 'fa-store',               color: '#f59e0b' },
  { key: 'presentation',      label: 'Presentation',         icon: 'fa-chalkboard',          color: '#4f46e5' },
];

/**
 * Dropdown selector for filtering research by Translation / Output Pathway:
 *   - All Pathways (no filter)
 *   - Ongoing
 *   - Publication
 *   - Policies
 *   - Technology Transfer
 *   - Funding Opportunities
 *   - Commercialization
 *   - Presentation
 */
/**
 * Complete papers listed with their lead author. Only the Research page can
 * filter by it, so it is opt-in (withCompletePaper) and not in TRACK_OPTIONS,
 * which Monitoring, Reports and the dashboard also read.
 */
export const COMPLETE_PAPER_TRACK = {
  key: 'complete_paper', label: 'Complete Paper', icon: 'fa-file-circle-check', color: '#7c3aed',
};

/** Pathways that are not a research output, hidden where only outputs are listed. */
export const NON_OUTPUT_TRACKS = ['ongoing', 'funding'];

export default function ResearchTrackDropdown({
  value = 'all',
  onChange,
  counts,
  allLabel,
  withCompletePaper = false,
  outputsOnly = false,
  className = '',
  style,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const baseOptions = withCompletePaper
    ? [TRACK_OPTIONS[0], COMPLETE_PAPER_TRACK, ...TRACK_OPTIONS.slice(1)]
    : TRACK_OPTIONS;
  const options = baseOptions
    .filter(opt => !outputsOnly || !NON_OUTPUT_TRACKS.includes(opt.key))
    .map(opt =>
    opt.key === 'all' && allLabel ? { ...opt, label: allLabel } : opt
  );
  const selected = options.find(t => t.key === value) || options[0];
  const isFiltered = value && value !== 'all';
  const selectedCount = counts ? counts[selected.key] : null;

  // Close on click outside or Escape
  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleSelect = (key) => {
    onChange?.(key);
    setOpen(false);
  };

  const handleClear = (e) => {
    e.stopPropagation();
    onChange?.('all');
    setOpen(false);
  };

  return (
    <div
      ref={containerRef}
      className={`research-track-dropdown ${className}`.trim()}
      style={{ position: 'relative', display: 'inline-block', ...style }}
    >
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setOpen(prev => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={`Filter by Pathway: ${selected.label}`}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          height: 36,
          padding: '0 12px',
          border: isFiltered
            ? '1.5px solid var(--color-primary)'
            : '1px solid var(--border-color)',
          borderRadius: 'var(--radius-full, 9999px)',
          background: isFiltered ? 'color-mix(in srgb, var(--color-primary) 6%, #fff)' : '#fff',
          color: isFiltered ? 'var(--color-primary)' : 'var(--text-secondary)',
          fontSize: '0.8125rem',
          fontWeight: isFiltered ? 600 : 500,
          cursor: 'pointer',
          whiteSpace: 'nowrap',
          transition: 'all 0.15s ease',
          boxShadow: isFiltered ? '0 1px 2px rgba(0,0,0,0.05)' : 'none',
        }}
      >

        <span>{selected.label}</span>

        {selectedCount != null && (
          <span
            style={{
              fontSize: '0.7rem',
              fontWeight: 700,
              padding: '1px 6px',
              borderRadius: 'var(--radius-full, 9999px)',
              background: isFiltered ? 'var(--color-primary)' : 'var(--bg-body, #f1f5f9)',
              color: isFiltered ? '#fff' : 'var(--text-muted)',
              lineHeight: 1.2,
            }}
          >
            {selectedCount}
          </span>
        )}

        {isFiltered ? (
          <span
            role="button"
            onClick={handleClear}
            title="Clear pathway filter"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 16,
              height: 16,
              borderRadius: '50%',
              background: 'rgba(0,0,0,0.08)',
              color: 'var(--text-muted)',
              fontSize: '0.65rem',
              marginLeft: 2,
            }}
          >
            <i className="fas fa-times" />
          </span>
        ) : (
          <i
            className="fas fa-chevron-down"
            style={{
              fontSize: '0.65rem',
              color: 'var(--text-muted)',
              marginLeft: 2,
              transform: open ? 'rotate(180deg)' : 'none',
              transition: 'transform 0.15s ease',
            }}
          />
        )}
      </button>

      {/* Popover Dropdown Menu */}
      {open && (
        <div
          role="listbox"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            zIndex: 1050,
            minWidth: 240,
            background: '#fff',
            border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius-lg, 10px)',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.12), 0 8px 10px -6px rgba(0, 0, 0, 0.08)',
            padding: '6px 0',
            animation: 'fadeIn 0.15s ease-out',
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: '6px 14px 4px',
              fontSize: '0.68rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              color: 'var(--text-muted)',
              borderBottom: '1px solid var(--border-color, #e2e8f0)',
              marginBottom: 4,
            }}
          >
            Research Pathway
          </div>

          {/* Options */}
          {options.map(opt => {
            const isSelected = opt.key === value;
            const count = counts ? counts[opt.key] : null;

            return (
              <button
                key={opt.key}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => handleSelect(opt.key)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '8px 14px',
                  background: isSelected
                    ? 'color-mix(in srgb, var(--color-primary) 8%, #fff)'
                    : 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  textAlign: 'left',
                  fontSize: '0.8125rem',
                  fontWeight: isSelected ? 600 : 500,
                  color: isSelected ? 'var(--color-primary)' : 'var(--text-primary)',
                  transition: 'background 0.12s ease',
                }}
                onMouseEnter={e => {
                  if (!isSelected) e.currentTarget.style.background = 'var(--bg-body, #f8fafc)';
                }}
                onMouseLeave={e => {
                  if (!isSelected) e.currentTarget.style.background = 'transparent';
                }}
              >

                {/* Label */}
                <span style={{ flex: 1, whiteSpace: 'nowrap' }}>{opt.label}</span>

                {/* Count badge */}
                {count != null && (
                  <span
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      padding: '1px 6px',
                      borderRadius: 'var(--radius-full, 9999px)',
                      background: isSelected
                        ? 'var(--color-primary)'
                        : 'var(--bg-body, #f1f5f9)',
                      color: isSelected ? '#fff' : 'var(--text-muted)',
                    }}
                  >
                    {count}
                  </span>
                )}

                {/* Active Checkmark */}
                {isSelected && (
                  <i
                    className="fas fa-check"
                    style={{
                      fontSize: '0.75rem',
                      color: 'var(--color-primary)',
                      marginLeft: 4,
                    }}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
