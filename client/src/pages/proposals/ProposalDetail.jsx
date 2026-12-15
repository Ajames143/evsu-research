import { useState, useEffect, useCallback } from 'react';
import { missingFieldLabel } from '../../utils/missingFields.js';
import { useParams, Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useFetch } from '../../hooks/useFetch.js';
import { useLiveRefresh, OUTPUT_ENTITIES } from '../../hooks/useLiveRefresh.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { canFileResearch } from '../../utils/researchFiling.js';
import { proposalsApi } from '../../api/proposalsApi';
import { chatApi } from '../../api/chatApi';
import LoadError from '../../components/ui/LoadError.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import FlashMessage from '../../components/ui/FlashMessage.jsx';
import AuthorPanel from '../../components/ui/AuthorPanel.jsx';
import StageStepper, { stepperSteps } from '../../components/proposals/StageStepper.jsx';
import InHouseReviewPanel, { StudyPanel } from '../../components/proposals/InHouseReviewPanel.jsx';
import ProposalFormPanel from '../../components/proposals/ProposalFormPanel.jsx';
import ResearchSummaryPanel from '../../components/proposals/ResearchSummaryPanel.jsx';
import ResearchLinksPanel from '../../components/proposals/ResearchLinksPanel.jsx';
import LifecyclePanel from '../../components/proposals/LifecyclePanel.jsx';
import { useOptionalToast } from '../../components/ui/Toast.jsx';
import { decisionDestination } from '../../utils/reviewDecision.js';
import { previousPage } from '../../utils/previousPage.js';
import PolicyUtilizationPanel from '../../components/proposals/PolicyUtilizationPanel.jsx';
import OpportunityRatingsPanel from '../../components/proposals/OpportunityRatingsPanel.jsx';
import WaysForwardPanel from '../../components/proposals/WaysForwardPanel.jsx';
import PanelSummary from '../../components/reviews/PanelSummary.jsx';
import EvaluationHistory from '../../components/proposals/EvaluationHistory.jsx';
import ProgressUpdateModal from '../../components/proposals/ProgressUpdateModal.jsx';
import { FEATURES } from '../../config/features.js';
import { ProposalDetailSkeleton } from '../../components/ui/Skeleton.jsx';
import { getInitials, formatDate, isFinishedPaper } from '../../utils/helpers.js';
import { researchStageAccent, ResearchDetailTabs, ResearchSummaryTiles } from '../../components/proposals/ResearchDetailChrome.jsx';
import {
  STATUS_ACTIONS, recordTypeLabel, IMPLEMENTATION_STATUS, isProposalOverdue,
  TECH_TRANSFER_STAGES, COMMERCIALIZATION_STAGES, ROLE_LABELS, researchStatusOf, isFacultyEditLocked,
} from '../../utils/constants.js';

// The two type-specific review stages
const REVIEW_STAGES = ['research_hearing', 'in_house_review'];
// At the hearing/review, or marked completed and awaiting its outcome.
const OUTCOME_STAGES = [...REVIEW_STAGES, 'review_completed'];

const OVERVIEW_TABS = [
  { key: 'overview', label: 'Overview', icon: 'fa-info-circle' },
  { key: 'summary-form', label: 'Short Form', icon: 'fa-clipboard-list' },
  { key: 'lifecycle', label: 'Research Lifecycle', icon: 'fa-route' },
  { key: 'authors', label: 'Authors', icon: 'fa-user-friends' },
  { key: 'study', label: 'Study', icon: 'fa-calendar-days' },
  { key: 'classification', label: 'Classification', icon: 'fa-tags' },
  { key: 'dost-survey', label: 'DOST Survey', icon: 'fa-list-check' },
  { key: 'linked-research', label: 'Linked Research', icon: 'fa-link' },
  { key: 'policy-utilization', label: 'Policy Utilization', icon: 'fa-landmark' },
  { key: 'research-opportunities', label: 'Research Opportunities', icon: 'fa-lightbulb' },
];

const TABS = [
  ...OVERVIEW_TABS,
  { key: 'documents', label: 'Documents', icon: 'fa-paperclip' },
  { key: 'reviews',   label: 'Reviews',   icon: 'fa-clipboard-check' },
  { key: 'progress',  label: 'Progress',  icon: 'fa-tasks' },
  // The M&E Officer's evaluations; shown only once there is one (see visibleTabs).
  { key: 'evaluations', label: 'Evaluations', icon: 'fa-clipboard-check' },
];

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
  const toast        = useOptionalToast();
  // Back returns to the list this record was opened from (tab and filters kept).
  const backLink     = previousPage('/research');
  const { hash }     = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data, loading, error, refetch, refresh } = useFetch(`/proposals/${id}`);
  // The study, its outputs or their verification changed on another account.
  useLiveRefresh(OUTPUT_ENTITIES, () => refresh?.());
  const { data: evaluationData, refetch: refetchEvaluations } = useFetch(`/proposals/${id}/evaluations`);
  const evaluations = evaluationData?.evaluations || [];
  // Chairs, the owner and panel members may read the panel; anyone else gets a
  // 403, which simply leaves the card out.
  const { data: panelData } = useFetch(`/reviews/${id}/panel`);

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

  // ── Admin Request Update ───────────────────────────────────────────────────
  const [showRequestUpdateModal, setShowRequestUpdateModal] = useState(false);
  const [requestUpdateMsg,       setRequestUpdateMsg]       = useState('');
  const [requestUpdateSaving,    setRequestUpdateSaving]    = useState(false);

  const clearPolicyUtilizationAction = useCallback(() => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      next.delete('action');
      next.set('tab', 'policy-utilization');
      return next;
    }, { replace: true });
  }, [setSearchParams]);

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
    authors = [], submission_readiness: submissionReadiness,
  } = data || {};

  // A coordinator seated on a panel can open research outside their campus or
  // college, but may not act on it; the API reports whether the record is in scope.
  const inScope = data?.viewer?.in_scope !== false;
  const isManagerInScope = (user?.role === 'admin' || user?.role === 'coordinator') && inScope;
  const canReview = Boolean(
    isManagerInScope &&
    proposal &&
    !isFinishedPaper(proposal) &&
    ['submitted', 'under_review', 'approved', 'ongoing', 'rejected', 'suspended'].includes(proposal.status)
  );
  const isPaper = proposal?.submission_type === 'complete_paper';
  // Once its complete paper is submitted (no longer Saved), a proposal's stepper
  // follows that paper's In-House Review.
  const linkedPaper = data?.linked_paper;
  const paperInReview = !isPaper && Boolean(linkedPaper) && linkedPaper.stage !== 'draft';
  // What the stage stepper shows; the Research Lifecycle lists the same steps.
  // A draft proposal already presented reads Ongoing, as in the research lists.
  const stepper = paperInReview
    ? { type: 'complete_paper', stage: linkedPaper.stage }
    : { type: proposal?.submission_type, stage: proposal?.stage === 'draft' && proposal?.research_status === 'ongoing' ? 'presented_draft' : proposal?.stage };
  // The header badge names the paper's step too, so it matches the stepper.
  const paperStepLabel = paperInReview
    ? stepperSteps('complete_paper', linkedPaper.stage)?.findLast(step => step.state !== 'todo')?.label
    : null;
  // Matches the server: an accepted paper takes its proposal with it; a proposal takes its papers.
  const deleteTakesStudy = isPaper
    ? Boolean(proposal?.parent_proposal_id && (proposal?.stage === 'completed' || proposal?.status === 'completed'))
    : Boolean(proposal);
  // ORME may accept a saved complete paper that was reviewed outside the system,
  // without a call or an in-house review here. Admin only, as on the server.
  const canAcceptSavedPaper = Boolean(user?.role === 'admin' && inScope && isPaper && proposal?.stage === 'draft');
  const isDirectAccept = canAcceptSavedPaper && action === 'approve';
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
  const accent        = researchStageAccent(proposal?.stage);
  const recordedProgress = Number(proposal?.progress_percent) || 0;
  const isCompleted = Boolean(
    proposal && (
      proposal.stage === 'completed' ||
      proposal.status === 'completed' ||
      proposal.submission_type === 'complete_paper' ||
      recordedProgress >= 100
    )
  );
  // Admin and coordinator may ask the authors of any proposal still in play for an
  // update, a draft included (a presented draft reads Ongoing); the API allows the same.
  const canRequestUpdate = Boolean(
    isManagerInScope &&
    proposal && !isCompleted && proposal.submission_type !== 'complete_paper' &&
    !['rejected', 'terminated'].includes(proposal.stage)
  );
  const progress = isPaper
    ? (submissionReadiness ? Math.floor(100 * submissionReadiness.completed / submissionReadiness.total) : null)
    : (isCompleted ? 100 : recordedProgress);
  const progressLabel = progress === null ? '—' : `${progress}%`;
  const canFillPaperFields = isPaper && progress !== null && progress < 100 &&
    isAuthor && canFileResearch(user) && ['draft', 'revision'].includes(proposal.status);
  const progressColor = progress === 100
    ? 'var(--color-success)'
    : progress >= 60 ? 'var(--color-primary)' : 'var(--color-warning)';
  const canLogProgress = Boolean(
    isAuthor && !isCompleted && proposal?.submission_type === 'proposal' && proposal?.stage === 'ongoing'
  );
  // The lead author starts their own approved project; reviewers use the status actions.
  const canMarkOngoing = Boolean(
    user?.role === 'faculty' && isOwner && proposal?.submission_type === 'proposal' && proposal?.stage === 'approved'
  );

  // The owner writes up an approved project as its complete paper (a linked saved draft).
  const canStartPaper = Boolean(
    isOwner && proposal?.submission_type === 'proposal' && ['approved', 'ongoing', 'completed'].includes(proposal?.stage)
  );
  const [startingPaper, setStartingPaper] = useState(false);

  // ── Progress modal opener (memoized callback) ──────────────────────────────
  const openProgressModal = useCallback(() => setShowProgressModal(true), []);

  // ── Automatically open progress modal if navigated with ?action=log-progress (Authors)
  // or request update modal if navigated with ?action=request-update (Admins/Reviewers)
  // NOTE: All hooks MUST be declared before any early returns (Rules of Hooks).
  useEffect(() => {
    const actionParam = searchParams.get('action');
    const tabParam = searchParams.get('tab');
    if (hash === '#policy-utilization' || actionParam === 'add-policy-utilization') {
      setActiveTab('policy-utilization');
    } else {
      setActiveTab(TABS.some(tab => tab.key === tabParam) ? tabParam : 'overview');
    }
    if (actionParam === 'log-progress' && proposal && canLogProgress) {
      setActiveTab('progress');
      openProgressModal();
      setSearchParams(prev => {
        const next = new URLSearchParams(prev);
        next.delete('action');
        next.set('tab', 'progress');
        return next;
      }, { replace: true });
    }
    if (actionParam === 'request-update' && canRequestUpdate) {
      openRequestUpdateModal();
      setSearchParams(prev => {
        const next = new URLSearchParams(prev);
        next.delete('action');
        return next;
      }, { replace: true });
    }
  }, [searchParams, hash, proposal, canLogProgress, canRequestUpdate, openProgressModal, setSearchParams]);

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
    evaluations: evaluations.length || null,
  };
  // An unanswered follow-up the signed-in author can act on.
  // A completed, presented or published complete paper is past review and is not
  // evaluated, so it has no Reviews or Evaluations tab. Proposals keep both.
  const finishedPaper = isFinishedPaper(proposal);
  const pendingFollowUp = !finishedPaper && evaluations.find(entry => entry.can_respond && ['open', 'overdue'].includes(entry.follow_up_state));
  // Submission readiness is for a paper that will go through In-House Review.
  // One ORME accepted, or one already presented or published elsewhere, needs
  // no submission here: ORME accepts it directly.
  const skipsSubmission = isPaper && (finishedPaper || ['presented', 'published'].includes(proposal?.display_stage));
  const visibleTabs = TABS.filter(tab => {
    if (skipsSubmission && tab.key === 'progress') return false;
    if (finishedPaper) return !['reviews', 'evaluations'].includes(tab.key);
    return tab.key !== 'evaluations' || evaluations.length > 0 || activeTab === 'evaluations';
  });
  const showOverview = OVERVIEW_TABS.some(tab => tab.key === activeTab);
  const showSection = key => activeTab === 'overview' || activeTab === key;
  const canCompleteForm = ['draft', 'revision'].includes(proposal.status);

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

  // Starting a project is not a review decision, so it takes no remarks.
  const needsComments = action !== 'ongoing';

  const submitAction = async () => {
    if (needsComments && !comments.trim()) return;
    setSaving(true);
    try {
      await proposalsApi.changeStatus(id, action, comments);
      setModal(false);
      // A review decision moves the record, so follow it to where it now lives;
      // managing a running project keeps the reviewer on the record.
      const destination = decisionDestination(action, proposal?.submission_type);
      if (destination) {
        toast?.success(destination.message);
        navigate(destination.to);
        return;
      }
      setFlash({ type: 'success', msg: 'Status updated successfully.' });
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
      const { data } = await proposalsApi.remove(id);
      // The toast outlives the page change, so the message shows on the Research list.
      toast?.success(data?.message || (isPaper ? 'Complete paper deleted.' : 'Proposal deleted.'));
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
      // Name each missing field, so the researcher knows what to fill in.
      const missing = err.response?.data?.missing;
      setFlash({ type: 'danger', msg: missing?.length ? (
        <>
          <strong>{err.response.data.error}</strong> Fill in the missing {missing.length === 1 ? 'field' : 'fields'} (Edit):
          <ul style={{ margin: 'var(--space-2) 0 0', paddingLeft: 'var(--space-5)' }}>
            {missing.map(field => <li key={field}>{missingFieldLabel(field)}</li>)}
          </ul>
        </>
      ) : err.response?.data?.error || 'Failed to submit.' });
    } finally { setSubmitting(false); }
  };

  const handleStartPaper = async () => {
    setStartingPaper(true);
    try {
      const { data } = await proposalsApi.startPaper(id);
      navigate(`/research/${data.id}`);
      setFlash({ type: 'success', msg: data.existing ? 'This proposal already has a complete paper.' : 'Complete paper started as a saved draft.' });
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to start the complete paper.' });
    } finally { setStartingPaper(false); }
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

  const changeTab = (tabKey) => {
    setActiveTab(tabKey);
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      if (tabKey === 'overview') next.delete('tab');
      else next.set('tab', tabKey);
      return next;
    }, { replace: true });
  };

  return (
    <div className="content animate-in research-detail" style={{ paddingTop: 0, '--research-accent': accent.border }}>

      {/* Flash */}
      {flash && (
        <div style={{ position: 'sticky', top: 0, zIndex: 50, marginBottom: 'var(--space-4)' }}>
          <FlashMessage type={flash.type} message={flash.msg} onClose={() => setFlash(null)} />
        </div>
      )}

      {/* ── Hero Header ────────────────────────────────────────────────────── */}
      <section className="research-detail__hero" style={{
        background: `linear-gradient(135deg, ${accent.bg} 0%, var(--bg-body) 100%)`,
      }}>
        {/* Breadcrumb */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBottom: 'var(--space-4)', fontSize: 'var(--text-sm)' }}>
          <Link to={backLink.to} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)', textDecoration: 'none', fontWeight: 500, transition: 'color var(--transition-fast)' }}
            onMouseEnter={e => e.currentTarget.style.color = accent.label}
            onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
          >
            <i className="fas fa-arrow-left" style={{ fontSize: '0.72rem' }} />
            {backLink.label}
          </Link>
          <i className="fas fa-chevron-right" style={{ fontSize: '0.62rem', color: 'var(--text-disabled)' }} />
          <span style={{ color: 'var(--text-muted)' }}>{recordTypeLabel(proposal.submission_type)}</span>
        </div>

        {/* Title row */}
        <div className="research-detail__title-row">
          <div className="research-detail__title-block">
            {/* Badges */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', marginBottom: 'var(--space-3)', flexWrap: 'wrap' }}>
              {paperStepLabel
                ? <StatusBadge kind="stage" status={linkedPaper.stage} submissionType="complete_paper" label={paperStepLabel} />
                : <StatusBadge kind="stage" status={researchStatusOf(proposal)} submissionType={proposal.submission_type} />}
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
            <h1 className="research-detail__title">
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
              {(proposal.cycle_year || proposal.quarter) && (
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <i className="fas fa-calendar" />
                  {[proposal.cycle_year, proposal.quarter && `Q${proposal.quarter}`].filter(Boolean).join(' · ')}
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
          <div className="research-detail__actions" aria-label="Research actions">
            <span className="research-detail__actions-label">Actions</span>
            {FEATURES.chat && (
            <button className="btn btn--secondary btn--sm" onClick={handleTeamChatClick} disabled={chatLoading || teamUsersLoading}>
              {(chatLoading || teamUsersLoading) ? <i className="fas fa-circle-notch fa-spin" /> : <i className="fas fa-comments" />}
              {' '}Team Chat
            </button>
            )}

            {FEATURES.chat && proposal.author_user_id && user?.id !== proposal.author_user_id && (
              <button className="btn btn--secondary btn--sm" onClick={() => openDirectMessage(proposal.author_user_id)} disabled={msgLoading}>
                {msgLoading ? <i className="fas fa-circle-notch fa-spin" /> : <i className="fas fa-comment-dots" />}
                {' '}Message Author
              </button>
            )}

            {isAuthor && !isFacultyEditLocked(user, proposal) && (
              <Link to={`/research/${id}/edit`} className="btn btn--warning btn--sm">
                <i className="fas fa-pen" /> Edit
              </Link>
            )}

            {isAuthor && ['draft', 'revision'].includes(proposal.status) && (
              <>
                <button className="btn btn--primary btn--sm" onClick={handleSubmitForReview} disabled={submitting}>
                  {submitting ? <><i className="fas fa-spinner fa-spin" /> Submitting…</> : <><i className="fas fa-paper-plane" /> Submit for Review</>}
                </button>
              </>
            )}

            {/* Log Progress for Lead & Co-Authors — only for active proposals, not completed research */}
            {canLogProgress && (
              <button
                className="btn btn--primary btn--sm"
                onClick={openProgressModal}
                title="Log a milestone or update research progress"
              >
                <i className="fas fa-chart-line" /> Log Progress
              </button>
            )}

            {canMarkOngoing && (
              <button
                className="btn btn--primary btn--sm"
                onClick={() => openAction('ongoing')}
                title="Start the approved project so you can log progress"
              >
                <i className="fas fa-spinner" /> Mark Ongoing
              </button>
            )}

            {canStartPaper && (
              <button
                className="btn btn--primary btn--sm"
                onClick={handleStartPaper}
                disabled={startingPaper}
                title="Create a saved complete-paper draft with this proposal's title, cycle and authors"
              >
                {startingPaper ? <><i className="fas fa-spinner fa-spin" /> Starting…</> : <><i className="fas fa-file-lines" /> Start Complete Paper</>}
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
                // A proposal is completed by its accepted complete paper (In-House Review).
                case 'completed':       return isPaper && proposal.stage === 'ongoing';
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

            {canAcceptSavedPaper && (
              <button className="btn btn--success btn--sm" onClick={() => openAction('approve')}
                title="Record this paper as completed research reviewed outside the system">
                <i className="fas fa-check" /> Accept as Completed Research
              </button>
            )}

            {canReview && proposal.stage === 'deferred' && (
              <button className="btn btn--primary btn--sm" onClick={startReview} disabled={saving}>
                <i className="fas fa-play" /> Hear Again
              </button>
            )}

            {user?.role === 'admin' && (
              <button className="btn btn--danger btn--sm" onClick={() => setShowDeleteConfirm(true)} title="Delete research" aria-label="Delete research">
                <i className="fas fa-trash" />
              </button>
            )}
          </div>
        </div>

        <ResearchSummaryTiles onSelect={changeTab} items={[
          ...(skipsSubmission ? [] : [{ tab: 'progress', icon: 'fa-chart-line', value: progressLabel, label: isPaper ? 'Submission readiness' : 'Overall progress' }]),
          { tab: 'documents', icon: 'fa-paperclip', value: documents.length, label: documents.length === 1 ? 'Document' : 'Documents' },
          ...(finishedPaper ? [] : [{ tab: 'reviews', icon: 'fa-clipboard-check', value: reviews.length, label: reviews.length === 1 ? 'Review' : 'Reviews' }]),
          { icon: 'fa-calendar-check', value: proposal.end_date ? formatDate(proposal.end_date) : 'Not set', label: 'Target completion' },
        ]} />

        {/* Stage stepper */}
        <div style={{ marginTop: 'var(--space-5)' }}>
          {/* A draft proposal already presented reads Ongoing, as in the research lists. */}
          {stepper.type === 'complete_paper' && !isPaper ? (
            <>
              {/* Its complete paper is with the In-House Review: the proposal follows
                  that paper's steps, labelled as on the paper itself. */}
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-1)' }}>
                In-House Review of its <Link to={`/research/${linkedPaper.id}`}>complete paper</Link>
              </div>
              <StageStepper submissionType="complete_paper" stage={stepper.stage} />
            </>
          ) : (
            <StageStepper submissionType={stepper.type} stage={stepper.stage} />
          )}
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
      </section>

      <div className="research-detail__layout">
        {/* Tab bar */}
        {pendingFollowUp && activeTab !== 'evaluations' && (
          <div className={`alert ${pendingFollowUp.follow_up_state === 'overdue' ? 'alert--danger' : 'alert--warning'}`} role="status"
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
            <span>
              <i className="fas fa-flag" aria-hidden="true" style={{ marginRight: 8 }} />
              The M&amp;E Officer asked for a follow-up on this research
              {pendingFollowUp.follow_up_due && <> {pendingFollowUp.follow_up_state === 'overdue' ? '— it was due' : '— respond by'} <strong>{formatDate(pendingFollowUp.follow_up_due)}</strong></>}.
            </span>
            <button type="button" className="btn btn--primary btn--sm" onClick={() => changeTab('evaluations')}>View and respond</button>
          </div>
        )}
        <ResearchDetailTabs tabs={visibleTabs} activeTab={activeTab} onSelect={changeTab} badges={tabBadge} />

        {showOverview && (
          <div role="tabpanel" id={`research-panel-${activeTab}`} aria-labelledby={`research-tab-${activeTab}`} className="research-detail__overview">
            {showSection('summary-form') && (
              <ResearchSummaryPanel
                proposal={proposal}
                authors={authors}
                documents={documents}
                showMissingFields={canCompleteForm}
                editTo={canCompleteForm && isAuthor && canFileResearch(user) ? `/research/${id}/edit?mode=gaps` : undefined}
              />
            )}

            {showSection('lifecycle') && <LifecyclePanel proposalId={proposal.id} submissionType={proposal.submission_type}
              stepperType={stepper.type} stepperStage={stepper.stage} />}

            {/* Authors card */}
            {showSection('authors') && <div className="card" style={{ padding: 'var(--space-6)' }}>
              <div style={{ marginBottom: 'var(--space-5)' }}>
                <div style={{ fontWeight: 700, fontSize: 'var(--text-base)', color: 'var(--text-primary)' }}>Authors</div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Research team members</div>
              </div>
              <AuthorPanel proposalId={proposal.id} readOnly={!((isOwner && user?.role === 'faculty') || isManagerInScope)} />
            </div>}

            {showSection('study') && !isPaper && <StudyPanel proposal={proposal} />}

            {/* The In-House Review form's own answers — complete papers only */}
            <InHouseReviewPanel
              proposal={proposal}
              presenterEntries={presenter_entries}
              coAuthorEntries={co_author_entries}
              section={activeTab}
            />

            <ProposalFormPanel proposal={proposal} documents={documents} formOptions={form_options} section={activeTab} />

            {showSection('study') && <WaysForwardPanel proposal={proposal} />}

            {activeTab === 'dost-survey' && !isPaper && (
              <div className="card">
                <EmptyState title="DOST Survey" body="DOST Survey answers are collected for Complete Paper submissions." />
              </div>
            )}

            {showSection('linked-research') && <>
              <ResearchLinksPanel proposalId={proposal.id} />
              {(proposal.stage === 'completed' || !!proposal.is_published_study) && (
                <JourneyTimeline proposal={proposal} isPublished={!!proposal.is_published_study} userRole={user?.role} outcomeLinks={outcome_links} />
              )}
            </>}

            {showSection('policy-utilization') && <div id="policy-utilization">
              <PolicyUtilizationPanel
                proposalId={proposal.id}
                autoOpen={searchParams.get('action') === 'add-policy-utilization'}
                onAutoOpenHandled={clearPolicyUtilizationAction}
              />
            </div>}

            {showSection('research-opportunities') && (
              <OpportunityRatingsPanel proposalId={proposal.id} onError={msg => setFlash({ type: 'danger', msg })} />
            )}

            {/* Review Panel */}
            {activeTab === 'overview' && panelData && panelData.assigned_count > 0 && (
              <div className="card" style={{ padding: 'var(--space-6)' }}>
                <div style={{ marginBottom: 'var(--space-5)' }}>
                  <div style={{ fontWeight: 700, fontSize: 'var(--text-base)', color: 'var(--text-primary)' }}>{FEATURES.evaluatorScoring ? 'Review Panel' : 'Assigned Panel'}</div>
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                    {panelData.assigned_count} reviewer{panelData.assigned_count !== 1 ? 's' : ''} assigned
                  </div>
                </div>
                <PanelSummary panel={panelData} showScores={FEATURES.evaluatorScoring} />
              </div>
            )}
          </div>
        )}

        {/* ── Documents ────────────────────────────────────────────────── */}
        {activeTab === 'documents' && (
          <div className="card" role="tabpanel" id="research-panel-documents" aria-labelledby="research-tab-documents" style={{ padding: 'var(--space-6)' }}>
            <div style={{ marginBottom: 'var(--space-5)' }}>
              <div style={{ fontWeight: 700, fontSize: 'var(--text-base)', color: 'var(--text-primary)' }}>Attached Documents</div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>{documents.length} file{documents.length !== 1 ? 's' : ''}</div>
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
                    <div className="research-detail__file"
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

        {/* ── Monitoring evaluations (M&E Officer) ───────────────────── */}
        {activeTab === 'evaluations' && !finishedPaper && (
          <div role="tabpanel" id="research-panel-evaluations" aria-labelledby="research-tab-evaluations">
            <EvaluationHistory
              evaluations={evaluations}
              respondUrl={evaluationId => `/proposals/${id}/evaluations/${evaluationId}/response`}
              onChanged={refetchEvaluations}
              emptyText="The M&E Officer has not evaluated this research yet."
            />
          </div>
        )}

        {/* ── Reviews ──────────────────────────────────────────────────── */}
        {activeTab === 'reviews' && !finishedPaper && (
          <div role="tabpanel" id="research-panel-reviews" aria-labelledby="research-tab-reviews" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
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
        {activeTab === 'progress' && !skipsSubmission && (
          <div role="tabpanel" id="research-panel-progress" aria-labelledby="research-tab-progress" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            {/* Progress Summary & Action Header Card */}
            <div className="card" style={{ padding: 'var(--space-5)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <h3 style={{ margin: 0, fontSize: 'var(--text-lg)', fontWeight: 700, color: 'var(--text-primary)' }}>{isPaper ? 'In-House Review Submission Readiness' : 'Research Progress & Milestones'}</h3>
                    <span style={{ fontSize: '1.25rem', fontWeight: 800, color: progressColor }}>{progressLabel}</span>
                  </div>
                  <p style={{ margin: '4px 0 0', fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                    {isPaper ? (submissionReadiness
                      ? `${submissionReadiness.completed} of ${submissionReadiness.total} submission requirements met.`
                      : 'Submission readiness is unavailable.')
                      : 'Track implementation milestones, deliverables, and notify administrators and research team members.'}
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', alignItems: 'center' }}>
                  {(isPaper ? progress === 100 : isCompleted) && (
                    <span className="badge badge--success" style={{ padding: '6px 12px', fontSize: 'var(--text-xs)', fontWeight: 600 }}>
                      <i className="fas fa-check-circle" /> {isPaper ? 'Submission requirements met' : 'Research Completed (100%)'}
                    </span>
                  )}
                  {canFillPaperFields && (
                    <Link to={`/research/${id}/edit?mode=gaps`} className="btn btn--primary btn--sm">
                      <i className="fas fa-pen" /> Fill missing fields
                    </Link>
                  )}
                  {canRequestUpdate && (
                    <button className="btn btn--outline btn--sm" onClick={openRequestUpdateModal} style={{ borderColor: 'var(--color-primary)', color: 'var(--color-primary)' }}>
                      <i className="fas fa-bullhorn" /> Request Update
                    </button>
                  )}
                  {canLogProgress && (
                    <button className="btn btn--primary btn--sm" onClick={openProgressModal}>
                      <i className="fas fa-plus-circle" /> Log Progress Update
                    </button>
                  )}
                </div>
              </div>

              <div style={{ marginTop: 'var(--space-4)', height: 8, background: 'var(--border-color)', borderRadius: 'var(--radius-full)', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${progress ?? 0}%`, background: progressColor, borderRadius: 'var(--radius-full)', transition: 'width 0.6s ease' }} />
              </div>
            </div>

            {!isPaper && progress_updates.length === 0 ? (
              <div className="card" style={{ padding: 'var(--space-8)', textAlign: 'center' }}>
                <EmptyState
                  icon={isCompleted ? "fa-check-circle" : "fa-chart-line"}
                  title={isCompleted ? "Research Completed" : "No progress updates yet"}
                  body={isCompleted ? "This research is already marked complete. Progress updates are only recorded during active proposal implementation." : "Milestone updates will appear here as the research progresses."}
                />
                {canRequestUpdate && (
                  <button className="btn btn--outline btn--sm" onClick={openRequestUpdateModal} style={{ marginTop: 'var(--space-3)', borderColor: 'var(--color-primary)', color: 'var(--color-primary)' }}>
                    <i className="fas fa-bullhorn" /> Request Update
                  </button>
                )}
                {canLogProgress && (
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
        title={isPaper ? 'Delete this complete paper?' : 'Delete this proposal?'}
        message={`The ${isPaper ? 'paper' : 'proposal'}, its documents and its review history will be removed from every list, count and report. This cannot be undone from the app.`}
        confirmText="Delete" danger>
        {deleteTakesStudy && (
          <p style={{ margin: 'var(--space-3) 0 0', fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--color-danger)' }}>
            {isPaper
              ? 'The proposal this paper completes is deleted too: they are one study.'
              : 'Any complete paper started from this proposal is deleted too: they are one study.'}
          </p>
        )}
      </ConfirmDialog>

      {/* ── Review action modal ──────────────────────────────────────────────── */}
      <Modal open={modal} onClose={() => setModal(false)} title={actionLabel(STATUS_ACTIONS.find(a => a.key === action)) || 'Review'}
        footer={<>
          <button className="btn btn--ghost" onClick={() => setModal(false)}>Cancel</button>
          <button className={`btn ${STATUS_ACTIONS.find(a => a.key === action)?.className}`} onClick={submitAction} disabled={saving || (needsComments && !comments.trim())}>
            {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : 'Confirm'}
          </button>
        </>}
      >
        <p style={{ marginBottom: 'var(--space-4)', color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
          Proposal: <strong>{proposal.title}</strong>
        </p>
        {isDirectAccept && (
          <p role="note" style={{ marginBottom: 'var(--space-4)', fontSize: 'var(--text-sm)' }}>
            This paper was saved but never submitted for In-House Review here. Accepting it records it as
            completed research reviewed outside the system, and it then counts toward the researcher's requirements.
            Note in the remarks where and when it was reviewed.
          </p>
        )}
        {needsComments ? (
          <div className="form-group">
            <label className="form-label">Comments / Remarks <span style={{ color: 'var(--color-danger)' }}>*</span></label>
            <textarea className="form-input form-textarea" rows={4} value={comments}
              onChange={e => setComments(e.target.value)} placeholder="Enter your review comments…" style={{ resize: 'vertical' }} />
          </div>
        ) : (
          <p style={{ fontSize: 'var(--text-sm)' }}>
            This marks the research as ongoing. Progress updates can be logged from then on.
          </p>
        )}
      </Modal>

      {/* ── Log Progress Update modal ────────────────────────────────────────── */}
      {showProgressModal && (
        <ProgressUpdateModal proposal={proposal} onClose={() => setShowProgressModal(false)}
          onSaved={() => {
            setFlash({ type: 'success', msg: 'Progress update logged successfully! Notifications sent to research team and administrators.' });
            setShowProgressModal(false);
            refetch();
          }} />
      )}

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
      {icon && <i className={`fas ${icon}`} style={{ fontSize: '2.5rem', color: 'var(--text-disabled)', display: 'block', marginBottom: 'var(--space-3)' }} aria-hidden="true" />}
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
