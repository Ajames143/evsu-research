import { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useFetch }   from '../hooks/useFetch.js';
import { useAuth }    from '../contexts/AuthContext.jsx';
import { reviewsApi } from '../api/reviewsApi';
import StatusBadge    from '../components/ui/StatusBadge.jsx';
import Modal          from '../components/ui/Modal.jsx';
import FlashMessage   from '../components/ui/FlashMessage.jsx';
import Pagination     from '../components/ui/Pagination.jsx';
import { ReviewsSkeleton } from '../components/ui/Skeleton.jsx';
import AssignPanelModal from '../components/reviews/AssignPanelModal.jsx';
import PanelSummary     from '../components/reviews/PanelSummary.jsx';
import RubricScoreSheet from '../components/reviews/RubricScoreSheet.jsx';
import ExternalReviewerWizard from '../components/reviews/ExternalReviewerWizard.jsx';
import { SUBMISSION_TYPES, STAGE_LABELS, ASSIGNMENT_STATUS, stageLabel } from '../utils/constants.js';
import { rowNumber, formatDate } from '../utils/helpers.js';
import { FEATURES } from '../config/features.js';
import LoadError from '../components/ui/LoadError.jsx';

const FILTERS = [
  { key: 'all',          label: 'All Pending' },
  { key: 'submitted',    label: 'Submitted' },
  { key: 'under_review', label: 'Under Review' },
];

const DECISION_COLORS = { approve: 'btn--success', revise: 'btn--warning', defer: 'btn--warning', reject: 'btn--danger' };

export default function Reviews() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const view = searchParams.get('view') || 'submissions';
  const isChair = user?.role === 'admin' || user?.role === 'coordinator';
  const isAdmin = user?.role === 'admin';

  // Anyone may hold assignments — a director or a mentor is not a chair.
  const [tab, setTab] = useState(isChair || !FEATURES.evaluatorScoring ? 'panel' : 'mine');
  const [flash, setFlash] = useState(null);
  const [reviewerWizardOpen, setReviewerWizardOpen] = useState(false);
  const [panelRefreshKey, setPanelRefreshKey] = useState(0);

  const viewHeaders = {
    submissions: {
      title: 'Hearing & In-House Submissions',
      subtitle: 'Proposals and complete papers submitted for research hearing and in-house review.',
    },
    assign: {
      title: 'Assign Reviewers',
      subtitle: 'Seat evaluators and review panels for research hearings and in-house reviews.',
    },
    results: {
      title: 'Hearing & Review Results',
      subtitle: 'Official outcomes, decisions, and completed review results.',
    },
  };

  const header = viewHeaders[view] || {
    title: 'Reviews',
    subtitle: isChair
      ? (FEATURES.evaluatorScoring
        ? 'Seat panels, follow the scoring, and record the panel decision.'
        : 'Record the official outcome of research hearings and in-house reviews held outside the system.')
      : 'Submissions assigned to you for review.',
  };

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">{header.title}</h1>
          <p className="content__subtitle">{header.subtitle}</p>
        </div>
        {isAdmin && view === 'assign' && (
          <button className="btn btn--primary" onClick={() => setReviewerWizardOpen(true)}>
            <i className="fas fa-user-plus" /> Add External Reviewer
          </button>
        )}
      </div>

      {flash && <FlashMessage type={flash.type} message={flash.msg} onClose={() => setFlash(null)} />}

      {isChair && FEATURES.evaluatorScoring && (
        <div className="filter-chips" style={{ marginBottom: 'var(--space-4)' }}>
          <button className={`filter-chip${tab === 'panel' ? ' filter-chip--active' : ''}`} onClick={() => setTab('panel')}>
            <i className="fas fa-users" /> Panel Management
          </button>
          <button className={`filter-chip${tab === 'mine' ? ' filter-chip--active' : ''}`} onClick={() => setTab('mine')}>
            <i className="fas fa-clipboard-check" /> My Assignments
          </button>
        </div>
      )}

      {tab === 'panel' && isChair
        ? <PanelManagement key={panelRefreshKey} onFlash={setFlash} view={view} />
        : <MyAssignments onFlash={setFlash} />}

      {isAdmin && (
        <ExternalReviewerWizard
          open={reviewerWizardOpen}
          onClose={() => setReviewerWizardOpen(false)}
          onAssigned={() => {
            setPanelRefreshKey(key => key + 1);
            setFlash({ type: 'success', msg: 'External reviewer created and papers assigned.' });
          }}
        />
      )}
    </div>
  );
}

/* ─────────────────── My Assignments ─────────────────── */

function MyAssignments({ onFlash }) {
  const [page, setPage] = useState(1);
  const { data, loading, error, refetch } = useFetch(`/reviews/my-assignments?page=${page}`);
  const assignments = data?.data || [];
  const meta        = data?.meta;

  const [sheetFor, setSheetFor] = useState(null);   // assignment id being scored
  const [sheet, setSheet] = useState(null);         // its payload
  const [sheetLoading, setSheetLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [declineFor, setDeclineFor] = useState(null);
  const [declineReason, setDeclineReason] = useState('');

  const openSheet = async (id) => {
    setSheetFor(id);
    setSheet(null);
    setSheetLoading(true);
    try {
      const { data: d } = await reviewsApi.scoreSheet(id);
      setSheet(d);
    } catch (e) {
      onFlash({ type: 'danger', msg: e.response?.data?.error || 'Could not open that review.' });
      setSheetFor(null);
    } finally { setSheetLoading(false); }
  };

  const submitSheet = async (payload) => {
    setSaving(true);
    try {
      const { data: d } = await reviewsApi.submitScoreSheet(sheetFor, payload);
      onFlash({ type: 'success', msg: `Review submitted — ${d.total_score}%.` });
      setSheetFor(null);
      refetch();
    } catch (e) {
      onFlash({ type: 'danger', msg: e.response?.data?.error || 'Could not submit the review.' });
    } finally { setSaving(false); }
  };

  const submitDecline = async () => {
    try {
      await reviewsApi.decline(declineFor, declineReason);
      onFlash({ type: 'success', msg: 'Assignment declined.' });
      setDeclineFor(null);
      setDeclineReason('');
      refetch();
    } catch (e) {
      onFlash({ type: 'danger', msg: e.response?.data?.error || 'Could not decline.' });
    }
  };

  if (loading) return <ReviewsSkeleton />;
  if (error)   return <LoadError message={error} onRetry={refetch} />;

  if (assignments.length === 0) {
    return (
      <div className="card">
        <div className="empty-state">
          <i className="fas fa-clipboard-check empty-state__icon empty-state__icon--success" />
          <h3 className="empty-state__title">Nothing assigned to you</h3>
          <p className="empty-state__body">Reviews you are asked to score will appear here.</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-scroll">
          <table className="table" style={{ minWidth: 860 }}>
            <thead>
              <tr>
                <th className="table__rownum" style={{ paddingLeft: 24 }}>#</th>
                <th>Submission</th>
                <th>Type / Stage</th>
                <th>Due</th>
                <th>Status</th>
                <th style={{ paddingRight: 24, textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {assignments.map((a, i) => {
                const status = ASSIGNMENT_STATUS[a.status] || { label: a.status, color: 'var(--text-muted)' };
                return (
                  // An overdue assignment keeps the red edge it carried as a card, so the
                  // row still reads as urgent at a glance.
                  <tr key={a.id} style={{ boxShadow: a.overdue ? 'inset 3px 0 0 var(--color-danger)' : undefined }}>
                    <td className="table__rownum" style={{ paddingLeft: 24 }}>{rowNumber(i, meta)}</td>
                    <td style={{ fontWeight: 600 }}>
                      {a.title}
                      {a.round > 1 && (
                        <span style={{ marginLeft: 6, fontWeight: 400, fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                          round {a.round}
                        </span>
                      )}
                    </td>
                    <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
                      {SUBMISSION_TYPES[a.submission_type]} · {stageLabel(a.stage, a.submission_type)}
                      {a.cycle_year && <span style={{ display: 'block', fontSize: 'var(--text-xs)' }}>Q{a.quarter} {a.cycle_year}</span>}
                    </td>
                    <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)', whiteSpace: 'nowrap' }}>
                      {formatDate(a.due_date)}
                      {a.overdue && (
                        <span style={{ display: 'block', fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--color-danger)' }}>
                          <i className="fas fa-triangle-exclamation" /> {a.days_past_due} day(s) overdue
                        </span>
                      )}
                    </td>
                    <td style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: status.color, whiteSpace: 'nowrap' }}>
                      {status.label}
                      {a.total_score != null && ` · ${a.total_score}%`}
                    </td>
                    <td style={{ paddingRight: 24 }}>
                      <div className="table__actions" style={{ justifyContent: 'flex-end' }}>
                        {a.status === 'pending' && (
                          <button className="btn btn--ghost btn--sm" onClick={() => setDeclineFor(a.id)}>
                            <i className="fas fa-user-slash" /> Decline
                          </button>
                        )}
                        <button className="btn btn--primary btn--sm" onClick={() => openSheet(a.id)}>
                          <i className="fas fa-file-pdf" /> {a.status === 'submitted' ? 'View Review & PDF' : 'Review PDF & Score'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Pagination meta={meta} onPageChange={setPage} />

      {/* Score sheet */}
      <Modal open={!!sheetFor} onClose={() => setSheetFor(null)} title="Score Sheet">
        {sheetLoading && <div className="spinner" style={{ margin: '24px auto' }} />}
        {sheet && (
          <>
            <p style={{
              marginBottom: 'var(--space-4)', padding: 'var(--space-3)',
              background: 'var(--bg-card-hover)', borderRadius: 'var(--radius-md)',
              fontSize: 'var(--text-sm)', color: 'var(--text-secondary)',
            }}>
              <strong>{sheet.proposal.title}</strong>
              {/* Under blind review the API withholds the proponent entirely. */}
              {sheet.proposal.owner_name
                ? <><br />{sheet.proposal.owner_name} · {sheet.proposal.department}</>
                : <><br /><em>Proponent withheld — this is a blind review.</em></>}
            </p>

            <div className="card" style={{ padding: 'var(--space-3)', marginBottom: 'var(--space-4)' }}>
              <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)', marginBottom: 8 }}>Paper Files</div>
              {sheet.documents?.length ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {sheet.documents.map(document => (
                    <a
                      key={document.id}
                      className="btn btn--outline btn--sm"
                      href={`/${String(document.file_path || '').replace(/^\/+/, '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <i className="fas fa-file-arrow-down" /> {document.file_name || 'Open paper'}
                    </a>
                  ))}
                </div>
              ) : (
                <span style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>No paper file is attached.</span>
              )}
            </div>

            <RubricScoreSheet
              rubric={sheet.rubric}
              initial={sheet.scores}
              readOnly={sheet.assignment.status === 'submitted'}
              saving={saving}
              onSubmit={submitSheet}
            />
          </>
        )}
      </Modal>

      {/* Decline */}
      <Modal
        open={!!declineFor}
        onClose={() => setDeclineFor(null)}
        title="Decline this review"
        footer={<>
          <button className="btn btn--ghost" onClick={() => setDeclineFor(null)}>Cancel</button>
          <button className="btn btn--danger" onClick={submitDecline} disabled={!declineReason.trim()}>
            Decline
          </button>
        </>}
      >
        <div className="form-group">
          <label className="form-label">Reason <span style={{ color: 'var(--color-danger)' }}>*</span></label>
          <textarea
            className="form-input form-textarea"
            rows={4}
            value={declineReason}
            onChange={e => setDeclineReason(e.target.value)}
            placeholder="A conflict of interest, or why you cannot take this on…"
            style={{ width: '100%', resize: 'vertical' }}
          />
          <span className="form-hint">The chair is notified with this reason so they can re-seat the panel.</span>
        </div>
      </Modal>
    </>
  );
}

/* ─────────────────── Panel Management ─────────────────── */

function PanelManagement({ onFlash, view }) {
  const [filter, setFilter] = useState('all');
  const [page, setPage]     = useState(1);
  const { data, loading, error, refetch } = useFetch('/reviews', { filter, page });

  const proposals    = data?.data || [];
  const meta         = data?.meta;
  const counts       = data?.counts || {};
  const minReviewers = data?.min_reviewers ?? 0;

  // Reset to page 1 whenever the filter changes.
  useEffect(() => { setPage(1); }, [filter]);

  const [assignFor, setAssignFor] = useState(null);
  const [decisionFor, setDecisionFor] = useState(null);
  const [panel, setPanel] = useState(null);
  const [decision, setDecision] = useState('approve');
  const [comments, setComments] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [needsOverride, setNeedsOverride] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadPanel = useCallback(async (proposalId) => {
    try {
      const { data: d } = await reviewsApi.panel(proposalId);
      setPanel(d);
      setNeedsOverride(d.quorum_met === false);
    } catch { setPanel(null); }
  }, []);

  useEffect(() => {
    if (decisionFor && (FEATURES.evaluatorScoring || view === 'assign')) loadPanel(decisionFor.id);
  }, [decisionFor, loadPanel, view]);

  const handleMarkReviewing = async (id) => {
    try {
      await reviewsApi.startReview(id);
      refetch();
    } catch (err) {
      onFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to start the review.' });
    }
  };

  const openDecision = (proposal) => {
    setDecisionFor(proposal);
    setDecision('approve');
    setComments('');
    setOverrideReason('');
    setPanel(null);
  };

  const submitDecision = async () => {
    if (!comments.trim()) return;
    setSaving(true);
    try {
      await reviewsApi.decide(decisionFor.id, {
        decision,
        comments,
        override_reason: overrideReason.trim() || undefined,
      });
      onFlash({ type: 'success', msg: 'Decision recorded.' });
      setDecisionFor(null);
      refetch();
    } catch (err) {
      const body = err.response?.data;
      if (body?.reason === 'quorum') {
        // Not a failure to retry blindly — the chair must say why they are
        // deciding without the panel.
        setNeedsOverride(true);
        onFlash({ type: 'warning', msg: body.error });
      } else {
        onFlash({ type: 'danger', msg: body?.error || 'Failed to record the decision.' });
      }
    } finally { setSaving(false); }
  };

  if (loading) return <ReviewsSkeleton />;
  if (error)   return <LoadError message={error} onRetry={refetch} />;

  return (
    <>
      <div className="filter-chips">
        {FILTERS.map(f => {
          const count = f.key === 'all' ? counts.all_count
            : f.key === 'submitted' ? counts.submitted_count
            : counts.under_review_count;
          return (
            <button
              key={f.key}
              className={`filter-chip${filter === f.key ? ' filter-chip--active' : ''}`}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
              {count > 0 && <span className="filter-chip__count">{count}</span>}
            </button>
          );
        })}
      </div>

      {proposals.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <i className="fas fa-clipboard-check empty-state__icon empty-state__icon--success" />
            <h3 className="empty-state__title">All caught up!</h3>
            <p className="empty-state__body">No submissions are pending review at this time.</p>
          </div>
        </div>
      ) : (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="table-scroll">
            <table className="table" style={{ minWidth: 1000 }}>
              <thead>
                <tr>
                  <th className="table__rownum" style={{ paddingLeft: 24 }}>#</th>
                  <th>Submission</th>
                  <th>Proponent</th>
                  <th>Submitted</th>
                  <th>Stage</th>
                  {(FEATURES.evaluatorScoring || view === 'assign') && <th>Panel</th>}
                  <th style={{ paddingRight: 24, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {proposals.map((p, i) => {
                  const seated = Number(p.panel_assigned) || 0;
                  const filed  = Number(p.panel_submitted) || 0;
                  const inReview = ['research_hearing', 'in_house_review', 'review_completed'].includes(p.stage);
                  const short = inReview && filed < minReviewers;
                  return (
                    <tr key={p.id}>
                      <td className="table__rownum" style={{ paddingLeft: 24 }}>{rowNumber(i, meta)}</td>
                      {/* The queue is a working list, so the title is the way into the
                          submission itself — the stage stepper, the documents and the
                          panel history all live on the detail page. */}
                      <td style={{ fontWeight: 600 }}>
                        <Link to={`/research/${p.id}`} style={{ color: 'var(--text-primary)' }}>
                          {p.title}
                        </Link>
                      </td>
                      <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
                        {p.first_name} {p.last_name}
                        <span style={{ display: 'block', fontSize: 'var(--text-xs)' }}>{p.department}</span>
                      </td>
                      <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)', whiteSpace: 'nowrap' }}>
                        {formatDate(p.submitted_at)}
                      </td>
                      <td><StatusBadge kind="stage" status={p.stage} submissionType={p.submission_type} /></td>
                      {(FEATURES.evaluatorScoring || view === 'assign') && <td style={{ whiteSpace: 'nowrap' }}>
                        {inReview ? (
                          <span style={{
                            fontSize: 'var(--text-xs)', fontWeight: 600,
                            color: short ? 'var(--color-warning)' : 'var(--color-success)',
                          }}>
                            <i className={`fas ${short ? 'fa-hourglass-half' : 'fa-circle-check'}`} />{' '}
                            {filed}/{seated} reviews in
                            {minReviewers > 0 && ` · ${minReviewers} required`}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>—</span>
                        )}
                      </td>}
                      <td style={{ paddingRight: 24 }}>
                        <div className="table__actions" style={{ justifyContent: 'flex-end' }}>
                          {/* Explicit route into the submission, next to the actions — the
                              linked title alone is easy to miss. */}
                          <Link to={`/research/${p.id}`} className="btn btn--ghost btn--sm">
                            <i className="fas fa-folder-open" /> Open
                          </Link>
                          {p.stage === 'submitted' && (
                            <button className="btn btn--ghost btn--sm" onClick={() => handleMarkReviewing(p.id)}>
                              <i className="fas fa-play" /> Start Review
                            </button>
                          )}
                          {inReview && (FEATURES.evaluatorScoring || view === 'assign') && (
                            <button className={`btn ${view === 'assign' ? 'btn--primary' : 'btn--ghost'} btn--sm`} onClick={() => setAssignFor(p)}>
                              <i className="fas fa-user-plus" /> Assign Panel
                            </button>
                          )}
                          <button className={`btn ${view === 'results' ? 'btn--primary' : (view === 'assign' ? 'btn--ghost' : 'btn--primary')} btn--sm`} onClick={() => openDecision(p)}>
                            <i className="fas fa-gavel" /> {view === 'results' ? 'Record Outcome' : 'Decide'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Pagination meta={meta} onPageChange={setPage} />

      <AssignPanelModal
        open={!!assignFor}
        onClose={() => setAssignFor(null)}
        proposal={assignFor}
        onAssigned={() => { onFlash({ type: 'success', msg: 'Panel updated.' }); refetch(); }}
      />

      {/* Panel decision */}
      <Modal
        open={!!decisionFor}
        onClose={() => setDecisionFor(null)}
        title={FEATURES.evaluatorScoring ? 'Record Panel Decision' : 'Record Official Outcome'}
        footer={<>
          <button className="btn btn--ghost" onClick={() => setDecisionFor(null)}>Cancel</button>
          <button
            className={`btn ${DECISION_COLORS[decision]}`}
            onClick={submitDecision}
            disabled={saving || !comments.trim() || (needsOverride && !overrideReason.trim())}
          >
            {saving ? <><i className="fas fa-spinner fa-spin" /> Recording…</> : 'Record Decision'}
          </button>
        </>}
      >
        {decisionFor && (
          <>
            <p style={{
              marginBottom: 'var(--space-4)', padding: 'var(--space-3)',
              background: 'var(--bg-card-hover)', borderRadius: 'var(--radius-md)',
              fontSize: 'var(--text-sm)', color: 'var(--text-secondary)',
            }}>
              <strong>{decisionFor.title}</strong><br />
              {decisionFor.first_name} {decisionFor.last_name} · {decisionFor.department}
            </p>

            {panel && (
              <div style={{ marginBottom: 'var(--space-4)' }}>
                <h4 style={{ fontSize: 'var(--text-sm)', fontWeight: 700, color: 'var(--text-muted)', marginBottom: 'var(--space-3)', textTransform: 'uppercase', letterSpacing: '.05em' }}>
                  Panel
                </h4>
                <PanelSummary panel={panel} />
              </div>
            )}

            {needsOverride && (
              <div className="alert alert--warning" style={{ marginBottom: 'var(--space-4)' }}>
                <strong>The panel is short of quorum.</strong> You may still decide, but the
                reason is recorded permanently in the submission's history.
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Decision <span style={{ color: 'var(--color-danger)' }}>*</span></label>
              <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                {[
                  { key: 'approve', label: 'Approve', icon: 'fa-check' },
                  { key: 'revise',  label: 'For Revision', icon: 'fa-rotate-left' },
                  { key: 'defer',   label: 'Defer', icon: 'fa-clock' },
                  { key: 'reject',  label: 'Not Approved', icon: 'fa-xmark' },
                ].map(opt => (
                  <button key={opt.key} type="button"
                    className={`btn btn--sm ${decision === opt.key ? DECISION_COLORS[opt.key] : 'btn--ghost'}`}
                    onClick={() => setDecision(opt.key)}>
                    <i className={`fas ${opt.icon}`} /> {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {needsOverride && (
              <div className="form-group">
                <label className="form-label">
                  Reason for deciding without quorum <span style={{ color: 'var(--color-danger)' }}>*</span>
                </label>
                <input
                  className="form-input"
                  value={overrideReason}
                  onChange={e => setOverrideReason(e.target.value)}
                  placeholder="e.g. Second reviewer on extended leave"
                  style={{ width: '100%' }}
                />
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Comments <span style={{ color: 'var(--color-danger)' }}>*</span></label>
              <textarea
                className="form-input form-textarea" rows={5}
                value={comments}
                onChange={e => setComments(e.target.value)}
                placeholder="The panel's reasoning, which the proponent will receive…"
                style={{ width: '100%', resize: 'vertical' }}
              />
              <span className="form-hint">Required — the proponent is notified with these comments.</span>
            </div>
          </>
        )}
      </Modal>
    </>
  );
}
