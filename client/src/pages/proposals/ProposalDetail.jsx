import { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useFetch } from '../../hooks/useFetch.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { proposalsApi } from '../../api/proposalsApi';
import { progressApi } from '../../api/progressApi';
import { chatApi } from '../../api/chatApi';
import LoadError from '../../components/ui/LoadError.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import FlashMessage from '../../components/ui/FlashMessage.jsx';
import AuthorPanel from '../../components/ui/AuthorPanel.jsx';
import StageStepper from '../../components/proposals/StageStepper.jsx';
import InHouseReviewPanel from '../../components/proposals/InHouseReviewPanel.jsx';
import ProposalFormPanel from '../../components/proposals/ProposalFormPanel.jsx';
import ResearchLinksPanel from '../../components/proposals/ResearchLinksPanel.jsx';
import LifecyclePanel from '../../components/proposals/LifecyclePanel.jsx';
import PolicyUtilizationPanel from '../../components/proposals/PolicyUtilizationPanel.jsx';
import OpportunityRatingsPanel from '../../components/proposals/OpportunityRatingsPanel.jsx';
import PanelSummary from '../../components/reviews/PanelSummary.jsx';
import MilestoneSuggestionPicker from '../../components/proposals/MilestoneSuggestionPicker.jsx';
import { FEATURES } from '../../config/features.js';
import { ProposalDetailSkeleton } from '../../components/ui/Skeleton.jsx';
import { getInitials, formatDate, formatBudget } from '../../utils/helpers.js';
import {
  STATUS_ACTIONS, SUBMISSION_TYPES, IMPLEMENTATION_STATUS, isProposalOverdue,
  TECH_TRANSFER_STAGES, COMMERCIALIZATION_STAGES, ROLE_LABELS,
} from '../../utils/constants.js';

// The two type-specific review stages
const REVIEW_STAGES = ['research_hearing', 'in_house_review'];
// At the hearing/review, or marked completed and awaiting its outcome.
const OUTCOME_STAGES = [...REVIEW_STAGES, 'review_completed'];

// Stage → hero accent colour (EVSU palette)
const STAGE_ACCENT = {
  draft:            { bg: 'rgba(120,120,110,0.1)',  border: '#78786E', label: '#78786E' },
  submitted:        { bg: 'rgba(74,109,140,0.1)',   border: '#4A6D8C', label: '#4A6D8C' },
  research_hearing: { bg: 'rgba(160,120,48,0.1)',   border: '#A07830', label: '#A07830' },
  in_house_review:  { bg: 'rgba(160,120,48,0.1)',   border: '#A07830', label: '#A07830' },
  review_completed: { bg: 'rgba(160,120,48,0.1)',   border: '#A07830', label: '#A07830' },
  deferred:         { bg: 'rgba(176,112,48,0.1)',   border: '#B07030', label: '#B07030' },
  rejected:         { bg: 'rgba(184,80,80,0.1)',    border: '#B85050', label: '#B85050' },
  suspended:        { bg: 'rgba(176,112,48,0.1)',   border: '#B07030', label: '#B07030' },
  terminated:       { bg: 'rgba(120,120,110,0.1)',  border: '#78786E', label: '#78786E' },
  revision:         { bg: 'rgba(176,112,48,0.1)',   border: '#B07030', label: '#B07030' },
  approved:         { bg: 'rgba(78,138,110,0.1)',   border: '#4E8A6E', label: '#4E8A6E' },
  ongoing:          { bg: 'rgba(74,127,160,0.1)',   border: '#4A7FA0', label: '#4A7FA0' },
  completed:        { bg: 'rgba(124,51,56,0.1)',    border: '#7C3338', label: '#7C3338' },
};

const TABS = [
  { key: 'overview',  label: 'Overview',  icon: 'fa-info-circle' },
  { key: 'documents', label: 'Documents', icon: 'fa-paperclip' },
  { key: 'reviews',   label: 'Reviews',   icon: 'fa-clipboard-check' },
  { key: 'progress',  label: 'Progress',  icon: 'fa-tasks' },
];

function pctColor(p) {
  if (p === 100) return 'var(--color-success)';
  if (p >= 75)   return 'var(--color-info)';
  if (p >= 40)   return 'var(--color-accent)';
  return 'var(--color-danger)';
}

const UPDATE_REQUEST_TEMPLATES = [
  "Kindly update your progress and milestone status for this period.",
  "What's the current update on this study?",
  "Kindly update your data analysis and quarterly progress.",
  "Please submit your milestone report and updated deliverables.",
];

export default function ProposalDetail() {
  const { id }       = useParams();
  const { user }     = useAuth();
  const navigate     = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data, loading, error, refetch } = useFetch(`/proposals/${id}`);
  const { data: panelData } = useFetch(FEATURES.evaluatorScoring ? `/reviews/${id}/panel` : null);

  const [activeTab,         setActiveTab]         = useState('overview');
  const [modal,             setModal]             = useState(false);
  const [action,            setAction]            = useState('');
  const [comments,          setComments]          = useState('');
  const [flash,             setFlash]             = useState(null);
  const [saving,            setSaving]            = useState(false);
  const [chatLoading,       setChatLoading]       = useState(false);
  const [msgLoading,        setMsgLoading]        = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [submitting,        setSubmitting]        = useState(false);

  // ── Progress Update (Authors & Reviewers) ──────────────────────────────────
  const [showProgressModal,   setShowProgressModal]   = useState(false);
  const [progressForm,        setProgressForm]        = useState({ milestone: '', percentage: '', remarks: '' });
  const [progressSaving,      setProgressSaving]      = useState(false);

  // ── Admin Request Update ───────────────────────────────────────────────────
  const [showRequestUpdateModal, setShowRequestUpdateModal] = useState(false);
  const [requestUpdateMsg,       setRequestUpdateMsg]       = useState('');
  const [requestUpdateSaving,    setRequestUpdateSaving]    = useState(false);

  // ── Team Chat ──────────────────────────────────────────────────────────────
  const [showTeamModal,        setShowTeamModal]        = useState(false);
  const [teamUsersList,        setTeamUsersList]        = useState([]);
  const [teamUsersLoading,     setTeamUsersLoading]     = useState(false);
  const [selectedTeamUserIds,  setSelectedTeamUserIds]  = useState(new Set());
  const [teamUserSearch,       setTeamUserSearch]       = useState('');

  const handleTeamChatClick = useCallback(async () => {
    setTeamUsersLoading(true);
    try {
      const { data: chatData } = await chatApi.users();
      const users = chatData.users || [];
      setTeamUsersList(users);
      const pre = new Set();
      if (data?.proposal?.author_user_id) pre.add(data.proposal.author_user_id);
      setSelectedTeamUserIds(pre);
      setTeamUserSearch('');
      setShowTeamModal(true);
    } catch {
      setFlash({ type: 'danger', msg: 'Could not load users.' });
    } finally { setTeamUsersLoading(false); }
  }, [data]);

  const toggleTeamUser = (uid) => {
    setSelectedTeamUserIds(prev => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid); else next.add(uid);
      return next;
    });
  };

  const confirmTeamChat = async () => {
    setChatLoading(true);
    try {
      const { data: chatData } = await chatApi.startGroup(id, [...selectedTeamUserIds]);
      setShowTeamModal(false);
      navigate(`/chat?conversation=${chatData.conversation.id}`);
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Could not open team chat.' });
    } finally { setChatLoading(false); }
  };

  const openDirectMessage = useCallback(async (targetUserId) => {
    if (!targetUserId) return;
    setMsgLoading(true);
    try {
      const { data: d } = await chatApi.startDirect(targetUserId);
      navigate(`/chat?conversation=${d.conversation.id}`);
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Could not open chat.' });
    } finally { setMsgLoading(false); }
  }, [navigate]);

  const {
    proposal, documents = [], progress_updates = [], reviews = [], form_options = [],
    presenter_entries = [], co_author_entries = [], outcome_links = {},
    authors = [],
  } = data || {};

  const canReview = Boolean(
    (user?.role === 'admin' || user?.role === 'coordinator') &&
    proposal &&
    ['submitted', 'under_review', 'approved', 'ongoing', 'rejected', 'suspended'].includes(proposal.status)
  );
  const isPaper = proposal?.submission_type === 'complete_paper';
  const actionLabel = (a) => (isPaper && a?.paperLabel) || a?.label;
  const reviewStageLabel = proposal?.submission_type === 'complete_paper' ? 'In-House Review' : 'Research Hearing';
  const isOwner = Boolean(proposal && Number(user?.instructor_id) === Number(proposal.instructor_id));
  const userInstructorId = user?.instructor_id ? Number(user.instructor_id) : null;
  const userEmail = user?.email?.trim().toLowerCase();
  const isCoAuthor = Boolean(proposal && !isOwner && (
    (userInstructorId && (
      authors?.some(a => Number(a.instructor_id) === userInstructorId) ||
      co_author_entries?.some(c => Number(c.instructor_id) === userInstructorId)
    )) ||
    (userEmail && authors?.some(a => a.email && a.email.trim().toLowerCase() === userEmail))
  ));
  const isAuthor = isOwner || isCoAuthor;
  const accent        = STAGE_ACCENT[proposal?.stage] || STAGE_ACCENT.draft;
  const progress      = Number(proposal?.progress_percent) || 0;
  const progressColor = progress === 100
    ? 'var(--color-success)'
    : progress >= 60 ? 'var(--color-primary)' : 'var(--color-warning)';
  const isCompleted = Boolean(
    proposal && (
      proposal.stage === 'completed' ||
      proposal.status === 'completed' ||
      proposal.submission_type === 'complete_paper' ||
      progress >= 100
    )
  );

  // ── Progress modal opener (memoized callback) ──────────────────────────────
  const openProgressModal = useCallback(() => {
    setProgressForm({
      milestone: '',
      percentage: proposal?.progress_percent || 0,
      remarks: '',
    });
    setShowProgressModal(true);
  }, [proposal?.progress_percent]);

  // ── Automatically open progress modal if navigated with ?action=log-progress (Authors)
  // or request update modal if navigated with ?action=request-update (Admins/Reviewers)
  // NOTE: All hooks MUST be declared before any early returns (Rules of Hooks).
  useEffect(() => {
    const actionParam = searchParams.get('action');
    const tabParam = searchParams.get('tab');
    if (tabParam && ['overview', 'documents', 'reviews', 'progress'].includes(tabParam)) {
      setActiveTab(tabParam);
    }
    if (actionParam === 'log-progress' && proposal && !isCompleted && isAuthor) {
      setActiveTab('progress');
      openProgressModal();
      setSearchParams(prev => {
        const next = new URLSearchParams(prev);
        next.delete('action');
        return next;
      }, { replace: true });
    }
    if (actionParam === 'request-update' && proposal && !isCompleted && canReview) {
      openRequestUpdateModal();
      setSearchParams(prev => {
        const next = new URLSearchParams(prev);
        next.delete('action');
        return next;
      }, { replace: true });
    }
  }, [searchParams, proposal, isCompleted, isAuthor, canReview, openProgressModal, setSearchParams]);

  // ── Early returns ──────────────────────────────────────────────────────────
  if (loading) return <ProposalDetailSkeleton />;
  if (error)   return <LoadError message={error} onRetry={refetch} />;
  if (!proposal) return null;

  // ── Overdue detection ──────────────────────────────────────────────────────
  const now        = new Date();
  const endDate    = proposal.end_date ? new Date(proposal.end_date) : null;
  const isOverdue  = isProposalOverdue(proposal);
  const daysOverdue = isOverdue
    ? Math.floor((now - endDate) / (1000 * 60 * 60 * 24))
    : 0;

  const tabBadge = {
    documents: documents.length     || null,
    reviews:   reviews.length       || null,
    progress:  progress_updates.length || null,
  };

  // ── Overdue badge label for hero ───────────────────────────────────────────
  const overdueBadge = isOverdue ? (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      fontSize: 'var(--text-xs)', fontWeight: 700,
      padding: '3px 9px', borderRadius: 'var(--radius-full)',
      background: 'var(--color-danger-light)',
      color: 'var(--color-danger)',
      border: '1px solid rgba(184,80,80,0.3)',
    }}>
      <i className="fas fa-clock" />
      Overdue {daysOverdue}d
    </span>
  ) : null;

  // ── Action handlers ────────────────────────────────────────────────────────
  const openAction = (key) => { setAction(key); setComments(''); setModal(true); };

  const submitAction = async () => {
    if (!comments.trim()) return;
    setSaving(true);
    try {
      await proposalsApi.changeStatus(id, action, comments);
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
      await proposalsApi.changeStatus(id, 'start_review');
      setFlash({ type: 'success', msg: `Moved to ${reviewStageLabel}.` });
      refetch();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to start review.' });
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    try {
      await proposalsApi.remove(id);
      navigate('/research');
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to delete.' });
    }
  };

  const handleSubmitForReview = async () => {
    setSubmitting(true);
    try {
      await proposalsApi.submit(id);
      setFlash({ type: 'success', msg: 'Proposal submitted for review.' });
      refetch();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to submit.' });
    } finally { setSubmitting(false); }
  };

  const handleProgressSubmit = async (e) => {
    e?.preventDefault?.();
    if (!progressForm.milestone.trim()) {
      setFlash({ type: 'danger', msg: 'Milestone name is required.' });
      return;
    }
    setProgressSaving(true);
    try {
      await progressApi.add({
        proposal_id: proposal.id,
        milestone: progressForm.milestone.trim(),
        percentage: Number(progressForm.percentage) || 0,
        remarks: progressForm.remarks.trim(),
      });
      setFlash({
        type: 'success',
        msg: 'Progress update logged successfully! Notifications sent to research team and administrators.',
      });
      setShowProgressModal(false);
      refetch();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to save progress update.' });
    } finally {
      setProgressSaving(false);
    }
  };

  const openRequestUpdateModal = () => {
    setRequestUpdateMsg('Kindly update your research progress and milestone status.');
    setShowRequestUpdateModal(true);
  };

  const handleSendUpdateRequest = async () => {
    if (!requestUpdateMsg.trim()) return;
    setRequestUpdateSaving(true);
    try {
      const res = await proposalsApi.requestUpdate(id, { message: requestUpdateMsg.trim() });
      setFlash({
        type: 'success',
        msg: res.data?.message || 'Update request sent to research authors successfully.',
      });
      setShowRequestUpdateModal(false);
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to send update request.' });
    } finally {
      setRequestUpdateSaving(false);
    }
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="content animate-in" style={{ paddingTop: 0 }}>

      {/* Flash */}
      {flash && (
        <div style={{ position: 'sticky', top: 0, zIndex: 50, marginBottom: 'var(--space-4)' }}>
          <FlashMessage type={flash.type} message={flash.msg} onClose={() => setFlash(null)} />
        </div>
      )}

      {/* ── Hero Header ────────────────────────────────────────────────────── */}
      <div style={{
        background: `linear-gradient(135deg, ${accent.bg} 0%, var(--bg-body) 100%)`,
        borderBottom: `3px solid ${accent.border}`,
        padding: 'var(--space-5) var(--content-pad-x) var(--space-6)',
        marginBottom: 'var(--space-5)',
        marginLeft:  'calc(-1 * var(--content-pad-x))',
        marginRight: 'calc(-1 * var(--content-pad-x))',
        marginTop: 0,
      }}>
        {/* Breadcrumb */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBottom: 'var(--space-4)', fontSize: 'var(--text-sm)' }}>
          <Link to="/research" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)', textDecoration: 'none', fontWeight: 500, transition: 'color var(--transition-fast)' }}
            onMouseEnter={e => e.currentTarget.style.color = accent.label}
            onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
          >
            <i className="fas fa-arrow-left" style={{ fontSize: '0.72rem' }} />
            Research
          </Link>
          <i className="fas fa-chevron-right" style={{ fontSize: '0.62rem', color: 'var(--text-disabled)' }} />
          <span style={{ color: 'var(--text-muted)' }}>{SUBMISSION_TYPES[proposal.submission_type] || 'Proposal'}</span>
        </div>

        {/* Title row */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--space-5)', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            {/* Badges */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', marginBottom: 'var(--space-3)', flexWrap: 'wrap' }}>
              <StatusBadge kind="stage" status={proposal.stage} submissionType={proposal.submission_type} />
              {overdueBadge}
              {isOwner && (
                <span style={{
                  fontSize: 'var(--text-xs)', fontWeight: 700, padding: '3px 9px', borderRadius: 'var(--radius-full)',
                  background: 'rgba(14, 165, 233, 0.15)', color: '#0284c7', border: '1px solid rgba(14, 165, 233, 0.3)',
                  display: 'inline-flex', alignItems: 'center', gap: 4,
                }}>
                  <i className="fas fa-user" /> Lead Author (You)
                </span>
              )}
              {isCoAuthor && (
                <span style={{
                  fontSize: 'var(--text-xs)', fontWeight: 700, padding: '3px 9px', borderRadius: 'var(--radius-full)',
                  background: 'rgba(14, 165, 233, 0.15)', color: '#0284c7', border: '1px solid rgba(14, 165, 233, 0.3)',
                  display: 'inline-flex', alignItems: 'center', gap: 4,
                }} title="You are tagged as a co-author on this research.">
                  <i className="fas fa-user-plus" /> Co-Author (You)
                </span>
              )}
              {proposal.reference_code && (
                <span style={{ fontSize: 'var(--text-xs)', fontFamily: 'var(--font-mono)', fontWeight: 600, padding: '3px 8px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-card)', border: '1px solid var(--border-color)', color: 'var(--text-muted)' }}>
                  {proposal.reference_code}
                </span>
              )}
            </div>

            {/* Title */}
            <h1 style={{ fontSize: 'clamp(1.1rem, 1.5vw + 0.8rem, 1.5rem)', fontFamily: 'var(--font-heading)', fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.3, marginBottom: 'var(--space-3)', maxWidth: '72ch' }}>
              {proposal.title}
            </h1>

            {/* Meta pills */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-4)', fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <i className="fas fa-user-circle" style={{ color: accent.label }} />
                <Link to={`/faculty/${proposal.faculty_id}`} style={{ color: 'var(--text-secondary)', fontWeight: 600, textDecoration: 'none', transition: 'color var(--transition-fast)' }}
                  onMouseEnter={e => e.currentTarget.style.color = accent.label}
                  onMouseLeave={e => e.currentTarget.style.color = 'var(--text-secondary)'}
                >
                  {proposal.first_name} {proposal.last_name}
                </Link>
                {isOwner && (
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0284c7', background: 'rgba(14,165,233,0.12)', padding: '1px 6px', borderRadius: 4 }}>
                    You
                  </span>
                )}
                {isCoAuthor && (
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>(Lead Author)</span>
                )}
              </span>
              {proposal.department && (
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <i className="fas fa-building" />{proposal.department}
                </span>
              )}
              {proposal.cycle_year && (
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <i className="fas fa-calendar" />
                  {proposal.cycle_year}{proposal.quarter ? ` · Q${proposal.quarter}` : ''}
                </span>
              )}
              {proposal.submitted_at && (
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <i className="fas fa-paper-plane" />
                  Submitted {formatDate(proposal.submitted_at)}
                </span>
              )}
            </div>
          </div>

          {/* Action buttons */}
          <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', alignItems: 'center', flexShrink: 0 }}>
            {FEATURES.chat && (
            <button className="btn btn--ghost btn--sm" onClick={handleTeamChatClick} disabled={chatLoading || teamUsersLoading}>
              {(chatLoading || teamUsersLoading) ? <i className="fas fa-circle-notch fa-spin" /> : <i className="fas fa-comments" />}
              {' '}Team Chat
            </button>
            )}

            {FEATURES.chat && proposal.author_user_id && user?.id !== proposal.author_user_id && (
              <button className="btn btn--ghost btn--sm" onClick={() => openDirectMessage(proposal.author_user_id)} disabled={msgLoading}>
                {msgLoading ? <i className="fas fa-circle-notch fa-spin" /> : <i className="fas fa-comment-dots" />}
                {' '}Message Author
              </button>
            )}

            {isAuthor && ['draft', 'revision'].includes(proposal.status) && (
              <>
                <Link to={`/research/${id}/edit`} className="btn btn--ghost btn--sm">
                  <i className="fas fa-pen" /> Edit
                </Link>
                <button className="btn btn--primary btn--sm" onClick={handleSubmitForReview} disabled={submitting}>
                  {submitting ? <><i className="fas fa-spinner fa-spin" /> Submitting…</> : <><i className="fas fa-paper-plane" /> Submit for Review</>}
                </button>
              </>
            )}

            {/* Log Progress for Lead & Co-Authors — only for active proposals, not completed research */}
            {!isCompleted && isAuthor && ['approved', 'ongoing', 'under_review'].includes(proposal.status) && (
              <button
                className="btn btn--primary btn--sm"
                onClick={openProgressModal}
                title="Log a milestone or update research progress"
              >
                <i className="fas fa-chart-line" /> Log Progress
              </button>
            )}

            {/* Request Progress Update for Admins & Reviewers — only for active proposals */}
            {!isCompleted && canReview && ['submitted', 'under_review', 'approved', 'ongoing', 'revision'].includes(proposal.status) && (
              <button
                className="btn btn--outline btn--sm"
                onClick={openRequestUpdateModal}
                style={{ borderColor: 'var(--color-primary)', color: 'var(--color-primary)' }}
                title="Ask the research authors to provide a progress update"
              >
                <i className="fas fa-bullhorn" /> Request Update
              </button>
            )}

            {canReview && proposal.stage === 'submitted' && (
              <button className="btn btn--primary btn--sm" onClick={startReview} disabled={saving}>
                {saving ? <><i className="fas fa-spinner fa-spin" /> Starting…</> : <><i className="fas fa-play" /> Start {reviewStageLabel}</>}
              </button>
            )}

            {canReview && STATUS_ACTIONS.filter(a => {
              switch (a.key) {
                case 'complete_review': return REVIEW_STAGES.includes(proposal.stage);
                case 'approve':         return OUTCOME_STAGES.includes(proposal.stage);
                case 'defer':           return !isPaper && OUTCOME_STAGES.includes(proposal.stage);
                case 'revise':
                case 'reject':          return ['submitted', ...OUTCOME_STAGES].includes(proposal.stage);
                case 'reopen':          return proposal.stage === 'rejected';
                case 'ongoing':         return proposal.stage === 'approved';
                case 'completed':       return proposal.stage === 'ongoing';
                case 'suspend':         return proposal.stage === 'ongoing';
                case 'resume':          return proposal.stage === 'suspended';
                case 'terminate':       return ['approved', 'ongoing', 'suspended'].includes(proposal.stage);
                default:                return false;
              }
            }).map(a => (
              <button key={a.key} className={`btn ${a.className} btn--sm`} onClick={() => openAction(a.key)}>
                <i className={`fas ${a.icon}`} /> {actionLabel(a)}
              </button>
            ))}

            {canReview && proposal.stage === 'deferred' && (
              <button className="btn btn--primary btn--sm" onClick={startReview} disabled={saving}>
                <i className="fas fa-play" /> Hear Again
              </button>
            )}

            {user?.role === 'admin' && (
              <button className="btn btn--danger btn--sm" onClick={() => setShowDeleteConfirm(true)} title="Delete">
                <i className="fas fa-trash" />
              </button>
            )}
          </div>
        </div>

        {/* Stage stepper */}
        <div style={{ marginTop: 'var(--space-5)' }}>
          <StageStepper submissionType={proposal.submission_type} stage={proposal.stage} />
          {IMPLEMENTATION_STATUS[proposal.implementation_status] && proposal.submission_type === 'proposal' && (
            <div style={{ marginTop: 'var(--space-2)', fontSize: 'var(--text-sm)' }}>
              <span style={{ color: 'var(--text-muted)' }}>Implementation: </span>
              <strong style={{ color: IMPLEMENTATION_STATUS[proposal.implementation_status].tone === 'muted'
                ? 'var(--text-muted)' : `var(--color-${IMPLEMENTATION_STATUS[proposal.implementation_status].tone})` }}>
                {IMPLEMENTATION_STATUS[proposal.implementation_status].label}
              </strong>
            </div>
          )}
        </div>

        {/* Overdue banner */}
        {isOverdue && (
          <div style={{
            marginTop: 'var(--space-3)',
            display: 'flex', alignItems: 'center', gap: 'var(--space-3)',
            padding: 'var(--space-3) var(--space-4)',
            borderRadius: 'var(--radius-md)',
            background: 'var(--color-danger-light)',
            border: '1px solid rgba(184,80,80,0.35)',
          }}>
            <i className="fas fa-triangle-exclamation" style={{ color: 'var(--color-danger)', fontSize: '1rem', flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)', color: 'var(--color-danger)' }}>
                This study is overdue by {daysOverdue} day{daysOverdue !== 1 ? 's' : ''}
              </div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                The scheduled end date was {new Date(proposal.end_date).toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' })}.
                {proposal.stage === 'approved' ? ' This proposal was approved but has not been marked as ongoing.' : ' Please update the progress or mark it as completed.'}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Two-column layout ────────────────────────────────────────────────── */}
      <div className="split" style={{ gap: 'var(--space-5)' }}>

        {/* ── LEFT: Tabbed body ──────────────────────────────────────────────── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)', minWidth: 0 }}>

          {/* Tab bar */}
          <div style={{ display: 'flex', gap: 4, borderBottom: '2px solid var(--border-color)', overflowX: 'auto' }}>
            {TABS.map(tab => {
              const badge    = tabBadge[tab.key];
              const isActive = activeTab === tab.key;
              return (
                <button key={tab.key} onClick={() => setActiveTab(tab.key)} style={{
                  display: 'inline-flex', alignItems: 'center', gap: 7,
                  padding: '10px 16px', border: 'none', background: 'none', cursor: 'pointer',
                  fontSize: 'var(--text-sm)', fontWeight: isActive ? 700 : 500,
                  color: isActive ? accent.label : 'var(--text-muted)',
                  borderBottom: `2px solid ${isActive ? accent.border : 'transparent'}`,
                  marginBottom: -2, whiteSpace: 'nowrap',
                  transition: 'color var(--transition-fast), border-color var(--transition-fast)',
                }}>
                  <i className={`fas ${tab.icon}`} style={{ fontSize: '0.78rem' }} />
                  {tab.label}
                  {badge > 0 && (
                    <span style={{
                      fontSize: '0.67rem', fontWeight: 700, minWidth: 18, textAlign: 'center',
                      padding: '1px 6px', borderRadius: 'var(--radius-full)',
                      background: isActive ? accent.border : 'var(--border-color)',
                      color: isActive ? '#fff' : 'var(--text-muted)',
                    }}>{badge}</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* ── Overview ──────────────────────────────────────────────────── */}
          {activeTab === 'overview' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>

              {/* Where the whole project stands on every track (domain/lifecycle.js) */}
              <LifecyclePanel proposalId={proposal.id} />

              {/* Authors card */}
              <div className="card" style={{ padding: 'var(--space-6)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 'var(--space-5)' }}>
                  <div style={{ width: 34, height: 34, borderRadius: 'var(--radius-md)', background: 'var(--color-primary-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <i className="fas fa-user-friends" style={{ color: 'var(--color-primary)', fontSize: '0.9rem' }} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 'var(--text-base)', color: 'var(--text-primary)' }}>Authors</div>
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Research team members</div>
                  </div>
                </div>
                <AuthorPanel proposalId={proposal.id} readOnly={!(isAuthor || user?.role === 'admin' || user?.role === 'coordinator')} />
              </div>

              {/* The In-House Review form's own answers — complete papers only */}
              <InHouseReviewPanel
                proposal={proposal}
                presenterEntries={presenter_entries}
                coAuthorEntries={co_author_entries}
              />

              <ResearchLinksPanel proposalId={proposal.id} />

              <PolicyUtilizationPanel proposalId={proposal.id} />

              {/* The R&D Proposal form's own answers — proposals only */}
              <ProposalFormPanel
                proposal={proposal}
                documents={documents}
                formOptions={form_options}
              />

              {/* Review Panel */}
              {panelData && panelData.assigned_count > 0 && (
                <div className="card" style={{ padding: 'var(--space-6)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 'var(--space-5)' }}>
                    <div style={{ width: 34, height: 34, borderRadius: 'var(--radius-md)', background: 'var(--color-secondary-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <i className="fas fa-users" style={{ color: 'var(--color-secondary)', fontSize: '0.9rem' }} />
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 'var(--text-base)', color: 'var(--text-primary)' }}>Review Panel</div>
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                        {panelData.assigned_count} reviewer{panelData.assigned_count !== 1 ? 's' : ''} assigned
                      </div>
                    </div>
                  </div>
                  <PanelSummary panel={panelData} />
                </div>
              )}
            </div>
          )}

          {/* ── Documents ────────────────────────────────────────────────── */}
          {activeTab === 'documents' && (
            <div className="card" style={{ padding: 'var(--space-6)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 'var(--space-5)' }}>
                <div style={{ width: 34, height: 34, borderRadius: 'var(--radius-md)', background: 'var(--color-danger-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <i className="fas fa-paperclip" style={{ color: 'var(--color-danger)', fontSize: '0.9rem' }} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 'var(--text-base)', color: 'var(--text-primary)' }}>Attached Documents</div>
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>{documents.length} file{documents.length !== 1 ? 's' : ''}</div>
                </div>
              </div>

              {documents.length === 0 ? (
                <EmptyState icon="fa-folder-open" title="No documents yet" body="Documents submitted with this proposal will appear here." />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                  {documents.map(d => {
                    const ext = d.file_name?.split('.').pop().toLowerCase();
                    const isPdf = ext === 'pdf';
                    const isDoc = ext === 'doc' || ext === 'docx';
                    const isExcel = ext === 'xls' || ext === 'xlsx';
                    const icon = isPdf ? 'fa-file-pdf' : isDoc ? 'fa-file-word' : isExcel ? 'fa-file-excel' : 'fa-file';
                    const iconColor = isPdf ? 'var(--color-danger)' : isDoc ? '#3b82f6' : isExcel ? '#16a34a' : 'var(--text-muted)';
                    const fileUrl = d.file_path?.startsWith('/') ? d.file_path : `/${d.file_path}`;

                    return (
                      <div
                        key={d.id}
                        style={{
                          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                          gap: 'var(--space-3)', padding: 'var(--space-3) var(--space-4)',
                          borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)',
                          color: 'var(--text-primary)', background: 'var(--bg-input)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', minWidth: 0, flex: 1 }}>
                          <i className={`fas ${icon}`} style={{ color: iconColor, fontSize: '1.25rem', flexShrink: 0 }} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600, wordBreak: 'break-word' }}>
                              {d.file_name}
                            </div>
                            {d.file_size > 0 && (
                              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                                {d.file_size >= 1048576 ? `${(d.file_size / 1048576).toFixed(1)} MB` : `${Math.round(d.file_size / 1024)} KB`}
                              </div>
                            )}
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                          <a
                            href={fileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn--ghost btn--sm"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                            title={`View ${d.file_name}`}
                          >
                            <i className="fas fa-eye" />
                            <span>View</span>
                          </a>
                          <a
                            href={fileUrl}
                            download={d.file_name}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn--outline btn--sm"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 5, borderColor: 'var(--color-primary)', color: 'var(--color-primary)' }}
                            title={`Download ${d.file_name}`}
                          >
                            <i className="fas fa-download" />
                            <span>Download</span>
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ── Reviews ──────────────────────────────────────────────────── */}
          {activeTab === 'reviews' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              {reviews.length === 0 ? (
                <div className="card" style={{ padding: 'var(--space-6)' }}>
                  <EmptyState icon="fa-clipboard-list" title="No reviews yet" body="Panel reviews and decisions will appear here once the review process begins." />
                </div>
              ) : reviews.map(r => {
                const dc = r.decision === 'approve' ? 'var(--color-success)' : 'var(--color-warning)';
                const db = r.decision === 'approve' ? 'var(--color-success-light)' : 'var(--color-warning-light)';
                return (
                  <div key={r.id} className="card" style={{ padding: 'var(--space-5)', borderLeft: `4px solid ${dc}` }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 'var(--space-3)', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                        <div style={{ width: 34, height: 34, borderRadius: '50%', background: `${dc}20`, border: `2px solid ${dc}44`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <i className="fas fa-user" style={{ color: dc, fontSize: '0.8rem' }} />
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}>{r.reviewer_name || 'Anonymous Reviewer'}</div>
                          {r.total_score != null && <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Score: <strong style={{ color: dc }}>{r.total_score}</strong></div>}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexShrink: 0 }}>
                        <span style={{ fontSize: 'var(--text-xs)', fontWeight: 700, padding: '3px 10px', borderRadius: 'var(--radius-full)', background: db, color: dc, border: `1px solid ${dc}44`, textTransform: 'capitalize' }}>{r.decision || 'Pending'}</span>
                        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>{formatDate(r.created_at)}</span>
                      </div>
                    </div>
                    {r.comments && (
                      <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6, padding: 'var(--space-3)', borderRadius: 'var(--radius-sm)', background: 'var(--bg-input)', borderLeft: `3px solid ${dc}55` }}>
                        {r.comments}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* ── Progress ─────────────────────────────────────────────────── */}
          {activeTab === 'progress' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              {/* Progress Summary & Action Header Card */}
              <div className="card" style={{ padding: 'var(--space-5)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <h3 style={{ margin: 0, fontSize: 'var(--text-lg)', fontWeight: 700, color: 'var(--text-primary)' }}>Research Progress & Milestones</h3>
                      <span style={{ fontSize: '1.25rem', fontWeight: 800, color: progressColor }}>{progress}%</span>
                    </div>
                    <p style={{ margin: '4px 0 0', fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                      Track implementation milestones, deliverables, and notify administrators and research team members.
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', alignItems: 'center' }}>
                    {isCompleted && (
                      <span className="badge badge--success" style={{ padding: '6px 12px', fontSize: 'var(--text-xs)', fontWeight: 600 }}>
                        <i className="fas fa-check-circle" /> Research Completed (100%)
                      </span>
                    )}
                    {!isCompleted && canReview && (
                      <button className="btn btn--outline btn--sm" onClick={openRequestUpdateModal} style={{ borderColor: 'var(--color-primary)', color: 'var(--color-primary)' }}>
                        <i className="fas fa-bullhorn" /> Request Update
                      </button>
                    )}
                    {!isCompleted && isAuthor && (
                      <button className="btn btn--primary btn--sm" onClick={openProgressModal}>
                        <i className="fas fa-plus-circle" /> Log Progress Update
                      </button>
                    )}
                  </div>
                </div>

                <div style={{ marginTop: 'var(--space-4)', height: 8, background: 'var(--border-color)', borderRadius: 'var(--radius-full)', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${progress}%`, background: progressColor, borderRadius: 'var(--radius-full)', transition: 'width 0.6s ease' }} />
                </div>
              </div>

              {progress_updates.length === 0 ? (
                <div className="card" style={{ padding: 'var(--space-8)', textAlign: 'center' }}>
                  <EmptyState
                    icon={isCompleted ? "fa-check-circle" : "fa-chart-line"}
                    title={isCompleted ? "Research Completed" : "No progress updates yet"}
                    body={isCompleted ? "This research is already marked complete. Progress updates are only recorded during active proposal implementation." : "Milestone updates will appear here as the research progresses."}
                  />
                  {!isCompleted && canReview && (
                    <button className="btn btn--outline btn--sm" onClick={openRequestUpdateModal} style={{ marginTop: 'var(--space-3)', borderColor: 'var(--color-primary)', color: 'var(--color-primary)' }}>
                      <i className="fas fa-bullhorn" /> Request Update
                    </button>
                  )}
                  {!isCompleted && isAuthor && (
                    <button className="btn btn--primary btn--sm" onClick={openProgressModal} style={{ marginTop: 'var(--space-3)' }}>
                      <i className="fas fa-plus-circle" /> Log First Milestone
                    </button>
                  )}
                </div>
              ) : progress_updates.map((p, idx) => {
                const pct    = Number(p.percentage) || 0;
                const pColor = pct === 100 ? 'var(--color-success)' : pct >= 50 ? 'var(--color-primary)' : 'var(--color-warning)';
                return (
                  <div key={p.id} className="card" style={{ padding: 'var(--space-5)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 'var(--space-3)' }}>
                      <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'flex-start' }}>
                        <div style={{ width: 28, height: 28, borderRadius: '50%', background: `${pColor}22`, border: `2px solid ${pColor}55`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 2 }}>
                          <span style={{ fontSize: '0.67rem', fontWeight: 800, color: pColor }}>{progress_updates.length - idx}</span>
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)', color: 'var(--text-primary)', marginBottom: 3 }}>{p.milestone}</div>
                          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>{formatDate(p.created_at)}</div>
                        </div>
                      </div>
                      <span style={{ fontSize: '1.25rem', fontWeight: 800, color: pColor, fontFamily: 'var(--font-heading)', flexShrink: 0 }}>{pct}%</span>
                    </div>
                    <div style={{ height: 6, background: 'var(--border-color)', borderRadius: 'var(--radius-full)', overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${pct}%`, background: pColor, borderRadius: 'var(--radius-full)', transition: 'width 0.5s ease' }} />
                    </div>
                    {p.remarks && <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', margin: 0, marginTop: 12 }}>{p.remarks}</p>}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── RIGHT: Sidebar ────────────────────────────────────────────────── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>

          {/* Details card */}
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: 'var(--space-4) var(--space-5)', borderBottom: '1px solid var(--border-color)', background: `linear-gradient(135deg, ${accent.bg}, transparent)` }}>
              <div style={{ fontWeight: 700, fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Details</div>
            </div>

            {/* Progress bar */}
            <div style={{ padding: 'var(--space-4) var(--space-5)', borderBottom: '1px solid var(--border-color-subtle)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Progress</span>
                <span style={{ fontSize: '1.1rem', fontWeight: 800, color: progressColor, fontFamily: 'var(--font-heading)' }}>{progress}%</span>
              </div>
              <div style={{ height: 8, background: 'var(--border-color)', borderRadius: 'var(--radius-full)', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${progress}%`, background: progressColor, borderRadius: 'var(--radius-full)', transition: 'width 0.7s ease' }} />
              </div>
            </div>

            {/* Rows */}
            <div style={{ padding: 'var(--space-2) 0' }}>
              {[
                { icon: 'fa-tag',                 label: 'Type',       value: SUBMISSION_TYPES[proposal.submission_type] },
                { icon: 'fa-calendar-day',        label: 'Start Date', value: proposal.start_date ? formatDate(proposal.start_date) : null },
                { icon: 'fa-calendar-check',      label: 'End Date',   value: proposal.end_date   ? formatDate(proposal.end_date)   : null },
                { icon: 'fa-wallet',              label: 'Budget',     value: proposal.budget ? formatBudget(proposal.budget) : null },
                // Presenter name, campus, college and proponents are a section of
                // the Proposal form, so ProposalFormPanel shows them for that
                // track. The paper form has no such section — campus stays here.
                ...(proposal.submission_type === 'proposal' ? [] : [
                  { icon: 'fa-map-marker-alt', label: 'Campus', value: proposal.presenter_campus || null },
                ]),
              ].filter(r => r.value).map(row => (
                <div key={row.label} style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-3)', padding: 'var(--space-2) var(--space-5)', fontSize: 'var(--text-sm)', transition: 'background var(--transition-fast)' }}
                  onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-input)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  <i className={`fas ${row.icon}`} style={{ color: accent.label, fontSize: '0.72rem', marginTop: 4, width: 14, flexShrink: 0, textAlign: 'center' }} />
                  <span style={{ color: 'var(--text-muted)', flexShrink: 0, minWidth: 76 }}>{row.label}</span>
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)', flex: 1, textAlign: 'right', wordBreak: 'break-word' }}>{row.value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* ── Research Opportunities (migration 083) — replaces the three
               yes/no potential tags, which now follow ORME's official rating ── */}
          <OpportunityRatingsPanel proposalId={proposal.id} onError={msg => setFlash({ type: 'danger', msg })} />

          {/* ── Post-completion cross-links (Published / Policy / Tech Transfer) ── */}
          {(proposal.stage === 'completed' || !!proposal.is_published_study) && (
            <JourneyTimeline
              proposal={proposal}
              isPublished={!!proposal.is_published_study}
              userRole={user?.role}
              outcomeLinks={outcome_links}
            />
          )}

          {/* Recent milestones */}
          {progress_updates.length > 0 && (
            <div className="card" style={{ padding: 'var(--space-4) var(--space-5)' }}>
              <div style={{ fontWeight: 700, fontSize: 'var(--text-xs)', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 'var(--space-4)' }}>
                Recent Milestones
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                {progress_updates.slice(0, 4).map(p => {
                  const pct    = Number(p.percentage) || 0;
                  const pColor = pct === 100 ? 'var(--color-success)' : pct >= 50 ? 'var(--color-primary)' : 'var(--color-warning)';
                  return (
                    <div key={p.id}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-xs)', marginBottom: 4 }}>
                        <span style={{ fontWeight: 600, color: 'var(--text-primary)', flex: 1, marginRight: 8, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.milestone}</span>
                        <span style={{ color: pColor, fontWeight: 700, flexShrink: 0 }}>{pct}%</span>
                      </div>
                      <div style={{ height: 4, background: 'var(--border-color)', borderRadius: 'var(--radius-full)', overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${pct}%`, background: pColor, borderRadius: 'var(--radius-full)' }} />
                      </div>
                    </div>
                  );
                })}
              </div>
              {progress_updates.length > 4 && (
                <button className="btn btn--ghost" style={{ width: '100%', marginTop: 'var(--space-3)', fontSize: 'var(--text-xs)' }} onClick={() => setActiveTab('progress')}>
                  View all {progress_updates.length} updates
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── Team Chat modal ──────────────────────────────────────────────────── */}
      <Modal open={showTeamModal} onClose={() => setShowTeamModal(false)} title="Select Team Chat Participants"
        footer={<>
          <button className="btn btn--ghost" onClick={() => setShowTeamModal(false)}>Cancel</button>
          <button className="btn btn--primary" onClick={confirmTeamChat} disabled={chatLoading || selectedTeamUserIds.size === 0}>
            {chatLoading ? <><i className="fas fa-circle-notch fa-spin" /> Creating…</> : <><i className="fas fa-comments" /> Open Team Chat</>}
          </button>
        </>}
      >
        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 'var(--space-4)' }}>
          Select who to include in this team chat. You are always included.
        </p>
        <div style={{ position: 'relative', marginBottom: 'var(--space-3)' }}>
          <i className="fas fa-search" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }} />
          <input type="text" className="form-input" placeholder="Search users…" value={teamUserSearch}
            onChange={e => setTeamUserSearch(e.target.value)} style={{ paddingLeft: 36 }} />
        </div>
        {selectedTeamUserIds.size > 0 && (
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-primary)', fontWeight: 600, marginBottom: 'var(--space-2)' }}>
            {selectedTeamUserIds.size} participant{selectedTeamUserIds.size !== 1 ? 's' : ''} selected
          </div>
        )}
        <div style={{ maxHeight: 320, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
          {teamUsersList
            .filter(u => `${u.first_name} ${u.last_name}`.toLowerCase().includes(teamUserSearch.toLowerCase()))
            .map(u => {
              const isAuthor   = u.id === proposal.author_user_id;
              const isSelected = selectedTeamUserIds.has(u.id);
              return (
                <button key={u.id} type="button" onClick={() => toggleTeamUser(u.id)} style={{
                  display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', width: '100%',
                  borderRadius: 'var(--radius-md)', cursor: 'pointer', textAlign: 'left',
                  border: `2px solid ${isSelected ? 'var(--color-primary)' : 'var(--border-color)'}`,
                  background: isSelected ? 'var(--color-primary-light)' : 'var(--bg-card)',
                  transition: 'all 0.15s',
                }}>
                  <div style={{ width: 38, height: 38, borderRadius: '50%', flexShrink: 0, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 'var(--text-sm)', fontWeight: 700, background: isSelected ? 'var(--color-primary)' : 'var(--bg-input)', color: isSelected ? '#fff' : 'var(--text-muted)' }}>
                    {u.photo ? <img src={`/uploads/photos/${u.photo}`} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : getInitials(u.first_name, u.last_name)}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}>
                      {u.first_name} {u.last_name}
                      {isAuthor && <span style={{ marginLeft: 6, fontSize: 'var(--text-xs)', background: 'var(--color-primary)', color: '#fff', borderRadius: 'var(--radius-full)', padding: '1px 7px' }}>Author</span>}
                    </div>
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', }}>{ROLE_LABELS[u.role] || u.role}</div>
                  </div>
                  <div style={{ width: 20, height: 20, borderRadius: 4, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', border: `2px solid ${isSelected ? 'var(--color-primary)' : 'var(--border-color)'}`, background: isSelected ? 'var(--color-primary)' : 'transparent' }}>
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

      {/* ── Delete confirm ───────────────────────────────────────────────────── */}
      <ConfirmDialog open={showDeleteConfirm} onClose={() => setShowDeleteConfirm(false)} onConfirm={handleDelete}
        title="Delete this proposal?"
        message="This cannot be undone. The proposal, its documents, and its review history will be permanently removed."
        confirmText="Delete" danger />

      {/* ── Review action modal ──────────────────────────────────────────────── */}
      <Modal open={modal} onClose={() => setModal(false)} title={actionLabel(STATUS_ACTIONS.find(a => a.key === action)) || 'Review'}
        footer={<>
          <button className="btn btn--ghost" onClick={() => setModal(false)}>Cancel</button>
          <button className={`btn ${STATUS_ACTIONS.find(a => a.key === action)?.className}`} onClick={submitAction} disabled={saving || !comments.trim()}>
            {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : 'Confirm'}
          </button>
        </>}
      >
        <p style={{ marginBottom: 'var(--space-4)', color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
          Proposal: <strong>{proposal.title}</strong>
        </p>
        <div className="form-group">
          <label className="form-label">Comments / Remarks <span style={{ color: 'var(--color-danger)' }}>*</span></label>
          <textarea className="form-input form-textarea" rows={4} value={comments}
            onChange={e => setComments(e.target.value)} placeholder="Enter your review comments…" style={{ resize: 'vertical' }} />
        </div>
      </Modal>

      {/* ── Log Progress Update modal ────────────────────────────────────────── */}
      <Modal open={showProgressModal} onClose={() => setShowProgressModal(false)} title="Log Research Progress Update"
        footer={<>
          <button className="btn btn--ghost" onClick={() => setShowProgressModal(false)}>Cancel</button>
          <button className="btn btn--primary" onClick={handleProgressSubmit} disabled={progressSaving || !progressForm.milestone.trim()}>
            {progressSaving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : <><i className="fas fa-check" /> Save Progress Update</>}
          </button>
        </>}
      >
        <p style={{ marginBottom: 'var(--space-4)', color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
          Update milestone status for: <strong>{proposal.title}</strong>
        </p>

        <form onSubmit={handleProgressSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div className="form-group" style={{ margin: 0 }}>
            <MilestoneSuggestionPicker
              value={progressForm.milestone}
              onChange={milestone => setProgressForm(f => ({ ...f, milestone }))}
              placeholder="e.g. Hardware sensor deployment completed, Phase 1 data gathering"
              required
            />
          </div>

          <div className="form-group" style={{ margin: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <label className="form-label" style={{ margin: 0 }}>Progress Percentage (%) <span style={{ color: 'var(--color-danger)' }}>*</span></label>
              <span style={{ fontWeight: 800, fontSize: '1.1rem', color: pctColor(Number(progressForm.percentage) || 0) }}>
                {progressForm.percentage || 0}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              step="5"
              value={progressForm.percentage}
              onChange={e => setProgressForm(f => ({ ...f, percentage: e.target.value }))}
              style={{ width: '100%', accentColor: 'var(--color-primary)', cursor: 'pointer' }}
            />
            <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
              {[25, 40, 50, 75, 90, 100].map(pct => (
                <button
                  key={pct}
                  type="button"
                  className="btn btn--sm btn--ghost"
                  style={{
                    padding: '2px 8px', fontSize: '0.75rem',
                    border: Number(progressForm.percentage) === pct ? '1px solid var(--color-primary)' : '1px solid var(--border-color)',
                    background: Number(progressForm.percentage) === pct ? 'var(--color-primary-light)' : 'transparent',
                    color: Number(progressForm.percentage) === pct ? 'var(--color-primary)' : 'var(--text-secondary)',
                    fontWeight: 600,
                  }}
                  onClick={() => setProgressForm(f => ({ ...f, percentage: pct }))}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>

          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Remarks / Details <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>(Optional)</span></label>
            <textarea
              className="form-input form-textarea"
              rows={3}
              value={progressForm.remarks}
              onChange={e => setProgressForm(f => ({ ...f, remarks: e.target.value }))}
              placeholder="Provide context, deliverables achieved, or next steps…"
              style={{ resize: 'vertical' }}
            />
          </div>

          <div style={{
            fontSize: 'var(--text-xs)', color: 'var(--text-muted)',
            background: 'var(--bg-input)', padding: '10px 12px',
            borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)',
            display: 'flex', alignItems: 'center', gap: 8
          }}>
            <i className="fas fa-bell" style={{ color: 'var(--color-primary)' }} />
            Saving will notify the research team and R&D monitoring administrators in real time.
          </div>
        </form>
      </Modal>

      {/* ── Admin Request Update modal ────────────────────────────────────────── */}
      <Modal open={showRequestUpdateModal} onClose={() => setShowRequestUpdateModal(false)} title="Request Research Progress Update"
        footer={<>
          <button className="btn btn--ghost" onClick={() => setShowRequestUpdateModal(false)}>Cancel</button>
          <button className="btn btn--primary" onClick={handleSendUpdateRequest} disabled={requestUpdateSaving || !requestUpdateMsg.trim()}>
            {requestUpdateSaving ? <><i className="fas fa-spinner fa-spin" /> Sending…</> : <><i className="fas fa-paper-plane" /> Send Request</>}
          </button>
        </>}
      >
        <p style={{ marginBottom: 'var(--space-3)', color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
          Send an official progress reminder to the research authors of:
          <br /><strong style={{ color: 'var(--text-primary)' }}>{proposal.title}</strong>
        </p>

        {/* Recipients list */}
        <div style={{
          marginBottom: 'var(--space-4)', padding: '10px 12px',
          background: 'var(--bg-input)', borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border-color)'
        }}>
          <div style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
            Recipients ({1 + (co_author_entries?.length || 0)})
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 5,
              fontSize: 'var(--text-xs)', fontWeight: 600, padding: '3px 8px',
              borderRadius: 'var(--radius-sm)', background: 'var(--color-primary-light)',
              color: 'var(--color-primary)', border: '1px solid rgba(124,51,56,0.2)'
            }}>
              <i className="fas fa-crown" style={{ fontSize: '0.65rem' }} />
              {proposal.first_name} {proposal.last_name} (Lead Author)
            </span>
            {co_author_entries?.map(c => (
              <span key={c.id || c.instructor_id} style={{
                display: 'inline-flex', alignItems: 'center', gap: 5,
                fontSize: 'var(--text-xs)', fontWeight: 600, padding: '3px 8px',
                borderRadius: 'var(--radius-sm)', background: 'rgba(14,165,233,0.12)',
                color: '#0284c7', border: '1px solid rgba(14,165,233,0.25)'
              }}>
                <i className="fas fa-user-plus" style={{ fontSize: '0.65rem' }} />
                {c.first_name} {c.last_name} (Co-Author)
              </span>
            ))}
          </div>
        </div>

        {/* Quick Suggestions / Chips */}
        <div style={{ marginBottom: 'var(--space-3)' }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', fontWeight: 600, marginBottom: 6 }}>
            Quick suggestions:
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {UPDATE_REQUEST_TEMPLATES.map((tmpl, i) => (
              <button
                key={i}
                type="button"
                className="btn btn--ghost btn--sm"
                style={{
                  textAlign: 'left', justifyContent: 'flex-start',
                  fontSize: '0.78rem', padding: '6px 10px',
                  background: requestUpdateMsg === tmpl ? 'var(--color-primary-light)' : 'transparent',
                  borderColor: requestUpdateMsg === tmpl ? 'var(--color-primary)' : 'var(--border-color)',
                  color: requestUpdateMsg === tmpl ? 'var(--color-primary)' : 'var(--text-secondary)',
                }}
                onClick={() => setRequestUpdateMsg(tmpl)}
              >
                <i className="fas fa-quote-left" style={{ fontSize: '0.65rem', opacity: 0.6 }} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tmpl}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="form-group" style={{ margin: 0 }}>
          <label className="form-label">Message / Instructions <span style={{ color: 'var(--color-danger)' }}>*</span></label>
          <textarea
            className="form-input form-textarea"
            rows={3}
            value={requestUpdateMsg}
            onChange={e => setRequestUpdateMsg(e.target.value)}
            placeholder="Type instructions or what you want the authors to update…"
            style={{ resize: 'vertical' }}
            required
          />
        </div>
      </Modal>
    </div>
  );
}

// ── Small helper component ─────────────────────────────────────────────────────
function EmptyState({ icon, title, body }) {
  return (
    <div style={{ textAlign: 'center', padding: 'var(--space-10) var(--space-4)' }}>
      <i className={`fas ${icon}`} style={{ fontSize: '2.5rem', color: 'var(--text-disabled)', display: 'block', marginBottom: 'var(--space-3)' }} />
      <div style={{ fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>{title}</div>
      <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>{body}</div>
    </div>
  );
}

// ── Post-completion cross-links card ──────────────────────────────────────────────────
// Only shown after the proposal is completed (or already published).
// The duplicate pipeline stages are intentionally removed — the horizontal
// StageStepper at the top of the page already covers those.
function JourneyTimeline({ isPublished, userRole, outcomeLinks = {} }) {
  const canSeeAll = ['admin', 'coordinator', 'staff', 'director', 'executive'].includes(userRole);

  const policyLink       = outcomeLinks?.policy || null;
  const techTransferLink = outcomeLinks?.tech_transfer || null;
  const commercializationLink = outcomeLinks?.commercialization || null;
  const techTransferReached = !!(techTransferLink || commercializationLink);

  const techTransferSublabel = techTransferLink
    ? (TECH_TRANSFER_STAGES[techTransferLink.stage] || techTransferLink.stage)
    : commercializationLink
      ? (COMMERCIALIZATION_STAGES[commercializationLink.stage] || commercializationLink.stage)
      : 'IP filing, licensing or commercialization';

  const nodes = [
    {
      key:       'published',
      icon:      'fa-book-open',
      label:     'Publication',
      sublabel:  isPublished ? 'Peer-reviewed publication recorded' : 'Not yet published',
      reached:   isPublished,
      linkTo:    `/publications`,
      linkLabel: 'View publications',
      color:     '#4A7FA0',
    },
    {
      key:       'policy',
      icon:      'fa-landmark',
      label:     'Policy / Guidelines',
      sublabel:  policyLink ? policyLink.title : 'Research converted to institutional policy',
      reached:   !!policyLink,
      linkTo:    `/policies`,
      linkLabel: canSeeAll ? 'Go to Policy Register' : null,
      color:     '#7C3338',
      show:      canSeeAll,
    },
    {
      key:       'tech_transfer',
      icon:      'fa-cogs',
      label:     'Tech Transfer / Commercialization',
      sublabel:  techTransferSublabel,
      reached:   techTransferReached,
      linkTo:    `/tech-transfer`,
      linkLabel: canSeeAll ? 'Go to Tech Transfer' : null,
      color:     '#A07830',
      show:      canSeeAll,
    },
  ].filter(n => n.show !== false);

  return (
    <div className="card" style={{ padding: 'var(--space-4) var(--space-5)' }}>
      <div style={{
        fontWeight: 700, fontSize: 'var(--text-xs)', color: 'var(--text-muted)',
        textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 'var(--space-4)',
        display: 'flex', alignItems: 'center', gap: 8,
      }}>
        <i className="fas fa-arrow-up-right-dots" style={{ color: 'var(--color-primary)' }} />
        Next Steps
      </div>

      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {nodes.map((node, i) => {
          const isLast = i === nodes.length - 1;
          return (
            <div key={node.key} style={{ display: 'flex', gap: 12 }}>
              {/* Left rail */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0, width: 26 }}>
                <div style={{
                  width: 26, height: 26, borderRadius: '50%', flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '0.65rem',
                  background:  node.reached ? node.color       : 'transparent',
                  border:      node.reached ? `2px solid ${node.color}` : '2px dashed var(--border-color)',
                  color:       node.reached ? '#fff'            : 'var(--text-disabled)',
                }}>
                  {node.reached
                    ? <i className={`fas ${node.icon}`} />
                    : <i className={`fas ${node.icon}`} style={{ fontSize: '0.55rem' }} />}
                </div>
                {!isLast && (
                  <div style={{
                    width: 2, flex: 1, minHeight: 16,
                    background: node.reached ? node.color : 'var(--border-color)',
                    margin: '0 auto',
                  }} />
                )}
              </div>

              {/* Content */}
              <div style={{ paddingBottom: isLast ? 0 : 16, paddingTop: 2, flex: 1 }}>
                <div style={{
                  fontSize: 'var(--text-xs)', fontWeight: node.reached ? 700 : 500,
                  color: node.reached ? 'var(--text-primary)' : 'var(--text-muted)',
                  display: 'flex', alignItems: 'center', gap: 6,
                }}>
                  {node.label}
                  {node.reached && (
                    <span style={{
                      fontSize: '0.6rem', fontWeight: 700,
                      padding: '1px 5px', borderRadius: 'var(--radius-full)',
                      background: node.color, color: '#fff',
                    }}>Done</span>
                  )}
                </div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-disabled)', marginTop: 1 }}>
                  {node.sublabel}
                </div>
                {node.linkLabel && (
                  <Link
                    to={node.linkTo}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: 4,
                      marginTop: 4, fontSize: '0.7rem', fontWeight: 600,
                      color: node.reached ? node.color : 'var(--color-primary)',
                      textDecoration: 'none',
                      transition: 'opacity 0.15s',
                    }}
                    onMouseEnter={e => e.currentTarget.style.opacity = '0.75'}
                    onMouseLeave={e => e.currentTarget.style.opacity = '1'}
                  >
                    <i className="fas fa-arrow-up-right-from-square" style={{ fontSize: '0.6rem' }} />
                    {node.linkLabel}
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
