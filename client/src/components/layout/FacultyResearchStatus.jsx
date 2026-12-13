import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { researchRequirementsApi } from '../../api/researchRequirementsApi';
import { clearanceApi } from '../../api/clearanceApi';
import './FacultyResearchStatus.css';

const METRICS = {
  proposal: { label: 'Proposals', icon: 'fa-file-lines', to: '/research' },
  publication: { label: 'Publications', icon: 'fa-book-open', to: '/publications' },
  completed: { label: 'Completed papers', icon: 'fa-file-circle-check', to: '/research' },
};

export default function FacultyResearchStatus({ variant = 'sidebar', defaultExpanded = false }) {
  const [compliance, setCompliance] = useState(null);
  const [clearance, setClearance] = useState(null);
  const [expanded, setExpanded] = useState(defaultExpanded);

  useEffect(() => {
    let cancelled = false;

    Promise.allSettled([
      researchRequirementsApi.complianceForMe({ year: 'all' }),
      clearanceApi.forMe(),
    ]).then(([complianceResult, clearanceResult]) => {
      if (cancelled) return;
      if (complianceResult.status === 'fulfilled') setCompliance(complianceResult.value.data);
      if (clearanceResult.status === 'fulfilled') setClearance(clearanceResult.value.data);
    });

    return () => { cancelled = true; };
  }, []);

  const metrics = compliance && compliance.status !== 'no_requirement' && compliance.status !== 'exempt'
    ? [
        { key: 'proposal', min: compliance.min_proposals, actual: compliance.actual_proposals },
        { key: 'publication', min: compliance.min_publications, actual: compliance.actual_publications },
        { key: 'completed', min: compliance.min_completed_papers, actual: compliance.actual_completed },
      ].filter(metric => Number(metric.min) > 0)
    : [];

  const clearanceRecord = clearance?.clearance;
  const clearancePeriod = clearance?.period;
  const isCleared = clearanceRecord?.effective_status === 'cleared';
  const isCompliant = ['compliant', 'exceeded'].includes(compliance?.status);
  const remainingTotal = metrics.reduce(
    (total, metric) => total + Math.max(0, Number(metric.min) - (Number(metric.actual) || 0)),
    0,
  );
  const statusLabel = isCompliant ? 'Goal met' : remainingTotal > 0 ? `${remainingTotal} needed` : 'In progress';

  if (!compliance && !clearanceRecord) return null;

  return (
    <section className={`faculty-sidebar-status faculty-sidebar-status--${variant}`} aria-label="My research requirement status">
      <button
        type="button"
        className="faculty-sidebar-status__heading"
        onClick={() => setExpanded(value => !value)}
        aria-expanded={expanded}
        aria-controls="faculty-research-status-details"
      >
        <span className="faculty-sidebar-status__heading-icon"><i className="fas fa-chart-simple" /></span>
        <span>
          <strong>Overall Research Standing</strong>
          <small>All recorded output · {compliance?.academic_rank || 'Faculty'}</small>
        </span>
        {compliance && compliance.status !== 'no_requirement' && (
          <span className={`faculty-sidebar-status__state faculty-sidebar-status__state--${isCompliant ? 'success' : 'warning'}`} title={isCompliant ? 'Requirement met' : 'Requirement still in progress'}>
            <i className={`fas ${isCompliant ? 'fa-check' : 'fa-hourglass-half'}`} />
            {statusLabel}
          </span>
        )}
        <i className={`fas fa-chevron-${expanded ? 'up' : 'down'} faculty-sidebar-status__chevron`} aria-hidden="true" />
      </button>

      {expanded && (
        <div id="faculty-research-status-details" className="faculty-sidebar-status__details">
          {compliance?.status === 'exempt' ? (
            <div className="faculty-sidebar-status__notice">
              <i className="fas fa-circle-info" /> Exempt from the current research requirement
            </div>
          ) : (
            <div className="faculty-sidebar-status__metrics">
              {metrics.map(metric => {
                const config = METRICS[metric.key];
                const actual = Number(metric.actual) || 0;
                const minimum = Number(metric.min);
                const percent = Math.min(100, Math.round((actual / minimum) * 100));
                const remaining = Math.max(0, minimum - actual);
                const met = remaining === 0;

                return (
                  <Link key={metric.key} to={config.to} className="faculty-sidebar-status__metric" title={`View ${config.label}`}>
                    <span className="faculty-sidebar-status__metric-row">
                      <span><i className={`fas ${config.icon}`} /> {config.label}</span>
                      <span className={`faculty-sidebar-status__metric-state${met ? ' is-met' : ''}`}>
                        {met ? <><i className="fas fa-check" /> Met</> : `${remaining} needed`}
                      </span>
                    </span>
                    <span className="faculty-sidebar-status__metric-progress">
                      <strong>{actual} <small>of {minimum}</small></strong>
                      <small>{percent}%</small>
                    </span>
                    <span
                      className="faculty-sidebar-status__bar"
                      role="progressbar"
                      aria-label={`${config.label} progress`}
                      aria-valuemin="0"
                      aria-valuemax={minimum}
                      aria-valuenow={Math.min(actual, minimum)}
                    >
                      <span style={{ width: `${percent}%` }} className={met ? 'is-met' : ''} />
                    </span>
                  </Link>
                );
              })}
            </div>
          )}

        </div>
      )}

      {clearanceRecord && clearancePeriod && (
        <Link
          to="/research-requirements?view=clearance"
          className={`faculty-sidebar-status__clearance ${isCleared ? 'is-cleared' : 'is-pending'}`}
          title={`Open research clearance for ${clearancePeriod.name}`}
        >
          <span className="faculty-sidebar-status__clearance-icon">
            <i className={`fas ${isCleared ? 'fa-circle-check' : 'fa-circle-exclamation'}`} />
          </span>
          <span>
            <small>{clearancePeriod.name}</small>
            <strong>{isCleared ? 'Research cleared' : 'Action needed for clearance'}</strong>
          </span>
          <i className="fas fa-chevron-right faculty-sidebar-status__clearance-arrow" aria-hidden="true" />
        </Link>
      )}
    </section>
  );
}
