import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import StatusBadge from '../ui/StatusBadge.jsx';
import {
  PUBLICATION_TYPES,
  PUBLICATION_INDEX_TYPES,
  parseIndexTypes,
} from '../../utils/constants.js';

/* The groups the research office reports a researcher's output in.
   "Presentations" sits *under* Publications rather than beside it because an
   in-house review presentation is a stage of the paper on its way to
   publication, not a separate kind of output; "Conference" stands on its own
   because it is external dissemination of finished work. */
const PORTFOLIO_TABS = [
  { key: 'proposals',    label: 'Proposals',        icon: 'fa-file-lines' },
  { key: 'papers',       label: 'Completed Papers', icon: 'fa-file-circle-check' },
  { key: 'publications', label: 'Publications',     icon: 'fa-book-open' },
  { key: 'conference',   label: 'Conference',       icon: 'fa-microphone-lines' },
];

const PUBLICATION_TABS = [
  { key: 'scopus',        label: 'Scopus' },
  { key: 'non_scopus',    label: 'Non-Scopus' },
  { key: 'presentations', label: 'Presentations' },
];

const MUTED  = { fontSize: 'var(--text-xs)', color: 'var(--text-muted)' };
const NOWRAP = { ...MUTED, whiteSpace: 'nowrap' };

const fmtDate = (v) => (v
  ? new Date(v).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
  : '');

/* The published call calendar writes an activity as a range ("September
   16-17, 2026"); a same-day range collapses back to a single date. */
function fmtRange(start, end) {
  if (!start) return '';
  if (!end || end === start) return fmtDate(start);
  return `${fmtDate(start)} – ${fmtDate(end)}`;
}

const cycleLabel = (p) => (p.cycle_year ? `Q${p.quarter || '?'} ${p.cycle_year}` : '—');

function CountPill({ value, active }) {
  return (
    <span style={{
      marginLeft: 6, fontSize: '0.7rem', fontWeight: 700,
      padding: '1px 7px', borderRadius: 'var(--radius-full)',
      background: active ? 'var(--color-primary-light)' : 'var(--bg-hover)',
      color: active ? 'var(--color-primary)' : 'var(--text-muted)',
    }}>
      {value}
    </span>
  );
}

/* Pill-style second level inside the Publications tab — deliberately not
   `.tabs` a second time, so two underlined tab rows never stack. */
function SubTabs({ value, onChange, tabs, counts }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginBottom: 'var(--space-5)' }}>
      {tabs.map((t) => {
        const active = value === t.key;
        return (
          <button
            key={t.key}
            type="button"
            onClick={() => onChange(t.key)}
            className="btn btn--sm"
            style={{
              border: `1px solid ${active ? 'var(--color-primary)' : 'var(--border-color)'}`,
              background: active ? 'var(--color-primary-light)' : 'transparent',
              color: active ? 'var(--color-primary)' : 'var(--text-secondary)',
              fontWeight: 600,
            }}
          >
            {t.label}
            <CountPill value={counts[t.key]} active={active} />
          </button>
        );
      })}
    </div>
  );
}

function DataTable({ headers, rows, empty, children }) {
  if (!rows.length) {
    return (
      <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', margin: 0, padding: 'var(--space-4) 0' }}>
        {empty}
      </p>
    );
  }
  return (
    <div className="table-scroll">
      <table className="table">
        <thead><tr>{headers.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function ProgressBar({ percent }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', minWidth: 110 }}>
      <div style={{ flex: 1, height: 6, borderRadius: 'var(--radius-full)', background: 'var(--border-color-subtle)', overflow: 'hidden' }}>
        <div style={{ width: `${percent || 0}%`, height: '100%', background: 'var(--color-primary)' }} />
      </div>
      <span style={{ ...MUTED, fontWeight: 600 }}>{percent || 0}%</span>
    </div>
  );
}

/* The scheduled in-house review for a submission. The date is not on the
   submission — it comes off the published call calendar for that submission's
   (year, quarter, type) window, which is why a draft with no cycle yet reads
   "Not scheduled". */
function ScheduleCell({ row }) {
  if (!row.review_start) return <span style={MUTED}>Not scheduled</span>;
  return (
    <>
      <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-primary)' }}>
        {fmtRange(row.review_start, row.review_end)}
      </div>
      {row.review_host && (
        <div style={{ ...MUTED, overflow: 'hidden', textOverflow: 'ellipsis' }}>{row.review_host}</div>
      )}
    </>
  );
}

/* Proposals and Completed Papers are the same record with a different
   submission_type, so one table renders both. */
function SubmissionTable({ rows, empty }) {
  return (
    <DataTable headers={['Title', 'Cycle', 'Scheduled In-House Review', 'Status', 'Progress']} rows={rows} empty={empty}>
      {rows.map((p) => (
        <tr key={p.id}>
          <td>
            <Link to={`/research/${p.id}`} style={{ color: 'var(--color-primary)', fontWeight: 600 }}>{p.title}</Link>
          </td>
          <td style={NOWRAP}>{cycleLabel(p)}</td>
          <td style={{ minWidth: 170 }}><ScheduleCell row={p} /></td>
          <td><StatusBadge status={p.status} /></td>
          <td><ProgressBar percent={p.progress_percent} /></td>
        </tr>
      ))}
    </DataTable>
  );
}

function PublicationTable({ rows, scopus }) {
  return (
    <DataTable
      headers={['Title', 'Type', 'Outlet', 'Index', 'Status', 'Year']}
      rows={rows}
      empty={scopus
        ? 'No Scopus-indexed publications recorded yet.'
        : 'No non-Scopus publications recorded yet.'}
    >
      {rows.map((pub) => (
        <tr key={pub.id}>
          <td>
            {pub.url
              ? <a href={pub.url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--color-primary)', fontWeight: 600 }}>{pub.title}</a>
              : <span style={{ fontWeight: 600 }}>{pub.title}</span>}
          </td>
          <td style={MUTED}>{PUBLICATION_TYPES[pub.publication_type] || '—'}</td>
          <td style={MUTED}>{pub.journal_name || pub.publisher || '—'}</td>
          <td style={{ fontSize: 'var(--text-xs)' }}>
            {parseIndexTypes(pub.index_type).map((t) => PUBLICATION_INDEX_TYPES[t] || t).join(', ') || '—'}
          </td>
          <td><StatusBadge status={pub.status} /></td>
          <td style={MUTED}>{pub.publication_year || '—'}</td>
        </tr>
      ))}
    </DataTable>
  );
}

/* In-house review presentations: the submissions that have a published
   activity date on the call calendar — the ones this researcher is scheduled
   to present (or has presented) to the RMEC panel. */
function PresentationTable({ rows }) {
  return (
    <DataTable
      headers={['Title', 'Submission', 'Cycle', 'Review Date', 'Host', 'Status']}
      rows={rows}
      empty="No in-house review presentations scheduled yet."
    >
      {rows.map((p) => (
        <tr key={p.id}>
          <td>
            <Link to={`/research/${p.id}`} style={{ color: 'var(--color-primary)', fontWeight: 600 }}>{p.title}</Link>
          </td>
          <td style={MUTED}>{p.submission_type === 'complete_paper' ? 'Complete Paper' : 'Proposal'}</td>
          <td style={NOWRAP}>{cycleLabel(p)}</td>
          <td style={{ ...NOWRAP, fontWeight: 600, color: 'var(--text-primary)' }}>
            {fmtRange(p.review_start, p.review_end)}
          </td>
          <td style={MUTED}>{p.review_host || '—'}</td>
          <td><StatusBadge status={p.status} /></td>
        </tr>
      ))}
    </DataTable>
  );
}

function ConferenceTable({ rows }) {
  return (
    <DataTable
      headers={['Paper Presented', 'Conference / Venue', 'Date', 'Related Work']}
      rows={rows}
      empty="No conference presentations recorded yet."
    >
      {rows.map((c) => (
        <tr key={c.id}>
          <td>
            {c.url
              ? <a href={c.url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--color-primary)', fontWeight: 600 }}>{c.title}</a>
              : <span style={{ fontWeight: 600 }}>{c.title}</span>}
          </td>
          <td style={{ fontSize: 'var(--text-sm)' }}>{c.venue_or_outlet || '—'}</td>
          <td style={NOWRAP}>{c.event_date ? fmtDate(c.event_date) : '—'}</td>
          <td style={MUTED}>
            {c.proposal_id
              ? <Link to={`/research/${c.proposal_id}`} style={{ color: 'var(--color-primary)' }}>{c.proposal_title || 'View submission'}</Link>
              : '—'}
          </td>
        </tr>
      ))}
    </DataTable>
  );
}

/**
 * Everything a researcher has produced, grouped the way it is reported:
 * Proposals · Completed Papers · Publications (Scopus / Non-Scopus /
 * Presentations) · Conference. Each submission row carries the in-house
 * review activity published for its call window, so the profile answers
 * "what are they presenting, and when?" on its own.
 */
export default function ResearchPortfolio({ proposals = [], publications = [], conferences = [] }) {
  const [tab, setTab]       = useState('proposals');
  const [pubTab, setPubTab] = useState('scopus');

  const groups = useMemo(() => {
    const proposalRows = proposals.filter((p) => p.submission_type !== 'complete_paper');
    const paperRows    = proposals.filter((p) => p.submission_type === 'complete_paper');
    // A publication counts as Scopus when Scopus is anywhere in its index
    // list — index_type is a comma-separated set (Scopus + Web of Science is
    // the common pairing), so a plain equality check would undercount.
    const scopusRows    = publications.filter((p) => parseIndexTypes(p.index_type).includes('scopus'));
    const nonScopusRows = publications.filter((p) => !parseIndexTypes(p.index_type).includes('scopus'));
    const presentationRows = proposals.filter((p) => p.review_start);
    return { proposalRows, paperRows, scopusRows, nonScopusRows, presentationRows };
  }, [proposals, publications]);

  const counts = {
    proposals:    groups.proposalRows.length,
    papers:       groups.paperRows.length,
    publications: publications.length,
    conference:   conferences.length,
  };

  const pubCounts = {
    scopus:        groups.scopusRows.length,
    non_scopus:    groups.nonScopusRows.length,
    presentations: groups.presentationRows.length,
  };

  return (
    <div className="card" style={{ padding: 'var(--space-6)' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--space-3)', marginBottom: 'var(--space-4)', flexWrap: 'wrap' }}>
        <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 600, margin: 0 }}>Research Portfolio</h2>
        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', fontWeight: 600 }}>
          Scheduled in-house review &amp; research output
        </span>
      </div>

      <div className="tabs">
        {PORTFOLIO_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            className={`tabs__item${tab === t.key ? ' active' : ''}`}
            onClick={() => setTab(t.key)}
          >
            <i className={`fas ${t.icon}`} style={{ marginRight: 6 }} />
            {t.label}
            <CountPill value={counts[t.key]} active={tab === t.key} />
          </button>
        ))}
      </div>

      {tab === 'proposals' && (
        <SubmissionTable rows={groups.proposalRows} empty="No proposals submitted yet." />
      )}

      {tab === 'papers' && (
        <SubmissionTable rows={groups.paperRows} empty="No completed papers submitted yet." />
      )}

      {tab === 'publications' && (
        <>
          <SubTabs value={pubTab} onChange={setPubTab} tabs={PUBLICATION_TABS} counts={pubCounts} />
          {pubTab === 'presentations'
            ? <PresentationTable rows={groups.presentationRows} />
            : <PublicationTable rows={pubTab === 'scopus' ? groups.scopusRows : groups.nonScopusRows} scopus={pubTab === 'scopus'} />}
        </>
      )}

      {tab === 'conference' && <ConferenceTable rows={conferences} />}
    </div>
  );
}
