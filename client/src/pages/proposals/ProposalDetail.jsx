import { useState, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useFetch } from '../../hooks/useFetch.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { proposalsApi } from '../../api/proposalsApi';
import { chatApi } from '../../api/chatApi';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import FlashMessage from '../../components/ui/FlashMessage.jsx';
import AuthorPanel from '../../components/ui/AuthorPanel.jsx';
import StageStepper from '../../components/proposals/StageStepper.jsx';
import InHouseReviewPanel from '../../components/proposals/InHouseReviewPanel.jsx';
import PanelSummary from '../../components/reviews/PanelSummary.jsx';
import { ProposalDetailSkeleton } from '../../components/ui/Skeleton.jsx';
import { getInitials, formatDate, formatBudget } from '../../utils/helpers.js';
import {
  STATUS_ACTIONS, SUBMISSION_TYPES, isProposalOverdue,
  TECH_TRANSFER_STAGES, COMMERCIALIZATION_STAGES,
} from '../../utils/constants.js';

// The two type-specific review stages
const REVIEW_STAGES = ['research_hearing', 'in_house_review'];

// Stage → hero accent colour (EVSU palette)
const STAGE_ACCENT = {
  draft:            { bg: 'rgba(120,120,110,0.1)',  border: '#78786E', label: '#78786E' },
  submitted:        { bg: 'rgba(74,109,140,0.1)',   border: '#4A6D8C', label: '#4A6D8C' },
  research_hearing: { bg: 'rgba(160,120,48,0.1)',   border: '#A07830', label: '#A07830' },
  in_house_review:  { bg: 'rgba(160,120,48,0.1)',   border: '#A07830', label: '#A07830' },
  revision:         { bg: 'rgba(176,112,48,0.1)',   border: '#B07030', label: '#B07030' },
  rejected:         { bg: 'rgba(176,112,48,0.1)',   border: '#B07030', label: '#B07030' }, // legacy — same as revision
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

export default function ProposalDetail() {
  const { id }       = useParams();
  const { user }     = useAuth();
  const navigate     = useNavigate();
  const { data, loading, error, refetch } = useFetch(`/proposals/${id}`);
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
  const [savingFlag,        setSavingFlag]        = useState('');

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

  // ── Early returns ──────────────────────────────────────────────────────────
  if (loading) return <ProposalDetailSkeleton />;
  if (error)   return <div className="alert alert--danger">{error}</div>;

  const {
    proposal, documents = [], progress_updates = [], reviews = [], form_options = [],
    presenter_entries = [], co_author_entries = [], outcome_links = {},
  } = data || {};
  if (!proposal) return null;

  // ── Derived data ───────────────────────────────────────────────────────────
  const optionsFor = (listKey) => form_options.filter(o => o.list_key === listKey);

  const CLASSIFICATION_PANELS = [
    { listKey: 'sdg_goal',                title: 'Sustainable Development Goals', icon: 'fa-bullseye',      prefix: 'SDG ' },
    { listKey: 'sdg_target',              title: 'SDG Targets',                   icon: 'fa-crosshairs',    prefix: '' },
    { listKey: 'sdg_indicator',           title: 'SDG Indicators',                icon: 'fa-chart-simple',  prefix: '' },
    { listKey: 'cluster',                 title: 'Research Cluster',              icon: 'fa-layer-group',   prefix: '' },
    { listKey: 'priority_agenda',         title: 'Priority Agenda',               icon: 'fa-flag',          prefix: '' },
    { listKey: 'socioeconomic_objective', title: 'Socioeconomic Objective',       icon: 'fa-globe',         prefix: '' },
  ];

  const canReview = (user?.role === 'admin' || user?.role === 'coordinator') &&
    ['submitted', 'under_review', 'approved', 'ongoing'].includes(proposal.status);
  const reviewStageLabel = proposal.submission_type === 'complete_paper' ? 'In-House Review' : 'Research Hearing';
  const isOwner = user?.instructor_id === proposal.instructor_id;
  // Research Potential tags: the owner, or an oversight role that can act on
  // any proposal (not staff, not other faculty — mirrors PATCH /:id/flags).
  const canTagResearchPotential = isOwner || ['admin', 'coordinator', 'director'].includes(user?.role);

  const accent        = STAGE_ACCENT[proposal.stage] || STAGE_ACCENT.draft;
  const progress      = Number(proposal.progress_percent) || 0;
  const progressColor = progress === 100
    ? 'var(--color-success)'
    : progress >= 60 ? 'var(--color-primary)' : 'var(--color-warning)';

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

  // Forward-looking research-potential tags (funding-eligible / tech-transfer /
  // commercialization) — a partial PATCH, independent of workflow stage.
  const toggleFlag = async (field, nextValue) => {
    setSavingFlag(field);
    try {
      await proposalsApi.updateFlags(id, { [field]: nextValue });
      refetch();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.message || err.response?.data?.error || 'Failed to update tag.' });
    } finally { setSavingFlag(''); }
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
              <StatusBadge status={proposal.stage} />
              {overdueBadge}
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
            <button className="btn btn--ghost btn--sm" onClick={handleTeamChatClick} disabled={chatLoading || teamUsersLoading}>
              {(chatLoading || teamUsersLoading) ? <i className="fas fa-circle-notch fa-spin" /> : <i className="fas fa-comments" />}
              {' '}Team Chat
            </button>

            {proposal.author_user_id && user?.id !== proposal.author_user_id && (
              <button className="btn btn--ghost btn--sm" onClick={() => openDirectMessage(proposal.author_user_id)} disabled={msgLoading}>
                {msgLoading ? <i className="fas fa-circle-notch fa-spin" /> : <i className="fas fa-comment-dots" />}
                {' '}Message Author
              </button>
            )}

            {isOwner && ['draft', 'revision'].includes(proposal.status) && (
              <>
                <Link to={`/research/${id}/edit`} className="btn btn--ghost btn--sm">
                  <i className="fas fa-pen" /> Edit
                </Link>
                <button className="btn btn--primary btn--sm" onClick={handleSubmitForReview} disabled={submitting}>
                  {submitting ? <><i className="fas fa-spinner fa-spin" /> Submitting…</> : <><i className="fas fa-paper-plane" /> Submit for Review</>}
                </button>
              </>
            )}

            {canReview && proposal.stage === 'submitted' && (
              <button className="btn btn--primary btn--sm" onClick={startReview} disabled={saving}>
                {saving ? <><i className="fas fa-spinner fa-spin" /> Starting…</> : <><i className="fas fa-play" /> Start {reviewStageLabel}</>}
              </button>
            )}

            {canReview && STATUS_ACTIONS.filter(a => {
              if (a.key === 'ongoing')    return proposal.stage === 'approved';
              if (a.key === 'completed') return proposal.stage === 'ongoing';
              if (a.key === 'approve')   return REVIEW_STAGES.includes(proposal.stage);
              return a.key === 'revise' && ['submitted', ...REVIEW_STAGES].includes(proposal.stage);
            }).map(a => (
              <button key={a.key} className={`btn ${a.className} btn--sm`} onClick={() => openAction(a.key)}>
                <i className={`fas ${a.icon}`} /> {a.label}
              </button>
            ))}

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
                <AuthorPanel proposalId={proposal.id} readOnly={!(isOwner || user?.role === 'admin' || user?.role === 'coordinator')} />
              </div>

              {/* The In-House Review form's own answers — complete papers only */}
              <InHouseReviewPanel
                proposal={proposal}
                presenterEntries={presenter_entries}
                coAuthorEntries={co_author_entries}
              />

              {/* Classification panels */}
              {proposal.submission_type === 'proposal' && CLASSIFICATION_PANELS.map(panel => {
                const selected = optionsFor(panel.listKey);
                if (!selected.length) return null;
                const asChips = panel.listKey !== 'sdg_target' && panel.listKey !== 'sdg_indicator';
                return (
                  <div key={panel.listKey} className="card" style={{ padding: 'var(--space-5)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 'var(--space-4)' }}>
                      <div style={{ width: 30, height: 30, borderRadius: 'var(--radius-sm)', background: 'var(--color-accent-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <i className={`fas ${panel.icon}`} style={{ color: 'var(--color-accent)', fontSize: '0.8rem' }} />
                      </div>
                      <span style={{ fontWeight: 700, fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{panel.title}</span>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', flexDirection: asChips ? 'row' : 'column', gap: asChips ? 6 : 'var(--space-2)' }}>
                      {selected.map(o => asChips ? (
                        <span key={o.id} style={{ fontSize: 'var(--text-xs)', fontWeight: 600, padding: '4px 12px', borderRadius: 'var(--radius-full)', background: 'var(--color-primary-light)', color: 'var(--color-primary)', border: '1px solid var(--color-primary-border)' }}>
                          {o.code ? `${panel.prefix}${o.code} · ` : ''}{o.label}
                        </span>
                      ) : (
                        <div key={o.id} style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', padding: 'var(--space-2) var(--space-3)', borderRadius: 'var(--radius-sm)', background: 'var(--bg-input)', borderLeft: '3px solid var(--color-accent)' }}>
                          {o.code && <strong style={{ color: 'var(--text-primary)', marginRight: 6 }}>{o.code}</strong>}
                          {o.label}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}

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
                  {documents.map(d => (
                    <a key={d.id} href={`/${d.file_path}`} target="_blank" rel="noreferrer"
                      style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', padding: 'var(--space-3) var(--space-4)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', textDecoration: 'none', color: 'var(--text-primary)', background: 'var(--bg-input)', transition: 'all var(--transition-fast)' }}
                      onMouseEnter={e => { e.currentTarget.style.background = 'var(--color-danger-light)'; e.currentTarget.style.borderColor = 'var(--color-danger)'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = 'var(--bg-input)'; e.currentTarget.style.borderColor = 'var(--border-color)'; }}
                    >
                      <i className="fas fa-file-pdf" style={{ color: 'var(--color-danger)', fontSize: '1.1rem', flexShrink: 0 }} />
                      <span style={{ flex: 1, fontSize: 'var(--text-sm)', fontWeight: 500 }}>{d.file_name}</span>
                      <i className="fas fa-arrow-up-right-from-square" style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }} />
                    </a>
                  ))}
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
                const dc = r.decision === 'approve' ? 'var(--color-success)' : r.decision === 'reject' ? 'var(--color-danger)' : 'var(--color-warning)';
                const db = r.decision === 'approve' ? 'var(--color-success-light)' : r.decision === 'reject' ? 'var(--color-danger-light)' : 'var(--color-warning-light)';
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
              {progress_updates.length === 0 ? (
                <div className="card" style={{ padding: 'var(--space-6)' }}>
                  <EmptyState icon="fa-chart-line" title="No progress updates" body="Milestone updates will appear here as the research progresses." />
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
                { icon: 'fa-map-marker-alt',      label: 'Campus',     value: proposal.presenter_campus || null },
                ...(proposal.submission_type === 'proposal' ? [
                  { icon: 'fa-chalkboard-teacher', label: 'Presenter',  value: proposal.presenter_name },
                  { icon: 'fa-university',         label: 'College',    value: proposal.presenter_college },
                  { icon: 'fa-users',              label: 'Proponents', value: proposal.proponents },
                ] : []),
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

          {/* ── Research Potential tags ── */}
          {canTagResearchPotential && (
            <div className="card" style={{ padding: 'var(--space-4) var(--space-5)' }}>
              <div style={{ fontWeight: 700, fontSize: 'var(--text-xs)', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 'var(--space-4)' }}>
                Research Potential
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                {[
                  { field: 'funding_eligible',           label: 'Candidate for external funding' },
                  { field: 'tech_transfer_potential',    label: 'Candidate for tech transfer' },
                  { field: 'commercialization_potential', label: 'Candidate for commercialization' },
                ].map(({ field, label }) => {
                  const checked = !!proposal[field];
                  const isSaving = savingFlag === field;
                  return (
                    <label key={field} style={{
                      display: 'flex', alignItems: 'center', gap: 'var(--space-3)',
                      fontSize: 'var(--text-sm)', color: 'var(--text-secondary)',
                      cursor: isSaving ? 'wait' : 'pointer',
                    }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={isSaving}
                        onChange={() => toggleFlag(field, !checked)}
                      />
                      <span style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{label}</span>
                      {isSaving && <i className="fas fa-circle-notch fa-spin" style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }} />}
                    </label>
                  );
                })}
              </div>
            </div>
          )}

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
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', textTransform: 'capitalize' }}>{u.role}</div>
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
      <Modal open={modal} onClose={() => setModal(false)} title={STATUS_ACTIONS.find(a => a.key === action)?.label || 'Review'}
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
  const canSeeAll = ['admin', 'coordinator', 'staff', 'director'].includes(userRole);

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
