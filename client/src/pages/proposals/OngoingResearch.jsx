import SummaryCard from '../../components/ui/SummaryCard.jsx';
import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { useLiveRefresh, OUTPUT_ENTITIES } from '../../hooks/useLiveRefresh.js';
import { OUTPUT_RECORD_TRACKS, useResearchOutputs, useResearchTrack } from '../../hooks/useResearchOutputs.js';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import DateRangeFilter from '../../components/ui/DateRangeFilter.jsx';
import ResearchTrackDropdown, { NON_OUTPUT_TRACKS } from '../../components/ui/ResearchTrackDropdown.jsx';
import ResearchStatusDropdown from '../../components/ui/ResearchStatusDropdown.jsx';
import QuarterYearFilter from '../../components/ui/QuarterYearFilter.jsx';
import { formatDate } from '../../utils/helpers.js';
import { isProposalEndingSoon } from '../../utils/proposalDeadline.js';
import NewSubmissionButton from '../../components/proposals/NewSubmissionButton.jsx';
import FuturePlansActionMenu, { isFinishedResearch, isSavedPaper } from '../../components/proposals/FuturePlansActionMenu.jsx';
import AcademicRankFilter from '../../components/proposals/AcademicRankFilter.jsx';
import CampusDepartmentFilter from '../../components/proposals/CampusDepartmentFilter.jsx';
import ResearchOutputResults from '../../components/proposals/ResearchOutputResults.jsx';
import Modal from '../../components/ui/Modal.jsx';
import Pagination, { DEFAULT_TABLE_PAGE_SIZE, TABLE_PAGE_SIZES } from '../../components/ui/Pagination.jsx';
import { proposalsApi } from '../../api/proposalsApi.js';
import { isFacultyEditLocked, isPaperInReview } from '../../utils/constants.js';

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
  // Approved is its own group: a proposal joins Ongoing once it is marked Ongoing.
  { key: 'approved', label: 'Approved', statuses: ['approved'] },
  { key: 'ongoing', label: 'Ongoing', statuses: ['ongoing', 'suspended'] },
  { key: 'completed', label: 'Completed', statuses: ['completed'] },
  { key: 'presented', label: 'Presented', statuses: ['presented'] },
  { key: 'published', label: 'Published', statuses: ['published'] },
  { key: 'presented_published', label: 'Presented & Published', statuses: ['presented_published'] },
  { key: 'rejected', label: 'Not Approved', statuses: ['rejected', 'terminated'] },
];

const BUCKET_TITLES = {
  all: 'All Research',
  draft: 'Draft Research',
  submitted: 'Submitted Research',
  under_review: 'Research Under Hearing / Review',
  ongoing: 'Ongoing Research',
  completed: 'Completed Research',
  presented: 'Presented Research',
  published: 'Published Research',
  presented_published: 'Presented & Published Research',
  rejected: 'Not Approved Research',
};

const TYPE_TEXT = {
  all: { title: 'All Research', oversight: 'All research proposals, complete papers, and linked research outputs in one view.', own: 'All your proposals, complete papers, and linked research outputs in one view.', noun: 'research record', plural: 'research records' },
  proposal: { title: 'Proposals', oversight: 'All research proposals and their current stage in the review pipeline.', own: 'Your research proposals and their current review progress.', noun: 'proposal', plural: 'proposals' },
  complete_paper: { title: 'Complete Papers', oversight: 'Complete papers ORME accepted: completed, presented, published, or both.', own: 'Your accepted complete papers: completed, presented, published, or both.', noun: 'complete paper', plural: 'complete papers' },
  ongoing: { title: 'Ongoing Research', oversight: 'All actively ongoing research projects currently in progress.', own: 'Your actively ongoing research projects currently in progress.', noun: 'ongoing project', plural: 'ongoing research projects' },
};

/** The statuses the Complete Papers tab offers; another status in the URL is dropped. */
const ACCEPTED_PAPER_BUCKETS = ['all', 'completed', 'presented', 'published', 'presented_published'];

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
  { key: 'all', label: 'All Pathways' },
  { key: 'ongoing', label: 'Ongoing' },
  { key: 'publication', label: 'Publication' },
  { key: 'policy', label: 'Policies' },
  { key: 'tech_transfer', label: 'Technology Transfer' },
  { key: 'funding', label: 'Funding Opportunities' },
  { key: 'commercialization', label: 'Commercialization' },
  { key: 'presentation', label: 'Presentation' },
];

function ResearchStatusBadges({ proposal, displayStage, isPaper }) {
  const hasTechTransfer = Boolean(proposal.has_tech_transfer);
  const hasPolicy = Boolean(proposal.has_policy);
  const hasCommercialization = Boolean(proposal.has_commercialization);
  // A complete paper still in review shows neither Published nor Presented yet.
  const inReview = isPaperInReview(proposal);
  const hasPublication = Boolean(proposal.has_publication) && !['published', 'presented_published'].includes(displayStage) && !inReview;
  const hasFunding = Boolean(proposal.funding_eligible);
  // Presented is a complete-paper output. A proposal's presentation is its own
  // hearing, so it never earns the tag; a paper already showing Presented or
  // Ongoing as its status doesn't repeat it.
  const hasPresentation = isPaper && Boolean(proposal.has_presentation) && !['presented', 'presented_published', 'ongoing'].includes(displayStage) && !inReview;

  const hasOutcome = hasTechTransfer || hasPolicy || hasCommercialization || hasPublication || hasFunding || hasPresentation;

  const outcomeBadges = hasOutcome && (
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

  return (
    <>
      <StatusBadge kind="stage" status={displayStage} submissionType={isPaper ? 'complete_paper' : 'proposal'} />
      {/* Readiness is for a draft headed to its hearing or In-House Review; a paper
          already presented or published elsewhere needs no submission here. */}
      {displayStage === 'draft' && !(isPaper && (proposal.has_presentation || proposal.has_publication
        || ['presented', 'published'].includes(proposal.display_stage)))
        && <DraftProgress readiness={proposal.submission_readiness} />}
      {outcomeBadges}
    </>
  );
}

/** How far a draft is toward passing the Submit gate (required fields done / total). */
function DraftProgress({ readiness }) {
  if (!readiness?.total) return null;
  const percent = Math.floor(100 * readiness.completed / readiness.total);
  const label = `${readiness.completed} of ${readiness.total} required items complete`;
  return (
    <div style={{ marginTop: 7, maxWidth: 180 }} title={label}>
      <div className="progress progress--sm" role="progressbar" aria-label="Draft progress"
        aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-valuetext={label}>
        <div className={`progress__bar${percent === 100 ? ' progress-bar__fill--complete' : ''}`} style={{ width: `${percent}%` }} />
      </div>
      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 3 }}>
        {percent === 100 ? 'Ready to submit' : `${percent}% complete · ${readiness.completed}/${readiness.total}`}
      </div>
    </div>
  );
}

// research_status: a complete paper reads its stage (draft = Saved) until ORME accepts it, then
// Completed, Presented or Published (server RESEARCH_STATUS_EXPR).
const displayStageOf = proposal => proposal.research_status || proposal.display_stage || proposal.stage || proposal.status || 'draft';
const bucketOf = proposal => STATUS_BUCKET[displayStageOf(proposal)] || 'draft';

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
  const [requestedTrack, setTrack] = useResearchTrack();
  // Research Output lists outputs only, so an old Ongoing or Funding link opens
  // the whole list rather than a filter the pathway menu no longer offers.
  // Pathways are complete-paper outputs: the Proposals tab has no Pathway
  // filter, so a pathway picked on another tab does not carry over to it.
  const track = submissionType === 'proposal' || NON_OUTPUT_TRACKS.includes(requestedTrack) ? 'all' : requestedTrack;
  const [academicRank, setAcademicRank] = useState('all');
  const [campus, setCampus] = useState('all');
  const [department, setDepartment] = useState('all');
  const [year, setYear] = useState('all');
  const [quarter, setQuarter] = useState('all');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(DEFAULT_TABLE_PAGE_SIZE);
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

  useEffect(() => {
    setPage(1);
  }, [submissionType, bucket, track, academicRank, campus, department, year, quarter, search, dateFrom, dateTo, rowsPerPage]);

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
      // A draft proposal can be Presented, so only the Ongoing view drops it.
      if ((newType === 'ongoing' && ['presented', 'published', 'presented_published'].includes(bucket)) ||
        (newType === 'proposal' && ['published', 'presented_published'].includes(bucket)) ||
        // Complete Papers offers only the accepted papers' statuses.
        (newType === 'complete_paper' && !ACCEPTED_PAPER_BUCKETS.includes(bucket))) {
        next.delete('status');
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

  const { data, loading, error, refetch, refresh } = useFetch(
    '/proposals',
    { per_page: 100, sort: 'created_at', order: 'desc' },
    { allPages: true },
  );

  useEffect(() => {
    const onProposalUpdated = () => refetch();
    window.addEventListener('rmeims:proposal_updated', onProposalUpdated);
    return () => window.removeEventListener('rmeims:proposal_updated', onProposalUpdated);
  }, [refetch]);

  // Research outputs or verification changed on another account: refresh the
  // research table (its output badges) and the Research Output views in place.
  useLiveRefresh(OUTPUT_ENTITIES, () => {
    (refresh || refetch)?.();
    outputs.refetch();
  });

  // A proposal whose own paper is accepted (Start Complete Paper) is listed as
  // that paper alone: one study, one row. It stays reachable from the paper.
  const proposals = (data?.data || []).filter(p => !Number(p.has_accepted_paper));
  const observedAcademicRanks = proposals.map(proposal => proposal.academic_rank).filter(Boolean);

  /* Helper to classify proposal vs complete paper */
  // A complete paper joins Complete Papers once ORME accepts it; until then it
  // is handled under Hearing & In-House Submissions and listed in All Research.
  const isAcceptedPaper = (p) => p.stage === 'completed' || p.status === 'completed';
  // A proposal is not complete until its In-House Review is finished, so only
  // an accepted complete paper counts here; the proposal stays under Proposals.
  const isCompletePaperSubmission = (p) => p.submission_type === 'complete_paper' && isAcceptedPaper(p);
  const isPaperForReview = (p) => p.submission_type === 'complete_paper' && !isAcceptedPaper(p);
  const isProposalSubmission = (p) => (p.submission_type || 'proposal') === 'proposal';

  // Ongoing is one rule everywhere on this page — the Ongoing tab, the Status
  // filter, the summary card and the table: the record's Status falls in the
  // Ongoing bucket (BUCKETS). A complete paper's Status is Completed, Presented
  // or Published, so it is never ongoing.
  const isOngoingResearch = (p) => bucketOf(p) === 'ongoing';
  const recordYear = (p) => p.cycle_year || (p.created_at ? new Date(p.created_at).getFullYear() : null);

  /*
   * Every filter on the page, one test each. A count shows what its filter would
   * leave given all the *other* filters (faceted counts), so the type tabs, the
   * dropdown counts and the summary cards all follow whatever is selected.
   */
  const MATCHES = {
    // A complete paper is listed (here and in All Research) only once its
    // In-House Review is Completed; until then the study is its proposal.
    type: (p) => (submissionType === 'all' && !isPaperForReview(p))
      || (submissionType === 'ongoing' ? isOngoingResearch(p)
        : submissionType === 'complete_paper' ? isCompletePaperSubmission(p)
          : isProposalSubmission(p)),
    bucket: (p) => bucket === 'all' || bucketOf(p) === bucket,
    rank: (p) => academicRank === 'all' || p.academic_rank === academicRank,
    campus: (p) => campus === 'all' || p.campus === campus,
    department: (p) => department === 'all' || p.department === department,
    track: (p) => track === 'all'
      || (track === 'ongoing' ? isOngoingResearch(p)
        : track === 'funding' ? Boolean(p.funding_eligible)
          : track === 'complete_paper' ? isCompletePaperSubmission(p)
            : true),
    year: (p) => year === 'all' || String(recordYear(p)) === String(year),
    quarter: (p) => quarter === 'all' || String(p.quarter) === String(quarter),
    search: (p) => {
      if (!search) return true;
      const q = search.toLowerCase();
      const name = `${p.first_name ?? ''} ${p.last_name ?? ''}`.toLowerCase();
      const co = (p.co_authors ?? '').toLowerCase();
      return (p.title ?? '').toLowerCase().includes(q) || name.includes(q) || co.includes(q);
    },
    date: (p) => {
      if (!dateFrom && !dateTo) return true;
      const pStart = p.start_date ? p.start_date.slice(0, 10) : null;
      const pSub = (p.submitted_at || p.created_at) ? (p.submitted_at || p.created_at).slice(0, 10) : null;
      const inRange = (d) => Boolean(d) && !(dateFrom && d < dateFrom) && !(dateTo && d > dateTo);
      return inRange(pStart) || inRange(pSub);
    },
  };
  /** Rows passing every filter except the ones named. */
  const matchingExcept = (...skip) => proposals.filter(p =>
    Object.entries(MATCHES).every(([key, test]) => skip.includes(key) || test(p)));

  /* Submission Type tab counts: every filter but the type itself */
  const typeBase = matchingExcept('type');
  const typeCounts = {
    all: typeBase.filter(p => !isPaperForReview(p)).length,
    proposal: typeBase.filter(isProposalSubmission).length,
    complete_paper: typeBase.filter(isCompletePaperSubmission).length,
    ongoing: typeBase.filter(isOngoingResearch).length,
  };

  /* Scoped proposals based on selected submission type or category (dropdown options come from here) */
  const scopedProposals = proposals.filter(MATCHES.type);

  /* Status counts — also the summary cards. The status filter itself is left
     out, or picking one status would zero every other card. */
  const statusBase = matchingExcept('bucket');
  const counts = { all: statusBase.length };
  for (const b of BUCKETS) if (b.key !== 'all') counts[b.key] = 0;
  for (const p of statusBase) {
    const k = bucketOf(p);
    if (counts[k] !== undefined) counts[k]++;
  }

  /* Pathway / Track counts */
  const trackBase = matchingExcept('track');
  // Pathways are complete-paper outputs, so All Pathways counts the complete
  // papers in view, not proposals.
  const trackCounts = {
    all: trackBase.filter(isCompletePaperSubmission).length,
    ongoing: trackBase.filter(isOngoingResearch).length,
    funding: trackBase.filter(p => Boolean(p.funding_eligible)).length,
    complete_paper: trackBase.filter(isCompletePaperSubmission).length,
    ...outputs.counts,
  };

  /* Year counts */
  const yearBase = matchingExcept('year');
  const yearCounts = { all: yearBase.length };
  for (const p of yearBase) {
    const y = recordYear(p);
    if (y) yearCounts[y] = (yearCounts[y] || 0) + 1;
  }

  /* Quarter counts */
  const quarterBase = matchingExcept('quarter');
  const quarterCounts = { all: quarterBase.length, 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const p of quarterBase) {
    if (quarterCounts[p.quarter] !== undefined) quarterCounts[p.quarter]++;
  }

  /* The table: every filter */
  const visible = matchingExcept();

  const lastPage = Math.max(1, Math.ceil(visible.length / rowsPerPage));
  const currentPage = Math.min(page, lastPage);
  const pageStart = (currentPage - 1) * rowsPerPage;
  const pageRows = visible.slice(pageStart, pageStart + rowsPerPage);
  const rowRange = pageRows.length === 1 ? pageStart + 1 : `${pageStart + 1}–${pageStart + pageRows.length}`;

  /* Summary stats — follow every filter but status (see counts above) */
  const total = statusBase.length;
  const drafts = counts.draft || 0;
  const submitted = counts.submitted || 0;
  const inReview = counts.under_review || 0;
  const ongoing = counts.ongoing || 0;
  const done = counts.completed || 0;
  const showPaperStatuses = ['all', 'complete_paper', 'proposal'].includes(submissionType);
  const completePaperTab = submissionType === 'complete_paper';
  const typeText = TYPE_TEXT[submissionType] || TYPE_TEXT.all;
  // A paper is listed under Complete Papers only once its In-House Review is
  // Completed (Approved – For In-House Review → Submitted → In-House Review →
  // Completed); until then it is in All Research. Neither tab has drafts.
  const hideDraft = ['ongoing', 'complete_paper'].includes(submissionType);

  /* ── Loading skeleton ── */
  if (loading) {
    return (
      <div className="content animate-in">
        <div className="content__header">
          <h1 className="content__title">
            <i className="fas fa-diagram-project" style={{ marginRight: 10, color: 'var(--color-primary)' }} />
            {bucket === 'all' ? (TYPE_TEXT[submissionType] || TYPE_TEXT.all).title : (BUCKET_TITLES[bucket] || 'Research by Status')}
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
            {bucket === 'all' ? (TYPE_TEXT[submissionType] || TYPE_TEXT.all).title : (BUCKET_TITLES[bucket] || 'Research by Status')}
          </h1>
          <p className="content__subtitle">
            {isOversight ? typeText.oversight : typeText.own}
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

        {/* Status Dropdown */}
        {!showingOutputs && <ResearchStatusDropdown
          value={bucket}
          onChange={handleBucketChange}
          counts={counts}
          showPaperStatuses={showPaperStatuses}
          hideDraft={hideDraft}
          paperStatusesOnly={completePaperTab}
        />}

        {/* Pathway Dropdown — complete-paper outputs, so not on the Proposals tab */}
        {submissionType !== 'proposal' && (
          <ResearchTrackDropdown
            value={track}
            onChange={setTrack}
            counts={trackCounts}
            withCompletePaper
            outputsOnly
          />
        )}

        {isOversight && !showingOutputs && (
          <>
            <AcademicRankFilter
              value={academicRank}
              onChange={setAcademicRank}
              observedRanks={observedAcademicRanks}
            />
            <CampusDepartmentFilter
              records={scopedProposals}
              campus={campus}
              department={department}
              onCampusChange={setCampus}
              onDepartmentChange={setDepartment}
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

      {/* ── Summary stats ── */}
      <div className="summary-cards summary-cards--one-row" style={{ marginBottom: 'var(--space-5)' }}>
        <Stat icon="fa-layer-group" label="Total" value={total} color="var(--color-primary)" />
        {completePaperTab ? (
          <>
            <Stat icon="fa-flag-checkered" label="Completed" value={done} color="#10b981" />
            <Stat icon="fa-chalkboard" label="Presented" value={counts.presented} />
            <Stat icon="fa-book-open" label="Published" value={counts.published} color="#10b981" />
            <Stat icon="fa-award" label="Presented & Published" value={counts.presented_published} color="#10b981" />
          </>
        ) : (
          <>
            {!hideDraft && <Stat icon="fa-file-pen" label="Drafts" value={drafts} color="var(--text-muted)" />}
            <Stat icon="fa-paper-plane" label="Submitted" value={submitted} color="#3b82f6" />
            <Stat icon="fa-gavel" label="In Review" value={inReview} color="#f59e0b" />
            <Stat icon="fa-circle-check" label="Approved" value={counts.approved} color="#10b981" />
            <Stat icon="fa-spinner" label="Ongoing" value={ongoing} color="#06b6d4" />
            {showPaperStatuses && counts.presented > 0 && <Stat icon="fa-chalkboard" label="Presented" value={counts.presented} />}
            {submissionType === 'all' && <SummaryCard icon="fa-file-lines" label="Proposals" value={typeCounts.proposal} to="/research?type=proposal" />}
            <Stat icon="fa-flag-checkered" label="Completed" value={done} color="#10b981" />
          </>
        )}
      </div>

      {/* ── Table ── */}
      {showingOutputs ? <ResearchOutputResults result={outputs} track={track} /> : <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-scroll">
          <table className="table" style={{ minWidth: 1200 }}>
            <thead>
              <tr>
                <th className="table__rownum table__th--middle" style={{ paddingLeft: 'var(--space-6)', width: 40 }}>#</th>
                <th className="table__th--middle" style={{ minWidth: 240 }}>Title</th>
                <th className="table__th--middle" style={{ minWidth: 140 }}>Lead Author</th>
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
                          ? `No ${typeText.plural} yet`
                          : 'No results match your filter'}
                    </div>
                    <div style={{ fontSize: '0.82rem' }}>
                      {proposals.length === 0
                        ? 'Submitted proposals and complete papers will appear here.'
                        : scopedProposals.length === 0
                          ? `No ${typeText.plural} found.`
                          : 'Try a different filter or clear the search.'}
                    </div>
                  </td>
                </tr>
              ) : (
                pageRows.map((p, i) => {
                  // The lead on the author roster; it can differ from the record's owner.
                  const authorName = p.lead_author_name?.trim() || [p.first_name, p.last_name].filter(Boolean).join(' ') || '—';
                  const displayStage = displayStageOf(p);
                  // A paper reads as one whether ORME has accepted it yet or not.
                  const isPaper = isCompletePaperSubmission(p) || isPaperForReview(p);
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
                  // Same rule as the proposal page: any proposal still in play, a draft included
                  // (a presented draft reads Ongoing); never a closed one.
                  const canRequestUpdate = isWriteManager && !isPaper && !isCompleted && !['rejected', 'terminated'].includes(p.stage);
                  const canManageOutput = isWriteManager || (user?.role === 'faculty' && isLeadAuthor);

                  return (
                    <tr
                      key={p.id}
                      className={endingSoon ? 'table__row--deadline-warning' : undefined}
                      title={endingSoon ? 'This proposal is within three months of its end date.' : undefined}
                    >
                      <td className="table__rownum" style={{ paddingLeft: 'var(--space-6)' }}>
                        {pageStart + i + 1}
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
                        <ResearchStatusBadges proposal={p} displayStage={displayStage} isPaper={isPaper} />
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

                          {(isWriteManager || ((isLeadAuthor || isCoAuthor) && !isFacultyEditLocked(user, p))) && (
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

                          {/* Completed research, a presented or published paper, or a saved paper.
                              A faculty co-author does not get the menu: outputs are the lead author's to record. */}
                          {(isFinishedResearch(p) || isSavedPaper(p)) && (user?.role !== 'faculty' || isLeadAuthor) && (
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
        {visible.length > DEFAULT_TABLE_PAGE_SIZE && (
          <Pagination
            meta={{ page: currentPage, last_page: lastPage, per_page: rowsPerPage }}
            onPageChange={setPage}
            pageSizeOptions={TABLE_PAGE_SIZES}
            onPageSizeChange={setRowsPerPage}
          />
        )}
      </div>}

      {/* Row count */}
      {!showingOutputs && visible.length > 0 && (
        <div style={{ marginTop: 10, fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'right' }}>
          Showing {rowRange} of {visible.length} {visible.length === 1 ? typeText.noun : typeText.plural}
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
