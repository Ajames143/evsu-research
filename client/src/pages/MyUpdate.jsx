import { lazy, Suspense, useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.jsx';
import Modal from '../components/ui/Modal.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { updateCyclesApi } from '../api/updateCyclesApi';
import FlashMessage from '../components/ui/FlashMessage.jsx';
import { SkeletonTable } from '../components/ui/Skeleton.jsx';
import { formatDate } from '../utils/helpers.js';
import { STAGE_LABELS } from '../utils/constants.js';
import LoadError from '../components/ui/LoadError.jsx';
import './MyUpdate.css';

/**
 * Research Update — the faculty side of the update cycle.
 *
 * ORME opens a cycle each reporting period. The faculty member answers each
 * active record ("No change" or "Updated" after editing it), then submits.
 * Submitting sets their "last confirmed" date.
 */
const stateLabel = (s) => STAGE_LABELS[s] || String(s || '').replace(/_/g, ' ');

const RECORD_EDITORS = {
  proposal: lazy(() => import('./proposals/ProposalEdit.jsx')),
  tech_transfer: lazy(() => import('./TechTransfer.jsx')),
  commercialization: lazy(() => import('../components/publications/CommercializationSection.jsx')),
};

export default function MyUpdate() {
  const { user } = useAuth();
  const [selectedRecord, setSelectedRecord] = useState(null);
  const { data, loading, error, refetch } = useFetch('/update-cycles/mine');
  const [flash, setFlash] = useState(null);
  const [saving, setSaving] = useState(null); // key of the record being saved, or 'submit'
  const [note, setNote] = useState('');

  useEffect(() => { document.title = 'Research Update | EVSU RMEIMS'; }, []);

  const closeEditor = () => setSelectedRecord(null);
  const onRecordSaved = () => {
    closeEditor();
    setFlash({ type: 'success', msg: 'Research record saved.' });
    refetch();
  };
  const RecordEditor = RECORD_EDITORS[selectedRecord?.record_type];

  const cycle = data?.cycle;
  const records = data?.records || [];
  const submitted = !!data?.submission;
  const canAnswer = !submitted && !saving && !loading;
  const updateOverdue = !!cycle && !submitted && (data?.today > cycle.due_on);


  const answer = async (rec, response) => {
    if (!canAnswer || response === rec.response || (response === 'updated' && !rec.has_saved_change)) return;
    const key = `${rec.record_type}:${rec.record_id}`;
    setSaving(key);
    setFlash(null);
    try {
      await updateCyclesApi.confirm(rec.record_type, rec.record_id, { response });
      await refetch();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to save your answer.' });
      if (err.response?.status === 409) await refetch();
    } finally { setSaving(null); }
  };

  const submit = async () => {
    if (!canAnswer || data.pending > 0) return;
    setSaving('submit');
    try {
      await updateCyclesApi.submit({ note: note.trim() || undefined });
      setFlash({ type: 'success', msg: 'Your research update was submitted. Thank you.' });
      window.dispatchEvent(new CustomEvent('rmeims:notification'));
      await refetch();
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
      {loading && !cycle && <SkeletonTable />}
      {error && <LoadError message={error} onRetry={refetch} />}

      {!loading && !error && !cycle && (
        <div className="card">
          <div className="empty-state">
            <i className="fas fa-calendar-check empty-state__icon" />
            <h3 className="empty-state__title">No update is being collected right now</h3>
            <p className="empty-state__body">ORME will notify you when the next research update opens.</p>
          </div>
        </div>
      )}

      {!error && cycle && (
        <>
          {/* ── Status banner ─────────────────────────────────────────────── */}
          {submitted ? (
            <div className="alert alert--success" style={{ marginBottom: 'var(--space-5)', display: 'flex', alignItems: 'center', gap: 12 }}>
              <i className="fas fa-circle-check" style={{ fontSize: '1.25rem', flexShrink: 0 }} />
              <div>
                <strong>Update submitted {formatDate(data.submission.submitted_at)}.</strong>
                {' '}Your research update for <em>{cycle.name}</em> is complete. Thank you!
              </div>
            </div>
          ) : updateOverdue ? (
            /* ── OVERDUE — maximally urgent ───────────────────────────────── */
            <div style={{
              marginBottom: 'var(--space-5)',
              borderRadius: 'var(--radius-lg)',
              border: '2px solid #dc2626',
              background: 'linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)',
              padding: 'var(--space-5) var(--space-6)',
              display: 'flex',
              gap: 16,
              alignItems: 'flex-start',
              animation: 'urgentPulse 2.5s ease-in-out infinite',
              boxShadow: '0 4px 20px rgba(220, 38, 38, 0.18)',
            }}>
              <i className="fas fa-circle-exclamation" style={{
                fontSize: '2rem', color: '#dc2626', flexShrink: 0, marginTop: 2,
              }} />
              <div>
                <div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#dc2626', marginBottom: 4 }}>
                  Research update overdue — {cycle.name}
                </div>
                <div style={{ color: '#7f1d1d', fontSize: 'var(--text-sm)', lineHeight: 1.6 }}>
                  This was due on <strong>{formatDate(cycle.due_on)}</strong>. Please review your records below and submit as soon as possible.
                </div>
              </div>
            </div>
          ) : (
            /* ── DUE — prominent but not alarming ────────────────────────── */
            <div style={{
              marginBottom: 'var(--space-5)',
              borderRadius: 'var(--radius-lg)',
              border: '2px solid #f59e0b',
              background: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)',
              padding: 'var(--space-5) var(--space-6)',
              display: 'flex',
              gap: 16,
              alignItems: 'flex-start',
              boxShadow: '0 4px 16px rgba(245, 158, 11, 0.15)',
            }}>
              <i className="fas fa-bell" style={{
                fontSize: '1.75rem', color: '#d97706', flexShrink: 0, marginTop: 2,
                animation: 'urgentPulse 2s ease-in-out infinite',
              }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#92400e', marginBottom: 4 }}>
                  Action required — research update for {cycle.name}
                </div>
                <div style={{ color: '#78350f', fontSize: 'var(--text-sm)', lineHeight: 1.6 }}>
                  Please review each of your active research records below, mark them updated or unchanged,
                  then click <strong>Submit update</strong>. Due by <strong>{formatDate(cycle.due_on)}</strong>.
                </div>
              </div>
              <div style={{
                flexShrink: 0,
                background: '#f59e0b',
                color: '#1a1a1a',
                fontWeight: 800,
                fontSize: '0.78rem',
                padding: '4px 12px',
                borderRadius: 'var(--radius-full)',
                letterSpacing: '0.04em',
                alignSelf: 'center',
              }}>
                DUE
              </div>
            </div>
          )}


          <div className="card" style={{ padding: 0, overflow: 'hidden', marginBottom: 'var(--space-5)' }}>
            <div style={{ padding: 'var(--space-5) var(--space-6) var(--space-3)' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
                <h2 className="card__title" style={{ margin: 0 }}>Your active research records</h2>
                {/* Progress pill */}
                {!submitted && records.length > 0 && (() => {
                  const answered = records.filter(r => r.response).length;
                  const total    = records.length;
                  const allDone  = answered === total;
                  return (
                    <span style={{
                      fontSize: '0.75rem', fontWeight: 700,
                      padding: '2px 10px', borderRadius: 'var(--radius-full)',
                      background: allDone ? '#dcfce7' : '#fef3c7',
                      color:      allDone ? '#166534' : '#92400e',
                    }}>
                      {answered}/{total} answered
                    </span>
                  );
                })()}
              </div>
              <p className="form-hint" style={{ marginTop: 6, marginBottom: 0 }}>
                Save a change to a record before marking it <strong>Updated</strong>.
                If nothing changed this period, just mark <strong>No change</strong>.{' '}
                Records marked <strong>Updated</strong> are queued for ORME to verify.
              </p>
            </div>

            {records.length === 0 ? (
              <div className="empty-state">
                <i className="fas fa-folder-open empty-state__icon" />
                <p className="empty-state__body">You have no active research records. You can still submit your update.</p>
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
                      const key        = `${rec.record_type}:${rec.record_id}`;
                      const busy       = saving === key;
                      const isUpdated  = rec.response === 'updated';
                      const isNoChange = rec.response === 'no_change';
                      const unanswered = !rec.response;
                      const canEdit = !submitted && Boolean(RECORD_EDITORS[rec.record_type]);

                      return (
                        <tr
                          key={key}
                          onClick={canEdit ? e => {
                            if (!e.target.closest('button, a')) setSelectedRecord(rec);
                          } : undefined}
                          style={{
                            cursor: canEdit ? 'pointer' : undefined,
                            background: isUpdated  ? 'rgba(2, 132, 199, 0.04)'
                                      : isNoChange ? 'rgba(22, 101, 52, 0.03)'
                                      : unanswered && !submitted ? 'rgba(245, 158, 11, 0.04)' : undefined,
                            transition: 'background 0.2s',
                          }}
                        >
                          <td style={{ paddingLeft: 24, fontWeight: 600, maxWidth: 360 }}>
                            {canEdit ? (
                              <button type="button" aria-haspopup="dialog" onClick={() => setSelectedRecord(rec)}
                                style={{ background: 'none', border: 0, padding: 0, font: 'inherit',
                                  color: 'var(--text-primary)', textAlign: 'left', textDecoration: 'none', cursor: 'pointer' }}>
                                {rec.title}
                              </button>
                            ) : <Link to={rec.link} style={{ color: 'var(--text-primary)', textDecoration: 'none' }}>{rec.title}</Link>}

                            {/* Contextual sub-hints per response state */}
                            {isUpdated && (
                              <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                                <span style={{
                                  fontSize: '0.7rem', fontWeight: 600,
                                  color: '#0284c7', display: 'flex', alignItems: 'center', gap: 4,
                                }}>
                                  <i className="fas fa-magnifying-glass" style={{ fontSize: '0.6rem' }} />
                                  Queued for ORME verification
                                </span>
                              </div>
                            )}
                            {isNoChange && (
                              <div style={{ marginTop: 4 }}>
                                <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                                  <i className="fas fa-check" style={{ marginRight: 4 }} />
                                  No changes this period
                                </span>
                              </div>
                            )}
                          </td>

                          <td style={{ fontSize: 'var(--text-sm)' }}>{rec.type_label}</td>
                          <td style={{ fontSize: 'var(--text-sm)', textTransform: 'capitalize' }}>{stateLabel(rec.state)}</td>

                          <td style={{ paddingRight: 24 }} onClick={e => e.stopPropagation()}>
                            <div className="research-update-answer">
                              <div className="research-update-answer__choices" role="group" aria-label={`Your answer for ${rec.title}`} aria-busy={busy}>
                                <button
                                  type="button"
                                  className="btn btn--sm research-update-answer__button"
                                  aria-pressed={isNoChange}
                                  disabled={!canAnswer}
                                  onClick={() => answer(rec, 'no_change')}
                                >
                                  <i className={`fas ${isNoChange ? 'fa-circle-check' : 'fa-circle'}`} aria-hidden="true" /> No change
                                </button>
                                <button
                                  type="button"
                                  className="btn btn--sm research-update-answer__button research-update-answer__button--updated"
                                  aria-pressed={isUpdated}
                                  disabled={!canAnswer || !rec.has_saved_change}
                                  onClick={() => answer(rec, 'updated')}
                                >
                                  <i className={`fas ${isUpdated ? 'fa-circle-check' : 'fa-circle'}`} aria-hidden="true" /> Updated
                                </button>
                              </div>
                              {busy ? <span className="research-update-answer__hint" role="status">Saving answer…</span>
                                : !submitted && !rec.has_saved_change && (
                                  <span className="research-update-answer__hint">Save a record change to enable Updated.</span>
                                )}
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
          {!submitted && (
            <div className="card">
              <div className="form-group">
                <label className="form-label">Note to ORME (optional)</label>
                <textarea className="form-input form-textarea" rows={3} maxLength={500}
                          value={note} onChange={e => setNote(e.target.value)} />
                <span className="form-hint" style={{ display: 'block', textAlign: 'right', marginTop: 4 }}>
                  {500 - note.length} characters remaining
                </span>
              </div>
              {data.pending > 0 && (
                <div className="alert alert--warning" style={{ marginBottom: 'var(--space-3)', fontSize: 'var(--text-sm)' }}>
                  <i className="fas fa-circle-info" style={{ marginRight: 6 }} />
                  {data.pending} record{data.pending === 1 ? '' : 's'} still need{data.pending === 1 ? 's' : ''} an answer before you can submit.
                </div>
              )}
              <button
                className="btn btn--primary"
                onClick={submit}
                disabled={!canAnswer || data.pending > 0}
                title={data.pending > 0 ? `Answer all ${data.pending} remaining record${data.pending === 1 ? '' : 's'} first` : undefined}
              >
                {saving === 'submit'
                  ? <><i className="fas fa-spinner fa-spin" /> Submitting…</>
                  : <><i className="fas fa-paper-plane" /> Submit update</>}
              </button>
            </div>
          )}
        </>
      )}

      {RecordEditor && !submitted && (
        <Suspense fallback={
          <Modal open title={selectedRecord.title} onClose={closeEditor}>
            <p role="status">Loading record...</p>
          </Modal>
        }>
          <RecordEditor key={selectedRecord.record_id} user={user}
            recordEditor={{ id: selectedRecord.record_id, onClose: closeEditor, onSaved: onRecordSaved }} />
        </Suspense>
      )}
    </div>
  );
}
