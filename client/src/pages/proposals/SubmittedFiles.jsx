import { useState, useEffect, useCallback } from 'react';
import { useParams, Link, Navigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import { timeAgo, rowNumber, formatDate } from '../../utils/helpers.js';
import { QUARTERS, FUNDING_SOURCE_LABELS } from '../../utils/constants.js';
import DateRangeFilter from '../../components/ui/DateRangeFilter.jsx';
import { proposalsApi } from '../../api/proposalsApi';
import LoadError from '../../components/ui/LoadError.jsx';

const currentYear = new Date().getFullYear();
const YEAR_OPTIONS = Array.from({ length: 5 }, (_, i) => currentYear - i);

// Every filter dropdown on this page wears the same chevron.
const SELECT_STYLE = { paddingRight: 36, appearance: 'none', cursor: 'pointer' };
const CHEVRON_STYLE = {
  position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
  color: 'var(--text-muted)', fontSize: '0.7rem', pointerEvents: 'none',
};

function FilterSelect({ value, onChange, minWidth, allLabel, options }) {
  return (
    <div style={{ position: 'relative' }}>
      <select className="form-input" value={value} onChange={onChange} style={{ ...SELECT_STYLE, minWidth }}>
        <option value="">{allLabel}</option>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <i className="fas fa-chevron-down" style={CHEVRON_STYLE} />
    </div>
  );
}

const TYPE_META = {
  proposal: { title: 'Proposals', icon: 'fa-file-lines' },
  complete_paper: { title: 'Complete Papers', icon: 'fa-file-circle-check' },
};

function formatFileSize(bytes) {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/* ── Field cell ──
   Most of what the R&D Proposal form captures is free text that runs far past
   a readable column width — a title, the proponents list, an SDG description.
   Each cell therefore clips its value at CLIP characters, keeping the full
   text in `title` for the hover. The column header names the field, so a cell
   never repeats that name above its own value. */
const CLIP = 56;

function clip(text, max = CLIP) {
  const value = String(text);
  return value.length > max ? `${value.slice(0, max).trimEnd()}…` : value;
}

function Field({ value, max, strong, children }) {
  const filled = value !== null && value !== undefined && String(value).trim() !== '';
  return (
    <div style={{ minWidth: 0 }}>
      {children || (filled ? (
        <div
          title={String(value)}
          style={{
            wordBreak: 'break-word',
            color: strong ? 'var(--text-primary)' : 'var(--text-secondary)',
            fontWeight: strong ? 600 : 400,
          }}
        >
          {clip(value, max)}
        </div>
      ) : <span style={{ color: 'var(--text-muted)' }}>—</span>)}
    </div>
  );
}

/* A PDF attachment: the submission file itself, or the Dean's endorsement. */
function FileField({ name, path, size }) {
  return (
    <Field value={name}>
      {name ? (
        <>
          <a
            href={`/${path}`}
            download={name}
            target="_blank"
            rel="noreferrer"
            style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-primary)', textDecoration: 'none' }}
            title={`Download ${name}`}
          >
            <i className="fas fa-file-pdf" style={{ color: 'var(--color-danger)' }} />
            <span style={{ fontSize: '0.8125rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 170 }}>
              {name}
            </span>
            <i className="fas fa-download" style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }} />
          </a>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{formatFileSize(size)}</span>
        </>
      ) : (
        <span style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>Not submitted</span>
      )}
    </Field>
  );
}

/* ── Per-presenter cells (In-House Review) ──
   The In-House Review form repeats its DOST Survey block once per presenter
   and once per co-author, so those answers arrive as lists
   (proposal_dost_entries). Each attribute gets its own column, and every
   column prints one line per person in the same order, so a reader can run
   their eye across the row and keep the same presenter. Lines are single-line
   and clipped for exactly that reason — a wrapped cell would slide the
   columns out of step. */
function EntryLines({ entries, value, numbered }) {
  if (!entries?.length) return <span style={{ color: 'var(--text-muted)' }}>—</span>;
  return (
    <>
      {entries.map((entry, i) => {
        const text = value(entry);
        const filled = text !== null && text !== undefined && String(text).trim() !== '';
        return (
          <div
            key={i}
            title={filled ? String(text) : undefined}
            style={{
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
              color: filled ? 'var(--text-secondary)' : 'var(--text-muted)',
              paddingBlock: 2,
              borderTop: i ? '1px dashed var(--border-color)' : 'none',
            }}
          >
            {numbered && (
              <span style={{ color: 'var(--text-muted)', fontWeight: 700, marginRight: 6 }}>
                #{i + 1}
              </span>
            )}
            {filled ? text : '—'}
          </div>
        );
      })}
    </>
  );
}

/** A DOST Survey funding answer: the source, plus the amount it carried. */
function fundingText(entry) {
  if (!entry.source_of_funding) return null;
  const label = FUNDING_SOURCE_LABELS[entry.source_of_funding] || entry.source_of_funding;
  const amount = entry[`funding_amount_${entry.source_of_funding}`];
  if (!amount) return label;
  return `${label} — ₱${Number(amount).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`;
}

/**
 * Two spellings of one person. The presenter roster stores "Surname, Given"
 * while the free-text field takes "Given Surname", so the halves are compared
 * as an unordered set of words rather than as strings.
 */
function sameName(a, b) {
  const key = (s) => String(s || '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(' ');
  const left = key(a);
  return Boolean(left) && left === key(b);
}

/**
 * True when the presenter named on this submission is the person reading the
 * page. Their own name on every row of their own list says nothing — the same
 * reason the Researcher column went — so the cell says "You" instead.
 *
 * Only the submitter's own rows can match: a colleague presenting someone
 * else's paper is still named.
 */
function isSelf(row, selfId, name) {
  return Boolean(selfId)
    && row.faculty_id === selfId
    && sameName(name, `${row.first_name || ''} ${row.last_name || ''}`);
}

/** The stand-in for the reader's own name. */
const SelfMark = () => (
  <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>You</span>
);

/** The form's On-going / Published radio answers. NULL means never asked. */
function YesNo({ value }) {
  if (value === null || value === undefined) return <span style={{ color: 'var(--text-muted)' }}>—</span>;
  const yes = Number(value) === 1;
  return (
    <span style={{
      display: 'inline-block', padding: '2px 8px', borderRadius: 'var(--radius-full)',
      fontSize: '0.6875rem', fontWeight: 600,
      background: yes ? 'var(--color-success-light, rgba(16,185,129,0.12))' : 'var(--bg-body)',
      color: yes ? 'var(--color-success)' : 'var(--text-muted)',
      border: yes ? 'none' : '1px solid var(--border-color)',
    }}>
      {yes ? 'Yes' : 'No'}
    </span>
  );
}

/* The R&D Proposal track's own columns, in the order the form asks them. */
function ProposalCells({ row, selfId }) {
  return (
    <>
      {/* The submission file itself, then the Dean's / Campus Director's
          endorsement — a separate upload on the same submission. */}
      <td style={{ minWidth: 220 }}>
        <FileField name={row.file_name} path={row.file_path} size={row.file_size} />
      </td>

      <td style={{ minWidth: 220 }}>
        <FileField
          name={row.endorsement_file_name}
          path={row.endorsement_file_path}
          size={row.endorsement_file_size}
        />
      </td>

      {/* Who presents at the Research Hearing, and from where — captured on
          the proposal form and not necessarily the lead author. */}
      <td style={{ minWidth: 170, maxWidth: 220, fontSize: '0.8125rem' }}>
        {isSelf(row, selfId, row.presenter_name)
          ? <SelfMark />
          : <Field value={row.presenter_name} strong max={40} />}
      </td>

      <td style={{ minWidth: 140, fontSize: '0.8125rem' }}>
        <Field value={row.presenter_campus} max={30} />
      </td>

      <td style={{ minWidth: 190, maxWidth: 240, fontSize: '0.8125rem' }}>
        <Field value={row.presenter_college} max={44} />
      </td>

      {/* Proponents — the form's own free-text list, which is why it can
          differ from the Co-Author column's submission_authors rows. */}
      <td style={{ minWidth: 200, maxWidth: 260, fontSize: '0.8125rem' }}>
        <Field value={row.proponents} max={70} />
      </td>

      {/* Sustainable Development Goal: the goal itself */}
      <td style={{ minWidth: 180, maxWidth: 240, fontSize: '0.8125rem' }}>
        <Field value={row.urdea_agenda} max={44} />
      </td>

      {/* Poverty Description */}
      <td style={{ minWidth: 240, maxWidth: 320, fontSize: '0.8125rem', lineHeight: 1.45 }}>
        <Field value={row.urdea_target} strong max={90} />
      </td>

      {/* Poverty Indicator */}
      <td style={{ minWidth: 240, maxWidth: 320, fontSize: '0.8125rem', lineHeight: 1.45 }}>
        <Field value={row.urdea_indicator} max={90} />
      </td>

      {/* Cluster */}
      <td style={{ minWidth: 170, maxWidth: 220, fontSize: '0.8125rem' }}>
        <Field value={row.research_cluster} max={48} />
      </td>

      {/* Priority Agenda */}
      <td style={{ minWidth: 170, maxWidth: 220, fontSize: '0.8125rem' }}>
        <Field value={row.priority_agenda} max={48} />
      </td>

      {/* Socioeconomic Objective */}
      <td style={{ minWidth: 180, maxWidth: 230, fontSize: '0.8125rem' }}>
        <Field value={row.socioeconomic_objective} max={48} />
      </td>
    </>
  );
}

/* The In-House Review track's columns, ordered the way the form reads:
   the paper, then the study's period and status, then each presenter's DOST
   Survey profile, the co-authors, the survey classification, the presenter's
   affiliation, and finally the URDEA agenda and cluster. */
function PaperCells({ row, selfId }) {
  const presenters = row.presenters || [];
  const coAuthors = row.co_author_entries || [];

  return (
    <>
      {/* Paper for In-House Review */}
      <td style={{ minWidth: 220 }}>
        <FileField name={row.file_name} path={row.file_path} size={row.file_size} />
      </td>

      {/* Status of Study: period, then the two screening answers */}
      <td style={{ minWidth: 120, fontSize: '0.8125rem', whiteSpace: 'nowrap' }}>
        <Field value={row.start_date ? formatDate(row.start_date) : null} />
      </td>
      <td style={{ minWidth: 120, fontSize: '0.8125rem', whiteSpace: 'nowrap' }}>
        <Field value={row.end_date ? formatDate(row.end_date) : null} />
      </td>
      <td style={{ minWidth: 90 }}><YesNo value={row.is_ongoing_study} /></td>
      <td style={{ minWidth: 90 }}><YesNo value={row.is_published_study} /></td>

      {/* Presenter/s and their DOST Survey profile — one line each */}
      <td style={{ minWidth: 190, maxWidth: 230, fontSize: '0.8125rem' }}>
        <EntryLines
          entries={presenters}
          numbered
          value={e => (isSelf(row, selfId, e.name) ? 'You' : e.name)}
        />
      </td>
      <td style={{ minWidth: 220, maxWidth: 260, fontSize: '0.8125rem' }}>
        <EntryLines entries={presenters} value={e => e.qualification} />
      </td>
      <td style={{ minWidth: 200, maxWidth: 240, fontSize: '0.8125rem' }}>
        <EntryLines entries={presenters} value={e => e.specialization} />
      </td>
      <td style={{ minWidth: 70, fontSize: '0.8125rem' }}>
        <EntryLines entries={presenters} value={e => e.age} />
      </td>
      <td style={{ minWidth: 80, fontSize: '0.8125rem' }}>
        <EntryLines entries={presenters} value={e => e.sex} />
      </td>
      <td style={{ minWidth: 110, fontSize: '0.8125rem' }}>
        <EntryLines
          entries={presenters}
          value={e => (e.time_spent_percent === null || e.time_spent_percent === undefined ? null : `${e.time_spent_percent}%`)}
        />
      </td>

      {/* Co-Author/s — the same DOST block, asked again per co-author */}
      <td style={{ minWidth: 200, maxWidth: 250, fontSize: '0.8125rem' }}>
        <EntryLines
          entries={coAuthors}
          numbered
          value={e => (e.qualification ? `${e.name} (${e.qualification})` : e.name)}
        />
      </td>

      {/* DOST Survey classification: funding is per presenter, the other two
          are one answer for the submission. */}
      <td style={{ minWidth: 220, maxWidth: 270, fontSize: '0.8125rem' }}>
        <EntryLines entries={presenters} value={fundingText} />
      </td>
      <td style={{ minWidth: 170, fontSize: '0.8125rem' }}>
        <Field value={row.type_of_research} max={40} />
      </td>
      <td style={{ minWidth: 180, maxWidth: 230, fontSize: '0.8125rem' }}>
        <Field value={row.socioeconomic_objective} max={48} />
      </td>

      {/* Presenter affiliation */}
      <td style={{ minWidth: 140, fontSize: '0.8125rem' }}>
        <Field value={row.presenter_campus} max={30} />
      </td>
      <td style={{ minWidth: 190, maxWidth: 240, fontSize: '0.8125rem' }}>
        <Field value={row.presenter_college} max={44} />
      </td>

      {/* URDEA agenda and cluster */}
      <td style={{ minWidth: 180, maxWidth: 240, fontSize: '0.8125rem' }}>
        <Field value={row.urdea_agenda} strong max={44} />
      </td>
      <td style={{ minWidth: 180, maxWidth: 230, fontSize: '0.8125rem' }}>
        <Field value={row.research_cluster} max={48} />
      </td>
    </>
  );
}

/* One row of the submissions table.
   There is no Researcher or Department cell: the submission already names
   the Presenter and their Campus and College, and the account that filed it
   said the same thing a second time. `isManager` now only decides whether
   the cycle year and quarter get their own columns or ride along under the
   title. */
function FileRow({ row, index, meta, isManager, type, selfId }) {
  return (
    <tr>
      <td className="table__rownum" style={{ paddingLeft: 'var(--space-6)' }}>{rowNumber(index, meta)}</td>

      {/* Research Title */}
      <td style={{ minWidth: 240, maxWidth: 300 }}>
        <Field value={row.title}>
          <Link
            to={`/research/${row.proposal_id}`}
            title={row.title}
            style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.875rem', display: 'block', wordBreak: 'break-word' }}
          >
            {clip(row.title, 50)}
          </Link>
          {isManager && (
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              {row.cycle_year && row.quarter ? `${row.cycle_year} · Q${row.quarter}` : '—'}
            </span>
          )}
        </Field>
      </td>

      {/* Cycle Year / Quarter — faculty view only, since a manager already
          sees the year/quarter folded into the title cell. Co-Author is a
          proposal-track column: the paper track has its own Co-Author/s
          column carrying each co-author's DOST Survey answers. */}
      {!isManager && (
        <>
          <td style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>{row.cycle_year || '—'}</td>
          <td style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>{row.quarter ? `Q${row.quarter}` : '—'}</td>
          {type === 'proposal' && (
            <td style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>{row.co_authors || '—'}</td>
          )}
        </>
      )}

      {/* The two tracks ask for different things, so each brings its own
          middle section rather than sharing one set of near-miss columns. */}
      {type === 'complete_paper'
        ? <PaperCells row={row} selfId={selfId} />
        : <ProposalCells row={row} selfId={selfId} />}

      <td><StatusBadge kind="stage" status={row.stage} submissionType={row.submission_type} /></td>

      {/* Submitted */}
      <td style={{ color: 'var(--text-secondary)', fontSize: '0.8125rem', whiteSpace: 'nowrap' }}>
        {timeAgo(row.uploaded_at)}
      </td>
    </tr>
  );
}

// `type` comes from the /research/files/:type route, or straight from a prop
// when the Research hub renders this view inside its own dropdown.
export default function SubmittedFiles({ type: typeProp }) {
  const { type: typeParam } = useParams();
  const type = typeProp || typeParam;
  const { user } = useAuth();
  const meta = TYPE_META[type];

  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [college, setCollege] = useState('');
  const [cycleYear, setCycleYear] = useState('');
  const [quarter, setQuarter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  const fetchDocs = useCallback(() => {
    if (!meta) return;
    setLoading(true); setError('');
    const params = new URLSearchParams({ type, page });
    if (debouncedSearch) params.set('search', debouncedSearch);
    if (department) params.set('department', department);
    if (college) params.set('college', college);
    if (cycleYear) params.set('cycle_year', cycleYear);
    if (quarter) params.set('quarter', quarter);
    if (dateFrom) params.set('date_from', dateFrom);
    if (dateTo) params.set('date_to', dateTo);
    proposalsApi.documents(Object.fromEntries(params))
      .then(r => setData(r.data))
      .catch(e => setError(e.response?.data?.error || 'Failed to load submitted files.'))
      .finally(() => setLoading(false));
  }, [type, meta, page, debouncedSearch, department, college, cycleYear, quarter, dateFrom, dateTo]);

  useEffect(() => { fetchDocs(); }, [fetchDocs]);
  useEffect(() => { document.title = `${meta?.title || 'Submitted Files'} | EVSU RMEIMS`; }, [meta]);
  useEffect(() => { setPage(1); }, [type]);

  const isManager = ['admin', 'coordinator'].includes(user?.role);

  if (!meta) return <Navigate to="/research/call" replace />;
  if (!['admin', 'coordinator', 'faculty'].includes(user?.role)) return <Navigate to="/403" replace />;

  const rows = data?.data || [];
  const pagMeta = data?.meta || {};

  // The two tracks render different column sets (see ProposalCells /
  // PaperCells), so the colspans and the scroll width follow the track.
  const isProposal = type !== 'complete_paper';
  const columnCount = isProposal ? (isManager ? 16 : 19) : (isManager ? 23 : 25);
  const tableMinWidth = isProposal ? (isManager ? 2810 : 3160) : (isManager ? 3540 : 3900);
  const departments = data?.departments || [];
  const colleges = data?.colleges || [];

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title"><i className={`fas ${meta.icon}`} style={{ marginRight: 10, color: 'var(--color-primary)' }} />{meta.title}</h1>
          <p className="content__subtitle">
            {isManager
              ? `Every submitted ${type === 'proposal' ? 'proposal' : 'complete paper'} file, with the submitter's profile.`
              : `Your submitted ${type === 'proposal' ? 'proposal' : 'complete paper'} files.`}
          </p>
        </div>
      </div>

      <div className="cluster" style={{ marginBottom: 'var(--space-4)' }}>
        <div className="cluster__grow" style={{ flexBasis: '16rem', position: 'relative' }}>
          <i className="fas fa-search" style={{
            position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)',
            color: 'var(--text-muted)', fontSize: '0.85rem', pointerEvents: 'none',
          }} />
          <input
            type="text"
            className="form-input"
            placeholder={isManager ? 'Search by researcher or title...' : 'Search by title...'}
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }}
            style={{ paddingLeft: 38 }}
          />
        </div>
        {/* Cycle year + quarter — the call this file was filed against.
            Useful to everyone: a faculty list spans cycles too. */}
        <FilterSelect
          value={cycleYear}
          onChange={e => { setCycleYear(e.target.value); setPage(1); }}
          minWidth={110}
          allLabel="All Years"
          options={YEAR_OPTIONS.map(y => ({ value: y, label: y }))}
        />
        <FilterSelect
          value={quarter}
          onChange={e => { setQuarter(e.target.value); setPage(1); }}
          minWidth={150}
          allLabel="All Quarters"
          options={Object.entries(QUARTERS).map(([q, label]) => ({ value: q, label }))}
        />

        {/* School and department — a faculty list is already scoped to one
            person, so narrowing it by unit would never change the result. */}
        {isManager && (
          <>
            <FilterSelect
              value={college}
              onChange={e => { setCollege(e.target.value); setPage(1); }}
              minWidth={180}
              allLabel="All Schools"
              options={colleges.map(c => ({ value: c, label: c }))}
            />
            <FilterSelect
              value={department}
              onChange={e => { setDepartment(e.target.value); setPage(1); }}
              minWidth={180}
              allLabel="All Departments"
              options={departments.map(d => ({ value: d, label: d }))}
            />
          </>
        )}

        {/* Upload date range — narrower than a whole quarter when needed,
            and last in the same row as the dropdowns. */}
        <DateRangeFilter
          from={dateFrom}
          to={dateTo}
          onFromChange={v => { setDateFrom(v); setPage(1); }}
          onToChange={v => { setDateTo(v); setPage(1); }}
          label="Submitted"
        />
      </div>

      {error && <LoadError message={error} onRetry={fetchDocs} style={{ marginBottom: 'var(--space-4)' }} />}

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-scroll">
          <table className="table" style={{ minWidth: tableMinWidth }}>
            <thead>
              <tr>
                <th rowSpan={2} className="table__rownum table__th--middle" style={{ paddingLeft: 'var(--space-6)' }}>#</th>
                <th rowSpan={2} className="table__th--middle" style={{ minWidth: 240 }}>Research Title</th>
                {!isManager && <th rowSpan={2} className="table__th--middle" style={{ minWidth: 100 }}>Cycle Year</th>}
                {!isManager && <th rowSpan={2} className="table__th--middle" style={{ minWidth: 90 }}>Quarter</th>}
                {!isManager && isProposal && <th rowSpan={2} className="table__th--middle" style={{ minWidth: 160 }}>Co-Author</th>}

                {isProposal ? (
                  <>
                    <th rowSpan={2} className="table__th--middle" style={{ minWidth: 220 }}>R&amp;D Proposal File</th>
                    <th rowSpan={2} className="table__th--middle" style={{ minWidth: 220 }}>
                      Endorsement from College Dean /<br />External Campus Director (PDF)
                    </th>
                    <th rowSpan={2} className="table__th--middle" style={{ minWidth: 170 }}>Presenter</th>
                    <th rowSpan={2} className="table__th--middle" style={{ minWidth: 140 }}>Campus of Presenter</th>
                    <th rowSpan={2} className="table__th--middle" style={{ minWidth: 190 }}>College of Presenter</th>
                    <th rowSpan={2} className="table__th--middle" style={{ minWidth: 200 }}>Proponents</th>
                    <th colSpan={6} className="table__th--group">
                      <i className="fas fa-bullseye" style={{ marginRight: 6 }} />
                      Sustainable Development Goal
                    </th>
                  </>
                ) : (
                  <>
                    <th rowSpan={2} className="table__th--middle" style={{ minWidth: 220 }}>Paper for In-House Review</th>
                    <th colSpan={4} className="table__th--group">
                      <i className="fas fa-calendar-check" style={{ marginRight: 6 }} />
                      Status of Study
                    </th>
                    <th colSpan={6} className="table__th--group">
                      <i className="fas fa-user-tie" style={{ marginRight: 6 }} />
                      Presenter/s — DOST Survey
                    </th>
                    <th rowSpan={2} className="table__th--middle" style={{ minWidth: 200 }}>Co-Author/s</th>
                    <th colSpan={3} className="table__th--group">
                      <i className="fas fa-clipboard-list" style={{ marginRight: 6 }} />
                      DOST Survey Classification
                    </th>
                    <th colSpan={2} className="table__th--group">
                      <i className="fas fa-building-columns" style={{ marginRight: 6 }} />
                      Presenter Affiliation
                    </th>
                    <th colSpan={2} className="table__th--group">
                      <i className="fas fa-bullseye" style={{ marginRight: 6 }} />
                      University R&amp;D and Extension Agenda (URDEA)
                    </th>
                  </>
                )}

                <th rowSpan={2} className="table__th--middle" style={{ minWidth: 130 }}>Stage</th>
                <th rowSpan={2} className="table__th--middle" style={{ minWidth: 110 }}>Submitted</th>
              </tr>
              <tr>
                {isProposal ? (
                  <>
                    <th className="table__th--sub" style={{ minWidth: 180 }}>Goal</th>
                    <th className="table__th--sub" style={{ minWidth: 240 }}>Poverty Description</th>
                    <th className="table__th--sub" style={{ minWidth: 240 }}>Poverty Indicator</th>
                    <th className="table__th--sub" style={{ minWidth: 170 }}>Cluster</th>
                    <th className="table__th--sub" style={{ minWidth: 170 }}>Priority Agenda</th>
                    <th className="table__th--sub" style={{ minWidth: 180 }}>Socioeconomic Objective</th>
                  </>
                ) : (
                  <>
                    <th className="table__th--sub" style={{ minWidth: 120 }}>Start Date of Study</th>
                    <th className="table__th--sub" style={{ minWidth: 120 }}>Completion Date of Study</th>
                    <th className="table__th--sub" style={{ minWidth: 90 }}>On-going</th>
                    <th className="table__th--sub" style={{ minWidth: 90 }}>Published</th>
                    <th className="table__th--sub" style={{ minWidth: 190 }}>Presenter</th>
                    <th className="table__th--sub" style={{ minWidth: 220 }}>Highest Qualifications</th>
                    <th className="table__th--sub" style={{ minWidth: 200 }}>Area of Specialization / Discipline</th>
                    <th className="table__th--sub" style={{ minWidth: 70 }}>Age</th>
                    <th className="table__th--sub" style={{ minWidth: 80 }}>Sex</th>
                    <th className="table__th--sub" style={{ minWidth: 110 }}>Est. % of Time in R&amp;D per Year</th>
                    <th className="table__th--sub" style={{ minWidth: 220 }}>Source of Funding</th>
                    <th className="table__th--sub" style={{ minWidth: 170 }}>Type of Research</th>
                    <th className="table__th--sub" style={{ minWidth: 180 }}>Socioeconomic Objectives</th>
                    <th className="table__th--sub" style={{ minWidth: 140 }}>Campus of Presenter</th>
                    <th className="table__th--sub" style={{ minWidth: 190 }}>College of Presenter</th>
                    <th className="table__th--sub" style={{ minWidth: 180 }}>URDEA</th>
                    <th className="table__th--sub" style={{ minWidth: 180 }}>Cluster</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={columnCount} style={{ padding: 'var(--space-12)', textAlign: 'center' }}>
                    <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={columnCount} style={{ padding: 'var(--space-12)', textAlign: 'center', color: 'var(--text-muted)' }}>
                    <i className="fas fa-inbox" style={{ fontSize: '2.5rem', display: 'block', marginBottom: 12, opacity: 0.3 }} />
                    <div style={{ fontWeight: 600 }}>No {type === 'proposal' ? 'proposal' : 'complete paper'} files submitted yet</div>
                  </td>
                </tr>
              ) : rows.map((row, i) => (
                <FileRow
                  key={row.document_id}
                  row={row}
                  index={i}
                  meta={pagMeta}
                  isManager={isManager}
                  type={type}
                  selfId={user?.instructor_id}
                />
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {!loading && pagMeta.last_page > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'var(--space-4) var(--space-6)', borderTop: '1px solid var(--border-color)' }}>
            <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
              Showing {((pagMeta.page - 1) * pagMeta.per_page) + 1}–{Math.min(pagMeta.page * pagMeta.per_page, pagMeta.total)} of {pagMeta.total}
            </span>
            <div style={{ display: 'flex', gap: 4 }}>
              <button className="btn btn--ghost btn--sm" disabled={pagMeta.page <= 1} onClick={() => setPage(p => p - 1)} aria-label="Previous page" title="Previous page">
                <i className="fas fa-chevron-left" />
              </button>
              <button className="btn btn--ghost btn--sm" disabled={pagMeta.page >= pagMeta.last_page} onClick={() => setPage(p => p + 1)} aria-label="Next page" title="Next page">
                <i className="fas fa-chevron-right" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
