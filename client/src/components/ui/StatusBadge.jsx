import { stageLabel, researchStatusLabel } from '../../utils/constants.js';

const STATUS_MAP = {
  draft:             { label: 'Draft',             color: 'var(--text-muted)',    bg: 'var(--border-color-subtle)' },
  submitted:         { label: 'Submitted',         color: 'var(--color-info)',    bg: 'var(--color-info-light)' },
  under_review:      { label: 'Under Review',      color: 'var(--color-accent)',  bg: 'var(--color-accent-light)' },
  research_hearing:  { label: 'For Research Hearing', color: 'var(--color-accent)', bg: 'var(--color-accent-light)' },
  in_house_review:   { label: 'For In-House Review',  color: 'var(--color-accent)', bg: 'var(--color-accent-light)' },
  review_completed:  { label: 'Hearing Completed', color: 'var(--color-accent)',  bg: 'var(--color-accent-light)' },
  presented:         { label: 'Presented',         color: 'var(--color-info)',    bg: 'var(--color-info-light)' },
  published:         { label: 'Published',         color: 'var(--color-success)', bg: 'var(--color-success-light)' },
  presented_published: { label: 'Presented & Published', color: 'var(--color-success)', bg: 'var(--color-success-light)' },
  deferred:          { label: 'Deferred',          color: 'var(--color-warning)', bg: 'var(--color-warning-light)' },
  suspended:         { label: 'Suspended',         color: 'var(--color-warning)', bg: 'var(--color-warning-light)' },
  terminated:        { label: 'Terminated',        color: 'var(--color-danger)',  bg: 'var(--color-danger-light)' },
  approved:          { label: 'Approved',          color: 'var(--color-success)', bg: 'var(--color-success-light)' },
  rejected:          { label: 'Rejected',          color: 'var(--color-danger)',  bg: 'var(--color-danger-light)' },
  revision:          { label: 'Needs Revision',    color: 'var(--color-warning)', bg: 'var(--color-warning-light)' },
  ongoing:           { label: 'Ongoing',           color: 'var(--color-secondary-vivid)', bg: 'var(--color-secondary-light)' },
  completed:         { label: 'Completed',         color: 'var(--color-success)', bg: 'var(--color-success-light)' },
  // Publication utilization — what happened to the output after publication.
  // 'none' is the column's own value, not a missing one, so it is labelled
  // rather than left blank: most papers were never taken any further.
  none:                { label: 'Not yet utilized',      color: 'var(--text-muted)',   bg: 'var(--border-color-subtle)' },
  technology_transfer: { label: 'Technology Transferred', color: 'var(--color-info)',   bg: 'var(--color-info-light)' },
  commercialized:      { label: 'Commercialized',         color: 'var(--color-accent)', bg: 'var(--color-accent-light)' },
  // Research-requirement compliance statuses (not a proposal stage).
  met:               { label: 'Met',               color: 'var(--color-success)', bg: 'var(--color-success-light)' },
  not_met:           { label: 'Not Met',           color: 'var(--color-danger)',  bg: 'var(--color-danger-light)' },
  no_requirement:    { label: 'No Requirement',    color: 'var(--text-muted)',    bg: 'var(--border-color-subtle)' },
  // Compliance results: required output vs. verified accomplishment (domain/compliance.js).
  exceeded:            { label: 'Exceeded',            color: 'var(--color-success)', bg: 'var(--color-success-light)' },
  compliant:           { label: 'Compliant',           color: 'var(--color-success)', bg: 'var(--color-success-light)' },
  partially_compliant: { label: 'Partially Compliant', color: 'var(--color-warning)', bg: 'var(--color-warning-light)' },
  at_risk:             { label: 'At Risk',             color: 'var(--color-warning)', bg: 'var(--color-warning-light)' },
  non_compliant:       { label: 'Non-Compliant',       color: 'var(--color-danger)',  bg: 'var(--color-danger-light)' },
  exempt:              { label: 'Exempt',              color: 'var(--color-info)',    bg: 'var(--color-info-light)' },
  // Faculty research clearance (076) — a verdict for one clearance period.
  cleared:           { label: 'Cleared',           color: 'var(--color-success)', bg: 'var(--color-success-light)' },
  not_cleared:       { label: 'Not Cleared',       color: 'var(--color-danger)',  bg: 'var(--color-danger-light)' },
  // Evidence verification of faculty-reported outputs (079).
  for_verification:  { label: 'For Verification',  color: 'var(--color-info)',    bg: 'var(--color-info-light)' },
  verified:          { label: 'Verified',          color: 'var(--color-success)', bg: 'var(--color-success-light)' },
  returned:          { label: 'Returned',          color: 'var(--color-warning)', bg: 'var(--color-warning-light)' },
};

/**
 * StatusBadge — shared pill component.
 *
 * Usage A – workflow status string (used by proposals, publications, etc.):
 *   <StatusBadge status="approved" />
 *
 * Usage B – boolean active/inactive (used by UserManagement):
 *   <StatusBadge active={user.is_active} />
 *
 * Never define a local StatusBadge in a page file; use this component instead.
 */
export default function StatusBadge({ status, active, kind, submissionType, label }) {
  // Boolean active/inactive shorthand
  if (active !== undefined) {
    const cfg = active
      ? { label: 'Active',   color: 'var(--color-success)', bg: 'var(--color-success-light)' }
      : { label: 'Inactive', color: 'var(--color-danger)',  bg: 'var(--color-danger-light)'  };
    return (
      <span style={{
        display: 'inline-flex', alignItems: 'center', gap: 4,
        padding: '3px 10px', borderRadius: 'var(--radius-full)',
        fontSize: 'var(--text-xs)', fontWeight: 600,
        color: cfg.color, background: cfg.bg,
      }}>
        <span style={{ width: 6, height: 6, borderRadius: '50%', background: cfg.color, flexShrink: 0 }} />
        {cfg.label}
      </span>
    );
  }

  // Workflow-status string
  const base = STATUS_MAP[status] || { label: status ?? '—', color: 'var(--text-muted)', bg: 'var(--border-color-subtle)' };
  // A research record's stage uses the Version 1 stage names ("Not Approved",
  // "For Research Hearing"). A complete paper names its Status filter bucket
  // instead ("Completed", "Under Hearing / Review"), matching that filter.
  // A saved complete paper reads Saved until ORME accepts it.
  const stageText = submissionType === 'complete_paper'
    ? (status === 'draft' ? 'Saved' : researchStatusLabel(status))
    : stageLabel(status, submissionType);
  // label: a page that names the step its own way (the review queue) keeps the stage's colour.
  const cfg = label ? { ...base, label } : kind === 'stage' ? { ...base, label: stageText } : base;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      padding: '3px 10px', borderRadius: 'var(--radius-full)',
      fontSize: 'var(--text-xs)', fontWeight: 600,
      color: cfg.color, background: cfg.bg,
    }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: cfg.color, flexShrink: 0 }} />
      {cfg.label}
    </span>
  );
}
