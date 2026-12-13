import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../api/axios.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import LoadError from '../components/ui/LoadError.jsx';
import { formatDate } from '../utils/helpers.js';

const FINDINGS = {
  compliant: 'Compliant',
  needs_follow_up: 'Needs follow-up',
  non_compliant: 'Non-compliant',
};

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
  if (!documents.length) return <p>No supporting documents were uploaded.</p>;
  return (
    <ul>
      {documents.map(document => (
        <li key={document.file_path}>
          <a href={`/${document.file_path.replace(/^\/+/, '')}`} target="_blank" rel="noreferrer">
            {document.file_name || 'Open document'}
          </a>
        </li>
      ))}
    </ul>
  );
}

function EvaluationForm({ projectId, onSaved }) {
  const [result, setResult] = useState('');
  const [findings, setFindings] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      await api.post(`/monitoring/projects/${projectId}/evaluations`, { result, findings });
      setResult('');
      setFindings('');
      setSaved(true);
      await onSaved();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save the evaluation.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="card" onSubmit={submit} style={{ padding: 20 }}>
      <h2>Record an evaluation</h2>
      {error && <p role="alert">{error}</p>}
      {saved && <p role="status">Evaluation saved.</p>}
      <div className="form-group">
        <label htmlFor="evaluation-result">Compliance finding</label>
        <select id="evaluation-result" className="form-input" value={result}
          onChange={event => setResult(event.target.value)} required disabled={saving}>
          <option value="">Select a finding</option>
          {Object.entries(FINDINGS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <div className="form-group">
        <label htmlFor="evaluation-findings">Findings and follow-up</label>
        <textarea id="evaluation-findings" className="form-input form-textarea" value={findings}
          onChange={event => setFindings(event.target.value)} required rows={4} maxLength={2000} disabled={saving} />
      </div>
      <button className="btn btn--primary" disabled={saving || !result || !findings.trim()}>
        {saving ? 'Saving...' : 'Save evaluation'}
      </button>
    </form>
  );
}

export function MonitoringProject() {
  const { id } = useParams();
  const { user } = useAuth();
  const { data: project, error, loading, refetch } = useFetch(`/monitoring/projects/${id}`);

  return (
    <div className="content">
      <Link to="/monitoring">Back to monitoring</Link>
      {error && <LoadError message={error} onRetry={refetch} />}
      {loading && !project && <p role="status">Loading research project...</p>}
      {project && String(project.id) === id && (
        <>
          <header className="content__header">
            <div>
              <h1 className="content__title">{project.title}</h1>
              <p>{[project.reference_code, [project.first_name, project.last_name].filter(Boolean).join(' '), project.campus, project.department, project.cycle_year].filter(Boolean).join(' / ')}</p>
              <StatusBadge status={project.stage || project.status} />
              {' '}
              <strong>{project.progress_percent ?? 0}% complete</strong>
            </div>
          </header>
          <section className="card">
            <h2 className="card__title">Research details</h2>
            <dl className="grid-auto grid-auto--sm">
              {[
                ['Co-researchers', project.coResearchers?.join(', ')],
                ['Research categories', project.categories?.join(', ')],
                ['Start date', project.start_date && formatDate(project.start_date)],
                ['Target completion', project.end_date && formatDate(project.end_date)],
                ['Actual completion', project.completed_at && formatDate(project.completed_at)],
              ].map(([label, value]) => <div key={label}><dt><strong>{label}</strong></dt><dd>{value || '—'}</dd></div>)}
            </dl>
          </section>
          <section>
            <h2>Supporting documents</h2>
            <DocumentList documents={project.documents} />
          </section>
          <section>
            <h2>Progress updates</h2>
            {project.progress.length === 0 && <p>No progress updates have been submitted.</p>}
            {project.progress.map(update => (
              <article key={update.id}>
                <h3>{update.milestone} ({update.percentage}%)</h3>
                <p>{formatDate(update.created_at)}{update.remarks && ` / ${update.remarks}`}</p>
              </article>
            ))}
          </section>
          <section>
            <h2>Linked accomplishments</h2>
            {project.outputs.length ? (
              <ul>{project.outputs.map(output => (
                <li key={`${output.record_type}-${output.id}`}>
                  <Link to={`/verification/${output.record_type}/${output.id}`}>{output.title}</Link>
                  {' '}<StatusBadge status={output.verification_status} />
                </li>
              ))}</ul>
            ) : <p>No accomplishments are linked to this project.</p>}
          </section>
          {user?.role === 'monitoring_viewer' && <EvaluationForm key={id} projectId={id} onSaved={refetch} />}
          <section>
            <h2>Evaluation history</h2>
            {project.history.length === 0 && <p>No evaluations have been recorded.</p>}
            {project.history.map(entry => (
              <article key={entry.id} id={`evaluation-${entry.id}`}>
                <h3>{FINDINGS[entry.result]}</h3>
                <p>{formatDate(entry.evaluated_at)} / {entry.evaluator}</p>
                <p style={{ whiteSpace: 'pre-wrap' }}>{entry.findings}</p>
              </article>
            ))}
          </section>
        </>
      )}
    </div>
  );
}

export function VerificationEvidence() {
  const { type, id } = useParams();
  const { user } = useAuth();
  const { data: record, loading, error, refetch } = useFetch(`/verifications/${type}/${id}`);
  const mayOpenProject = ['admin', 'monitoring_viewer'].includes(user?.role);

  return (
    <div className="content">
      <Link to="/verification">Back to verification</Link>
      {error && <LoadError message={error} onRetry={refetch} />}
      {loading && <p role="status">Loading supporting evidence...</p>}
      {!loading && !error && record && (
        <>
          <header className="content__header">
            <div>
              <h1 className="content__title">{record.title}</h1>
              <p>{record.faculty}{record.record_date && ` / ${formatDate(record.record_date)}`}</p>
              <StatusBadge status={record.verification_status} />
            </div>
          </header>
          <dl>
            {Object.entries(EVIDENCE_FIELDS).filter(([key]) => record[key]).map(([key, label]) => (
              <div key={key}><dt><strong>{label}</strong></dt><dd>{record[key]}</dd></div>
            ))}
          </dl>
          {record.verification_remarks && <p>Verification remarks: {record.verification_remarks}</p>}
          {/^https?:\/\//i.test(record.url || '') && (
            <p><a href={record.url} target="_blank" rel="noreferrer">Open external evidence</a></p>
          )}
          {mayOpenProject && record.proposal_id && (
            <p><Link to={`/monitoring/projects/${record.proposal_id}`}>Open linked research project</Link></p>
          )}
          <section>
            <h2>Supporting documents</h2>
            <DocumentList documents={record.documents} />
          </section>
        </>
      )}
    </div>
  );
}
