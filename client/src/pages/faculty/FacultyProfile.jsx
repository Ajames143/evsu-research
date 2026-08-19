import { useParams, Link } from 'react-router-dom';
import { useFetch } from '../../hooks/useFetch.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import LoadingSpinner from '../../components/ui/LoadingSpinner.jsx'; // kept as fallback
import { FacultyProfileSkeleton } from '../../components/ui/Skeleton.jsx';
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

function ContactRow({ icon, label, value }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-3)' }}>
      <div style={{ width: 34, height: 34, borderRadius: 8, background: 'var(--bg-hover)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <i className={`fas ${icon}`} style={{ color: 'var(--color-primary)', fontSize: '0.85rem' }} />
      </div>
      <div>
        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.02em' }}>{label}</div>
        <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-primary)', fontWeight: 500 }}>{value || '—'}</div>
      </div>
    </div>
  );
}

function IdentifierLink({ icon, label, value, href }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', padding: '8px 0', color: 'inherit', textDecoration: 'none' }}>
      <i className={`fab ${icon}`} style={{ width: 18, textAlign: 'center', color: 'var(--text-muted)' }} />
      <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>{label}</span>
      <span style={{ fontSize: 'var(--text-sm)', color: 'var(--color-primary)', marginLeft: 'auto', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 160 }}>{value}</span>
    </a>
  );
}

export default function FacultyProfile() {
  const { id } = useParams();
  const { user } = useAuth();
  const { data, loading, error } = useFetch(`/faculty/${id}`);

  if (loading) return <FacultyProfileSkeleton />;
  if (error) return <div className="alert alert--danger">{error}</div>;

  const { faculty: instr, proposals = [], publications = [] } = data || {};
  if (!instr) return null;

  const initials = `${instr.first_name?.[0] || ''}${instr.last_name?.[0] || ''}`.toUpperCase();
  const isOwnProfile = user?.instructor_id === instr.id;
  const location = [instr.campus, instr.department].filter(Boolean).join(', ');

  return (
    <div className="content animate-in">
      <div style={{ marginBottom: 'var(--space-5)' }}>
        <Link to="/faculty" className="btn btn--ghost btn--sm"><i className="fas fa-arrow-left" /> Back to Faculty</Link>
      </div>

      {/* Profile Header — identity card + contact card */}
      <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: 'var(--space-6)', marginBottom: 'var(--space-6)', alignItems: 'stretch' }}>

        {/* Identity card */}
        <div className="card" style={{ padding: 'var(--space-6)', textAlign: 'center', display: 'flex', flexDirection: 'column' }}>
          {instr.photo ? (
            <img
              src={`/uploads/photos/${instr.photo}`}
              alt={`${instr.first_name} ${instr.last_name}`}
              style={{ width: 120, height: 120, borderRadius: '50%', objectFit: 'cover', margin: '0 auto var(--space-4)', boxShadow: 'var(--shadow-glow-primary)' }}
            />
          ) : (
            <div style={{ width: 120, height: 120, borderRadius: '50%', background: 'var(--color-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2.5rem', fontWeight: 800, color: '#fff', margin: '0 auto var(--space-4)', boxShadow: 'var(--shadow-glow-primary)' }}>
              {initials}
            </div>
          )}

          <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 700, marginBottom: 4 }}>{instr.first_name} {instr.last_name}</h1>
          <p style={{ color: 'var(--color-primary)', fontWeight: 600, fontSize: 'var(--text-sm)', marginBottom: 4 }}>{instr.academic_rank || 'Faculty'}</p>
          {location && (
            <p style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)', marginBottom: 'var(--space-5)' }}>
              <i className="fas fa-map-marker-alt" style={{ marginRight: 4 }} />{location}
            </p>
          )}

          <div style={{ display: 'flex', gap: 'var(--space-3)', justifyContent: 'center', marginBottom: instr.google_scholar_url || instr.orcid || instr.scopus_url ? 'var(--space-5)' : 0 }}>
            {isOwnProfile ? (
              <Link to="/settings" className="btn btn--outline btn--sm"><i className="fas fa-pen" /> Edit Profile</Link>
            ) : (
              <Link to="/chat" className="btn btn--primary btn--sm"><i className="fas fa-comment-dots" /> Message</Link>
            )}
          </div>

          {(instr.google_scholar_url || instr.orcid || instr.scopus_url) && (
            <div style={{ borderTop: '1px solid var(--border-color)', textAlign: 'left' }}>
              {instr.google_scholar_url && <IdentifierLink icon="fa-google" label="Google Scholar" value="View profile" href={instr.google_scholar_url} />}
              {instr.orcid && <IdentifierLink icon="fa-orcid" label="ORCID" value={instr.orcid} href={`https://orcid.org/${instr.orcid}`} />}
              {instr.scopus_url && <IdentifierLink icon="fa-google" label="Scopus" value="View profile" href={instr.scopus_url} />}
            </div>
          )}
        </div>

        {/* Contact / details card */}
        <div className="card" style={{ padding: 'var(--space-6)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-5)' }}>
            <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 600 }}>Contact Information</h2>
            {isOwnProfile && <Link to="/settings" className="btn btn--ghost btn--sm"><i className="fas fa-pen" /> Edit</Link>}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-5)', marginBottom: 'var(--space-5)' }}>
            <ContactRow icon="fa-user" label="Full Name" value={`${instr.first_name} ${instr.middle_name ? instr.middle_name + ' ' : ''}${instr.last_name}`} />
            <ContactRow icon="fa-envelope" label="Email" value={instr.email} />
            <ContactRow icon="fa-phone" label="Mobile" value={instr.phone} />
            <ContactRow icon="fa-building" label="Department" value={instr.department} />
            <ContactRow icon="fa-graduation-cap" label="Highest Degree" value={instr.highest_degree} />
            <ContactRow icon="fa-map-marker-alt" label="School/Campus" value={instr.campus} />
          </div>

          {instr.specialization && (
            <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 'var(--space-3)', paddingTop: 'var(--space-4)', borderTop: '1px solid var(--border-color)' }}>
              <strong style={{ color: 'var(--text-primary)' }}>Specialization:</strong> {instr.specialization}
            </div>
          )}

          {instr.bio && (
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>{instr.bio}</p>
          )}
        </div>
      </div>

      {/* Publications & Proposals — side by side, "project status" style */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-6)' }}>

        <div className="card" style={{ padding: 'var(--space-6)' }}>
          <h3 style={{ fontSize: 'var(--text-sm)', fontWeight: 700, marginBottom: 'var(--space-4)', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
            <i className="fas fa-book" style={{ marginRight: 8, color: 'var(--color-primary)' }} />Publications
          </h3>
          {publications.length === 0
            ? <p style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>No publications recorded.</p>
            : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                {publications.map(pub => (
                  <div key={pub.id}>
                    {pub.url ? (
                      <a href={pub.url} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 600, color: 'var(--text-primary)', textDecoration: 'none', display: 'block', fontSize: 'var(--text-sm)', marginBottom: 6 }}>
                        {pub.title}
                      </a>
                    ) : (
                      <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', marginBottom: 6 }}>{pub.title}</div>
                    )}
                    <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', alignItems: 'center' }}>
                      <IndexBadge indexType={pub.index_type} />
                      <PublicationStatusBadge status={pub.status} />
                      {pub.publication_year && (
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{pub.publication_year}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )
          }
        </div>

        <div className="card" style={{ padding: 'var(--space-6)' }}>
          <h3 style={{ fontSize: 'var(--text-sm)', fontWeight: 700, marginBottom: 'var(--space-4)', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
            <i className="fas fa-flask" style={{ marginRight: 8, color: 'var(--color-primary)' }} />Proposals
          </h3>
          {proposals.length === 0
            ? <p style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>No proposals submitted yet.</p>
            : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                {proposals.map(p => (
                  <Link key={p.id} to={`/research/${p.id}`} style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                      <span style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{p.title}</span>
                      <StatusBadge status={p.status} />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div className="progress-bar" style={{ flex: 1, height: 4 }}>
                        <div className="progress-bar__fill" style={{ width: `${Number(p.progress_percent) || 0}%` }} />
                      </div>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>{Number(p.progress_percent) || 0}%</span>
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
