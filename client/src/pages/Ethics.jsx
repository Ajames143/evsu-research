import { Fragment, useState } from 'react';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { ethicsApi } from '../api/ethicsApi';
import { formatDate, rowNumber } from '../utils/helpers.js';
import FlashMessage from '../components/ui/FlashMessage.jsx';
import { ProgressSkeleton } from '../components/ui/Skeleton.jsx';
import { ETHICS_DECISIONS } from '../utils/constants.js';

const STATUS_LABELS = {
  not_submitted: 'Not Submitted',
  pending: 'Pending Review',
  approved: 'Approved',
  revision_required: 'Revision Required',
  rejected: 'Not Approved',
};

const STATUS_STYLE = {
  not_submitted:      { bg: 'var(--bg-tertiary)',          color: 'var(--text-muted)' },
  pending:             { bg: 'var(--color-warning-light)', color: 'var(--color-warning)' },
  approved:            { bg: 'var(--color-success-light)', color: 'var(--color-success)' },
  revision_required:   { bg: 'var(--color-warning-light)', color: 'var(--color-warning)' },
  rejected:            { bg: 'var(--color-danger-light)', color: 'var(--color-danger)' },
};

function StatusBadge({ status }) {
  const style = STATUS_STYLE[status] || STATUS_STYLE.not_submitted;
  return (
    <span style={{
      background: style.bg, color: style.color,
      padding: '3px 10px', borderRadius: 999,
      fontSize: 'var(--text-xs)', fontWeight: 600, whiteSpace: 'nowrap',
    }}>
      {STATUS_LABELS[status] || status}
    </span>
  );
}

// Faculty view — submit/track the protocol for their own proposals
function FacultyEthicsView({ setFlash }) {
  const { data: proposalData, loading, error } = useFetch('/proposals?per_page=200');
  const proposals = proposalData?.data || [];
  const [selected, setSelected] = useState(null);
  const [protocolNumber, setProtocolNumber] = useState('');
  const [record, setRecord] = useState(null);
  const [loadingRecord, setLoadingRecord] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadRecord = async (proposalId) => {
    setSelected(proposalId);
    setLoadingRecord(true);
    try {
      const res = await ethicsApi.find(proposalId);
      setRecord(res.data);
      setProtocolNumber(res.data.protocol_number || '');
    } catch {
      setRecord(null);
    } finally { setLoadingRecord(false); }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await ethicsApi.submit(selected, protocolNumber);
      setFlash({ type: 'success', msg: 'Ethics protocol submitted.' });
      loadRecord(selected);
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to submit protocol.' });
    } finally { setSubmitting(false); }
  };

  if (loading) return <ProgressSkeleton />;
  if (error) return <div className="alert alert--danger">{error}</div>;

  return (
    <div className="card">
      <div className="form-group">
        <label className="form-label">Proposal</label>
        <select className="form-select" value={selected || ''} onChange={(e) => loadRecord(e.target.value)}>
          <option value="">— Select a proposal —</option>
          {proposals.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select>
      </div>

      {loadingRecord && <div className="spinner spinner--md" style={{ margin: '20px auto' }} />}

      {!loadingRecord && record && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', margin: 'var(--space-4) 0' }}>
            <span style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>Status:</span>
            <StatusBadge status={record.status} />
          </div>

          {record.remarks && (
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 'var(--space-4)' }}>
              <strong>Reviewer remarks:</strong> {record.remarks}
            </p>
          )}

          {record.decision_date && (
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-4)' }}>
              Decision date: {formatDate(record.decision_date)}
            </p>
          )}

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label">Protocol Number</label>
              <input className="form-input" value={protocolNumber} onChange={(e) => setProtocolNumber(e.target.value)} placeholder="Optional" />
            </div>
            <button type="submit" className="btn btn--primary" disabled={submitting}>
              {submitting
                ? <><i className="fas fa-spinner fa-spin" /> Submitting…</>
                : <><i className="fas fa-paper-plane" /> {record.status === 'not_submitted' ? 'Submit Protocol' : 'Resubmit Protocol'}</>
              }
            </button>
          </form>
        </>
      )}
    </div>
  );
}

// Admin/coordinator view — the ethics review queue
function ReviewerEthicsView({ setFlash }) {
  const { user } = useAuth();
  const isManager = ['admin', 'coordinator'].includes(user?.role);
  const { data, loading, error, refetch } = useFetch('/ethics?per_page=100');
  const { data: memberData } = useFetch(isManager ? '/ethics/members' : null);
  const rows = data?.data || [];
  const committeeMembers = memberData?.data || [];
  const [decisionForms, setDecisionForms] = useState({}); // { [proposalId]: { status, remarks } }
  const [assignmentForms, setAssignmentForms] = useState({});

  const updDecision = (proposalId, k) => (e) =>
    setDecisionForms(f => ({ ...f, [proposalId]: { ...f[proposalId], [k]: e.target.value } }));

  const handleDecide = async (proposalId) => {
    const form = decisionForms[proposalId];
    if (!form?.status) {
      setFlash({ type: 'danger', msg: 'Select a decision first.' });
      return;
    }
    try {
      await ethicsApi.decide(proposalId, form);
      setFlash({ type: 'success', msg: 'Ethics decision recorded.' });
      refetch();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to record decision.' });
    }
  };

  const handleAssign = async (proposalId) => {
    const form = assignmentForms[proposalId] || {};
    if (!form.reviewer_ids?.length) {
      setFlash({ type: 'danger', msg: 'Select at least one Ethics Committee reviewer.' });
      return;
    }
    try {
      await ethicsApi.assign(proposalId, { reviewer_ids: form.reviewer_ids, due_date: form.due_date || null });
      setFlash({ type: 'success', msg: 'Ethics Committee reviewers assigned.' });
      refetch();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to assign Ethics Committee reviewers.' });
    }
  };

  if (loading) return <ProgressSkeleton />;
  if (error) return <div className="alert alert--danger">{error}</div>;

  if (rows.length === 0) {
    return (
      <div className="card">
        <div className="empty-state">
          <i className="fas fa-balance-scale empty-state__icon" />
          <h3 className="empty-state__title">No proposals yet</h3>
        </div>
      </div>
    );
  }

  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
      <div className="table-scroll">
        <table className="table" style={{ minWidth: 880 }}>
          <thead>
            <tr>
              <th className="table__rownum" style={{ paddingLeft: 24 }}>#</th>
              <th>Proposal</th>
              <th>Researcher</th>
              <th>Submitted</th>
              <th>Protocol No.</th>
              <th style={{ paddingRight: 24 }}>Status</th>
              {isManager && <th>Committee Assignment</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              // Pending rows carry a second, full-width row holding the decision form.
              <Fragment key={row.proposal_id}>
                <tr>
                  <td className="table__rownum" style={{ paddingLeft: 24 }}>{rowNumber(i)}</td>
                  <td style={{ fontWeight: 600 }}>{row.title}</td>
                  <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>{row.first_name} {row.last_name}</td>
                  <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)', whiteSpace: 'nowrap' }}>
                    {row.submission_date ? formatDate(row.submission_date) : '—'}
                  </td>
                  <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>{row.protocol_number || '—'}</td>
                  <td style={{ paddingRight: 24 }}><StatusBadge status={row.status} /></td>
                  {isManager && (
                    <td>
                      {row.status === 'pending' && (
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                          <select
                            className="form-input"
                            multiple
                            size={Math.min(committeeMembers.length || 1, 3)}
                            value={assignmentForms[row.proposal_id]?.reviewer_ids || []}
                            onChange={event => setAssignmentForms(current => ({
                              ...current,
                              [row.proposal_id]: {
                                ...current[row.proposal_id],
                                reviewer_ids: Array.from(event.target.selectedOptions, option => Number(option.value)),
                              },
                            }))}
                          >
                            {committeeMembers.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
                          </select>
                          <input
                            type="date"
                            className="form-input"
                            value={assignmentForms[row.proposal_id]?.due_date || ''}
                            onChange={event => setAssignmentForms(current => ({
                              ...current,
                              [row.proposal_id]: { ...current[row.proposal_id], due_date: event.target.value },
                            }))}
                          />
                          <button type="button" className="btn btn--primary btn--sm" onClick={() => handleAssign(row.proposal_id)}>
                            <i className="fas fa-user-check" /> Assign
                          </button>
                        </div>
                      )}
                      {row.assigned_reviewers && <span className="form-hint">Assigned: {row.assigned_reviewers}</span>}
                    </td>
                  )}
                </tr>
                {row.status === 'pending' && (
                  <tr>
                    <td colSpan={isManager ? 7 : 6} style={{ padding: 'var(--space-3) 24px', background: 'var(--bg-tertiary)' }}>
                      <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center', flexWrap: 'wrap' }}>
                        <input
                          className="form-input"
                          style={{ flex: '1 1 240px', minWidth: 200 }}
                          placeholder="Remarks"
                          value={decisionForms[row.proposal_id]?.remarks || ''}
                          onChange={updDecision(row.proposal_id, 'remarks')}
                        />
                        {ETHICS_DECISIONS.map(opt => {
                          const active = decisionForms[row.proposal_id]?.status === opt.key;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              className={`btn btn--sm ${active ? opt.btnClass : 'btn--ghost'}`}
                              onClick={() => {
                                setDecisionForms(f => ({ ...f, [row.proposal_id]: { ...f[row.proposal_id], status: opt.key } }));
                              }}
                            >
                              <i className={`fas ${opt.icon}`} /> {opt.label}
                            </button>
                          );
                        })}
                        <button className="btn btn--primary btn--sm" onClick={() => handleDecide(row.proposal_id)}>Submit</button>
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function Ethics() {
  const { user } = useAuth();
  const [flash, setFlash] = useState(null);
  const isReviewer = ['admin', 'coordinator', 'ethics_reviewer'].includes(user?.role);

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Ethics Review</h1>
          <p className="content__subtitle">
            {isReviewer ? 'Review submitted ethics protocols.' : 'Submit and track your proposal\'s ethics clearance.'}
          </p>
        </div>
      </div>

      {flash && <FlashMessage type={flash.type} message={flash.msg} onClose={() => setFlash(null)} />}

      {isReviewer ? <ReviewerEthicsView setFlash={setFlash} /> : <FacultyEthicsView setFlash={setFlash} />}
    </div>
  );
}
