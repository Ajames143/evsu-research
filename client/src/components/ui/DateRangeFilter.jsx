/**
 * A from/to date-range filter, shared by the proposal listings.
 *
 * Both bounds are inclusive and independent — a range open at either end is a
 * valid filter ("everything since January 5"), so neither input requires the
 * other. The `min`/`max` wiring stops the two from crossing, which would
 * otherwise silently return nothing.
 *
 * Values are `YYYY-MM-DD` strings, exactly what the API's date_from/date_to
 * expect, so a caller can hand them straight to the query string.
 */

const INPUT_STYLE = { minWidth: 150, cursor: 'pointer' };

export default function DateRangeFilter({
  from,
  to,
  onFromChange,
  onToChange,
  label = 'Submitted',
}) {
  const isSet = Boolean(from || to);

  const clear = () => {
    onFromChange('');
    onToChange('');
  };

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
      <span style={{
        fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)',
        textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap',
      }}>
        <i className="fas fa-calendar-days" style={{ marginRight: 6 }} />
        {label}
      </span>

      <input
        type="date"
        className="form-input"
        value={from}
        max={to || undefined}
        onChange={e => onFromChange(e.target.value)}
        aria-label={`${label} from`}
        style={INPUT_STYLE}
      />
      <span style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>to</span>
      <input
        type="date"
        className="form-input"
        value={to}
        min={from || undefined}
        onChange={e => onToChange(e.target.value)}
        aria-label={`${label} to`}
        style={INPUT_STYLE}
      />

      {isSet && (
        <button
          type="button"
          className="btn btn--icon btn--ghost"
          onClick={clear}
          title="Clear date range"
          aria-label="Clear date range"
        >
          <i className="fas fa-times" />
        </button>
      )}
    </div>
  );
}
