import { useEffect, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import api from '../api/axios.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { useLiveRefresh, OUTPUT_ENTITIES } from '../hooks/useLiveRefresh.js';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import LoadError from '../components/ui/LoadError.jsx';
import { ProposalDetailSkeleton } from '../components/ui/Skeleton.jsx';
import ResearchSummaryPanel from '../components/proposals/ResearchSummaryPanel.jsx';
import StageStepper from '../components/proposals/StageStepper.jsx';
import { researchStageAccent, ResearchDetailTabs, ResearchSummaryTiles } from '../components/proposals/ResearchDetailChrome.jsx';
import { CARD, GRID, Field } from '../components/proposals/submissionPanelUi.jsx';
import { recordTypeLabel } from '../utils/constants.js';
import { formatDate } from '../utils/helpers.js';
import Modal from '../components/ui/Modal.jsx';
import { FEATURES } from '../config/features.js';
import EvaluationHistory, { EvaluationForm, FINDINGS } from '../components/proposals/EvaluationHistory.jsx';

const PROJECT_TABS = [
  { key: 'overview', label: 'Overview', icon: 'fa-info-circle' },
  { key: 'summary-form', label: 'Short Form', icon: 'fa-clipboard-list' },
  { key: 'lifecycle', label: 'Research Lifecycle', icon: 'fa-route' },
  { key: 'authors', label: 'Authors', icon: 'fa-user-friends' },
  { key: 'study', label: 'Study', icon: 'fa-calendar-days' },
  { key: 'classification', label: 'Classification', icon: 'fa-tags' },
  { key: 'linked-research', label: 'Linked Research', icon: 'fa-link' },
  { key: 'documents', label: 'Documents', icon: 'fa-paperclip' },
  { key: 'evaluations', label: 'Evaluations', icon: 'fa-clipboard-check' },
];

const EVIDENCE_FIELDS = {
  publication_type: 'Publication type',
  journal_name: 'Journal',
  index_type: 'Indexing',
  type: 'Type',
  venue_or_outlet: 'Venue or outlet',
  stage: 'Stage',
  description: 'Description',
  ip_type: 'Intellectual property type',
  ip_registration_no: 'Registration number',
  partner_name: 'Partner',
  agreement_ref: 'Agreement reference',
  market: 'Market',
  stakeholder: 'Stakeholder',
  remarks: 'Remarks',
};

function DocumentList({ documents }) {
  if (!documents.length) return <p className="text-muted">No supporting documents were uploaded.</p>;
  return (
    <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 'var(--space-2)' }}>
      {documents.map(document => (
        <li key={document.file_path}>
          <a href={`/${document.file_path.replace(/^\/+/, '')}`} target="_blank" rel="noreferrer">
            <i className="fas fa-file-lines" aria-hidden="true" style={{ marginRight: 6 }} />
            {document.file_name || 'Open document'}
          </a>
        </li>
      ))}
    </ul>
  );
}

const DEFAULT_UPDATE_REQUEST = 'Kindly update the research progress and milestones for this study.';

/** Sends the researchers the same progress-update request admins and coordinators can send. */
function RequestUpdateModal({ projectId, onClose }) {
  const [message, setMessage] = useState(DEFAULT_UPDATE_REQUEST);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');

  async function send() {
    setSending(true);
    setError('');
    try {
      const { data } = await api.post(`/monitoring/projects/${projectId}/request-update`, { message: message.trim() });
      setSent(data?.message || 'Update request sent.');
    } catch (err) {
      setError(err.response?.data?.error || 'Could not send the request.');
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Request a progress update" footer={sent
      ? <button type="button" className="btn btn--primary" onClick={onClose}>Done</button>
      : <>
        <button type="button" className="btn btn--ghost" onClick={onClose} disabled={sending}>Cancel</button>
        <button type="button" className="btn btn--primary" onClick={send} disabled={sending || !message.trim()}>
          {sending ? 'Sending…' : 'Send request'}
        </button>
      </>}>
      {sent ? <p className="alert alert--success" role="status">{sent}</p> : <>
        {error && <p className="alert alert--danger" role="alert">{error}</p>}
        <div className="form-group">
          <label className="form-label" htmlFor="update-request-message">Message to the researchers</label>
          <textarea id="update-request-message" className="form-input form-textarea" rows={4} maxLength={1000}
            value={message} onChange={event => setMessage(event.target.value)} disabled={sending} />
          <p className="form-hint">Every author with an account is notified and asked to log progress.</p>
        </div>
      </>}
    </Modal>
  );
}

export function MonitoringProject() {
  const { id } = useParams();
  const { hash } = useLocation();
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const { data: project, error, loading, refetch, refresh } = useFetch(`/monitoring/projects/${id}`);
  // Linked accomplishments and their verification change on other accounts.
  useLiveRefresh(OUTPUT_ENTITIES, () => refresh?.());
  const [requestingUpdate, setRequestingUpdate] = useState(false);
  const requestedTab = params.get('tab');
  const evaluationAnchor = /^#evaluation-\d+$/.test(hash);
  const hasProject = project && String(project.id) === id;
  // A completed, presented or published complete paper is not evaluated (server getProject).
  const evaluable = !hasProject || project.evaluable !== false;
  const projectTabs = evaluable ? PROJECT_TABS : PROJECT_TABS.filter(tab => tab.key !== 'evaluations');
  const activeTab = evaluationAnchor && evaluable ? 'evaluations'
    : (projectTabs.some(tab => tab.key === requestedTab) ? requestedTab : 'overview');

  useEffect(() => {
    if (hasProject && evaluationAnchor) document.getElementById(hash.slice(1))?.scrollIntoView?.();
  }, [hasProject, evaluationAnchor, hash, project]);

  const selectTab = key => setParams(current => {
    const next = new URLSearchParams(current);
    if (key === 'overview') next.delete('tab');
    else next.set('tab', key);
    return next;
  }, { replace: true });

  if (!hasProject) {
    return (
      <div className="content">
        <Link to="/monitoring">Back to monitoring</Link>
        {error ? <LoadError message={error} onRetry={refetch} /> : loading && <ProposalDetailSkeleton />}
      </div>
    );
  }

  const { documents = [], progress = [], outputs = [], history = [], authors, categories = [] } = project;
  const researchAuthors = authors ?? (project.coResearchers ?? []).map(name => ({ name, author_role: 'co' }));
  const leadName = [project.first_name, project.last_name].filter(Boolean).join(' ');
  const stage = project.stage || project.status;
  const accent = researchStageAccent(stage);
  const isPaper = project.submission_type === 'complete_paper';
  const readiness = project.submission_readiness;
  // A presented or published complete paper is finished for monitoring (server getProject).
  const finishedPaper = isPaper && ['presented', 'published'].includes(stage);
  const progressPercent = finishedPaper ? 100 : isPaper
    ? (readiness?.total ? Math.floor(100 * readiness.completed / readiness.total) : null)
    : (stage === 'completed' || project.status === 'completed' ? 100 : Number(project.progress_percent) || 0);
  const isOfficer = user?.role === 'monitoring_viewer';
  // Mirrors ProposalService.requestUpdate: only active proposals can be asked for progress.
  const canRequestUpdate = isOfficer && !isPaper && stage !== 'completed' && project.status !== 'completed'
    && Number(project.progress_percent || 0) < 100;
  const latestEvaluation = history[0];
  const show = tab => activeTab === 'overview' || activeTab === tab;
  const period = [project.cycle_year, project.quarter && `Q${project.quarter}`].filter(Boolean).join(' · ');

  return (
    <div className="content animate-in research-detail" style={{ paddingTop: 0, '--research-accent': accent.border }}>
      {error && <LoadError message={error} onRetry={refetch} />}
      <header className="research-detail__hero" style={{ background: `linear-gradient(135deg, ${accent.bg}, var(--bg-body))` }}>
        <nav className="research-detail__breadcrumb" aria-label="Breadcrumb">
          <Link to="/monitoring"><i className="fas fa-arrow-left" aria-hidden="true" /> Research Records</Link>
          <i className="fas fa-chevron-right" aria-hidden="true" />
          <span>{recordTypeLabel(project.submission_type)}</span>
        </nav>
        <div className="research-detail__title-row">
          <div className="research-detail__title-block">
            <div className="research-detail__badges">
              <StatusBadge kind="stage" status={stage} submissionType={project.submission_type} />
              {project.reference_code && <span className="research-detail__reference">{project.reference_code}</span>}
            </div>
            <h1 className="research-detail__title">{project.title}</h1>
            <div className="research-detail__metadata">
              {leadName && <span><i className="fas fa-user-circle" aria-hidden="true" />
                {project.faculty_id ? <Link to={`/faculty/${project.faculty_id}`}>{leadName}</Link> : <strong>{leadName}</strong>}
              </span>}
              {project.department && <span><i className="fas fa-building" aria-hidden="true" /> {project.department}</span>}
              {period && <span><i className="fas fa-calendar" aria-hidden="true" /> {period}</span>}
              {project.submitted_at && <span><i className="fas fa-paper-plane" aria-hidden="true" /> Submitted {formatDate(project.submitted_at)}</span>}
            </div>
          </div>
          {isOfficer && <div className="research-detail__actions" aria-label="Research actions">
            <span className="research-detail__actions-label">Actions</span>
            {evaluable && <button className="btn btn--primary btn--sm" type="button" onClick={() => selectTab('evaluations')}>
              <i className="fas fa-clipboard-check" aria-hidden="true" /> Record evaluation
            </button>}
            {canRequestUpdate && <button className="btn btn--secondary btn--sm" type="button" onClick={() => setRequestingUpdate(true)}>
              <i className="fas fa-bell" aria-hidden="true" /> Request update
            </button>}
          </div>}
          {requestingUpdate && <RequestUpdateModal projectId={id} onClose={() => setRequestingUpdate(false)} />}
        </div>
        <ResearchSummaryTiles onSelect={selectTab} items={[
          { tab: 'lifecycle', icon: 'fa-chart-line', value: progressPercent === null ? '—' : `${progressPercent}%`, label: isPaper && !finishedPaper ? 'Submission readiness' : 'Overall progress' },
          { tab: 'documents', icon: 'fa-paperclip', value: documents.length, label: documents.length === 1 ? 'Document' : 'Documents' },
          // Reviewer scoring is outside Version 1 (config/features.js), so the review count is
          // always empty; show where the officer's own evaluation stands instead.
          !evaluable
            ? { icon: 'fa-flag-checkered', value: 'Completed', label: 'Not evaluated' }
            : FEATURES.evaluatorScoring
            ? { icon: 'fa-clipboard-check', value: project.review_count ?? '—', label: project.review_count === 1 ? 'Review' : 'Reviews' }
            : {
              tab: 'evaluations', icon: 'fa-clipboard-check',
              value: latestEvaluation ? FINDINGS[latestEvaluation.result] : 'Not evaluated',
              label: history.length === 0 ? 'Officer evaluation' : history.length === 1 ? 'Latest of 1 evaluation' : `Latest of ${history.length} evaluations`,
            },
          { icon: 'fa-calendar-check', value: project.end_date ? formatDate(project.end_date) : 'Not set', label: 'Target completion' },
        ]} />
        <div style={{ marginTop: 'var(--space-5)' }}>
          <StageStepper submissionType={project.submission_type} stage={stage} />
        </div>
      </header>

      <div className="research-detail__layout">
        <ResearchDetailTabs tabs={projectTabs} activeTab={activeTab} onSelect={selectTab}
          badges={{ documents: documents.length, 'linked-research': outputs.length, evaluations: history.length }} />
        <div className="research-detail__overview" role="tabpanel" id={`research-panel-${activeTab}`} aria-labelledby={`research-tab-${activeTab}`}>
          {show('summary-form') && <ResearchSummaryPanel proposal={project} authors={researchAuthors} documents={documents}
            showMissingFields={['draft', 'revision'].includes(project.status || stage)} />}

          {show('lifecycle') && <section className="card" style={CARD}>
            <h2 className="research-detail__section-title">Progress updates</h2>
            {progress.length === 0 && <p className="text-muted">No progress updates have been submitted.</p>}
            {progress.map(update => (
              <article className="research-detail__record" key={update.id}>
                <h3>{update.milestone} ({update.percentage}%)</h3>
                <p>{formatDate(update.created_at)}{update.remarks && ` / ${update.remarks}`}</p>
              </article>
            ))}
          </section>}

          {show('authors') && <section className="card" style={CARD}>
            <h2 className="research-detail__section-title">Authors</h2>
            <div style={GRID}>
              <Field label="Lead author" value={researchAuthors.find(author => author.author_role === 'lead')?.name || leadName} />
              <Field label="Co-authors" value={researchAuthors.filter(author => author.author_role === 'co')
                .map(author => [author.name, author.affiliation].filter(Boolean).join(' · ')).join(', ')} />
            </div>
          </section>}

          {show('study') && <section className="card" style={CARD}>
            <h2 className="research-detail__section-title">Study</h2>
            <div style={GRID}>
              <Field label="Campus" value={project.campus} />
              <Field label="Start date" value={project.start_date && formatDate(project.start_date)} />
              <Field label="Target completion" value={project.end_date && formatDate(project.end_date)} />
              <Field label="Actual completion" value={project.completed_at && formatDate(project.completed_at)} />
            </div>
          </section>}

          {show('classification') && <section className="card" style={CARD}>
            <h2 className="research-detail__section-title">Classification</h2>
            <Field label="Research categories" value={categories.join(', ')} />
          </section>}

          {show('linked-research') && <section className="card" style={CARD}>
            <h2 className="research-detail__section-title">Linked accomplishments</h2>
            {outputs.length ? (
              <ul className="research-detail__records">{outputs.map(output => (
                <li key={`${output.record_type}-${output.id}`}>
                  <Link to={`/verification/${output.record_type}/${output.id}`}>{output.title}</Link>
                  {' '}<StatusBadge status={output.verification_status} />
                </li>
              ))}</ul>
            ) : <p className="text-muted">No accomplishments are linked to this project.</p>}
          </section>}

          {show('documents') && <section className="card" style={CARD}>
            <h2 className="research-detail__section-title">Supporting documents</h2>
            <DocumentList documents={documents} />
          </section>}

          {evaluable && show('evaluations') && <>
            {isOfficer && <section className="card" style={CARD}>
              <EvaluationForm key={id} idPrefix="evaluation" title="Record an evaluation" submitLabel="Save evaluation"
                savedText="Evaluation saved." resetOnSave
                onSubmit={async payload => {
                  await api.post(`/monitoring/projects/${id}/evaluations`, payload);
                  await refetch();
                }} />
            </section>}
            <EvaluationHistory
              evaluations={history}
              resolveUrl={isOfficer ? evaluationId => `/monitoring/projects/${id}/evaluations/${evaluationId}/resolve` : undefined}
              editUrl={isOfficer ? evaluationId => `/monitoring/projects/${id}/evaluations/${evaluationId}` : undefined}
              onChanged={refetch}
            />
          </>}
        </div>
      </div>
    </div>
  );
}

const RECORD_TYPE_LABELS = {
  publication: 'Publication',
  dissemination: 'Presentation & dissemination',
  tech_transfer: 'Technology transfer',
  commercialization: 'Commercialization',
  policy_utilization: 'Policy utilization',
};

/** Stored codes the evidence fields carry, in the words the forms use. */
const VALUE_LABELS = {
  conference_presentation: 'Conference presentation',
  patent: 'Patent',
  citation: 'Citation',
  media_coverage: 'Media coverage',
  creative_work: 'Creative work',
};

/** Long free text gets a full-width block instead of a grid cell. */
const LONG_EVIDENCE_FIELDS = ['description', 'remarks'];

/** "media_coverage" -> "Media coverage"; anything with spaces is already prose. */
function readableValue(value) {
  const text = String(value);
  if (VALUE_LABELS[text]) return VALUE_LABELS[text];
  return /^[a-z0-9]+(_[a-z0-9]+)+$/.test(text)
    ? text.charAt(0).toUpperCase() + text.slice(1).replace(/_/g, ' ')
    : text;
}

/**
 * The evidence behind one verification record: remarks, details, links and
 * supporting documents. Shared by the full page and the Verification modal.
 */
export function VerificationEvidenceBody({ record }) {
  const { user } = useAuth();
  const mayOpenProject = ['admin', 'monitoring_viewer'].includes(user?.role);
  const fields = Object.entries(EVIDENCE_FIELDS).filter(([key]) => record[key]);
  const shortFields = fields.filter(([key]) => !LONG_EVIDENCE_FIELDS.includes(key));
  const longFields = fields.filter(([key]) => LONG_EVIDENCE_FIELDS.includes(key));
  const externalUrl = /^https?:\/\//i.test(record.url || '') ? record.url : null;
  const linkedProject = mayOpenProject && record.proposal_id;
  const documents = record.documents || [];

  return (
    <>
      {record.verification_remarks && (
        <div className={`alert ${record.verification_status === 'returned' ? 'alert--warning' : 'alert--info'}`}
          style={{ marginBottom: 'var(--space-5)' }}>
          <strong>Verification remarks:</strong> {record.verification_remarks}
        </div>
      )}

      <section className="card" style={{ ...CARD, marginBottom: 'var(--space-5)' }}>
        <h2 className="research-detail__section-title">Details</h2>
        {shortFields.length > 0 && <div style={GRID}>
          {shortFields.map(([key, label]) => <Field key={key} label={label} value={readableValue(record[key])} />)}
        </div>}
        {longFields.map(([key, label]) => (
          <div key={key} style={{ marginTop: shortFields.length ? 'var(--space-4)' : 0 }}>
            <Field label={label} value={<span style={{ whiteSpace: 'pre-line', lineHeight: 1.6 }}>{record[key]}</span>} />
          </div>
        ))}
        {fields.length === 0 && <p className="text-muted">No details were recorded.</p>}
        {(externalUrl || linkedProject) && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginTop: 'var(--space-5)' }}>
            {externalUrl && <a className="btn btn--secondary btn--sm" href={externalUrl} target="_blank" rel="noreferrer">
              <i className="fas fa-arrow-up-right-from-square" aria-hidden="true" /> Open external evidence
            </a>}
            {linkedProject && <Link className="btn btn--ghost btn--sm" to={`/monitoring/projects/${record.proposal_id}`}>
              <i className="fas fa-link" aria-hidden="true" /> Open linked research project
            </Link>}
          </div>
        )}
      </section>

      <section className="card" style={CARD}>
        <h2 className="research-detail__section-title">
          Supporting documents{documents.length > 0 && ` (${documents.length})`}
        </h2>
        <DocumentList documents={documents} />
      </section>
    </>
  );
}

export function VerificationEvidence() {
  const { type, id } = useParams();
  const { data: record, loading, error, refetch, refresh } = useFetch(`/verifications/${type}/${id}`);
  // ORME verifies or returns it, or faculty edits it, on another account.
  useLiveRefresh(OUTPUT_ENTITIES, () => refresh?.());

  return (
    <div className="content animate-in">
      <nav className="research-detail__breadcrumb" aria-label="Breadcrumb">
        <Link to="/verification"><i className="fas fa-arrow-left" aria-hidden="true" /> Verification</Link>
        {record && <>
          <i className="fas fa-chevron-right" aria-hidden="true" />
          <span>{RECORD_TYPE_LABELS[type] || 'Record'}</span>
        </>}
      </nav>
      {error && <LoadError message={error} onRetry={refetch} />}
      {loading && <p role="status" className="text-muted">Loading supporting evidence…</p>}
      {!loading && !error && record && (
        <>
          <header className="content__header">
            <div>
              <div style={{ marginBottom: 'var(--space-2)' }}><StatusBadge status={record.verification_status} /></div>
              <h1 className="content__title">{record.title}</h1>
              <div className="research-detail__metadata">
                {record.faculty && <span><i className="fas fa-user-circle" aria-hidden="true" /> {record.faculty}</span>}
                {record.record_date && <span><i className="fas fa-calendar" aria-hidden="true" /> {formatDate(record.record_date)}</span>}
              </div>
            </div>
          </header>
          <VerificationEvidenceBody record={record} />
        </>
      )}
    </div>
  );
}
