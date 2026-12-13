import { Link } from 'react-router-dom';
import ControlPanelIcon from './ControlPanelIcon.jsx';

/** Consistent summary tile shared by dashboards and record screens. */
export default function SummaryCard({ label, value, icon = 'fa-chart-column', caption, loading = false, valueTitle, to, className }) {
  const tileClassName = [
    'dashboard-tile summary-card',
    String(value ?? '').length > 9 && 'summary-card--long',
    className,
  ].filter(Boolean).join(' ');
  const content = <>
    <span className="dashboard-tile__value" title={valueTitle}>{loading ? '\u2014' : value ?? '\u2014'}</span>
    <span className="dashboard-tile__label">{label}</span>
    <ControlPanelIcon className={icon + ' dashboard-tile__icon'} />
    {caption && <span className="summary-card__caption">{caption}</span>}
  </>;
  return to ? <Link className={tileClassName} to={to} aria-busy={loading || undefined}>{content}</Link>
    : <div className={tileClassName} aria-busy={loading || undefined}>{content}</div>;
}
