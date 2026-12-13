import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import StatusBadge from '../ui/StatusBadge.jsx';
import {
  PUBLICATION_TYPES,
  PUBLICATION_INDEX_TYPES,
  parseIndexTypes,
} from '../../utils/constants.js';
import { humanize } from '../../utils/helpers.js';

const PORTFOLIO_TABS = [
  { key: 'proposals',    label: 'R&D Proposals',     icon: 'fa-file-lines' },
  { key: 'papers',       label: 'Completed Papers',  icon: 'fa-file-circle-check' },
  { key: 'coauthored',   label: 'Co-Authored',       icon: 'fa-user-plus' },
  { key: 'publications', label: 'Publications',      icon: 'fa-book-open' },
  { key: 'certificates', label: 'Certifications',    icon: 'fa-certificate' },
  { key: 'conference',   label: 'Conferences',        icon: 'fa-microphone-lines' },
];

const PUBLICATION_TABS = [
  { key: 'scopus',        label: 'Scopus Indexed' },
  { key: 'non_scopus',    label: 'Non-Scopus' },
  { key: 'presentations', label: 'In-House Presentations' },
];

const MUTED  = { fontSize: 'var(--text-xs)', color: 'var(--text-muted)' };
const NOWRAP = { ...MUTED, whiteSpace: 'nowrap' };

const fmtDate = (v) => (v
  ? new Date(v).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
  : '');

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
      padding: '1px 8px', borderRadius: 'var(--radius-full)',
      background: active ? 'var(--color-primary)' : 'var(--bg-hover)',
      color: active ? '#ffffff' : 'var(--text-muted)',
      transition: 'all 0.15s ease',
    }}>
      {value}
    </span>
  );
}

function SubTabs({ value, onChange, tabs, counts }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginBottom: 'var(--space-4)' }}>
      {tabs.map((t) => {
        const active = value === t.key;
        return (
          <button
            key={t.key}
            type="button"
            onClick={() => onChange(t.key)}
            className="btn btn--sm"
            style={{
              borderRadius: 'var(--radius-full)',
              border: `1px solid ${active ? 'var(--color-primary)' : 'var(--border-color)'}`,
              background: active ? 'var(--color-primary-light)' : '#ffffff',
              color: active ? 'var(--color-primary)' : 'var(--text-secondary)',
              fontWeight: 600,
              fontSize: '0.78rem',
              padding: '4px 12px',
              transition: 'all 0.15s ease',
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

function EmptyState({ message }) {
  return (
    <div style={{
      padding: 'var(--space-8) var(--space-4)',
      textAlign: 'center',
      background: 'var(--bg-body)',
      borderRadius: 'var(--radius-lg)',
      border: '1px dashed var(--border-color)',
      margin: 'var(--space-2) 0',
    }}>
      <i className="fas fa-folder-open" style={{ fontSize: '2rem', color: 'var(--text-muted)', opacity: 0.5, marginBottom: 'var(--space-2)', display: 'block' }} />
      <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', margin: 0, fontWeight: 500 }}>
        {message}
      </p>
    </div>
  );
}

function DataTable({ headers, rows, empty, children }) {
  if (!rows.length) {
    return <EmptyState message={empty} />;
  }
  return (
    <div className="table-scroll" style={{ border: '1px solid var(--border-color)', borderRadius: 'var(--radius-lg)', overflowX: 'auto', overflowY: 'hidden' }}>
      <table className="table" style={{ margin: 0 }}>
        <thead style={{ background: 'var(--bg-body)' }}>
          <tr>{headers.map((h) => <th key={h} style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{h}</th>)}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function ProgressBar({ percent = 0 }) {
  const isComplete = percent >= 100;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', minWidth: 100 }}>
      <div style={{ flex: 1, height: 6, borderRadius: 'var(--radius-full)', background: 'var(--border-color-subtle)', overflow: 'hidden' }}>
        <div style={{
          width: `${percent}%`,
          height: '100%',
          background: isComplete ? 'var(--color-success)' : 'var(--color-primary)',
          borderRadius: 'var(--radius-full)',
          transition: 'width 0.3s ease',
        }} />
      </div>
      <span style={{ fontSize: '0.72rem', color: isComplete ? 'var(--color-success)' : 'var(--text-muted)', fontWeight: 700 }}>
        {percent}%
      </span>
    </div>
  );
}

function ScheduleCell({ row }) {
  if (!row.review_start) return <span style={{ ...MUTED, fontStyle: 'italic' }}>Not scheduled</span>;
  return (
    <div>
      <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 5 }}>
        <i className="fas fa-calendar-day" style={{ color: 'var(--color-primary)', fontSize: '0.75rem' }} />
        {fmtRange(row.review_start, row.review_end)}
      </div>
      {row.review_host && (
        <div style={{ ...MUTED, overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 2, paddingLeft: 16 }}>
          {row.review_host}
        </div>
      )}
    </div>
  );
}

function SubmissionTable({ rows, empty, researchBase }) {
  return (
    <DataTable headers={['Title', 'Quarter / Cycle', 'In-House Review', 'Workflow Status', 'Progress']} rows={rows} empty={empty}>
      {rows.map((p) => {
        const isCo = p.author_role === 'co';
        return (
          <tr key={p.id}>
            <td style={{ minWidth: 240 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Link to={`${researchBase}/${p.id}`} style={{ color: 'var(--color-primary)', fontWeight: 600, fontSize: '0.875rem' }}>
                  {p.title}
                </Link>
                {isCo && (
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '1px 6px',
                    borderRadius: 4,
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    background: 'rgba(14, 165, 233, 0.12)',
                    color: '#0284c7',
                    border: '1px solid rgba(14, 165, 233, 0.25)',
                  }}>
                    <i className="fas fa-user-plus" style={{ fontSize: '0.6rem' }} />
                    Co-Author
                  </span>
                )}
              </div>
              {isCo && p.lead_author_name && (
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  Lead Author: {p.lead_author_name}
                </div>
              )}
            </td>
            <td style={NOWRAP}>
              <span style={{
                fontSize: '0.72rem', fontWeight: 700, padding: '2px 8px', borderRadius: 4,
                background: 'var(--bg-hover)', color: 'var(--text-secondary)', border: '1px solid var(--border-color-subtle)',
              }}>
                {cycleLabel(p)}
              </span>
            </td>
            <td style={{ minWidth: 160 }}><ScheduleCell row={p} /></td>
            <td><StatusBadge status={p.status} /></td>
            <td><ProgressBar percent={p.progress_percent} /></td>
          </tr>
        );
      })}
    </DataTable>
  );
}

function PublicationTable({ rows, scopus, certMap = {}, onRequestCertificate, onViewCertificate }) {
  return (
    <DataTable
      headers={['Publication Title', 'Type', 'Journal / Publisher', 'Indexing', 'Utilization', 'Certification', 'Year']}
      rows={rows}
      empty={scopus
        ? 'No Scopus-indexed publications recorded yet.'
        : 'No non-Scopus publications recorded yet.'}
    >
      {rows.map((pub) => {
        const cert = certMap[pub.id];
        return (
          <tr key={pub.id}>
            <td style={{ minWidth: 240 }}>
              {pub.url ? (
                <a href={pub.url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--color-primary)', fontWeight: 600, fontSize: '0.875rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  {pub.title}
                  <i className="fas fa-arrow-up-right-from-square" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }} />
                </a>
              ) : (
                <span style={{ fontWeight: 600, fontSize: '0.875rem' }}>{pub.title}</span>
              )}
            </td>
            <td style={MUTED}>{PUBLICATION_TYPES[pub.publication_type] || '—'}</td>
            <td style={{ ...MUTED, fontWeight: 500, color: 'var(--text-primary)' }}>{pub.journal_name || pub.publisher || '—'}</td>
            <td>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {parseIndexTypes(pub.index_type).map((t) => (
                  <span
                    key={t}
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      padding: '1px 6px',
                      borderRadius: 4,
                      background: t.toLowerCase().includes('scopus') ? 'rgba(217, 119, 6, 0.12)' : 'var(--bg-hover)',
                      color: t.toLowerCase().includes('scopus') ? '#B45309' : 'var(--text-secondary)',
                    }}
                  >
                    {PUBLICATION_INDEX_TYPES[t] || t}
                  </span>
                ))}
              </div>
            </td>
            {/* A published paper is always Completed; the column carries what
                happened to it afterwards, and is empty for most. */}
            <td><StatusBadge status={pub.utilization || 'none'} /></td>
            <td>
              {cert ? (
                cert.status === 'ready_for_pickup' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span className="badge badge--approved" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, width: 'fit-content' }}>
                      <i className="fas fa-building-circle-check" /> Ready for Pickup
                    </span>
                    {onViewCertificate && (
                      <button
                        type="button"
                        className="btn btn--sm btn--primary"
                        onClick={() => onViewCertificate(cert)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', fontSize: '0.72rem', width: 'fit-content' }}
                      >
                        <i className="fas fa-file-pdf" /> View / Print PDF
                      </button>
                    )}
                  </div>
                ) : cert.status === 'pending' ? (
                  <span className="badge badge--pending" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <i className="fas fa-clock" /> Pending Approval
                  </span>
                ) : cert.status === 'rejected' ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span className="badge badge--danger" title={cert.rejection_reason || 'Declined'}>
                      <i className="fas fa-times-circle" /> Declined
                    </span>
                    {onRequestCertificate && (
                      <button
                        type="button"
                        className="btn btn--sm btn--secondary"
                        onClick={() => onRequestCertificate(pub)}
                        style={{ padding: '2px 6px', fontSize: '0.7rem' }}
                      >
                        Re-request
                      </button>
                    )}
                  </div>
                ) : (
                  <span className="badge badge--info">{humanize(cert.status)}</span>
                )
              ) : (
                onRequestCertificate && (
                  <button
                    type="button"
                    className="btn btn--sm btn--secondary"
                    onClick={() => onRequestCertificate(pub)}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.74rem', padding: '3px 8px', whiteSpace: 'nowrap' }}
                  >
                    <i className="fas fa-certificate" style={{ color: 'var(--color-primary)' }} />
                    Request Certificate
                  </button>
                )
              )}
            </td>
            <td style={{ ...NOWRAP, fontWeight: 600 }}>{pub.publication_year || '—'}</td>
          </tr>
        );
      })}
    </DataTable>
  );
}

function CertificateTable({ rows, onViewCertificate, empty = 'No research certificates requested yet.' }) {
  return (
    <DataTable
      headers={['Certificate ID', 'Title', 'Journal / Publisher', 'Date', 'Status & RMEO Notice', 'Actions']}
      rows={rows}
      empty={empty}
    >
      {rows.map((cert) => (
        <tr key={cert.id}>
          <td style={{ ...NOWRAP, fontFamily: 'monospace', fontWeight: 700, color: 'var(--color-primary)' }}>
            <i className="fas fa-certificate" style={{ marginRight: 6 }} />
            {cert.certificate_id}
          </td>
          <td style={{ minWidth: 220 }}>
            <span style={{ fontWeight: 600, fontSize: '0.875rem' }}>{cert.subject_title || cert.publication_title || '—'}</span>
          </td>
          <td style={MUTED}>{cert.journal_name || cert.publisher || '—'}</td>
          <td style={NOWRAP}>{fmtDate(cert.approved_at || cert.ready_at || cert.created_at)}</td>
          <td>
            {cert.status === 'ready_for_pickup' ? (
              <div>
                <span className="badge badge--approved" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <i className="fas fa-building-circle-check" />
                  Ready for Pickup
                </span>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  Indicated by RMEO ({cert.pickup_location?.split(',')[0] || 'RMEO Office'})
                </div>
              </div>
            ) : cert.status === 'pending' ? (
              <span className="badge badge--pending" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <i className="fas fa-clock" />
                Pending RMEO Approval
              </span>
            ) : cert.status === 'rejected' ? (
              <span className="badge badge--danger" title={cert.rejection_reason || 'Declined'}>
                <i className="fas fa-times-circle" /> Declined
              </span>
            ) : (
              <span className="badge badge--info">{humanize(cert.status)}</span>
            )}
          </td>
          <td>
            {(cert.status === 'ready_for_pickup' || cert.status === 'approved') && onViewCertificate && (
              <button
                type="button"
                className="btn btn--sm btn--primary"
                onClick={() => onViewCertificate(cert)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', fontSize: '0.75rem' }}
              >
                <i className="fas fa-file-pdf" />
                View / Print PDF
              </button>
            )}
          </td>
        </tr>
      ))}
    </DataTable>
  );
}

function PresentationTable({ rows, researchBase }) {
  return (
    <DataTable
      headers={['Presentation Title', 'Submission Type', 'Cycle', 'Review Schedule', 'Host Campus / Venue', 'Status']}
      rows={rows}
      empty="No in-house review presentations scheduled yet."
    >
      {rows.map((p) => (
        <tr key={p.id}>
          <td style={{ minWidth: 220 }}>
            <Link to={`${researchBase}/${p.id}`} style={{ color: 'var(--color-primary)', fontWeight: 600, fontSize: '0.875rem' }}>
              {p.title}
            </Link>
          </td>
          <td style={MUTED}>{(p.submission_type === 'complete_paper' || p.stage === 'completed' || p.status === 'completed') ? 'Complete Paper' : 'R&D Proposal'}</td>
          <td style={NOWRAP}>
            <span style={{
              fontSize: '0.72rem', fontWeight: 700, padding: '2px 8px', borderRadius: 4,
              background: 'var(--bg-hover)', color: 'var(--text-secondary)', border: '1px solid var(--border-color-subtle)',
            }}>
              {cycleLabel(p)}
            </span>
          </td>
          <td style={{ ...NOWRAP, fontWeight: 600, color: 'var(--text-primary)' }}>
            <i className="fas fa-calendar-day" style={{ color: 'var(--color-primary)', marginRight: 6, fontSize: '0.75rem' }} />
            {fmtRange(p.review_start, p.review_end)}
          </td>
          <td style={MUTED}>{p.review_host || '—'}</td>
          <td><StatusBadge status={p.status} /></td>
        </tr>
      ))}
    </DataTable>
  );
}

function ConferenceTable({ rows, researchBase }) {
  return (
    <DataTable
      headers={['Presented Paper', 'Conference / External Venue', 'Presentation Date', 'Linked Institutional Project']}
      rows={rows}
      empty="No conference presentations recorded yet."
    >
      {rows.map((c) => (
        <tr key={c.id}>
          <td style={{ minWidth: 220 }}>
            {c.url ? (
              <a href={c.url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--color-primary)', fontWeight: 600, fontSize: '0.875rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {c.title}
                <i className="fas fa-arrow-up-right-from-square" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }} />
              </a>
            ) : (
              <span style={{ fontWeight: 600, fontSize: '0.875rem' }}>{c.title}</span>
            )}
          </td>
          <td style={{ fontSize: 'var(--text-sm)', color: 'var(--text-primary)', fontWeight: 500 }}>{c.venue_or_outlet || '—'}</td>
          <td style={{ ...NOWRAP, fontWeight: 600 }}>{c.event_date ? fmtDate(c.event_date) : '—'}</td>
          <td style={MUTED}>
            {c.proposal_id ? (
              <Link to={`${researchBase}/${c.proposal_id}`} style={{ color: 'var(--color-primary)', fontWeight: 600 }}>
                {c.proposal_title || 'View Proposal'}
              </Link>
            ) : (
              '—'
            )}
          </td>
        </tr>
      ))}
    </DataTable>
  );
}

export default function ResearchPortfolio({
  proposals = [],
  publications = [],
  conferences = [],
  certificates = [],
  coAuthoredProposals = [],
  researchBase = '/research',
  onRequestCertificate,
  onViewCertificate,
}) {
  const [tab, setTab]             = useState('proposals');
  const [pubTab, setPubTab]       = useState('scopus');
  const [searchQuery, setSearch]  = useState('');

  // Newest first out of the API, and only the newest one speaks for the paper:
  // a re-request after a decline must not keep showing the declined row.
  const certMap = useMemo(() => {
    const map = {};
    for (const c of certificates) {
      if (!map[c.publication_id]) map[c.publication_id] = c;
    }
    return map;
  }, [certificates]);

  const groups = useMemo(() => {
    const isCompleted = (p) => p.stage === 'completed' || p.status === 'completed' || Number(p.progress_percent) >= 100;
    const proposalRows     = proposals.filter((p) => p.submission_type !== 'complete_paper' && !isCompleted(p));
    const paperRows        = proposals.filter((p) => p.submission_type === 'complete_paper' || isCompleted(p));
    const scopusRows       = publications.filter((p) => parseIndexTypes(p.index_type).includes('scopus'));
    const nonScopusRows    = publications.filter((p) => !parseIndexTypes(p.index_type).includes('scopus'));
    const presentationRows = proposals.filter((p) => p.review_start);
    return { proposalRows, paperRows, scopusRows, nonScopusRows, presentationRows };
  }, [proposals, publications]);

  const counts = {
    proposals:    groups.proposalRows.length,
    papers:       groups.paperRows.length,
    coauthored:   coAuthoredProposals.length,
    publications: publications.length,
    certificates: certificates.length,
    conference:   conferences.length,
  };

  const pubCounts = {
    scopus:        groups.scopusRows.length,
    non_scopus:    groups.nonScopusRows.length,
    presentations: groups.presentationRows.length,
  };

  // Optional search query filter
  const filterBySearch = (list) => {
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter((item) => {
      const titleMatch = (item.title || item.publication_title || '').toLowerCase().includes(q);
      const venueMatch = (item.venue_or_outlet || item.journal_name || item.publisher || item.review_host || item.certificate_id || '').toLowerCase().includes(q);
      return titleMatch || venueMatch;
    });
  };

  return (
    <div className="card" style={{ padding: 'var(--space-6)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-xl)', boxShadow: 'var(--shadow-xs)' }}>
      {/* Portfolio Header & Search Bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-4)', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
        <div>
          <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 700, fontFamily: 'var(--font-heading)', color: 'var(--text-primary)', margin: 0 }}>
            Research &amp; Creative Portfolio
          </h2>
          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', fontWeight: 500 }}>
            Verified institutional track record, dissemination, and peer-reviewed outputs
          </span>
        </div>

        {/* Quick Search */}
        <div style={{ position: 'relative', width: 'min(240px, 100%)' }}>
          <i className="fas fa-search" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontSize: '0.78rem' }} />
          <input
            type="text"
            className="form-input form-input--sm"
            placeholder="Search in portfolio..."
            value={searchQuery}
            onChange={(e) => setSearch(e.target.value)}
            style={{ paddingLeft: 28, height: 32, fontSize: '0.78rem', borderRadius: 'var(--radius-md)' }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearch('')}
              style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}
            >
              <i className="fas fa-times" />
            </button>
          )}
        </div>
      </div>

      {/* Main Tab Switcher */}
      <div className="tabs" style={{ marginBottom: 'var(--space-4)' }}>
        {PORTFOLIO_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            className={`tabs__item${tab === t.key ? ' active' : ''}`}
            onClick={() => setTab(t.key)}
            style={{ fontWeight: 600, fontSize: '0.84rem' }}
          >
            <i className={`fas ${t.icon}`} style={{ marginRight: 6 }} />
            {t.label}
            <CountPill value={counts[t.key]} active={tab === t.key} />
          </button>
        ))}
      </div>

      {/* Tab Content Panes */}
      {tab === 'proposals' && (
        <SubmissionTable
          researchBase={researchBase}
          rows={filterBySearch(groups.proposalRows)}
          empty={searchQuery ? `No proposals matching "${searchQuery}".` : 'No R&D proposals submitted yet.'}
        />
      )}

      {tab === 'papers' && (
        <SubmissionTable
          researchBase={researchBase}
          rows={filterBySearch(groups.paperRows)}
          empty={searchQuery ? `No completed papers matching "${searchQuery}".` : 'No completed papers submitted yet.'}
        />
      )}

      {tab === 'publications' && (
        <>
          <SubTabs value={pubTab} onChange={setPubTab} tabs={PUBLICATION_TABS} counts={pubCounts} />
          {pubTab === 'presentations' ? (
            <PresentationTable
              researchBase={researchBase}
              rows={filterBySearch(groups.presentationRows)}
              empty={searchQuery ? `No presentations matching "${searchQuery}".` : 'No in-house review presentations scheduled yet.'}
            />
          ) : (
            <PublicationTable
              rows={filterBySearch(pubTab === 'scopus' ? groups.scopusRows : groups.nonScopusRows)}
              scopus={pubTab === 'scopus'}
              certMap={certMap}
              onRequestCertificate={onRequestCertificate}
              onViewCertificate={onViewCertificate}
            />
          )}
        </>
      )}

      {tab === 'certificates' && (
        <CertificateTable
          rows={filterBySearch(certificates)}
          onViewCertificate={onViewCertificate}
          empty={searchQuery ? `No certificates matching "${searchQuery}".` : 'No research certificates requested yet.'}
        />
      )}

      {tab === 'conference' && (
        <ConferenceTable
          researchBase={researchBase}
          rows={filterBySearch(conferences)}
          empty={searchQuery ? `No conference presentations matching "${searchQuery}".` : 'No external conference presentations recorded yet.'}
        />
      )}

      {tab === 'coauthored' && (
        <div>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-3)',
            padding: 'var(--space-3) var(--space-4)',
            marginBottom: 'var(--space-4)',
            background: 'rgba(8, 145, 178, 0.08)',
            border: '1px solid rgba(8, 145, 178, 0.2)',
            borderRadius: 'var(--radius-md)',
            fontSize: '0.8125rem',
            color: 'var(--text-secondary)',
          }}>
            <i className="fas fa-circle-info" style={{ color: '#0891B2', fontSize: '1.1rem', flexShrink: 0 }} />
            <span>
              <strong>Collaborative Research:</strong> You are tagged as a co-author on these studies. No duplicate upload is required — all details, review stages, and documents automatically sync from the lead author.
            </span>
          </div>

          <DataTable
            headers={['Title', 'Lead Author', 'Start Date', 'End Date', 'Stage', 'Document']}
            rows={filterBySearch(coAuthoredProposals)}
            empty={searchQuery ? `No co-authored records matching "${searchQuery}".` : 'No co-authored research records yet.'}
          >
            {filterBySearch(coAuthoredProposals).map((row) => (
              <tr key={row.id}>
                <td style={{ minWidth: 240, maxWidth: 320 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Link
                      to={`${researchBase}/${row.id}`}
                      style={{ fontWeight: 600, color: 'var(--color-primary)', fontSize: '0.875rem', wordBreak: 'break-word', display: 'block', lineHeight: 1.4 }}
                      title={row.title}
                    >
                      {row.title}
                    </Link>
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      padding: '1px 6px',
                      borderRadius: 4,
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      background: 'rgba(14, 165, 233, 0.12)',
                      color: '#0284c7',
                      border: '1px solid rgba(14, 165, 233, 0.25)',
                    }}>
                      <i className="fas fa-user-plus" style={{ fontSize: '0.6rem' }} />
                      Co-Author
                    </span>
                  </div>
                  <span style={NOWRAP}>
                    {(row.submission_type === 'complete_paper' || row.stage === 'completed' || row.status === 'completed') ? 'Complete Paper' : 'R&D Proposal'}
                    {row.cycle_year ? ` · ${cycleLabel(row)}` : ''}
                  </span>
                </td>
                <td style={{ minWidth: 150, fontSize: '0.8125rem' }}>
                  <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{row.lead_author_name || '—'}</div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Lead Author</div>
                </td>
                <td style={{ minWidth: 110, ...NOWRAP }}>
                  {row.start_date ? fmtDate(row.start_date) : <span style={{ color: 'var(--text-muted)' }}>—</span>}
                </td>
                <td style={{ minWidth: 110, ...NOWRAP }}>
                  {row.end_date ? fmtDate(row.end_date) : <span style={{ color: 'var(--text-muted)' }}>—</span>}
                </td>
                <td>
                  <StatusBadge kind="stage" status={row.stage} submissionType={row.submission_type} />
                </td>
                <td style={{ minWidth: 140 }}>
                  {row.file_name && row.file_path ? (
                    <a
                      href={`/${row.file_path.replace(/^\/+/, '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        fontSize: '0.78rem',
                        color: 'var(--color-primary)',
                        textDecoration: 'none',
                        fontWeight: 600,
                        maxWidth: 160,
                      }}
                      title={row.file_name}
                    >
                      <i className="fas fa-file-arrow-down" style={{ fontSize: '0.85rem' }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {row.file_name}
                      </span>
                    </a>
                  ) : (
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem', fontStyle: 'italic' }}>
                      —
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </DataTable>
        </div>
      )}
    </div>
  );
}

