import { useParams, Link } from 'react-router-dom';
import { useFetch }   from '../../hooks/useFetch.js';
import StatusBadge    from '../../components/ui/StatusBadge.jsx';
import LoadingSpinner from '../../components/ui/LoadingSpinner.jsx'; // kept as fallback
import { InstructorProfileSkeleton } from '../../components/ui/Skeleton.jsx';
import { PUBLICATION_INDEX_TYPES, PUBLICATION_INDEX_COLORS } from '../../utils/constants.js';

function IndexBadge({ indexType }) {
  const label = PUBLICATION_INDEX_TYPES[indexType] || indexType;
  const color = PUBLICATION_INDEX_COLORS[indexType] || '#6B7280';
  return (
    <span style={{
      background: color, color: '#fff',
      padding: '3px 8px', borderRadius: 999,
      fontSize: '0.7rem', fontWeight: 600, whiteSpace: 'nowrap',
    }}>{label}</span>
  );
}

function PublicationStatusBadge({ status }) {
  const style = status === 'completed'
    ? { bg: '#D1FAE5', color: '#065F46' }
    : { bg: '#DBEAFE', color: '#1D4ED8' };
  return (
    <span style={{
      background: style.bg, color: style.color,
      padding: '3px 8px', borderRadius: 999,
      fontSize: '0.7rem', fontWeight: 600, whiteSpace: 'nowrap',
    }}>{status === 'completed' ? 'Completed' : 'Ongoing'}</span>
  );
}

export default function InstructorProfile() {
  const { id } = useParams();
  const { data, loading, error } = useFetch(`/instructors/${id}`);

  if (loading) return <InstructorProfileSkeleton />;
  if (error)   return <div className="alert alert--danger">{error}</div>;

  const { instructor: instr, proposals = [], publications = [] } = data || {};
  if (!instr) return null;

  const initials = `${instr.first_name?.[0] || ''}${instr.last_name?.[0] || ''}`.toUpperCase();

  return (
    <div className="content animate-in">
      <div style={{ marginBottom: 'var(--space-5)' }}>
        <Link to="/instructors" className="btn btn--ghost btn--sm"><i className="fas fa-arrow-left" /> Back to Instructors</Link>
      </div>

      {/* Profile Section */}
      <div className="card" style={{ padding: 'var(--space-6)', marginBottom: 'var(--space-6)' }}>
        <div style={{ display: 'flex', gap: 'var(--space-6)' }}>
          <div style={{ width: 100, height: 100, borderRadius: '50%', background: 'var(--color-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2.5rem', fontWeight: 800, color: '#fff', flexShrink: 0, boxShadow: 'var(--shadow-glow-primary)' }}>
            {initials}
          </div>
          <div style={{ flex: 1 }}>
            <h1 style={{ fontSize: 'var(--text-2xl)', marginBottom: 8, fontWeight: 700 }}>{instr.first_name} {instr.last_name}</h1>
            <p style={{ color: 'var(--color-primary)', fontWeight: 600, fontSize: 'var(--text-sm)', marginBottom: 'var(--space-4)' }}>{instr.academic_rank || 'Faculty'}</p>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 'var(--space-4)', marginBottom: 'var(--space-5)' }}>
              {[
                { label: 'Email', value: instr.email || '—', icon: 'fa-envelope' },
                { label: 'Department', value: instr.department || '—', icon: 'fa-building' },
                { label: 'School/Campus', value: instr.campus || '—', icon: 'fa-map-marker-alt' },
                { label: 'Highest Degree', value: instr.highest_degree || '—', icon: 'fa-graduation-cap' },
              ].map(item => (
                <div key={item.label}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', marginBottom: 4 }}>{item.label}</div>
                  <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-primary)', fontWeight: 500 }}>{item.value}</div>
                </div>
              ))}
            </div>

            {instr.specialization && (
              <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }}>
                <strong>Specialization:</strong> {instr.specialization}
              </div>
            )}

            {instr.bio && (
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', lineHeight: 1.6 }}>{instr.bio}</p>
            )}
          </div>
        </div>
      </div>

      {/* Researcher Identifiers */}
      {(instr.google_scholar_url || instr.orcid || instr.scopus_url) && (
        <div className="card" style={{ padding: 'var(--space-6)', marginBottom: 'var(--space-6)' }}>
          <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 600, marginBottom: 'var(--space-4)' }}>Researcher Identifiers</h2>
          <div style={{ display: 'flex', gap: 'var(--space-4)', flexWrap: 'wrap' }}>
            {instr.google_scholar_url && (
              <a href={instr.google_scholar_url} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 16px', borderRadius: 6, border: '1px solid var(--border-color)', color: 'var(--color-primary)', textDecoration: 'none', fontSize: 'var(--text-sm)' }}>
                <i className="fas fa-graduation-cap" /> Google Scholar
              </a>
            )}
            {instr.orcid && (
              <a href={`https://orcid.org/${instr.orcid}`} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 16px', borderRadius: 6, border: '1px solid var(--border-color)', color: 'var(--color-primary)', textDecoration: 'none', fontSize: 'var(--text-sm)' }}>
                <i className="fas fa-user-tie" /> {instr.orcid}
              </a>
            )}
            {instr.scopus_url && (
              <a href={instr.scopus_url} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 16px', borderRadius: 6, border: '1px solid var(--border-color)', color: 'var(--color-primary)', textDecoration: 'none', fontSize: 'var(--text-sm)' }}>
                <i className="fas fa-chart-line" /> Scopus
              </a>
            )}
          </div>
        </div>
      )}

      {/* Research Section */}
      <div className="card" style={{ padding: 'var(--space-6)' }}>
        <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 600, marginBottom: 'var(--space-2)' }}>Research</h2>
        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 'var(--space-5)', padding: '8px 12px', background: '#EFF6FF', border: '1px solid #DBEAFE', borderRadius: 6 }}>
          <i className="fas fa-info-circle" style={{ marginRight: 8 }} />
          Publications are verified against Web of Science, Scopus, ASEAN Citation Index (ACI), or listed as non-indexed.
        </p>

        {/* Publications Subsection */}
        <div style={{ marginBottom: 'var(--space-6)' }}>
          <h3 style={{ fontSize: 'var(--text-sm)', fontWeight: 600, marginBottom: 'var(--space-3)', color: 'var(--text-secondary)' }}>Publications</h3>
          {publications.length === 0
            ? <p style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)', paddingLeft: 'var(--space-4)' }}>No publications recorded.</p>
            : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                {publications.map(pub => (
                  <div key={pub.id} style={{ padding: 'var(--space-3)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'flex-start', gap: 'var(--space-4)' }}>
                    <div style={{ flex: 1 }}>
                      {pub.url ? (
                        <a href={pub.url} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 600, color: 'var(--color-primary)', textDecoration: 'none', display: 'inline', fontSize: 'var(--text-sm)' }}>
                          {pub.title}
                        </a>
                      ) : (
                        <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{pub.title}</div>
                      )}
                      <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 6, flexWrap: 'wrap' }}>
                        <IndexBadge indexType={pub.index_type} />
                        <PublicationStatusBadge status={pub.status} />
                        {pub.publication_year && (
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{pub.publication_year}</span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )
          }
        </div>

        {/* Proposals Subsection */}
        <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)' }}>
          <h3 style={{ fontSize: 'var(--text-sm)', fontWeight: 600, marginBottom: 'var(--space-3)', color: 'var(--text-secondary)' }}>Proposals</h3>
          {proposals.length === 0
            ? <p style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)', paddingLeft: 'var(--space-4)' }}>No proposals submitted yet.</p>
            : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                {proposals.map(p => (
                  <Link key={p.id} to={`/proposals/${p.id}`} style={{ textDecoration: 'none' }}>
                    <div style={{ padding: 'var(--space-3)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: 'var(--space-4)', transition: 'background var(--transition-fast)' }}
                         onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-card-hover)'}
                         onMouseLeave={e => e.currentTarget.style.background = ''}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4, fontSize: 'var(--text-sm)' }}>{p.title}</div>
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>{new Date(p.created_at).toLocaleDateString()}</div>
                      </div>
                      <StatusBadge status={p.status} />
                    </div>
                  </Link>
                ))}
              </div>
            )
          }
        </div>
      </div>
    </div>
  );
}
