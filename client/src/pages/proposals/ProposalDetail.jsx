import { useState, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useFetch } from '../../hooks/useFetch.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import api from '../../api/axios.js';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import FlashMessage from '../../components/ui/FlashMessage.jsx';
import LoadingSpinner from '../../components/ui/LoadingSpinner.jsx'; // kept for other uses
import AuthorPanel from '../../components/ui/AuthorPanel.jsx';
import StageStepper from '../../components/proposals/StageStepper.jsx';
import PanelSummary from '../../components/reviews/PanelSummary.jsx';
import { ProposalDetailSkeleton } from '../../components/ui/Skeleton.jsx';
import { getInitials } from '../../utils/helpers.js';
import { STATUS_ACTIONS, SUBMISSION_TYPES } from '../../utils/constants.js';

// The two type-specific review stages — a Proposal runs a Research Hearing,
// a Complete Paper an In-House Review.
const REVIEW_STAGES = ['research_hearing', 'in_house_review'];

export default function ProposalDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data, loading, error, refetch } = useFetch(`/proposals/${id}`);
  // The review panel for this submission. 403s for anyone not entitled to it,
  // which useFetch surfaces as an error and the section below simply omits.
  const { data: panelData } = useFetch(`/reviews/${id}/panel`);

  const [modal, setModal] = useState(false);
  const [action, setAction] = useState('');
  const [comments, setComments] = useState('');
  const [flash, setFlash] = useState(null);
  const [saving, setSaving] = useState(false);
  const [chatLoading, setChatLoading] = useState(false);
  const [msgLoading, setMsgLoading] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // ── Team Chat participant selection modal ──────────────────────────────────
  const [showTeamModal, setShowTeamModal] = useState(false);
  const [teamUsersList, setTeamUsersList] = useState([]);
  const [teamUsersLoading, setTeamUsersLoading] = useState(false);
  const [selectedTeamUserIds, setSelectedTeamUserIds] = useState(new Set());
  const [teamUserSearch, setTeamUserSearch] = useState('');

  const handleTeamChatClick = useCallback(async () => {
    setTeamUsersLoading(true);
    try {
      const { data: chatData } = await api.get('/chat/users');
      const users = chatData.users || [];
      setTeamUsersList(users);
      // Pre-select the proposal author if known
      const pre = new Set();
      const currentData = data; // proposal data from useFetch
      if (currentData?.proposal?.author_user_id) {
        pre.add(currentData.proposal.author_user_id);
      }
      setSelectedTeamUserIds(pre);
      setTeamUserSearch('');
      setShowTeamModal(true);
    } catch {
      setFlash({ type: 'danger', msg: 'Could not load users.' });
    } finally {
      setTeamUsersLoading(false);
    }
  }, [data]);

  const toggleTeamUser = (uid) => {
    setSelectedTeamUserIds(prev => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  };

  const confirmTeamChat = async () => {
    setChatLoading(true);
    try {
      const { data: chatData } = await api.post('/chat/conversations', {
        type: 'proposal_group',
        proposalId: id,
        participantIds: [...selectedTeamUserIds],
      });
      setShowTeamModal(false);
      navigate(`/chat?conversation=${chatData.conversation.id}`);
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Could not open team chat.' });
    } finally {
      setChatLoading(false);
    }
  };

  const openDirectMessage = useCallback(async (targetUserId) => {
    if (!targetUserId) return;
    setMsgLoading(true);
    try {
      const { data } = await api.post('/chat/conversations', { type: 'direct', targetUserId });
      navigate(`/chat?conversation=${data.conversation.id}`);
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Could not open chat.' });
    } finally {
      setMsgLoading(false);
    }
  }, [navigate]);

  if (loading) return <ProposalDetailSkeleton />;
  if (error) return <div className="alert alert--danger">{error}</div>;

  const { proposal, documents = [], progress_updates = [], reviews = [], form_options = [] } = data || {};

  // The classification sections are multi-select (migration 044), so each is
  // a list of chips rather than one value. Grouped by list_key here; the
  // server already returns them in display order.
  const optionsFor = (listKey) => form_options.filter(o => o.list_key === listKey);
  const CLASSIFICATION_PANELS = [
    { listKey: 'sdg_goal',                title: 'SUSTAINABLE DEVELOPMENT GOALS', icon: 'fa-bullseye',    prefix: 'SDG ' },
    { listKey: 'sdg_target',              title: 'SDG TARGETS',                   icon: 'fa-crosshairs',  prefix: '' },
    { listKey: 'sdg_indicator',           title: 'SDG INDICATORS',                icon: 'fa-chart-simple', prefix: '' },
    { listKey: 'cluster',                 title: 'CLUSTER',                       icon: 'fa-layer-group', prefix: '' },
    { listKey: 'priority_agenda',         title: 'PRIORITY AGENDA',               icon: 'fa-flag',        prefix: '' },
    { listKey: 'socioeconomic_objective', title: 'SOCIOECONOMIC OBJECTIVE',       icon: 'fa-globe',       prefix: '' },
  ];
  if (!proposal) return null;

  const canReview = (user?.role === 'admin' || user?.role === 'coordinator') &&
    ['submitted', 'under_review', 'approved', 'ongoing', 'rejected'].includes(proposal.status);
  const reviewStageLabel = proposal.submission_type === 'complete_paper' ? 'In-House Review' : 'Research Hearing';

  const openAction = (key) => { setAction(key); setComments(''); setModal(true); };

  const submitAction = async () => {
    if (!comments.trim()) return;
    setSaving(true);
    try {
      await api.patch(`/proposals/${id}/status`, { action, comments });
      setFlash({ type: 'success', msg: 'Status updated successfully.' });
      setModal(false);
      refetch();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to update status.' });
    } finally { setSaving(false); }
  };

  const startReview = async () => {
    setSaving(true);
    try {
      await api.patch(`/proposals/${id}/status`, { action: 'start_review' });
      setFlash({ type: 'success', msg: `Moved to ${reviewStageLabel}.` });
      refetch();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to start review.' });
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    try {
      await api.delete(`/proposals/${id}`);
      navigate('/research');
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to delete proposal.' });
    }
  };

  const handleSubmitForReview = async () => {
    setSubmitting(true);
    try {
      await api.patch(`/proposals/${id}/submit`);
      setFlash({ type: 'success', msg: 'Proposal submitted for review.' });
      refetch();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to submit proposal.' });
    } finally { setSubmitting(false); }
  };

  return (
    <div className="content animate-in">
      {flash && <FlashMessage type={flash.type} message={flash.msg} onClose={() => setFlash(null)} />}

      {/* Header */}
      <div className="content__header" style={{ flexWrap: 'wrap', gap: 'var(--space-3)' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', marginBottom: 'var(--space-2)' }}>
            <Link to="/research" className="btn btn--ghost btn--sm"><i className="fas fa-arrow-left" /> Back</Link>
            <StatusBadge status={proposal.stage} />
          </div>
          <h1 className="content__title" style={{ fontSize: 'var(--text-xl)' }}>{proposal.title}</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
            {SUBMISSION_TYPES[proposal.submission_type] || 'Proposal'}
            {proposal.cycle_year && proposal.quarter ? ` · ${proposal.cycle_year} Q${proposal.quarter}` : ''}
            {' '}· By <strong>{proposal.first_name} {proposal.last_name}</strong> · {proposal.department} · Submitted {proposal.submitted_at ? new Date(proposal.submitted_at).toLocaleDateString() : 'N/A'}
          </p>
        </div>

        <div className="content__actions" style={{ flexWrap: 'wrap' }}>
          {/* Team Chat button */}
          <button
            className="btn btn--ghost"
            onClick={handleTeamChatClick}
            disabled={chatLoading || teamUsersLoading}
            title="Open team chat for this proposal"
          >
            {(chatLoading || teamUsersLoading)
              ? <i className="fas fa-circle-notch fa-spin" />
              : <i className="fas fa-comments" />}
            {' '}Team Chat
          </button>
          {/* Direct message the proposal author (admin/coordinator only) */}
          {(user?.role === 'admin' || user?.role === 'coordinator') && proposal.author_user_id && user?.id !== proposal.author_user_id && (
            <button
              className="btn btn--ghost"
              onClick={() => openDirectMessage(proposal.author_user_id)}
              disabled={msgLoading}
              title={`Message ${proposal.first_name} ${proposal.last_name} directly`}
            >
              {msgLoading
                ? <i className="fas fa-circle-notch fa-spin" />
                : <i className="fas fa-envelope" />}
              {' '}Message
            </button>
          )}
          {/* Edit + Submit for Review — visible to owner for editable statuses */}
          {user?.instructor_id === proposal.instructor_id && ['draft', 'revision'].includes(proposal.status) && (
            <>
              <Link to={`/research/${id}/edit`} className="btn btn--ghost">
                <i className="fas fa-pen" /> Edit
              </Link>
              <button className="btn btn--primary" onClick={handleSubmitForReview} disabled={submitting}>
                {submitting
                  ? <><i className="fas fa-spinner fa-spin" /> Submitting…</>
                  : <><i className="fas fa-paper-plane" /> Submit for Review</>}
              </button>
            </>
          )}
          {canReview && proposal.stage === 'submitted' && (
            <button className="btn btn--primary" onClick={startReview} disabled={saving}>
              {saving ? <><i className="fas fa-spinner fa-spin" /> Starting…</> : <><i className="fas fa-play" /> Start {reviewStageLabel}</>}
            </button>
          )}
          {canReview && STATUS_ACTIONS.filter(a => {
            if (a.key === 'ongoing') return proposal.stage === 'approved';
            if (a.key === 'completed') return proposal.stage === 'ongoing';
            // Reopening is the one move out of a rejection — it sends the work
            // back to the proponent as a revision, not back into the queue.
            if (a.key === 'reopen') return proposal.stage === 'rejected';
            // Approving requires an actual hearing, but a submission can be
            // sent back or turned away before one is convened — matching the
            // transition table in server/constants/workflow.js.
            if (a.key === 'approve') return REVIEW_STAGES.includes(proposal.stage);
            return ['revise', 'reject'].includes(a.key) && ['submitted', ...REVIEW_STAGES].includes(proposal.stage);
          }).map(a => (
            <button key={a.key} className={`btn ${a.className}`} onClick={() => openAction(a.key)}>
              <i className={`fas ${a.icon}`} /> {a.label}
            </button>
          ))}
          {user?.role === 'admin' && (
            <button className="btn btn--danger" onClick={() => setShowDeleteConfirm(true)}><i className="fas fa-trash" /></button>
          )}
        </div>
      </div>

      <div className="card" style={{ padding: 'var(--space-5)', marginBottom: 'var(--space-5)' }}>
        <StageStepper submissionType={proposal.submission_type} stage={proposal.stage} />
      </div>

      <div className="split">
        {/* Main details */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          {/* Authors */}
          <div className="card" style={{ padding: 'var(--space-6)' }}>
            <h3 className="card__title">
              <i className="fas fa-user-friends" style={{ marginRight: 8, color: 'var(--text-muted)' }} /> Authors
            </h3>
            <div style={{ marginTop: 'var(--space-4)' }}>
              <AuthorPanel
                proposalId={proposal.id}
                readOnly={!(user?.instructor_id === proposal.instructor_id || user?.role === 'admin' || user?.role === 'coordinator')}
              />
            </div>
          </div>

          {/* Documents */}
          {documents.length > 0 && (
            <div className="card" style={{ padding: 'var(--space-6)' }}>
              <h3 className="card__title">Attached Documents</h3>
              <div style={{ marginTop: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                {documents.map(d => (
                  <a key={d.id} href={`/${d.file_path}`} target="_blank" rel="noreferrer"
                    style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', padding: 'var(--space-3)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', textDecoration: 'none', color: 'var(--text-primary)' }}>
                    <i className="fas fa-file-pdf" style={{ color: 'var(--color-danger)' }} />
                    <span style={{ flex: 1, fontSize: 'var(--text-sm)' }}>{d.file_name}</span>
                    <i className="fas fa-download" style={{ color: 'var(--text-muted)' }} />
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Review panel — the shape of the panel and, once decided, what it
              scored. The API withholds reviewer identities from anyone who is
              not a chair, so this renders anonymously for the proponent. */}
          {panelData && panelData.assigned_count > 0 && (
            <div className="card" style={{ padding: 'var(--space-6)' }}>
              <h3 className="card__title">
                <i className="fas fa-users" style={{ marginRight: 8, color: 'var(--text-muted)' }} /> Review Panel
              </h3>
              <div style={{ marginTop: 'var(--space-4)' }}>
                <PanelSummary panel={panelData} />
              </div>
            </div>
          )}

          {/* Review History */}
          {reviews.length > 0 && (
            <div className="card" style={{ padding: 'var(--space-6)' }}>
              <h3 className="card__title">Review History</h3>
              <div style={{ marginTop: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                {reviews.map(r => (
                  <div key={r.id} style={{ padding: 'var(--space-4)', borderRadius: 'var(--radius-md)', background: 'var(--bg-card-hover)', borderLeft: `3px solid ${r.decision === 'approve' ? 'var(--color-success)' : r.decision === 'reject' ? 'var(--color-danger)' : 'var(--color-warning)'}` }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 'var(--space-2)' }}>
                      <span style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{r.reviewer_name}</span>
                      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>{new Date(r.created_at).toLocaleDateString()}</span>
                    </div>
                    <p style={{ fontSize: 'var(--text-sm)', margin: 0 }}>{r.comments}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Nothing attached or reviewed yet */}
          {documents.length === 0 && reviews.length === 0 && (
            <div className="card" style={{ padding: 'var(--space-5)', display: 'flex', alignItems: 'center', gap: 'var(--space-3)', color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
              <i className="fas fa-folder-open" style={{ fontSize: '1.25rem', color: 'var(--text-disabled)' }} />
              <span>No attached documents or review history yet.</span>
            </div>
          )}
        </div>

        {/* Sidebar info */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          <div className="card" style={{ padding: 'var(--space-5)' }}>
            <h4 style={{ marginBottom: 'var(--space-4)', fontSize: 'var(--text-sm)', fontWeight: 700, color: 'var(--text-muted)' }}>DETAILS</h4>

            {/* Progress — shown as a bar rather than a bare percentage */}
            <div style={{ marginBottom: 'var(--space-4)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-sm)', marginBottom: 6 }}>
                <span style={{ color: 'var(--text-muted)' }}>Progress</span>
                <span style={{ fontWeight: 700, color: 'var(--color-primary)' }}>{proposal.progress_percent || 0}%</span>
              </div>
              <div style={{ height: 6, background: 'var(--border-color)', borderRadius: 'var(--radius-full)', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${proposal.progress_percent || 0}%`, background: 'var(--color-primary)', borderRadius: 'var(--radius-full)' }} />
              </div>
            </div>

            {/* Only rows that actually have a value — empty fields would just read "—" */}
            {[
              { label: 'Start Date', value: proposal.start_date ? new Date(proposal.start_date).toLocaleDateString() : null },
              { label: 'End Date', value: proposal.end_date ? new Date(proposal.end_date).toLocaleDateString() : null },
              ...(proposal.submission_type === 'proposal' ? [
                { label: 'Presenter', value: proposal.presenter_name },
                { label: 'Campus of Presenter', value: proposal.presenter_campus },
                { label: 'College of Presenter', value: proposal.presenter_college },
                { label: 'Proponents', value: proposal.proponents },
              ] : []),
            ].filter(item => item.value).map(item => (
              <div key={item.label} style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-3)', padding: 'var(--space-2) 0', borderBottom: '1px solid var(--border-color-subtle)', fontSize: 'var(--text-sm)' }}>
                <span style={{ color: 'var(--text-muted)', flexShrink: 0 }}>{item.label}</span>
                <span style={{ fontWeight: 500, textAlign: 'right' }}>{item.value}</span>
              </div>
            ))}
          </div>

          {/* Classification — one panel per section that has a selection.
                Long SDG target/indicator text reads better as stacked rows
                than as chips, so only the short lists get the chip treatment. */}
          {proposal.submission_type === 'proposal' && CLASSIFICATION_PANELS.map(panel => {
            const selected = optionsFor(panel.listKey);
            if (!selected.length) return null;
            const asChips = panel.listKey !== 'sdg_target' && panel.listKey !== 'sdg_indicator';
            return (
              <div key={panel.listKey} className="card" style={{ padding: 'var(--space-5)' }}>
                <h4 style={{ marginBottom: 'var(--space-4)', fontSize: 'var(--text-sm)', fontWeight: 700, color: 'var(--text-muted)' }}>
                  <i className={`fas ${panel.icon}`} style={{ marginRight: 6 }} /> {panel.title}
                </h4>
                <div style={{ display: 'flex', flexWrap: 'wrap', flexDirection: asChips ? 'row' : 'column', gap: asChips ? 6 : 'var(--space-2)' }}>
                  {selected.map(o => asChips ? (
                    <span key={o.id} style={{
                      fontSize: 'var(--text-xs)', fontWeight: 600, padding: '4px 10px',
                      borderRadius: 'var(--radius-full)', background: 'var(--color-primary-light)', color: 'var(--color-primary)',
                    }}>
                      {o.code ? `${panel.prefix}${o.code} · ` : ''}{o.label}
                    </span>
                  ) : (
                    <span key={o.id} style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                      <strong>{o.code}</strong> {o.label}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
          {/* Progress updates */}
          {progress_updates.length > 0 && (
            <div className="card" style={{ padding: 'var(--space-5)' }}>
              <h4 style={{ marginBottom: 'var(--space-4)', fontSize: 'var(--text-sm)', fontWeight: 700, color: 'var(--text-muted)' }}>PROGRESS UPDATES</h4>
              {progress_updates.slice(0, 5).map(p => (
                <div key={p.id} style={{ marginBottom: 'var(--space-3)', paddingBottom: 'var(--space-3)', borderBottom: '1px solid var(--border-color-subtle)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-xs)', marginBottom: 4 }}>
                    <span style={{ fontWeight: 600 }}>{p.milestone}</span>
                    <span style={{ color: 'var(--color-primary)', fontWeight: 700 }}>{p.percentage}%</span>
                  </div>
                  <div style={{ height: 4, background: 'var(--border-color)', borderRadius: 'var(--radius-full)' }}>
                    <div style={{ height: '100%', width: `${p.percentage}%`, background: 'var(--color-primary)', borderRadius: 'var(--radius-full)' }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Team Chat — participant selection modal */}
      <Modal
        open={showTeamModal}
        onClose={() => setShowTeamModal(false)}
        title="Select Team Chat Participants"
        footer={<>
          <button className="btn btn--ghost" onClick={() => setShowTeamModal(false)}>Cancel</button>
          <button
            className="btn btn--primary"
            onClick={confirmTeamChat}
            disabled={chatLoading || selectedTeamUserIds.size === 0}
          >
            {chatLoading ? <><i className="fas fa-circle-notch fa-spin" /> Creating…</> : <><i className="fas fa-comments" /> Open Team Chat</>}
          </button>
        </>}
      >
        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 'var(--space-4)' }}>
          Select who to include in this team chat. You are always included.
        </p>

        {/* Search */}
        <div style={{ position: 'relative', marginBottom: 'var(--space-3)' }}>
          <i className="fas fa-search" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }} />
          <input
            type="text"
            className="form-input"
            placeholder="Search users…"
            value={teamUserSearch}
            onChange={e => setTeamUserSearch(e.target.value)}
            style={{ paddingLeft: 36 }}
          />
        </div>

        {/* Selected count */}
        {selectedTeamUserIds.size > 0 && (
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-primary)', fontWeight: 600, marginBottom: 'var(--space-2)' }}>
            {selectedTeamUserIds.size} participant{selectedTeamUserIds.size !== 1 ? 's' : ''} selected
          </div>
        )}

        {/* User list */}
        <div style={{ maxHeight: 320, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
          {teamUsersList
            .filter(u => {
              const name = `${u.first_name} ${u.last_name}`.toLowerCase();
              return name.includes(teamUserSearch.toLowerCase());
            })
            .map(u => {
              const isAuthor = u.id === proposal.author_user_id;
              const isSelected = selectedTeamUserIds.has(u.id);
              const fullName = `${u.first_name} ${u.last_name}`.trim();
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => toggleTeamUser(u.id)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 12,
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    border: isSelected ? '2px solid var(--color-primary)' : '2px solid var(--border-color)',
                    background: isSelected ? 'var(--color-primary-light)' : 'var(--bg-card)',
                    cursor: 'pointer', textAlign: 'left', width: '100%',
                    transition: 'all 0.15s',
                  }}
                >
                  {/* Avatar */}
                  <div style={{
                    width: 38, height: 38, borderRadius: '50%', flexShrink: 0,
                    background: isSelected ? 'var(--color-primary)' : 'var(--bg-input)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 'var(--text-sm)', fontWeight: 700,
                    color: isSelected ? '#fff' : 'var(--text-muted)',
                    overflow: 'hidden',
                  }}>
                    {u.photo
                      ? <img src={`/uploads/photos/${u.photo}`} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      : getInitials(u.first_name, u.last_name)}
                  </div>

                  {/* Info */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}>
                      {fullName}
                      {isAuthor && (
                        <span style={{ marginLeft: 6, fontSize: 'var(--text-xs)', background: 'var(--color-primary)', color: '#fff', borderRadius: 'var(--radius-full)', padding: '1px 7px' }}>
                          Author
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', textTransform: 'capitalize' }}>{u.role}</div>
                  </div>

                  {/* Checkbox indicator */}
                  <div style={{
                    width: 20, height: 20, borderRadius: 4, border: '2px solid',
                    borderColor: isSelected ? 'var(--color-primary)' : 'var(--border-color)',
                    background: isSelected ? 'var(--color-primary)' : 'transparent',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                    {isSelected && <i className="fas fa-check" style={{ fontSize: 11, color: '#fff' }} />}
                  </div>
                </button>
              );
            })}
          {teamUsersList.filter(u => `${u.first_name} ${u.last_name}`.toLowerCase().includes(teamUserSearch.toLowerCase())).length === 0 && (
            <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 'var(--space-5)' }}>No users found.</p>
          )}
        </div>
      </Modal>

      {/* Delete confirmation */}
      <ConfirmDialog
        open={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={handleDelete}
        title="Delete this proposal?"
        message="This cannot be undone. The proposal, its documents, and its review history will be permanently removed."
        confirmText="Delete"
        danger
      />

      {/* Review Action Modal */}
      <Modal open={modal} onClose={() => setModal(false)} title={STATUS_ACTIONS.find(a => a.key === action)?.label || 'Review'}
        footer={<>
          <button className="btn btn--ghost" onClick={() => setModal(false)}>Cancel</button>
          <button className={`btn ${STATUS_ACTIONS.find(a => a.key === action)?.className}`} onClick={submitAction} disabled={saving || !comments.trim()}>
            {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : 'Confirm'}
          </button>
        </>}>
        <p style={{ marginBottom: 'var(--space-4)', color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
          Proposal: <strong>{proposal.title}</strong>
        </p>
        <div className="form-group">
          <label className="form-label">Comments / Remarks <span style={{ color: 'var(--color-danger)' }}>*</span></label>
          <textarea className="form-input form-textarea" rows={4} value={comments} onChange={e => setComments(e.target.value)}
            placeholder="Enter your review comments..." style={{ resize: 'vertical' }} />
        </div>
      </Modal>
    </div>
  );
}
