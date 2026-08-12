import { useParams, Link } from 'react-router-dom';
import { useFetch }   from '../../hooks/useFetch.js';
import StatusBadge    from '../../components/ui/StatusBadge.jsx';
import LoadingSpinner from '../../components/ui/LoadingSpinner.jsx'; // kept as fallback
import { InstructorProfileSkeleton } from '../../components/ui/Skeleton.jsx';

export default function InstructorProfile() {
  const { id } = useParams();
  const { data, loading, error } = useFetch(`/instructors/${id}`);

  if (loading) return <InstructorProfileSkeleton />;
  if (error)   return <div className="alert alert--danger">{error}</div>;

  const { instructor: instr, proposals = [] } = data || {};
  if (!instr) return null;

  const initials = `${instr.first_name?.[0] || ''}${instr.last_name?.[0] || ''}`.toUpperCase();

  return (
    <div className="content animate-in">
      <div style={{ marginBottom: 'var(--space-5)' }}>
        <Link to="/instructors" className="btn btn--ghost btn--sm"><i className="fas fa-arrow-left" /> Back to Instructors</Link>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: 'var(--space-5)', alignItems: 'start' }}>

        {/* Profile Card */}
        <div className="card" style={{ padding: 'var(--space-6)', textAlign: 'center' }}>
          <div style={{ width: 80, height: 80, borderRadius: '50%', background: 'var(--color-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto var(--space-4)', fontSize: '2rem', fontWeight: 800, color: '#fff', boxShadow: 'var(--shadow-glow-primary)' }}>
            {initials}
          </div>
          <h2 style={{ fontSize: 'var(--text-xl)', marginBottom: 4 }}>{instr.first_name} {instr.last_name}</h2>
          <p style={{ color: 'var(--color-primary)', fontWeight: 600, fontSize: 'var(--text-sm)', marginBottom: 'var(--space-4)' }}>{instr.academic_rank || 'Instructor'}</p>

          <div style={{ display: 'flex', gap: 'var(--space-4)', justifyContent: 'center', marginBottom: 'var(--space-5)' }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 'var(--text-2xl)', fontWeight: 800, color: 'var(--color-primary)' }}>{proposals.length}</div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Proposals</div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 'var(--text-2xl)', fontWeight: 800, color: 'var(--color-success)' }}>{proposals.filter(p => p.status === 'completed').length}</div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Completed</div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 'var(--text-2xl)', fontWeight: 800, color: 'var(--color-info)' }}>{proposals.filter(p => p.status === 'approved').length}</div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Approved</div>
            </div>
          </div>

          {[
            { icon: 'fa-envelope',   label: instr.email || '—' },
            { icon: 'fa-building',   label: instr.department },
            { icon: 'fa-university', label: instr.college || '—' },
            { icon: 'fa-graduation-cap', label: instr.highest_degree || '—' },
            { icon: 'fa-flask',      label: instr.specialization || '—' },
          ].map(item => (
            <div key={item.icon} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', padding: 'var(--space-2) 0', borderBottom: '1px solid var(--border-color-subtle)', fontSize: 'var(--text-sm)', textAlign: 'left' }}>
              <i className={`fas ${item.icon}`} style={{ color: 'var(--text-muted)', width: 16 }} />
              <span style={{ color: 'var(--text-secondary)' }}>{item.label}</span>
            </div>
          ))}

          {instr.bio && <p style={{ marginTop: 'var(--space-4)', fontSize: 'var(--text-sm)', color: 'var(--text-muted)', textAlign: 'left', lineHeight: 1.7 }}>{instr.bio}</p>}
        </div>

        {/* Proposals */}
        <div className="card" style={{ padding: 'var(--space-6)' }}>
          <h3 className="card__title" style={{ marginBottom: 'var(--space-5)' }}>Research Proposals</h3>

          {proposals.length === 0
            ? <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 'var(--space-8)' }}>No proposals submitted yet.</p>
            : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                {proposals.map(p => (
                  <Link key={p.id} to={`/proposals/${p.id}`} style={{ textDecoration: 'none' }}>
                    <div style={{ padding: 'var(--space-4)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: 'var(--space-4)', transition: 'background var(--transition-fast)' }}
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
