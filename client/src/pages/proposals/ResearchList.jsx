import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { canFileResearch } from '../../utils/researchFiling.js';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import { researchStatusOf, isPaperInReview } from '../../utils/constants.js';
import { formatDate } from '../../utils/helpers.js';
import { isProposalEndingSoon } from '../../utils/proposalDeadline.js';
import { proposalsApi } from '../../api/proposalsApi';
import { OUTPUT_RECORD_TRACKS, useResearchOutputs, useResearchTrack } from '../../hooks/useResearchOutputs.js';
import ResearchOutputResults from '../../components/proposals/ResearchOutputResults.jsx';
import LoadError from '../../components/ui/LoadError.jsx';
import DateRangeFilter from '../../components/ui/DateRangeFilter.jsx';
import ResearchTrackDropdown from '../../components/ui/ResearchTrackDropdown.jsx';
import ResearchStatusDropdown from '../../components/ui/ResearchStatusDropdown.jsx';
import QuarterYearFilter from '../../components/ui/QuarterYearFilter.jsx';

// A complete paper, or a proposal whose research is finished.
const isPaperRow = (row) => row.submission_type === 'complete_paper' ||
  row.stage === 'completed' || row.status === 'completed' || Number(row.progress_percent) >= 100;

/**
 * Focused list view for Research Proposals and Complete Papers shown inside
 * the Research Hub dropdown.
 *
 * Columns: Title, Author, Co-Author(s), Start Date, End Date, Documents,
 *          Stage, Actions (View button)
 *
 * Uses the /proposals/documents endpoint which returns one row per uploaded
 * file together with full proposal + faculty + co-author data.
 *
 * Props:
 *   type  – 'proposal' | 'complete_paper'
 */

const TYPE_META = {
  proposal:       { title: 'Research Proposals',  icon: 'fa-file-lines',        submissionType: 'proposal' },
  complete_paper: { title: 'Complete Papers',      icon: 'fa-file-circle-check', submissionType: 'complete_paper' },
};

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

function hasFinalOutcome(row) {
  return Boolean(
    row.has_tech_transfer ||
    row.has_policy ||
    row.has_commercialization ||
    (row.has_publication && !isPaperInReview(row)) ||
    (row.has_presentation && isPaperRow(row) && !isPaperInReview(row)) ||
    row.funding_eligible
  );
}

function TrackBadges({ row }) {
  const hasTechTransfer = Boolean(row.has_tech_transfer);
  const hasPolicy = Boolean(row.has_policy);
  const hasCommercialization = Boolean(row.has_commercialization);
  // A complete paper still in review shows neither Published nor Presented yet.
  const inReview = isPaperInReview(row);
  const hasPublication = Boolean(row.has_publication) && !inReview;
  const hasFunding = Boolean(row.funding_eligible);
  // Presented is a complete-paper output; a proposal's presentation is its hearing.
  const hasPresentation = Boolean(row.has_presentation) && isPaperRow(row) && !inReview;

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

/* Show co-author names or a muted "None" label. Highlights self if tagged. */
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
        const isSelf = Boolean(currentUserName && (
          n.toLowerCase() === currentUserName.toLowerCase() ||
          n.toLowerCase().includes(currentUserName.toLowerCase()) ||
          currentUserName.toLowerCase().includes(n.toLowerCase())
        ));
        return (
          <span key={i} style={{
            display: 'inline-flex', alignItems: 'center',
            fontSize: '0.8125rem', color: isSelf ? '#0284c7' : 'var(--text-secondary)',
            fontWeight: isSelf ? 700 : 400,
          }}>
            {n}
            {isSelf && (
              <span style={{
                fontSize: '0.625rem', padding: '1px 5px', borderRadius: 4,
                background: 'rgba(14, 165, 233, 0.15)',
                color: '#0284c7', fontWeight: 700,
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

/** Clickable downloadable file link with icon and direct download trigger. */
function FileCell({ fileName, filePath, fileSize }) {
  const [downloading, setDownloading] = useState(false);

  if (!fileName || !filePath) {
    return <span style={{ color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.78rem' }}>Not submitted</span>;
  }
  const ext = fileName.split('.').pop().toLowerCase();
  const iconMap = { pdf: 'fa-file-pdf', doc: 'fa-file-word', docx: 'fa-file-word', xlsx: 'fa-file-excel', xls: 'fa-file-excel' };
  const icon = iconMap[ext] || 'fa-file';
  const colorMap = { pdf: '#e53e3e', doc: '#3b82f6', docx: '#3b82f6', xlsx: '#16a34a', xls: '#16a34a' };
  const color = colorMap[ext] || 'var(--text-muted)';
  const fileUrl = filePath.startsWith('/') ? filePath : (filePath.startsWith('uploads/') ? `/${filePath}` : `/uploads/${filePath}`);

  const handleDownload = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDownloading(true);
    try {
      const response = await fetch(fileUrl, { credentials: 'include' });
      if (!response.ok) throw new Error('File download failed');
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(blobUrl);
    } catch {
      // Fallback: direct anchor trigger
      const a = document.createElement('a');
      a.href = fileUrl;
      a.download = fileName;
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: 210 }}>
      <a
        href={fileUrl}
        download={fileName}
        target="_blank"
        rel="noopener noreferrer"
        onClick={handleDownload}
        title={`Download ${fileName}`}
        style={{
          display: 'inline-flex', alignItems: 'flex-start', gap: 6,
          color: 'var(--color-primary)', textDecoration: 'none',
          fontSize: '0.8125rem', fontWeight: 500,
          wordBreak: 'break-word', minWidth: 0,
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
      <button
        type="button"
        className="btn btn--icon btn--ghost"
        onClick={handleDownload}
        disabled={downloading}
        title={`Download ${fileName}`}
        style={{
          width: 26, height: 26, minWidth: 26,
          padding: 0, flexShrink: 0,
          color: 'var(--color-primary)',
          borderRadius: 4,
          background: 'rgba(2, 132, 199, 0.08)',
        }}
      >
        <i className={`fas ${downloading ? 'fa-spinner fa-spin' : 'fa-download'}`} style={{ fontSize: '0.75rem' }} />
      </button>
    </div>
  );
}

export default function ResearchList({ type }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const meta = TYPE_META[type] || TYPE_META.proposal;
  const isManager = ['admin', 'coordinator'].includes(user?.role);

  const [status, setStatus]     = useState('all');
  const [track, setTrack]       = useResearchTrack();
  const [year, setYear]         = useState('all');
  const [quarter, setQuarter]   = useState('all');
  const [search, setSearch]     = useState('');
  const [page, setPage]         = useState(1);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo]     = useState('');
  const [data, setData]         = useState(null);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState('');

  const [debouncedSearch, setDebouncedSearch] = useState('');
  const showingOutputs = OUTPUT_RECORD_TRACKS.includes(track);
  const outputs = useResearchOutputs({ track, search: debouncedSearch, year, quarter, dateFrom, dateTo });
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  const fetchRows = useCallback(() => {
    setLoading(true); setError('');
    const params = { type: meta.submissionType, page };
    if (debouncedSearch) params.search = debouncedSearch;
    if (dateFrom) params.date_from = dateFrom;
    if (dateTo) params.date_to = dateTo;
    if (status && status !== 'all') params.status = status;
    if (track && track !== 'all') params.track = track;
    if (year && year !== 'all') params.cycle_year = year;
    if (quarter && quarter !== 'all') params.quarter = quarter;
    proposalsApi.documents(params)
      .then(r => setData(r.data))
      .catch(e => setError(e.response?.data?.error || 'Failed to load records.'))
      .finally(() => setLoading(false));
  }, [meta.submissionType, debouncedSearch, page, dateFrom, dateTo, status, track, year, quarter]);

  useEffect(() => { if (!showingOutputs) fetchRows(); }, [fetchRows, showingOutputs]);
  useEffect(() => { document.title = `${meta.title} | EVSU RMEIMS`; }, [meta.title]);
  useEffect(() => { setPage(1); setDateFrom(''); setDateTo(''); setStatus('all'); setYear('all'); setQuarter('all'); }, [type]);

  const rows    = data?.data || [];
  const pagMeta = data?.meta || {};

  // documents endpoint returns one row per file — cols: document_id, file_name,
  // file_path, file_size, proposal_id, title, stage, status, submission_type,
  // cycle_year, quarter, start_date, end_date, first_name, last_name, co_authors
  const COLSPAN = 9;

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">
            <i className={`fas ${meta.icon}`} style={{ marginRight: 10, color: 'var(--color-primary)' }} />
            {meta.title}
          </h1>
          <p className="content__subtitle">
            {isManager
              ? (type === 'proposal'
                ? 'All submitted research proposals currently active in the review pipeline.'
                : 'All complete papers and completed research.')
              : (type === 'proposal'
                ? 'Your submitted research proposals currently active in the review pipeline.'
                : 'Your complete papers and completed research.')}
          </p>
        </div>

        {/* Only research filers (faculty, or an admin or coordinator with a faculty profile) start new entries */}
        {canFileResearch(user) && type === 'proposal' && (
          <button
            className="btn btn--primary"
            onClick={() => navigate('/research/hub?view=new')}
            style={{ display: 'flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap', flexShrink: 0 }}
          >
            <i className="fas fa-plus" />
            New Proposal
          </button>
        )}
        {canFileResearch(user) && type === 'complete_paper' && (
          <button
            className="btn btn--primary"
            onClick={() => navigate('/research/hub?view=new-paper')}
            style={{ display: 'flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap', flexShrink: 0 }}
          >
            <i className="fas fa-plus" />
            New Complete Paper
          </button>
        )}
      </div>

      {/* Search, Status, Pathway, and Date filter bar */}
      <div className="cluster" style={{ marginBottom: 'var(--space-4)', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
        <div className="cluster__grow" style={{ flexBasis: '18rem', maxWidth: 360, position: 'relative' }}>
          <i className="fas fa-search" style={{
            position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)',
            color: 'var(--text-muted)', fontSize: '0.85rem', pointerEvents: 'none',
          }} />
          <input
            type="text"
            className="form-input"
            placeholder={showingOutputs ? 'Search by title or researcher…' : 'Search by title, author or file…'}
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }}
            style={{ paddingLeft: 36 }}
          />
        </div>

        {!showingOutputs && <ResearchStatusDropdown
          value={status}
          onChange={s => { setStatus(s); setPage(1); }}
          showPaperStatuses={type === 'complete_paper'}
          paperStatusesOnly={type === 'complete_paper'}
          paperReviewOnly={type === 'complete_paper'}
        />}

        <ResearchTrackDropdown
          value={track}
          onChange={t => { setTrack(t); setPage(1); }}
          counts={outputs.counts}
        />

        <QuarterYearFilter
          year={year}
          onYearChange={y => { setYear(y); setPage(1); }}
          quarter={quarter}
          onQuarterChange={q => { setQuarter(q); setPage(1); }}
        />

        <DateRangeFilter
          from={dateFrom}
          to={dateTo}
          onFromChange={v => { setDateFrom(v); setPage(1); }}
          onToChange={v => { setDateTo(v); setPage(1); }}
          label={track === 'publication' ? 'Publication date' : 'Date'}
        />

        <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginLeft: 'auto' }}>
          {showingOutputs
            ? outputs.total != null && `${outputs.total} ${track === 'publication' ? 'publication' : 'record'}${outputs.total === 1 ? '' : 's'}`
            : !loading && pagMeta.total != null && `${pagMeta.total} record${pagMeta.total === 1 ? '' : 's'}`}
        </span>
      </div>

      {!showingOutputs && error && <LoadError message={error} onRetry={fetchRows} style={{ marginBottom: 'var(--space-4)' }} />}

      {showingOutputs ? <ResearchOutputResults result={outputs} track={track} /> : <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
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
                <th className="table__th--middle" style={{ minWidth: 210 }}>Status</th>
                <th className="table__th--middle" style={{ minWidth: 80 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={COLSPAN} style={{ padding: 'var(--space-12)', textAlign: 'center' }}>
                    <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={COLSPAN} style={{ padding: 'var(--space-12)', textAlign: 'center', color: 'var(--text-muted)' }}>
                    <i className="fas fa-inbox" style={{ fontSize: '2.5rem', display: 'block', marginBottom: 12, opacity: 0.3 }} />
                    <div style={{ fontWeight: 600 }}>
                      No {type === 'proposal' ? 'proposals' : 'complete papers'} yet
                    </div>
                  </td>
                </tr>
              ) : rows.map((row, i) => {
                const authorName = [row.first_name, row.last_name].filter(Boolean).join(' ') || '—';
                const myName = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || user?.name || '';
                const myNameLower = myName.trim().toLowerCase();
                const coAuthorIds = (row.co_author_instructor_ids ? String(row.co_author_instructor_ids).split(',') : []).map(Number);
                const coAuthorNames = (row.co_authors ? row.co_authors.split(',') : []).map(s => s.trim().toLowerCase());
                const isLeadAuthor = Boolean(user?.instructor_id && row.instructor_id && Number(row.instructor_id) === Number(user.instructor_id));
                const isCoAuthor = !isLeadAuthor && Boolean(
                  (user?.instructor_id && coAuthorIds.includes(Number(user.instructor_id))) ||
                  (myNameLower && coAuthorNames.some(name => name && (name === myNameLower || name.includes(myNameLower) || myNameLower.includes(name))))
                );
                const isPaper = isPaperRow(row);
                const endingSoon = type === 'proposal' && !isPaper && isProposalEndingSoon(row);
                return (
                  <tr
                    key={row.document_id || `${row.proposal_id}-${i}`}
                    className={endingSoon ? 'table__row--deadline-warning' : undefined}
                    title={endingSoon ? 'This proposal is within three months of its end date.' : undefined}
                  >
                    <td className="table__rownum" style={{ paddingLeft: 'var(--space-6)' }}>
                      {(pagMeta.page - 1) * (pagMeta.per_page || 15) + i + 1}
                    </td>

                    {/* Title */}
                    <td style={{ minWidth: 240, maxWidth: 320 }}>
                      <Link
                        to={`/research/${row.proposal_id}`}
                        title={row.title}
                        style={{
                          fontWeight: 600,
                          color: 'var(--text-primary)',
                          fontSize: '0.875rem',
                          display: 'block',
                          wordBreak: 'break-word',
                          lineHeight: 1.4,
                        }}
                      >
                        {row.title}
                      </Link>
                      {isCoAuthor && (
                        <span style={{
                          display: 'inline-flex', alignItems: 'center', gap: 4,
                          padding: '2px 7px', borderRadius: 4, fontSize: '0.68rem',
                          fontWeight: 700, background: 'rgba(14, 165, 233, 0.12)',
                          color: '#0284c7', marginTop: 4,
                          width: 'fit-content', border: '1px solid rgba(14, 165, 233, 0.25)',
                        }}>
                          Tagged as Co-Author (You)
                        </span>
                      )}
                      {(row.cycle_year || row.quarter) && (
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {[row.cycle_year, row.quarter && `Q${row.quarter}`].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </td>

                    {/* Author */}
                    <td style={{ minWidth: 140, fontSize: '0.8125rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>
                          {authorName}
                        </span>
                        {isLeadAuthor && (
                          <span style={{
                            fontSize: '0.625rem', padding: '1px 5px', borderRadius: 4,
                            background: 'rgba(14, 165, 233, 0.15)',
                            color: '#0284c7', fontWeight: 700,
                          }}>
                            You
                          </span>
                        )}
                      </div>
                      {isCoAuthor && (
                        <span style={{ display: 'block', fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: 2 }}>
                          (Lead Author)
                        </span>
                      )}
                    </td>

                    {/* Co-Author(s) */}
                    <td style={{ minWidth: 160 }}>
                      <CoAuthorCell value={row.co_authors} currentUserName={myName} />
                    </td>

                    {/* Start Date */}
                    <td style={{ minWidth: 105 }}>
                      <DateCell value={row.start_date} />
                    </td>

                    {/* End Date */}
                    <td style={{ minWidth: 105 }}>
                      <DateCell value={row.end_date} warning={endingSoon} />
                    </td>

                    {/* Documents */}
                    <td style={{ minWidth: 190 }}>
                      <FileCell
                        fileName={row.file_name}
                        filePath={row.file_path}
                        fileSize={row.file_size}
                      />
                    </td>

                    {/* Stage */}
                    <td style={{ minWidth: 210 }}>
                      {!hasFinalOutcome(row) && (
                        <StatusBadge kind="stage" status={researchStatusOf(row)} submissionType={isPaper ? 'complete_paper' : 'proposal'} />
                      )}
                      <TrackBadges row={row} />
                    </td>

                    {/* Actions */}
                    <td style={{ minWidth: 80 }}>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          className="btn btn--ghost btn--sm"
                          title="View full record"
                          onClick={() => navigate(`/research/${row.proposal_id}`)}
                          style={{ gap: 6 }}
                        >
                          <i className="fas fa-eye" />
                          <span>View</span>
                        </button>
                        {(user?.role === 'admin' || user?.role === 'coordinator' || isLeadAuthor || isCoAuthor) && (
                          <button
                            className="btn btn--warning btn--sm"
                            title="Edit proposal"
                            onClick={() => navigate(`/research/${row.proposal_id}/edit`)}
                            style={{ gap: 6 }}
                          >
                            <i className="fas fa-pen" />
                            <span>Edit</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {!loading && pagMeta.last_page > 1 && (
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: 'var(--space-4) var(--space-6)', borderTop: '1px solid var(--border-color)',
          }}>
            <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
              Showing {((pagMeta.page - 1) * pagMeta.per_page) + 1}–{Math.min(pagMeta.page * pagMeta.per_page, pagMeta.total)} of {pagMeta.total}
            </span>
            <div style={{ display: 'flex', gap: 4 }}>
              <button className="btn btn--ghost btn--sm" disabled={pagMeta.page <= 1} onClick={() => setPage(p => p - 1)} aria-label="Previous page">
                <i className="fas fa-chevron-left" />
              </button>
              <button className="btn btn--ghost btn--sm" disabled={pagMeta.page >= pagMeta.last_page} onClick={() => setPage(p => p + 1)} aria-label="Next page">
                <i className="fas fa-chevron-right" />
              </button>
            </div>
          </div>
        )}
      </div>}
    </div>
  );
}
