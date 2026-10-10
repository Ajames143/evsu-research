import { useState, useRef, useEffect } from 'react';

/**
 * Helper to format a Date as YYYY-MM-DD using local time
 * (avoids timezone rollbacks caused by toISOString).
 */
function toYMD(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Generate standard date range presets relative to today.
 */
function getPresets() {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();

  // Today
  const today = toYMD(now);

  // Last 7 days
  const d7 = new Date(now);
  d7.setDate(d7.getDate() - 6);
  const last7 = toYMD(d7);

  // Last 30 days
  const d30 = new Date(now);
  d30.setDate(d30.getDate() - 29);
  const last30 = toYMD(d30);

  // This Month
  const monthStart = toYMD(new Date(y, m, 1));
  const monthEnd = toYMD(new Date(y, m + 1, 0));

  // This Quarter
  const qMonth = Math.floor(m / 3) * 3;
  const quarterStart = toYMD(new Date(y, qMonth, 1));
  const quarterEnd = toYMD(new Date(y, qMonth + 3, 0));

  // This Year
  const yearStart = `${y}-01-01`;
  const yearEnd = `${y}-12-31`;

  // Mid-Year (January – June)
  const midyearStart = `${y}-01-01`;
  const midyearEnd = `${y}-06-30`;

  // 2nd Half (July – December)
  const secondHalfStart = `${y}-07-01`;
  const secondHalfEnd = `${y}-12-31`;

  return [
    { label: 'Today', from: today, to: today },
    { label: 'Last 7 days', from: last7, to: today },
    { label: 'Last 30 days', from: last30, to: today },
    { label: 'This month', from: monthStart, to: monthEnd },
    { label: 'This quarter', from: quarterStart, to: quarterEnd },
    { label: 'January – June (Mid-Year)', from: midyearStart, to: midyearEnd },
    { label: 'July – December (2nd Half)', from: secondHalfStart, to: secondHalfEnd },
    { label: 'This year', from: yearStart, to: yearEnd },
  ];
}

/**
 * A modern, segmented date-range filter pill shared across proposal & file registries.
 *
 * Both bounds are inclusive and independent — an open bound at either end
 * is a valid query ("everything since Jan 1").
 *
 * Values are `YYYY-MM-DD` strings directly matching API query params.
 */
export default function DateRangeFilter({
  from = '',
  to = '',
  onFromChange,
  onToChange,
  label = 'Submitted',
  // Reporting periods ORME defines (migration 084), offered ahead of the relative presets.
  extraPresets = [],
  className = '',
  style,
}) {
  const [presetsOpen, setPresetsOpen] = useState(false);
  const popoverRef = useRef(null);
  const triggerRef = useRef(null);

  const isSet = Boolean(from || to);
  const presets = [...extraPresets, ...getPresets()];

  // Close preset popover on click outside or Escape
  useEffect(() => {
    if (!presetsOpen) return;
    const handleClickOutside = (e) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target) &&
        !triggerRef.current?.contains(e.target)
      ) {
        setPresetsOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setPresetsOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [presetsOpen]);

  const clear = (e) => {
    e?.stopPropagation?.();
    onFromChange('');
    onToChange('');
    setPresetsOpen(false);
  };

  const applyPreset = (preset) => {
    onFromChange(preset.from);
    onToChange(preset.to);
    setPresetsOpen(false);
  };

  const handleInputClick = (e) => {
    try {
      e.target.showPicker?.();
    } catch {
      // Browser didn't allow programmatic showPicker or doesn't support it
    }
  };

  return (
    <div
      className={`date-range-filter${isSet ? ' date-range-filter--active' : ''} ${className}`.trim()}
      style={style}
    >
      {/* Label Badge */}
      <div className="date-range-filter__label" title={`Filter by ${label} date`}>
        <span>{label}</span>
        {isSet && <span className="date-range-filter__dot" title="Active date filter" />}
      </div>

      {/* Date Inputs Section */}
      <div className="date-range-filter__body">
        <div className="date-range-filter__field">
          <input
            type="date"
            className="date-range-filter__input"
            value={from}
            max={to || undefined}
            onChange={(e) => onFromChange(e.target.value)}
            onClick={handleInputClick}
            aria-label={`${label} from`}
            title={`${label} from date`}
          />
        </div>

        <span className="date-range-filter__sep" aria-hidden="true">
          <i className="fas fa-arrow-right" />
        </span>

        <div className="date-range-filter__field">
          <input
            type="date"
            className="date-range-filter__input"
            value={to}
            min={from || undefined}
            onChange={(e) => onToChange(e.target.value)}
            onClick={handleInputClick}
            aria-label={`${label} to`}
            title={`${label} to date`}
          />
        </div>
      </div>

      {/* Actions (Presets & Clear) */}
      <div className="date-range-filter__actions">
        <button
          ref={triggerRef}
          type="button"
          className={`date-range-filter__btn${presetsOpen ? ' date-range-filter__btn--active' : ''}`}
          onClick={() => setPresetsOpen((o) => !o)}
          title="Quick date presets"
          aria-label="Quick date presets"
          aria-expanded={presetsOpen}
          aria-haspopup="dialog"
        >
          <i className="fas fa-sliders" />
        </button>

        {isSet && (
          <button
            type="button"
            className="date-range-filter__clear-btn"
            onClick={clear}
            title="Clear date filter"
            aria-label="Clear date range"
          >
            <i className="fas fa-times" />
          </button>
        )}
      </div>

      {/* Presets Popover */}
      {presetsOpen && (
        <div ref={popoverRef} className="date-range-filter__popover" role="dialog" aria-label="Date presets">
          <div className="date-range-filter__popover-title">Quick Presets</div>
          {presets.map((p) => {
            const isActive = from === p.from && to === p.to;
            return (
              <button
                key={p.label}
                type="button"
                className={`date-range-filter__popover-item${isActive ? ' date-range-filter__popover-item--active' : ''}`}
                onClick={() => applyPreset(p)}
              >
                <span>{p.label}</span>
                {isActive && <i className="fas fa-check" style={{ fontSize: '0.7rem' }} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

