import { useState } from 'react';
import api from '../../api/axios.js';
import { formatDate } from '../../utils/helpers.js';

/**
 * The M&E Officer's evaluations of one research record, and the follow-up
 * loop on the latest one (server/domain/evaluationFollowUp.js).
 *
 * The researcher's page passes `respondUrl` (a function of the evaluation id)
 * to show a response form; the officer's page passes `resolveUrl` and
 * `editUrl` to show the resolve and correct forms. Each entry's `can_respond`, `is_latest` and `follow_up_state`
 * come from the server.
 */

export const FINDINGS = {
  compliant: 'Compliant',
  needs_follow_up: 'Needs follow-up',
  non_compliant: 'Non-compliant',
};

const FINDING_BADGE = { compliant: 'success', needs_follow_up: 'warning', non_compliant: 'danger' };

export const FOLLOW_UP = {
  open: { label: 'Follow-up open', badge: 'info' },
  overdue: { label: 'Follow-up overdue', badge: 'danger' },
  responded: { label: 'Researcher responded', badge: 'warning' },
  resolved: { label: 'Resolved', badge: 'success' },
};

export function FindingBadge({ result }) {
  if (!result) return null;
  return <span className={`badge badge--${FINDING_BADGE[result]}`}>{FINDINGS[result] || result}</span>;
}

export function FollowUpBadge({ state }) {
  if (!FOLLOW_UP[state]) return null;
  return <span className={`badge badge--${FOLLOW_UP[state].badge}`}>{FOLLOW_UP[state].label}</span>;
}

/** Today as YYYY-MM-DD in the browser's time zone, the earliest follow-up due date. */
function todayString() {
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const needsDue = result => result === 'needs_follow_up' || result === 'non_compliant';

/**
 * The finding, findings text and follow-up due date of one evaluation. Used to
 * record a new evaluation and to correct one; `onSubmit` gets the API payload.
 */
export function EvaluationForm({ initial = {}, idPrefix, title, submitLabel, savedText, resetOnSave, onSubmit, onCancel }) {
  const [result, setResult] = useState(initial.result || '');
  const [findings, setFindings] = useState(initial.findings || '');
  const [followUpDue, setFollowUpDue] = useState(initial.follow_up_due || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const dueNeeded = needsDue(result);

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      await onSubmit({ result, findings, follow_up_due: dueNeeded ? followUpDue : undefined });
      if (resetOnSave) { setResult(''); setFindings(''); setFollowUpDue(''); }
      setSaved(Boolean(savedText));
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save the evaluation.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit}>
      {title && <h2 className="research-detail__section-title">{title}</h2>}
      {error && <p className="alert alert--danger" role="alert">{error}</p>}
      {saved && <p className="alert alert--success" role="status">{savedText}</p>}
      <div className="form-group">
        <label className="form-label" htmlFor={`${idPrefix}-result`}>Compliance finding</label>
        <select id={`${idPrefix}-result`} className="form-select" value={result}
          onChange={event => setResult(event.target.value)} required disabled={saving}>
          <option value="">Select a finding</option>
          {Object.entries(FINDINGS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor={`${idPrefix}-findings`}>Findings and follow-up</label>
        <textarea id={`${idPrefix}-findings`} className="form-input form-textarea" value={findings}
          onChange={event => setFindings(event.target.value)} required rows={4} maxLength={2000} disabled={saving} />
      </div>
      {dueNeeded && (
        <div className="form-group">
          <label className="form-label" htmlFor={`${idPrefix}-due`}>Follow-up due date</label>
          <input id={`${idPrefix}-due`} type="date" className="form-input" value={followUpDue} min={todayString()}
            onChange={event => setFollowUpDue(event.target.value)} required disabled={saving} />
          <p className="form-hint">The researcher is asked to respond by this date. Recording a new evaluation replaces this follow-up.</p>
        </div>
      )}
      <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
        <button className="btn btn--primary" disabled={saving || !result || !findings.trim() || (dueNeeded && !followUpDue)}>
          {saving ? 'Saving…' : submitLabel}
        </button>
        {onCancel && <button type="button" className="btn btn--ghost" onClick={onCancel} disabled={saving}>Cancel</button>}
      </div>
    </form>
  );
}

function TextForm({ label, hint, submitLabel, initial = '', required = true, onSubmit }) {
  const [text, setText] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSubmit(text.trim());
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save. Try again.');
      setSaving(false);
    }
  }

  const id = `${submitLabel.toLowerCase().replace(/\W+/g, '-')}-text`;
  return (
    <form onSubmit={submit} style={{ marginTop: 'var(--space-3)' }}>
      {error && <p className="alert alert--danger" role="alert">{error}</p>}
      <div className="form-group">
        <label className="form-label" htmlFor={id}>{label}</label>
        <textarea id={id} className="form-input form-textarea" rows={3} maxLength={2000}
          value={text} onChange={event => setText(event.target.value)} required={required} disabled={saving} />
        {hint && <p className="form-hint">{hint}</p>}
      </div>
      <button className="btn btn--primary btn--sm" disabled={saving || (required && !text.trim())}>
        {saving ? 'Saving…' : submitLabel}
      </button>
    </form>
  );
}

function Entry({ entry, respondUrl, resolveUrl, editUrl, onChanged }) {
  const [editing, setEditing] = useState(false);
  const unresolved = ['open', 'overdue', 'responded'].includes(entry.follow_up_state);
  const canResolve = resolveUrl && entry.is_latest && unresolved;
  return (
    <article className="research-detail__record" id={`evaluation-${entry.id}`}>
      <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center', flexWrap: 'wrap' }}>
        <FindingBadge result={entry.result} />
        <FollowUpBadge state={entry.follow_up_state} />
        {entry.follow_up_due && entry.follow_up_state !== 'resolved' && (
          <span className="text-muted" style={{ fontSize: 'var(--text-sm)' }}>Respond by {formatDate(entry.follow_up_due)}</span>
        )}
      </div>
      <p className="text-muted" style={{ fontSize: 'var(--text-sm)' }}>
        {formatDate(entry.evaluated_at)} · {entry.evaluator}
        {entry.edited_at && <> · <span title={`Corrected ${formatDate(entry.edited_at)}`}>corrected</span></>}
      </p>
      {editing ? (
        <EvaluationForm
          idPrefix={`evaluation-${entry.id}-edit`}
          submitLabel="Save correction"
          initial={entry}
          onCancel={() => setEditing(false)}
          onSubmit={async payload => {
            await api.patch(editUrl(entry.id), payload);
            setEditing(false);
            await onChanged();
          }}
        />
      ) : <p style={{ whiteSpace: 'pre-wrap' }}>{entry.findings}</p>}
      {editUrl && entry.can_edit && !editing && (
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditing(true)}
          title="You can correct an evaluation within 24 hours of saving it, until the researcher responds.">
          <i className="fas fa-pen" aria-hidden="true" /> Correct
        </button>
      )}

      {entry.faculty_response && (
        <blockquote style={{ margin: 'var(--space-3) 0 0', paddingLeft: 'var(--space-3)', borderLeft: '3px solid var(--color-warning)' }}>
          <p className="text-muted" style={{ fontSize: 'var(--text-sm)' }}>
            Researcher's response · {entry.responder} · {formatDate(entry.responded_at)}
          </p>
          <p style={{ whiteSpace: 'pre-wrap' }}>{entry.faculty_response}</p>
        </blockquote>
      )}

      {entry.resolved_at && (
        <blockquote style={{ margin: 'var(--space-3) 0 0', paddingLeft: 'var(--space-3)', borderLeft: '3px solid var(--color-success)' }}>
          <p className="text-muted" style={{ fontSize: 'var(--text-sm)' }}>
            Resolved · {entry.resolver} · {formatDate(entry.resolved_at)}
          </p>
          {entry.resolution_note && <p style={{ whiteSpace: 'pre-wrap' }}>{entry.resolution_note}</p>}
        </blockquote>
      )}

      {respondUrl && entry.can_respond && (
        <TextForm
          key={entry.responded_at || 'new'}
          label={entry.faculty_response ? 'Update your response' : 'Your response to this follow-up'}
          hint="Say what you did or will do. The M&E Officer is notified."
          submitLabel={entry.faculty_response ? 'Update response' : 'Send response'}
          initial={entry.faculty_response || ''}
          onSubmit={async response => {
            await api.post(respondUrl(entry.id), { response });
            await onChanged();
          }}
        />
      )}

      {canResolve && (
        <TextForm
          label="Resolution note (optional)"
          hint={entry.follow_up_state === 'responded'
            ? 'Closes this follow-up and tells the researcher.'
            : 'The researcher has not responded yet. Resolving closes the follow-up anyway.'}
          submitLabel="Mark resolved"
          required={false}
          onSubmit={async note => {
            await api.patch(resolveUrl(entry.id), { note });
            await onChanged();
          }}
        />
      )}
    </article>
  );
}

export default function EvaluationHistory({ evaluations = [], respondUrl, resolveUrl, editUrl, onChanged, emptyText }) {
  return (
    <section className="card" style={{ padding: 'var(--space-5)' }}>
      <h2 className="research-detail__section-title">Monitoring evaluations</h2>
      {evaluations.length === 0
        ? <p className="text-muted">{emptyText || 'No evaluations have been recorded.'}</p>
        : evaluations.map(entry => (
          <Entry key={entry.id} entry={entry} respondUrl={respondUrl} resolveUrl={resolveUrl} editUrl={editUrl} onChanged={onChanged} />
        ))}
    </section>
  );
}
