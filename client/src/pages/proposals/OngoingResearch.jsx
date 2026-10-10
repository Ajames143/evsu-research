import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import DateRangeFilter from '../../components/ui/DateRangeFilter.jsx';
import ResearchTrackDropdown from '../../components/ui/ResearchTrackDropdown.jsx';
import ResearchStatusDropdown from '../../components/ui/ResearchStatusDropdown.jsx';
import QuarterYearFilter from '../../components/ui/QuarterYearFilter.jsx';
import { formatDate } from '../../utils/helpers.js';
import NewSubmissionButton from '../../components/proposals/NewSubmissionButton.jsx';
import FuturePlansActionMenu from '../../components/proposals/FuturePlansActionMenu.jsx';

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
  { key: 'all', label: 'Future Plans', icon: 'fa-layer-group' },
  { key: 'ongoing', label: 'Ongoing', icon: 'fa-spinner', color: '#06b6d4' },
  { key: 'tech_transfer', label: 'Technology Transferred', icon: 'fa-lightbulb', color: '#8b5cf6' },
  { key: 'policy', label: 'Policies', icon: 'fa-gavel', color: '#3b82f6' },
  { key: 'commercialization', label: 'Commercialized', icon: 'fa-store', color: '#f59e0b' },
  { key: 'publication', label: 'Published', icon: 'fa-book', color: '#10b981' },
];

function TrackBadges({ proposal }) {
  const isCompleted = proposal.stage === 'completed' || proposal.status === 'completed' || Number(proposal.progress_percent) >= 100;
  const isOngoing = !isCompleted && Boolean(proposal.is_ongoing || ['approved', 'ongoing'].includes(proposal.stage));
  const hasTechTransfer = Boolean(proposal.has_tech_transfer || proposal.tech_transfer_potential);
  const hasPolicy = Boolean(proposal.has_policy);
  const hasCommercialization = Boolean(proposal.has_commercialization || proposal.commercialization_potential);
  const hasPublication = Boolean(proposal.has_publication || proposal.is_published_study);

  if (!isOngoing && !hasTechTransfer && !hasPolicy && !hasCommercialization && !hasPublication) {
    return null;
  }

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 5 }}>
      {isOngoing && (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '1px 6px', borderRadius: 4, fontSize: '0.68rem', fontWeight: 600, background: 'rgba(6,182,212,0.12)', color: '#0891b2' }}>
          <i className="fas fa-spinner" style={{ fontSize: '0.6rem' }} /> Ongoing
        </span>
      )}
      {hasTechTransfer && (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '1px 6px', borderRadius: 4, fontSize: '0.68rem', fontWeight: 600, background: 'rgba(139,92,246,0.12)', color: '#7c3aed' }}>
          <i className="fas fa-lightbulb" style={{ fontSize: '0.6rem' }} /> Tech Transferred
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
            display: 'inline-flex', alignItems: 'center', gap: 4,
            fontSize: '0.8125rem',
            color: isSelf ? '#0284c7' : 'var(--text-secondary)',
            fontWeight: isSelf ? 700 : 400,
          }}>
            <i className="fas fa-user-plus" style={{ fontSize: '0.65rem', color: isSelf ? '#0284c7' : 'var(--color-primary)', opacity: isSelf ? 1 : 0.7 }} />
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

function DateCell({ value }) {
  if (!value) return <span style={{ color: 'var(--text-muted)' }}>—</span>;
  return (
    <span style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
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
function Stat({ icon, label, value, color }) {
  return (
    <div style={{
      flex: '1 1 120px', padding: '13px 16px',
      background: '#fff', border: '1px solid var(--border-color)',
      borderRadius: 'var(--radius-lg)',
      display: 'flex', alignItems: 'center', gap: 10,
    }}>
      <div style={{
        width: 36, height: 36, borderRadius: 'var(--radius-md)', flexShrink: 0,
        background: `color-mix(in srgb, ${color} 15%, transparent)`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <i className={`fas ${icon}`} style={{ color, fontSize: '0.9rem' }} />
      </div>
      <div>
        <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1 }}>{value}</div>
        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2 }}>{label}</div>
      </div>
    </div>
  );
}


/* ─── Main component ───────────────────────────────────────────────────── */
export default function OngoingResearch() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const isManager = ['admin', 'coordinator', 'director', 'executive', 'staff'].includes(user?.role);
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
  const [track, setTrack] = useState('all');
  const [year, setYear] = useState('all');
  const [quarter, setQuarter] = useState('all');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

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
    '/proposals?per_page=200&sort=created_at&order=desc'
  );

  useEffect(() => {
    const onProposalUpdated = () => refetch();
    window.addEventListener('rmeims:proposal_updated', onProposalUpdated);
    return () => window.removeEventListener('rmeims:proposal_updated', onProposalUpdated);
  }, [refetch]);

  const proposals = data?.data || [];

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
    tech_transfer: scopedProposals.filter(p => Boolean(p.has_tech_transfer || p.tech_transfer_potential)).length,
    policy: scopedProposals.filter(p => Boolean(p.has_policy)).length,
    commercialization: scopedProposals.filter(p => Boolean(p.has_commercialization || p.commercialization_potential)).length,
    publication: scopedProposals.filter(p => Boolean(p.has_publication || p.is_published_study)).length,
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
    if (track !== 'all') {
      if (track === 'ongoing' && (isCompletedResearch(p) || (!p.is_ongoing && !['approved', 'ongoing'].includes(p.stage)))) return false;
      if (track === 'tech_transfer' && !p.has_tech_transfer && !p.tech_transfer_potential) return false;
      if (track === 'policy' && !p.has_policy) return false;
      if (track === 'commercialization' && !p.has_commercialization && !p.commercialization_potential) return false;
      if (track === 'publication' && !p.has_publication && !p.is_published_study) return false;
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
            {isManager
              ? (submissionType === 'proposal'
                ? 'All research proposals and their current stage in the review pipeline.'
                : submissionType === 'complete_paper'
                  ? 'All complete papers and completed research projects.'
                  : submissionType === 'ongoing'
                    ? 'All actively ongoing research projects currently in progress.'
                    : 'All research proposals and complete papers across the review pipeline.')
              : (submissionType === 'proposal'
                ? 'Your research proposals and their current review progress.'
                : submissionType === 'complete_paper'
                  ? 'Your complete papers and completed research projects.'
                  : submissionType === 'ongoing'
                    ? 'Your actively ongoing research projects currently in progress.'
                    : 'All your research submissions and their current stage in the review pipeline.')}
          </p>
        </div>
        {canCreate && (
          <div className="content__actions">
            <NewSubmissionButton label="Submit Research Call" />
          </div>
        )}
      </div>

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
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 'var(--space-5)' }}>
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
        <ResearchStatusDropdown
          value={bucket}
          onChange={handleBucketChange}
          counts={counts}
        />

        {/* Pathway Dropdown */}
        <ResearchTrackDropdown
          value={track}
          onChange={setTrack}
          counts={trackCounts}
        />

        {/* Filter by Quarter and Year */}
        <QuarterYearFilter
          year={year}
          onYearChange={setYear}
          quarter={quarter}
          onQuarterChange={setQuarter}
          yearCounts={yearCounts}
          quarterCounts={quarterCounts}
        />

        {/* Date Filter */}
        <DateRangeFilter
          from={dateFrom}
          to={dateTo}
          onFromChange={setDateFrom}
          onToChange={setDateTo}
          label="Date"
        />

        {/* Live records count indicator */}
        <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginLeft: 'auto' }}>
          {visible.length} record{visible.length !== 1 ? 's' : ''}
        </span>
      </div>

      {/* ── Table ── */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-scroll">
          <table className="table" style={{ minWidth: 1020 }}>
            <thead>
              <tr>
                <th className="table__rownum table__th--middle" style={{ paddingLeft: 'var(--space-6)', width: 40 }}>#</th>
                <th className="table__th--middle" style={{ minWidth: 240 }}>Title</th>
                <th className="table__th--middle" style={{ minWidth: 140 }}>Author</th>
                <th className="table__th--middle" style={{ minWidth: 160 }}>Co-Author(s)</th>
                <th className="table__th--middle" style={{ minWidth: 105 }}>Start Date</th>
                <th className="table__th--middle" style={{ minWidth: 105 }}>End Date</th>
                <th className="table__th--middle" style={{ minWidth: 190 }}>Documents</th>
                <th className="table__th--middle" style={{ minWidth: 115 }}>Stage</th>
                <th className="table__th--middle" style={{ minWidth: 175 }}>Actions</th>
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
                  const canLogProgress = !isPaper && !isCompleted && ['approved', 'ongoing', 'under_review'].includes(p.status) && (isLeadAuthor || isCoAuthor);
                  const canRequestUpdate = isManager && !isPaper && !isCompleted && ['submitted', 'under_review', 'approved', 'ongoing', 'revision'].includes(p.status);

                  return (
                    <tr key={p.id}>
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
                              <i className="fas fa-user-plus" style={{ fontSize: '0.6rem' }} />
                              Tagged as Co-Author
                            </span>
                          )}
                          {p.cycle_year && (
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                              {p.cycle_year}{p.quarter ? ` · Q${p.quarter}` : ''}
                            </span>
                          )}
                        </div>
                        <TrackBadges proposal={p} />
                      </td>

                      {/* Author */}
                      <td style={{ minWidth: 140, fontSize: '0.8125rem' }}>
                        <span style={{ color: 'var(--text-secondary)', fontWeight: 500, display: 'block' }}>
                          {authorName}
                        </span>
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
                        <DateCell value={p.end_date} />
                      </td>

                      {/* Documents */}
                      <td style={{ minWidth: 190 }}>
                        <FileCell fileName={p.file_name} filePath={p.file_path} fileSize={p.file_size} />
                      </td>

                      {/* Stage */}
                      <td style={{ minWidth: 115 }}>
                        <StatusBadge kind="stage" status={displayStage} submissionType={isPaper ? 'complete_paper' : 'proposal'} />
                      </td>

                      {/* Actions */}
                      <td style={{ minWidth: 175 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'nowrap' }}>
                          <Link
                            to={`/research/${p.id}`}
                            className="btn btn--ghost btn--sm"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap' }}
                            title="View proposal"
                          >
                            <i className="fas fa-eye" />
                            <span>View</span>
                          </Link>

                          {canLogProgress && (
                            <Link
                              to={`/research/${p.id}?action=log-progress`}
                              className="btn btn--outline btn--sm"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                whiteSpace: 'nowrap',
                                borderColor: 'var(--color-primary)',
                                color: 'var(--color-primary)',
                              }}
                              title="Log milestone or progress update"
                            >
                              <i className="fas fa-chart-line" />
                              <span>Log Update</span>
                            </Link>
                          )}

                          {canRequestUpdate && (
                            <Link
                              to={`/research/${p.id}?action=request-update`}
                              className="btn btn--outline btn--sm"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                whiteSpace: 'nowrap',
                                borderColor: 'var(--color-primary)',
                                color: 'var(--color-primary)',
                              }}
                              title="Ask research authors for a progress update"
                            >
                              <i className="fas fa-bullhorn" />
                              <span>Request Update</span>
                            </Link>
                          )}

                          {isPaper && (
                            <FuturePlansActionMenu
                              proposal={p}
                              onUpdated={refetch}
                              canEdit={isLeadAuthor || isCoAuthor || isManager}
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
      </div>

      {/* Row count */}
      {visible.length > 0 && (
        <div style={{ marginTop: 10, fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'right' }}>
          Showing {visible.length} of {scopedProposals.length} {submissionType === 'complete_paper' ? 'complete paper' : submissionType === 'proposal' ? 'proposal' : submissionType === 'ongoing' ? 'ongoing project' : 'research record'}{scopedProposals.length !== 1 ? 's' : ''}
        </div>
      )}
    </div>
  );
}
