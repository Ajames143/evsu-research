import { useState, useRef, useEffect, useMemo } from 'react';

export const QUARTER_OPTIONS = [
  { key: 'all', label: 'All Quarters',     short: 'All Qtrs', icon: 'fa-calendar-days', color: '#64748b' },
  { key: '1',   label: '1st Quarter (Q1)', short: 'Q1',       icon: 'fa-cube',           color: '#3b82f6' },
  { key: '2',   label: '2nd Quarter (Q2)', short: 'Q2',       icon: 'fa-cubes',          color: '#10b981' },
  { key: '3',   label: '3rd Quarter (Q3)', short: 'Q3',       icon: 'fa-layer-group',    color: '#f59e0b' },
  { key: '4',   label: '4th Quarter (Q4)', short: 'Q4',       icon: 'fa-gem',            color: '#8b5cf6' },
];

/**
 * Generates an array of available years (defaults to next year down to 5 years ago,
 * merged with any custom years provided).
 */
export function getYearOptions(customYears = []) {
  const currentYear = new Date().getFullYear();
  const baseYears = Array.from({ length: 7 }, (_, i) => currentYear + 1 - i);
  const combined = Array.from(new Set([...baseYears, ...customYears].filter(Boolean))).map(Number);
  combined.sort((a, b) => b - a);
  return [
    { key: 'all', label: 'All Years' },
    ...combined.map(y => ({ key: String(y), label: String(y) })),
  ];
}

/**
 * Dropdown selector for filtering by Year.
 */
export function ResearchYearDropdown({
  value = 'all',
  onChange,
  counts,
  availableYears,
  className = '',
  style,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const options = useMemo(() => getYearOptions(availableYears), [availableYears]);
  const selected = options.find(o => String(o.key) === String(value)) || options[0];
  const isFiltered = value && String(value) !== 'all';
  const selectedCount = counts ? counts[selected.key] : null;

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
      className={`research-year-dropdown ${className}`.trim()}
      style={{ position: 'relative', display: 'inline-block', ...style }}
    >
      <button
        type="button"
        onClick={() => setOpen(prev => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Filter by Year: ${selected.label}`}
        title={`Filter by Year: ${selected.label}`}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 7,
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

        <span>{isFiltered ? `Year: ${selected.label}` : selected.label}</span>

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
            title="Clear year filter"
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

      {open && (
        <div
          role="listbox"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            zIndex: 1050,
            minWidth: 160,
            maxHeight: 280,
            overflowY: 'auto',
            background: '#fff',
            border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius-lg, 10px)',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.12), 0 8px 10px -6px rgba(0, 0, 0, 0.08)',
            padding: '6px 0',
            animation: 'fadeIn 0.15s ease-out',
          }}
        >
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
            Cycle Year
          </div>

          {options.map(opt => {
            const isSelected = String(opt.key) === String(value);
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
                  padding: '7px 14px',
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
                <i
                  className={opt.key === 'all' ? 'fas fa-layer-group' : 'fas fa-calendar-check'}
                  style={{
                    fontSize: '0.75rem',
                    color: isSelected ? 'var(--color-primary)' : 'var(--text-muted)',
                    width: 14,
                    textAlign: 'center',
                  }}
                />

                <span style={{ flex: 1 }}>{opt.label}</span>

                {count != null && (
                  <span
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 600,
                      padding: '1px 6px',
                      borderRadius: 'var(--radius-full, 9999px)',
                      background: isSelected ? 'var(--color-primary)' : 'var(--bg-body, #f1f5f9)',
                      color: isSelected ? '#fff' : 'var(--text-muted)',
                    }}
                  >
                    {count}
                  </span>
                )}

                {isSelected && (
                  <i
                    className="fas fa-check"
                    style={{ fontSize: '0.7rem', color: 'var(--color-primary)', marginLeft: 4 }}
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

/**
 * Dropdown selector for filtering by Quarter (Q1-Q4).
 */
export function ResearchQuarterDropdown({
  value = 'all',
  onChange,
  counts,
  className = '',
  style,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const selected = QUARTER_OPTIONS.find(q => String(q.key) === String(value)) || QUARTER_OPTIONS[0];
  const isFiltered = value && String(value) !== 'all';
  const selectedCount = counts ? counts[selected.key] : null;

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
      className={`research-quarter-dropdown ${className}`.trim()}
      style={{ position: 'relative', display: 'inline-block', ...style }}
    >
      <button
        type="button"
        onClick={() => setOpen(prev => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Filter by Quarter: ${selected.label}`}
        title={`Filter by Quarter: ${selected.label}`}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 7,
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

        <span>{isFiltered ? selected.short : selected.label}</span>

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
            title="Clear quarter filter"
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

      {open && (
        <div
          role="listbox"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            zIndex: 1050,
            minWidth: 185,
            background: '#fff',
            border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius-lg, 10px)',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.12), 0 8px 10px -6px rgba(0, 0, 0, 0.08)',
            padding: '6px 0',
            animation: 'fadeIn 0.15s ease-out',
          }}
        >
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
            Submission Quarter
          </div>

          {QUARTER_OPTIONS.map(opt => {
            const isSelected = String(opt.key) === String(value);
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

                <span style={{ flex: 1 }}>{opt.label}</span>

                {count != null && (
                  <span
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 600,
                      padding: '1px 6px',
                      borderRadius: 'var(--radius-full, 9999px)',
                      background: isSelected ? 'var(--color-primary)' : 'var(--bg-body, #f1f5f9)',
                      color: isSelected ? '#fff' : 'var(--text-muted)',
                    }}
                  >
                    {count}
                  </span>
                )}

                {isSelected && (
                  <i
                    className="fas fa-check"
                    style={{ fontSize: '0.7rem', color: 'var(--color-primary)', marginLeft: 4 }}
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

/**
 * Combined Quarter and Year filter cluster for Research views.
 */
export default function QuarterYearFilter({
  year = 'all',
  onYearChange,
  quarter = 'all',
  onQuarterChange,
  yearCounts,
  quarterCounts,
  availableYears,
  className = '',
  style,
}) {
  return (
    <div
      className={`quarter-year-filter ${className}`.trim()}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 8, ...style }}
    >
      <ResearchYearDropdown
        value={year}
        onChange={onYearChange}
        counts={yearCounts}
        availableYears={availableYears}
      />
      <ResearchQuarterDropdown
        value={quarter}
        onChange={onQuarterChange}
        counts={quarterCounts}
      />
    </div>
  );
}
