import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import ControlPanelIcon from './ControlPanelIcon.jsx';

/** How long a tile stays highlighted after its figure changes. */
const CHANGED_MS = 1600;

/**
 * True for a moment after `value` changes from one shown figure to another, so
 * a live refresh draws the eye to what moved. The first load does not count.
 */
function useJustChanged(value, loading) {
  const previous = useRef(value);
  const [changed, setChanged] = useState(false);
  useEffect(() => {
    if (loading) return undefined;
    const before = previous.current;
    previous.current = value;
    if (before == null || value == null || before === value) return undefined;
    setChanged(true);
    const timer = setTimeout(() => setChanged(false), CHANGED_MS);
    return () => clearTimeout(timer);
  }, [value, loading]);
  return changed;
}

/** Consistent summary tile shared by dashboards and record screens. */
export default function SummaryCard({ label, value, icon = 'fa-chart-column', caption, loading = false, valueTitle, to, className }) {
  const changed = useJustChanged(value, loading);
  const tileClassName = [
    'dashboard-tile summary-card',
    String(value ?? '').length > 9 && 'summary-card--long',
    changed && 'summary-card--changed',
    className,
  ].filter(Boolean).join(' ');
  const content = <>
    <span className="dashboard-tile__value" title={valueTitle}>{loading ? '—' : value ?? '—'}</span>
    <span className="dashboard-tile__label">{label}</span>
    <ControlPanelIcon className={icon + ' dashboard-tile__icon'} />
    {caption && <span className="summary-card__caption">{caption}</span>}
  </>;
  return to ? <Link className={tileClassName} to={to} aria-busy={loading || undefined}>{content}</Link>
    : <div className={tileClassName} aria-busy={loading || undefined}>{content}</div>;
}
