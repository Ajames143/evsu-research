import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useFetch } from '../hooks/useFetch.js';
import { updateCyclesApi } from '../api/updateCyclesApi';
import FlashMessage from '../components/ui/FlashMessage.jsx';
import { SkeletonTable } from '../components/ui/Skeleton.jsx';
import { formatDate } from '../utils/helpers.js';
import { STAGE_LABELS } from '../utils/constants.js';

/**
 * Research Update — the faculty side of the update cycle.
 *
 * ORME opens a cycle each reporting period. The faculty member answers each
 * active record ("No change" or "Updated" after editing it), may add new
 * accomplishments, then submits. Submitting sets their "last confirmed" date.
 */
const ADD_LINKS = [
  { to: '/publications',      icon: 'fa-book',          label: 'Publication' },
  { to: '/presentations',     icon: 'fa-person-chalkboard', label: 'Presentation' },
  { to: '/tech-transfer',     icon: 'fa-handshake',     label: 'Technology transfer' },
  { to: '/commercialization', icon: 'fa-store',         label: 'Commercialization' },
];

const stateLabel = (s) => STAGE_LABELS[s] || String(s || '').replace(/_/g, ' ');

export default function MyUpdate() {
  const { data, loading, error, refetch } = useFetch('/update-cycles/mine');
  const [flash, setFlash] = useState(null);
  const [saving, setSaving] = useState(null); // key of the record being saved, or 'submit'
  const [note, setNote] = useState('');

  useEffect(() => { document.title = 'Research Update | EVSU RMEIMS'; }, []);

  const cycle = data?.cycle;
  const records = data?.records || [];
  const submitted = !!data?.submission;

  const answer = async (rec, response) => {
    const key = `${rec.record_type}:${rec.record_id}`;
    setSaving(key);
    try {
      await updateCyclesApi.confirm(rec.record_type, rec.record_id, { response });
      refetch();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to save your answer.' });
    } finally { setSaving(null); }
  };

  const submit = async () => {
    setSaving('submit');
    try {
      await updateCyclesApi.submit({ note: note.trim() || undefined });
      setFlash({ type: 'success', msg: 'Your research update was submitted. Thank you.' });
      window.dispatchEvent(new CustomEvent('rmeims:notification'));
      refetch();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to submit your update.' });
    } finally { setSaving(null); }
  };

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Research Update</h1>
          <p className="content__subtitle">
            {data?.last_confirmed_at
              ? `Last confirmed ${formatDate(data.last_confirmed_at)}`
              : 'You have not confirmed a research update yet.'}
          </p>
        </div>
      </div>

      {flash && <FlashMessage type={flash.type} message={flash.msg} onClose={() => setFlash(null)} />}
      {loading && <SkeletonTable />}
      {error && <div className="alert alert--danger">{error}</div>}

      {!loading && !error && !cycle && (
        <div className="card">
          <div className="empty-state">
            <i className="fas fa-calendar-check empty-state__icon" />
            <h3 className="empty-state__title">No update is being collected right now</h3>
            <p className="empty-state__body">ORME will notify you when the next research update opens.</p>
          </div>
        </div>
      )}

      {!loading && !error && cycle && (
        <>
          <div className={`alert ${submitted ? 'alert--success' : (data.today > cycle.due_on ? 'alert--danger' : 'alert--info')}`}
               style={{ marginBottom: 'var(--space-5)' }}>
            {submitted ? (
              <><strong>Submitted {formatDate(data.submission.submitted_at)}.</strong> Your update for {cycle.name} is complete.</>
            ) : (
              <>
                <strong>Please update the status of your research activities for {cycle.name}.</strong>{' '}
                Due {formatDate(cycle.due_on)}{data.today > cycle.due_on ? ' — this is past due.' : '.'}
              </>
            )}
          </div>

          <div className="card" style={{ padding: 0, overflow: 'hidden', marginBottom: 'var(--space-5)' }}>
            <div style={{ padding: 'var(--space-5) var(--space-6) 0' }}>
              <h2 className="card__title">Your active research records</h2>
              <p className="form-hint" style={{ marginBottom: 'var(--space-4)' }}>
                If something changed, open the record, update it, then mark it "Updated". Otherwise mark it "No change".
              </p>
            </div>
            {records.length === 0 ? (
              <div className="empty-state">
                <i className="fas fa-folder-open empty-state__icon" />
                <p className="empty-state__body">You have no active research records. You can still submit, or add an accomplishment below.</p>
              </div>
            ) : (
              <div className="table-scroll">
                <table className="table" style={{ minWidth: 760 }}>
                  <thead>
                    <tr>
                      <th style={{ paddingLeft: 24 }}>Record</th>
                      <th>Type</th>
                      <th>Current stage</th>
                      <th style={{ paddingRight: 24, textAlign: 'right' }}>Your answer</th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.map(rec => {
                      const key = `${rec.record_type}:${rec.record_id}`;
                      const busy = saving === key;
                      return (
                        <tr key={key}>
                          <td style={{ paddingLeft: 24, fontWeight: 600, maxWidth: 340 }}>
                            <Link to={rec.link} style={{ color: 'var(--text-primary)' }}>{rec.title}</Link>
                          </td>
                          <td style={{ fontSize: 'var(--text-sm)' }}>{rec.type_label}</td>
                          <td style={{ fontSize: 'var(--text-sm)', textTransform: 'capitalize' }}>{stateLabel(rec.state)}</td>
                          <td style={{ paddingRight: 24 }}>
                            <div className="table__actions" style={{ justifyContent: 'flex-end' }}>
                              {['no_change', 'updated'].map(resp => (
                                <button
                                  key={resp}
                                  type="button"
                                  className={`btn btn--sm ${rec.response === resp ? (resp === 'updated' ? 'btn--primary' : 'btn--success') : 'btn--ghost'}`}
                                  disabled={submitted || busy}
                                  onClick={() => answer(rec, resp)}
                                >
                                  <i className={`fas ${resp === 'updated' ? 'fa-pen-to-square' : 'fa-check'}`} />{' '}
                                  {resp === 'updated' ? 'Updated' : 'No change'}
                                </button>
                              ))}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="card" style={{ marginBottom: 'var(--space-5)' }}>
            <h2 className="card__title">Add an accomplishment</h2>
            <p className="form-hint" style={{ marginBottom: 'var(--space-4)' }}>
              Anything new this period — record it on its own page. ORME verifies it before it counts.
            </p>
            <div className="cluster" style={{ gap: 'var(--space-2)' }}>
              {ADD_LINKS.map(l => (
                <Link key={l.to} to={l.to} className="btn btn--ghost btn--sm">
                  <i className={`fas ${l.icon}`} /> {l.label}
                </Link>
              ))}
            </div>
          </div>

          {!submitted && (
            <div className="card">
              <div className="form-group">
                <label className="form-label">Note to ORME (optional)</label>
                <textarea className="form-input form-textarea" rows={3} maxLength={500}
                          value={note} onChange={e => setNote(e.target.value)} />
              </div>
              <button className="btn btn--primary" onClick={submit} disabled={saving === 'submit' || data.pending > 0}>
                {saving === 'submit'
                  ? <><i className="fas fa-spinner fa-spin" /> Submitting…</>
                  : <><i className="fas fa-paper-plane" /> Submit update</>}
              </button>
              {data.pending > 0 && (
                <span className="form-hint" style={{ marginLeft: 'var(--space-3)' }}>
                  {data.pending} record{data.pending === 1 ? '' : 's'} still need{data.pending === 1 ? 's' : ''} an answer.
                </span>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
