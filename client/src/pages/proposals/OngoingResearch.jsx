import SummaryCard from '../../components/ui/SummaryCard.jsx';
import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { OUTPUT_RECORD_TRACKS, useResearchOutputs, useResearchTrack } from '../../hooks/useResearchOutputs.js';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import DateRangeFilter from '../../components/ui/DateRangeFilter.jsx';
import ResearchTrackDropdown from '../../components/ui/ResearchTrackDropdown.jsx';
import ResearchStatusDropdown from '../../components/ui/ResearchStatusDropdown.jsx';
import QuarterYearFilter from '../../components/ui/QuarterYearFilter.jsx';
import { formatDate } from '../../utils/helpers.js';
import { isProposalEndingSoon } from '../../utils/proposalDeadline.js';
import NewSubmissionButton from '../../components/proposals/NewSubmissionButton.jsx';
import FuturePlansActionMenu from '../../components/proposals/FuturePlansActionMenu.jsx';
import AcademicRankFilter from '../../components/proposals/AcademicRankFilter.jsx';
import ResearchOutputResults from '../../components/proposals/ResearchOutputResults.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { proposalsApi } from '../../api/proposalsApi.js';

const UPDATE_REQUEST_TEMPLATES = [
  'Kindly update your research progress and milestone status.',
  'Please submit the latest accomplishments, challenges, and next steps.',
  'Please update the research timeline and explain any delayed milestones.',
];

/**
 * Ongoing Research — table view
 *
 * Shows ALL of the faculty member's proposals (including quick-submit drafts)
 * in a filterable table so they can see every piece of research and its
 * current stage at a glance.
 *
 * Columns: #, Title, Author, Start Date, End Date, Stage, Actions
 *
 * Top filter chips let the user narrow by workflow bucket.
 */

/* ─── Status → bucket mapping ─────────────────────────────────────────── */
const BUCKETS = [
  { key: 'all', label: 'All', statuses: null },
  { key: 'draft', label: 'Draft', statuses: ['draft'] },
  { key: 'submitted', label: 'Submitted', statuses: ['submitted'] },
  { key: 'under_review', label: 'Under Hearing / Review', statuses: ['research_hearing', 'in_house_review', 'review_completed', 'deferred', 'revision'] },
  { key: 'ongoing', label: 'Ongoing', statuses: ['approved', 'ongoing', 'suspended'] },
  { key: 'completed', label: 'Completed', statuses: ['completed'] },
  { key: 'rejected', label: 'Not Approved', statuses: ['rejected', 'terminated'] },
];

const BUCKET_TITLES = {
  all: 'All Research',
  draft: 'Draft Research',
  submitted: 'Submitted Research',
  under_review: 'Research Under Hearing / Review',
  ongoing: 'Ongoing Research',
  completed: 'Completed Research',
  rejected: 'Not Approved Research',
};

const STATUS_BUCKET = {};
for (const b of BUCKETS) {
  if (b.statuses) for (const s of b.statuses) STATUS_BUCKET[s] = b.key;
}

const SUBMISSION_TYPES = [
  { key: 'all', label: 'All Research', icon: 'fa-layer-group' },
  { key: 'proposal', label: 'Proposals', icon: 'fa-file-lines' },
  { key: 'complete_paper', label: 'Complete Papers', icon: 'fa-file-circle-check' },
  { key: 'ongoing', label: 'Ongoing', icon: 'fa-spinner' },
];

const TRACK_FILTERS = [
  { key: 'all', label: 'Research Output' },
  { key: 'ongoing', label: 'Ongoing' },
  { key: 'publication', label: 'Publication' },
  { key: 'policy', label: 'Policies' },
  { key: 'tech_transfer', label: 'Technology Transfer' },
  { key: 'funding', label: 'Funding Opportunities' },
  { key: 'commercialization', label: 'Commercialization' },
  { key: 'presentation', label: 'Presentation' },
];

function hasFinalOutcome(proposal) {
  return Boolean(
    proposal.has_tech_transfer ||
    proposal.has_policy ||
    proposal.has_commercialization ||
    proposal.has_publication ||
    proposal.has_presentation ||
    proposal.funding_eligible
  );
}

function TrackBadges({ proposal }) {
  const hasTechTransfer = Boolean(proposal.has_tech_transfer);
  const hasPolicy = Boolean(proposal.has_policy);
  const hasCommercialization = Boolean(proposal.has_commercialization);
  const hasPublication = Boolean(proposal.has_publication);
  const hasFunding = Boolean(proposal.funding_eligible);
  const hasPresentation = Boolean(proposal.has_presentation);

  if (!hasTechTransfer && !hasPolicy && !hasCommercialization && !hasPublication && !hasFunding && !hasPresentation) {
    return null;
  }

  return (
    <div aria-label="Research outcomes" style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 7 }}>
      {hasTechTransfer && (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '1px 6px', borderRadius: 4, fontSize: '0.68rem', fontWeight: 600, background: 'rgba(139,92,246,0.12)', color: '#7c3aed' }}>
          <i className="fas fa-lightbulb" style={{ fontSize: '0.6rem' }} /> Technology Transferred
        </span>
      )}
      {hasPolicy && (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '1px 6px', borderRadius: 4, fontSize: '0.68rem', fontWeight: 600, background: 'rgba(59,130,246,0.12)', color: '#2563eb' }}>
          <i className="fas fa-gavel" style={{ fontSize: '0.6rem' }} /> Policy
        </span>
      )}
      {hasCommercialization && (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '1px 6px', borderRadius: 4, fontSize: '0.68rem', fontWeight: 600, background: 'rgba(245,158,11,0.12)', color: '#d97706' }}>
          <i className="fas fa-store" style={{ fontSize: '0.6rem' }} /> Commercialized
        </span>
      )}
      {hasPublication && (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '1px 6px', borderRadius: 4, fontSize: '0.68rem', fontWeight: 600, background: 'rgba(16,185,129,0.12)', color: '#059669' }}>
          <i className="fas fa-book" style={{ fontSize: '0.6rem' }} /> Published
        </span>
      )}
      {hasFunding && (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '1px 6px', borderRadius: 4, fontSize: '0.68rem', fontWeight: 600, background: 'rgba(15,118,110,0.12)', color: '#0f766e' }}>
          <i className="fas fa-hand-holding-dollar" style={{ fontSize: '0.6rem' }} /> Funding Opportunity
        </span>
      )}
      {hasPresentation && (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '1px 6px', borderRadius: 4, fontSize: '0.68rem', fontWeight: 600, background: 'rgba(79,70,229,0.12)', color: '#4f46e5' }}>
          <i className="fas fa-chalkboard" style={{ fontSize: '0.6rem' }} /> Presented
        </span>
      )}
    </div>
  );
}

function bucketOf(proposal) {
  const key = proposal.stage || proposal.status || 'draft';
  return STATUS_BUCKET[key] || 'draft';
}

/* Show co-author names or a muted "None" label. */
function CoAuthorCell({ value, currentUserName }) {
  if (!value) {
    return (
      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
        None
      </span>
    );
  }
  const names = value.split(',').map(n => n.trim());
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {names.map((n, i) => {
        const isSelf = Boolean(currentUserName && n.toLowerCase().includes(currentUserName.toLowerCase()));
        return (
          <span key={i} style={{
            display: 'inline-flex', alignItems: 'center',
            fontSize: '0.8125rem',
            color: isSelf ? '#0284c7' : 'var(--text-secondary)',
            fontWeight: isSelf ? 700 : 400,
          }}>
            {n} {isSelf && (
              <span style={{
                fontSize: '0.65rem',
                padding: '1px 5px',
                borderRadius: 4,
                background: 'rgba(14, 165, 233, 0.15)',
                color: '#0284c7',
                fontWeight: 700,
              }}>
                You
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}

function DateCell({ value, warning = false }) {
  if (!value) return <span style={{ color: 'var(--text-muted)' }}>—</span>;
  return (
    <span style={{ fontSize: '0.8125rem', color: warning ? '#b91c1c' : 'var(--text-secondary)', fontWeight: warning ? 700 : 400, whiteSpace: 'nowrap' }}>
      {warning && <i className="fas fa-triangle-exclamation" style={{ marginRight: 5 }} aria-hidden="true" />}
      {formatDate(value)}
    </span>
  );
}

/** Clickable file link with size sub-label. */
function FileCell({ fileName, filePath, fileSize }) {
  if (!fileName || !filePath) {
    return <span style={{ color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.78rem' }}>Not submitted</span>;
  }
  const ext = fileName.split('.').pop().toLowerCase();
  const iconMap = { pdf: 'fa-file-pdf', doc: 'fa-file-word', docx: 'fa-file-word', xlsx: 'fa-file-excel', xls: 'fa-file-excel' };
  const icon = iconMap[ext] || 'fa-file';
  const colorMap = { pdf: '#e53e3e', doc: '#3b82f6', docx: '#3b82f6', xlsx: '#16a34a', xls: '#16a34a' };
  const color = colorMap[ext] || 'var(--text-muted)';
  const fileUrl = filePath.startsWith('/') ? filePath : (filePath.startsWith('uploads/') ? `/${filePath}` : `/uploads/${filePath}`);

  return (
    <a
      href={fileUrl}
      target="_blank"
      rel="noopener noreferrer"
      title={`Download ${fileName}`}
      style={{
        display: 'inline-flex', alignItems: 'flex-start', gap: 6,
        color: 'var(--color-primary)', textDecoration: 'none',
        fontSize: '0.8125rem', fontWeight: 500,
        maxWidth: 180, wordBreak: 'break-word',
      }}
    >
      <i
        className={`fas ${icon}`}
        style={{ color, fontSize: '1.05rem', flexShrink: 0, marginTop: 2 }}
      />
      <span>
        <span style={{ display: 'block', lineHeight: 1.35 }}>{fileName}</span>
        {fileSize > 0 && (
          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 400 }}>
            {fileSize >= 1048576
              ? `${(fileSize / 1048576).toFixed(1)} MB`
              : `${Math.round(fileSize / 1024)} KB`}
          </span>
        )}
      </span>
    </a>
  );
}

/* ─── Summary stat card ────────────────────────────────────────────────── */
function Stat({ icon, label, value }) { return <SummaryCard icon={icon} label={label} value={value} />; }


/* ─── Main component ───────────────────────────────────────────────────── */
export default function OngoingResearch() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const isOversight = ['admin', 'coordinator', 'director', 'executive', 'staff'].includes(user?.role);
  const isWriteManager = ['admin', 'coordinator'].includes(user?.role);
  const canCreate = ['admin', 'coordinator', 'faculty'].includes(user?.role);

  const normalizeBucket = (raw) => {
    if (!raw) return 'all';
    const aliases = {
      active: 'ongoing',
      done: 'completed',
      review: 'under_review',
      hearing: 'under_review',
      pending: 'submitted',
      not_approved: 'rejected',
    };
    const key = aliases[raw] || raw;
    return BUCKETS.some(b => b.key === key) ? key : 'all';
  };

  const normalizeSubmissionType = (raw) => {
    if (!raw) return 'all';
    const lower = String(raw).toLowerCase();
    if (['proposal', 'proposals'].includes(lower)) return 'proposal';
    if (['complete_paper', 'complete_papers', 'complete-paper', 'complete-papers'].includes(lower)) return 'complete_paper';
    if (['ongoing', 'on-going', 'active'].includes(lower)) return 'ongoing';
    return 'all';
  };

  const [submissionType, setSubmissionType] = useState(() =>
    normalizeSubmissionType(searchParams.get('type') || searchParams.get('submission_type'))
  );
  const [bucket, setBucket] = useState(() => normalizeBucket(searchParams.get('status')));
  const [track, setTrack] = useResearchTrack();
  const [academicRank, setAcademicRank] = useState('all');
  const [year, setYear] = useState('all');
  const [quarter, setQuarter] = useState('all');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [requestUpdateTarget, setRequestUpdateTarget] = useState(null);
  const [requestUpdateMessage, setRequestUpdateMessage] = useState('');
  const [requestUpdateSaving, setRequestUpdateSaving] = useState(false);
  const [requestUpdateError, setRequestUpdateError] = useState('');
  const [requestUpdateNotice, setRequestUpdateNotice] = useState('');
  const showingOutputs = OUTPUT_RECORD_TRACKS.includes(track);
  const outputs = useResearchOutputs({ track, search, year, quarter, dateFrom, dateTo });

  const openRequestUpdate = (proposal) => {
    setRequestUpdateTarget(proposal);
    setRequestUpdateMessage(UPDATE_REQUEST_TEMPLATES[0]);
    setRequestUpdateError('');
  };

  const closeRequestUpdate = () => {
    if (requestUpdateSaving) return;
    setRequestUpdateTarget(null);
    setRequestUpdateError('');
  };

  const sendRequestUpdate = async () => {
    if (!requestUpdateTarget || !requestUpdateMessage.trim()) return;
    setRequestUpdateSaving(true);
    setRequestUpdateError('');
    try {
      const response = await proposalsApi.requestUpdate(requestUpdateTarget.id, {
        message: requestUpdateMessage.trim(),
      });
      setRequestUpdateNotice(response.data?.message || 'Update request sent to the research authors successfully.');
      setRequestUpdateTarget(null);
      await refetch();
    } catch (err) {
      setRequestUpdateError(err.response?.data?.error || 'Failed to send the update request.');
    } finally {
      setRequestUpdateSaving(false);
    }
  };

  // Keep filters in sync if URL searchParams change (e.g. sidebar navigation)
  useEffect(() => {
    setBucket(normalizeBucket(searchParams.get('status')));
    const typeParam = searchParams.get('type') || searchParams.get('submission_type');
    setSubmissionType(normalizeSubmissionType(typeParam));
  }, [searchParams]);

  useEffect(() => {
    document.title = 'Research | EVSU RMEIMS';
  }, []);

  const handleSubmissionTypeChange = (newType) => {
    setSubmissionType(newType);
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      if (newType === 'all') {
        next.delete('type');
        next.delete('submission_type');
      } else {
        next.set('type', newType);
      }
      return next;
    }, { replace: true });
  };

  const handleBucketChange = (newBucket) => {
    setBucket(newBucket);
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      if (newBucket === 'all') {
        next.delete('status');
      } else {
        next.set('status', newBucket);
      }
      return next;
    }, { replace: true });
  };

  const { data, loading, error, refetch } = useFetch(
    '/proposals',
    { per_page: 100, sort: 'created_at', order: 'desc' },
    { allPages: true },
  );

  useEffect(() => {
    const onProposalUpdated = () => refetch();
    window.addEventListener('rmeims:proposal_updated', onProposalUpdated);
    return () => window.removeEventListener('rmeims:proposal_updated', onProposalUpdated);
  }, [refetch]);

  const proposals = data?.data || [];
  const observedAcademicRanks = proposals.map(proposal => proposal.academic_rank).filter(Boolean);

  /* Helper to classify proposal vs complete paper */
  const isCompletedResearch = (p) => p.stage === 'completed' || p.status === 'completed' || Number(p.progress_percent) >= 100;
  const isCompletePaperSubmission = (p) => p.submission_type === 'complete_paper' || ((p.submission_type || 'proposal') === 'proposal' && isCompletedResearch(p));
  const isProposalSubmission = (p) => (p.submission_type || 'proposal') === 'proposal' && !isCompletedResearch(p);

  /* Submission Type counts across all proposals */
  const typeCounts = {
    all: proposals.length,
    proposal: proposals.filter(isProposalSubmission).length,
    complete_paper: proposals.filter(isCompletePaperSubmission).length,
    ongoing: proposals.filter(p => !isCompletedResearch(p) && Boolean(p.is_ongoing || ['approved', 'ongoing'].includes(p.stage))).length,
  };

  /* Scoped proposals based on selected submission type or category */
  const scopedProposals = submissionType === 'all'
    ? proposals
    : submissionType === 'ongoing'
      ? proposals.filter(p => !isCompletedResearch(p) && Boolean(p.is_ongoing || ['approved', 'ongoing'].includes(p.stage)))
      : submissionType === 'complete_paper'
        ? proposals.filter(isCompletePaperSubmission)
        : proposals.filter(isProposalSubmission);

  /* Bucket counts */
  const counts = { all: scopedProposals.length };
  for (const b of BUCKETS) if (b.key !== 'all') counts[b.key] = 0;
  for (const p of scopedProposals) {
    const k = bucketOf(p);
    if (counts[k] !== undefined) counts[k]++;
  }

  /* Pathway / Track counts */
  const trackCounts = {
    all: scopedProposals.length,
    ongoing: scopedProposals.filter(p => !isCompletedResearch(p) && Boolean(p.is_ongoing || ['approved', 'ongoing'].includes(p.stage))).length,
    funding: scopedProposals.filter(p => Boolean(p.funding_eligible)).length,
    ...outputs.counts,
  };

  /* Year counts */
  const yearCounts = { all: scopedProposals.length };
  for (const p of scopedProposals) {
    const y = p.cycle_year || (p.created_at ? new Date(p.created_at).getFullYear() : null);
    if (y) {
      yearCounts[y] = (yearCounts[y] || 0) + 1;
    }
  }

  /* Quarter counts */
  const quarterCounts = {
    all: scopedProposals.length,
    1: scopedProposals.filter(p => String(p.quarter) === '1').length,
    2: scopedProposals.filter(p => String(p.quarter) === '2').length,
    3: scopedProposals.filter(p => String(p.quarter) === '3').length,
    4: scopedProposals.filter(p => String(p.quarter) === '4').length,
  };

  /* Apply bucket + track + year + quarter + search + date filter */
  const visible = scopedProposals.filter(p => {
    if (bucket !== 'all' && bucketOf(p) !== bucket) return false;
    if (academicRank !== 'all' && p.academic_rank !== academicRank) return false;
    if (track !== 'all') {
      if (track === 'ongoing' && (isCompletedResearch(p) || (!p.is_ongoing && !['approved', 'ongoing'].includes(p.stage)))) return false;
      if (track === 'funding' && !p.funding_eligible) return false;
    }
    if (year !== 'all') {
      const pYear = p.cycle_year || (p.created_at ? new Date(p.created_at).getFullYear() : null);
      if (String(pYear) !== String(year)) return false;
    }
    if (quarter !== 'all') {
      if (String(p.quarter) !== String(quarter)) return false;
    }
    if (search) {
      const q = search.toLowerCase();
      const name = `${p.first_name ?? ''} ${p.last_name ?? ''}`.toLowerCase();
      const co = (p.co_authors ?? '').toLowerCase();
      if (!(p.title ?? '').toLowerCase().includes(q) && !name.includes(q) && !co.includes(q)) {
        return false;
      }
    }
    if (dateFrom || dateTo) {
      const pStart = p.start_date ? p.start_date.slice(0, 10) : null;
      const pSub = (p.submitted_at || p.created_at) ? (p.submitted_at || p.created_at).slice(0, 10) : null;
      const inRange = (d) => {
        if (!d) return false;
        if (dateFrom && d < dateFrom) return false;
        if (dateTo && d > dateTo) return false;
        return true;
      };
      if (!inRange(pStart) && !inRange(pSub)) return false;
    }
    return true;
  });

  /* Summary stats */
  const total = scopedProposals.length;
  const drafts = counts.draft || 0;
  const submitted = counts.submitted || 0;
  const inReview = counts.under_review || 0;
  const ongoing = counts.ongoing || 0;
  const done = counts.completed || 0;

  /* ── Loading skeleton ── */
  if (loading) {
    return (
      <div className="content animate-in">
        <div className="content__header">
          <h1 className="content__title">
            <i className="fas fa-diagram-project" style={{ marginRight: 10, color: 'var(--color-primary)' }} />
            {bucket === 'all'
              ? (submissionType === 'proposal'
                ? 'Research Proposals'
                : submissionType === 'complete_paper'
                  ? 'Complete Papers'
                  : submissionType === 'ongoing'
                    ? 'Ongoing Research'
                    : 'All Research')
              : (BUCKET_TITLES[bucket] || 'Research by Status')}
          </h1>
        </div>
        <div style={{ display: 'flex', gap: 8, marginBottom: 'var(--space-4)' }}>
          {[1, 2, 3, 4].map(i => (
            <div key={i} style={{ width: 120, height: 32, borderRadius: 20, background: 'var(--bg-body)', animation: 'skeleton-pulse 1.4s ease-in-out infinite' }} />
          ))}
        </div>
        <div style={{ display: 'flex', gap: 12, marginBottom: 'var(--space-6)', flexWrap: 'wrap' }}>
          {[1, 2, 3, 4, 5, 6].map(i => (
            <div key={i} style={{ flex: '1 1 120px', height: 62, borderRadius: 'var(--radius-lg)', background: 'var(--bg-body)', animation: 'skeleton-pulse 1.4s ease-in-out infinite' }} />
          ))}
        </div>
        <div className="card" style={{ height: 300, animation: 'skeleton-pulse 1.4s ease-in-out infinite' }} />
      </div>
    );
  }

  /* ── Error state ── */
  if (error) {
    return (
      <div className="content animate-in">
        <div style={{ padding: 'var(--space-10)', textAlign: 'center', color: 'var(--color-danger)' }}>
          <i className="fas fa-triangle-exclamation" style={{ fontSize: '2rem', marginBottom: 10, display: 'block' }} />
          {error}
          <br />
          <button className="btn btn--ghost btn--sm" onClick={refetch} style={{ marginTop: 12, gap: 6 }}>
            <i className="fas fa-rotate-right" /> Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="content animate-in">
      {/* ── Header ── */}
      <div className="content__header">
        <div>
          <h1 className="content__title">
            <i className="fas fa-diagram-project" style={{ marginRight: 10, color: 'var(--color-primary)' }} />
            {bucket === 'all'
              ? (submissionType === 'proposal'
                ? 'Research Proposals'
                : submissionType === 'complete_paper'
                  ? 'Complete Papers'
                  : submissionType === 'ongoing'
                    ? 'Ongoing Research'
                    : 'All Research')
              : (BUCKET_TITLES[bucket] || 'Research by Status')}
          </h1>
          <p className="content__subtitle">
            {isOversight
              ? (submissionType === 'proposal'
                ? 'All research proposals and their current stage in the review pipeline.'
                : submissionType === 'complete_paper'
                  ? 'All complete papers and completed research projects.'
                  : submissionType === 'ongoing'
                    ? 'All actively ongoing research projects currently in progress.'
                    : 'All research proposals, complete papers, and linked research outputs in one view.')
              : (submissionType === 'proposal'
                ? 'Your research proposals and their current review progress.'
                : submissionType === 'complete_paper'
                  ? 'Your complete papers and completed research projects.'
                  : submissionType === 'ongoing'
                    ? 'Your actively ongoing research projects currently in progress.'
                    : 'All your proposals, complete papers, and linked research outputs in one view.')}
          </p>
        </div>
        {canCreate && (
          <div className="content__actions">
            <NewSubmissionButton label="Add Research" />
          </div>
        )}
      </div>

      {requestUpdateNotice && (
        <div className="alert alert--success" role="status" style={{ marginBottom: 14 }}>
          {requestUpdateNotice}
        </div>
      )}

      {/* ── Submission Type Tabs (All Research / Proposals / Complete Papers) ── */}
      <div className="filter-chips" style={{ marginBottom: 'var(--space-4)' }}>
        {SUBMISSION_TYPES.map(tab => {
          const isActive = submissionType === tab.key;
          const count = typeCounts[tab.key] ?? 0;
          return (
            <button
              key={tab.key}
              type="button"
              className={`filter-chip${isActive ? ' filter-chip--active' : ''}`}
              aria-pressed={isActive}
              onClick={() => handleSubmissionTypeChange(tab.key)}
            >
              <i className={`fas ${tab.icon}`} style={{ marginRight: 6 }} />
              {tab.label}
              <span className="filter-chip__count">{count}</span>
            </button>
          );
        })}
      </div>

      {/* ── Summary stats ── */}
      <div className="summary-cards" style={{ marginBottom: 'var(--space-5)' }}>
        <Stat icon="fa-layer-group" label="Total" value={total} color="var(--color-primary)" />
        <Stat icon="fa-file-pen" label="Drafts" value={drafts} color="var(--text-muted)" />
        <Stat icon="fa-paper-plane" label="Submitted" value={submitted} color="#3b82f6" />
        <Stat icon="fa-gavel" label="In Review" value={inReview} color="#f59e0b" />
        <Stat icon="fa-spinner" label="Ongoing" value={ongoing} color="#06b6d4" />
        <Stat icon="fa-flag-checkered" label="Completed" value={done} color="#10b981" />
      </div>

      {/* ── Filter bar: Search, Status dropdown, Pathway dropdown, Date filter ── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 'var(--space-4)' }}>
        {/* Search */}
        <div style={{ position: 'relative', minWidth: 220, flex: '1 1 240px', maxWidth: 360 }}>
          <i className="fas fa-search" style={{
            position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)',
            color: 'var(--text-muted)', fontSize: '0.8rem', pointerEvents: 'none',
          }} />
          <input
            type="text"
            className="form-input"
            placeholder="Search title or author…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ paddingLeft: 34, fontSize: '0.85rem', height: 36 }}
          />
        </div>

        {/* Workflow Status Dropdown */}
        {!showingOutputs && <ResearchStatusDropdown
          value={bucket}
          onChange={handleBucketChange}
          counts={counts}
        />}

        {/* Pathway Dropdown */}
        <ResearchTrackDropdown
          value={track}
          onChange={setTrack}
          counts={trackCounts}
        />

        {isOversight && !showingOutputs && (
          <>
            <AcademicRankFilter
              value={academicRank}
              onChange={setAcademicRank}
              observedRanks={observedAcademicRanks}
            />
          </>
        )}

        {/* Filter by Quarter and Year */}
        <QuarterYearFilter
          year={year}
          onYearChange={setYear}
          quarter={quarter}
          onQuarterChange={setQuarter}
          yearCounts={showingOutputs ? undefined : yearCounts}
          quarterCounts={showingOutputs ? undefined : quarterCounts}
        />

        {/* Date Filter */}
        <DateRangeFilter
          from={dateFrom}
          to={dateTo}
          onFromChange={setDateFrom}
          onToChange={setDateTo}
          label={track === 'publication' ? 'Publication date' : 'Date'}
        />

        {/* Live records count indicator */}
        <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginLeft: 'auto' }}>
          {showingOutputs
            ? outputs.total != null && `${outputs.total} ${track === 'publication' ? 'publication' : 'record'}${outputs.total === 1 ? '' : 's'}`
            : `${visible.length} record${visible.length === 1 ? '' : 's'}`}
        </span>
      </div>

      {/* ── Table ── */}
      {showingOutputs ? <ResearchOutputResults result={outputs} track={track} /> : <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-scroll">
          <table className="table" style={{ minWidth: 1200 }}>
            <thead>
              <tr>
                <th className="table__rownum table__th--middle" style={{ paddingLeft: 'var(--space-6)', width: 40 }}>#</th>
                <th className="table__th--middle" style={{ minWidth: 240 }}>Title</th>
                <th className="table__th--middle" style={{ minWidth: 140 }}>Author</th>
                <th className="table__th--middle" style={{ minWidth: 160 }}>Co-Author(s)</th>
                <th className="table__th--middle" style={{ minWidth: 105 }}>Start Date</th>
                <th className="table__th--middle" style={{ minWidth: 105 }}>End Date</th>
                <th className="table__th--middle" style={{ minWidth: 190 }}>Documents</th>
                <th className="table__th--middle" style={{ minWidth: 210 }}>Status</th>
                <th className="table__th--middle">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ padding: 'var(--space-12)', textAlign: 'center', color: 'var(--text-muted)' }}>
                    <i className="fas fa-folder-open" style={{ fontSize: '2.5rem', display: 'block', marginBottom: 12, opacity: 0.25 }} />
                    <div style={{ fontWeight: 600, fontSize: '0.95rem', marginBottom: 4 }}>
                      {proposals.length === 0
                        ? 'No research records yet'
                        : scopedProposals.length === 0
                          ? `No ${submissionType === 'complete_paper' ? 'complete papers' : submissionType === 'ongoing' ? 'ongoing research' : 'proposals'} yet`
                          : 'No results match your filter'}
                    </div>
                    <div style={{ fontSize: '0.82rem' }}>
                      {proposals.length === 0
                        ? 'Submitted proposals and complete papers will appear here.'
                        : scopedProposals.length === 0
                          ? `No ${submissionType === 'complete_paper' ? 'complete papers' : submissionType === 'ongoing' ? 'ongoing research projects' : 'proposals'} found.`
                          : 'Try a different filter or clear the search.'}
                    </div>
                  </td>
                </tr>
              ) : (
                visible.map((p, i) => {
                  const authorName = [p.first_name, p.last_name].filter(Boolean).join(' ') || '—';
                  const displayStage = p.stage || p.status || 'draft';
                  const isPaper = isCompletePaperSubmission(p);
                  const myName = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || user?.name || '';
                  const myNameLower = myName.trim().toLowerCase();
                  const coAuthorIds = (p.co_author_instructor_ids ? String(p.co_author_instructor_ids).split(',') : []).map(Number);
                  const coAuthorNames = (p.co_authors ? p.co_authors.split(',') : []).map(s => s.trim().toLowerCase());
                  const isLeadAuthor = Boolean(user?.instructor_id && p.instructor_id && Number(p.instructor_id) === Number(user.instructor_id));
                  const isCoAuthor = !isLeadAuthor && Boolean(
                    (user?.instructor_id && coAuthorIds.includes(Number(user.instructor_id))) ||
                    (myNameLower && coAuthorNames.some(name => name && (name === myNameLower || name.includes(myNameLower) || myNameLower.includes(name))))
                  );
                  const isCompleted = p.stage === 'completed' || p.status === 'completed' || Number(p.progress_percent) >= 100;
                  const endingSoon = !isPaper && isProposalEndingSoon(p);
                  const canLogProgress = !isPaper && !isCompleted && p.stage === 'ongoing' && (isLeadAuthor || isCoAuthor);
                  const canRequestUpdate = isWriteManager && !isPaper && !isCompleted && ['submitted', 'under_review', 'approved', 'ongoing', 'active', 'revision'].includes(p.status);
                  const canManageOutput = isWriteManager || (user?.role === 'faculty' && isLeadAuthor);

                  return (
                    <tr
                      key={p.id}
                      className={endingSoon ? 'table__row--deadline-warning' : undefined}
                      title={endingSoon ? 'This proposal is within three months of its end date.' : undefined}
                    >
                      <td className="table__rownum" style={{ paddingLeft: 'var(--space-6)' }}>
                        {i + 1}
                      </td>

                      {/* Title */}
                      <td style={{ minWidth: 240, maxWidth: 320 }}>
                        <Link
                          to={`/research/${p.id}`}
                          title={p.title}
                          style={{
                            fontWeight: 600,
                            color: 'var(--text-primary)',
                            fontSize: '0.875rem',
                            display: 'block',
                            wordBreak: 'break-word',
                            lineHeight: 1.4,
                          }}
                        >
                          {p.title || '—'}
                        </Link>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '1px 6px',
                            borderRadius: 4,
                            fontSize: '0.68rem',
                            fontWeight: 600,
                            background: isPaper ? 'rgba(139, 92, 246, 0.12)' : 'rgba(59, 130, 246, 0.12)',
                            color: isPaper ? '#7c3aed' : '#2563eb',
                          }}>
                            <i className={`fas ${isPaper ? 'fa-file-circle-check' : 'fa-file-lines'}`} style={{ fontSize: '0.6rem' }} />
                            {isPaper ? 'Complete Paper' : 'Proposal'}
                          </span>
                          {isCoAuthor && (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '1px 7px',
                              borderRadius: 4,
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              background: 'rgba(14, 165, 233, 0.12)',
                              color: '#0284c7',
                              border: '1px solid rgba(14, 165, 233, 0.25)',
                            }}
                              title="You are tagged as a co-author on this study. No duplicate upload required."
                            >
                              Tagged as Co-Author
                            </span>
                          )}
                          {p.cycle_year && (
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                              {p.cycle_year}{p.quarter ? ` · Q${p.quarter}` : ''}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Author */}
                      <td style={{ minWidth: 140, fontSize: '0.8125rem' }}>
                        <span style={{ color: 'var(--text-secondary)', fontWeight: 500, display: 'block' }}>
                          {authorName}
                        </span>
                        {p.academic_rank && (
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', marginTop: 1 }}>
                            {p.academic_rank}
                          </span>
                        )}
                        {isCoAuthor && (
                          <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'block', marginTop: 1 }}>
                            Lead Author
                          </span>
                        )}
                      </td>

                      {/* Co-Author(s) */}
                      <td style={{ minWidth: 160 }}>
                        <CoAuthorCell value={p.co_authors} currentUserName={myName} />
                      </td>

                      {/* Start Date */}
                      <td style={{ minWidth: 105 }}>
                        <DateCell value={p.start_date} />
                      </td>

                      {/* End Date */}
                      <td style={{ minWidth: 105 }}>
                        <DateCell value={p.end_date} warning={endingSoon} />
                      </td>

                      {/* Documents */}
                      <td style={{ minWidth: 190 }}>
                        <FileCell fileName={p.file_name} filePath={p.file_path} fileSize={p.file_size} />
                      </td>

                      {/* Stage */}
                      <td style={{ minWidth: 210 }}>
                        {!hasFinalOutcome(p) && (
                          <StatusBadge kind="stage" status={displayStage} submissionType={isPaper ? 'complete_paper' : 'proposal'} />
                        )}
                        <TrackBadges proposal={p} />
                      </td>

                      {/* Actions */}
                      <td>
                        <div className="research-table-actions">
                          <Link
                            to={`/research/${p.id}`}
                            className="btn btn--neutral btn--sm"
                            title="View proposal"
                          >
                            <i className="fas fa-eye" />
                            <span>View</span>
                          </Link>

                          {(isWriteManager || isLeadAuthor || isCoAuthor) && (
                            <Link
                              to={`/research/${p.id}/edit`}
                              className="btn btn--warning btn--sm"
                              title="Edit proposal"
                            >
                              <i className="fas fa-pen" />
                              <span>Edit</span>
                            </Link>
                          )}

                          {canLogProgress && (
                            <Link
                              to={`/research/${p.id}?action=log-progress`}
                              className="btn btn--success btn--sm"
                              title="Log milestone or progress update"
                            >
                              <i className="fas fa-chart-line" />
                              <span>Log Update</span>
                            </Link>
                          )}

                          {canRequestUpdate && (
                            <button
                              type="button"
                              onClick={() => openRequestUpdate(p)}
                              className="btn btn--primary btn--sm"
                              title="Ask research authors for a progress update"
                            >
                              <i className="fas fa-bullhorn" />
                              <span>Request Update</span>
                            </button>
                          )}

                          {isCompleted && (
                            <FuturePlansActionMenu
                              proposal={p}
                              onUpdated={refetch}
                              canCreateOutput={canManageOutput}
                            />
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>}

      {/* Row count */}
      {!showingOutputs && visible.length > 0 && (
        <div style={{ marginTop: 10, fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'right' }}>
          Showing {visible.length} of {scopedProposals.length} {submissionType === 'complete_paper' ? 'complete paper' : submissionType === 'proposal' ? 'proposal' : submissionType === 'ongoing' ? 'ongoing project' : 'research record'}{scopedProposals.length !== 1 ? 's' : ''}
        </div>
      )}

      <Modal
        open={!!requestUpdateTarget}
        onClose={closeRequestUpdate}
        title="Request Research Progress Update"
        size="md"
        footer={(
          <>
            <button type="button" className="btn btn--ghost" onClick={closeRequestUpdate} disabled={requestUpdateSaving}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={sendRequestUpdate}
              disabled={requestUpdateSaving || !requestUpdateMessage.trim()}
            >
              {requestUpdateSaving
                ? <><i className="fas fa-spinner fa-spin" /> Sending…</>
                : <><i className="fas fa-paper-plane" /> Send Request</>}
            </button>
          </>
        )}
      >
        {requestUpdateTarget && (
          <>
            <p style={{ margin: '0 0 14px', color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
              Send an official progress reminder to the research authors of:<br />
              <strong style={{ color: 'var(--text-primary)' }}>{requestUpdateTarget.title}</strong>
            </p>

            <div style={{ marginBottom: 14, padding: '10px 12px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 6 }}>
                Recipients
              </div>
              <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}>
                {[`${requestUpdateTarget.first_name || ''} ${requestUpdateTarget.last_name || ''}`.trim(), requestUpdateTarget.co_authors]
                  .filter(Boolean).join(', ')}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 14 }}>
              {UPDATE_REQUEST_TEMPLATES.map(template => (
                <button
                  key={template}
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setRequestUpdateMessage(template)}
                  style={{ textAlign: 'left', justifyContent: 'flex-start', background: requestUpdateMessage === template ? 'var(--color-primary-light)' : 'transparent' }}
                >
                  {template}
                </button>
              ))}
            </div>

            {requestUpdateError && <div className="alert alert--danger" style={{ marginBottom: 12 }}>{requestUpdateError}</div>}

            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label" htmlFor="research-list-request-update-message">Message / Instructions *</label>
              <textarea
                id="research-list-request-update-message"
                className="form-input form-textarea"
                rows={4}
                value={requestUpdateMessage}
                onChange={event => setRequestUpdateMessage(event.target.value)}
                disabled={requestUpdateSaving}
                required
              />
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}
