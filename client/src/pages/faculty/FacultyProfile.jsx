import { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useFetch } from '../../hooks/useFetch.js';
import { formatDate } from '../../utils/helpers.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { chatApi } from '../../api/chatApi';
import FlashMessage from '../../components/ui/FlashMessage.jsx';
import LoadingSpinner from '../../components/ui/LoadingSpinner.jsx'; // kept as fallback
import { FacultyProfileSkeleton } from '../../components/ui/Skeleton.jsx';
import ResearchPortfolio from '../../components/faculty/ResearchPortfolio.jsx';

function ContactRow({ icon, label, value }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-3)' }}>
      <div style={{ width: 34, height: 34, borderRadius: 8, background: 'var(--bg-hover)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <i className={`fas ${icon}`} style={{ color: 'var(--color-primary)', fontSize: '0.85rem' }} />
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.02em' }}>{label}</div>
        <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-primary)', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis' }}>{value || '—'}</div>
      </div>
    </div>
  );
}

/* A row of ContactRows that actually fills the card's width — each field
   flex-grows to share the leftover space instead of leaving a dead gap
   after the last item, which `.grid-auto`'s fixed track count does when a
   row has fewer fields than the columns it reserves. */
function FieldsRow({ children, style }) {
  const items = Array.isArray(children) ? children.filter(Boolean) : [children].filter(Boolean);
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-5)', ...style }}>
      {items.map((child, i) => (
        <div key={i} style={{ flex: '1 1 14rem', minWidth: 0 }}>{child}</div>
      ))}
    </div>
  );
}

/* Small uppercase divider label — marks off a group of fields within the
   Faculty Information card (Contact vs. Academic Background). */
function SectionLabel({ children }) {
  return (
    <div style={{
      fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)',
      textTransform: 'uppercase', letterSpacing: '0.06em',
      marginBottom: 'var(--space-3)',
    }}>
      {children}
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
  const navigate = useNavigate();
  const { data, loading, error } = useFetch(`/faculty/${id}`);
  const [msgLoading, setMsgLoading] = useState(false);
  const [msgError, setMsgError] = useState('');

  // Open (or reuse) a direct conversation with this faculty member, then
  // deep-link into the chat page with that conversation already selected.
  const openDirectMessage = async (targetUserId) => {
    if (!targetUserId) return;
    setMsgLoading(true);
    try {
      const { data: chat } = await chatApi.startDirect(targetUserId);
      navigate(`/chat?conversation=${chat.conversation.id}`);
    } catch (err) {
      setMsgError(err.response?.data?.error || 'Could not open chat.');
    } finally {
      setMsgLoading(false);
    }
  };

  if (loading) return <FacultyProfileSkeleton />;
  if (error) return <div className="alert alert--danger">{error}</div>;

  const { faculty: instr, proposals = [], publications = [], conferences = [] } = data || {};
  if (!instr) return null;

  const initials = `${instr.first_name?.[0] || ''}${instr.last_name?.[0] || ''}`.toUpperCase();
  const isOwnProfile = user?.instructor_id === instr.id;
  const location = [instr.campus, instr.department].filter(Boolean).join(', ');

  return (
    <div className="content animate-in">
      {msgError && <FlashMessage type="danger" message={msgError} onClose={() => setMsgError('')} />}

      {/* Profile Header — identity card + contact card */}
      <div className="split split--aside-first split--loose split--stretch" style={{ '--split-aside-min': '20rem', marginBottom: 'var(--space-6)' }}>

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
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => openDirectMessage(instr.user_id)}
                disabled={msgLoading || !instr.user_id}
                title={instr.user_id
                  ? `Message ${instr.first_name} ${instr.last_name}`
                  : 'This faculty member has no linked account'}
              >
                {msgLoading
                  ? <i className="fas fa-circle-notch fa-spin" />
                  : <i className="fas fa-comment-dots" />}
                {' '}Message
              </button>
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

        {/* Faculty details card */}
        <div className="card" style={{ padding: 'var(--space-6)' }}>
          <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 600, marginBottom: 'var(--space-5)' }}>Faculty Information</h2>

          <SectionLabel>Contact &amp; Affiliation</SectionLabel>
          <FieldsRow style={{ marginBottom: 'var(--space-5)' }}>
            <ContactRow icon="fa-envelope" label="Email" value={instr.email} />
            <ContactRow icon="fa-building" label="Department" value={instr.department} />
            <ContactRow icon="fa-map-marker-alt" label="School/Campus" value={instr.campus} />
            {instr.employee_id && <ContactRow icon="fa-id-badge" label="Employee ID" value={instr.employee_id} />}
          </FieldsRow>

          <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)' }}>
            <SectionLabel>Academic Background</SectionLabel>
            <FieldsRow style={{ marginBottom: instr.specialization ? 'var(--space-5)' : 0 }}>
              <ContactRow icon="fa-award" label="Academic Rank" value={instr.academic_rank} />
              {instr.highest_degree && <ContactRow icon="fa-graduation-cap" label="Highest Degree" value={instr.highest_degree} />}
              {instr.h_index != null && (
                <ContactRow
                  icon="fa-chart-line"
                  label="H-Index"
                  value={`${instr.h_index}${instr.metrics_updated_at ? ` (as of ${formatDate(instr.metrics_updated_at)})` : ''}`}
                />
              )}
              {instr.citation_count != null && (
                <ContactRow
                  icon="fa-quote-right"
                  label="Citations"
                  value={`${instr.citation_count}${instr.metrics_updated_at ? ` (as of ${formatDate(instr.metrics_updated_at)})` : ''}`}
                />
              )}
            </FieldsRow>

            {instr.specialization && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                {instr.specialization.split(',').map(s => s.trim()).filter(Boolean).map(s => (
                  <span key={s} style={{
                    fontSize: '0.75rem', fontWeight: 600, color: 'var(--color-primary)',
                    background: 'var(--color-primary-light)', borderRadius: 'var(--radius-full)',
                    padding: '4px 12px',
                  }}>
                    {s}
                  </span>
                ))}
              </div>
            )}
          </div>

          {instr.current_research_focus && (
            <div style={{
              marginTop: 'var(--space-5)', paddingTop: 'var(--space-5)', borderTop: '1px solid var(--border-color)',
            }}>
              <SectionLabel>Currently Working On</SectionLabel>
              <p style={{
                fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0,
                paddingLeft: 'var(--space-3)', borderLeft: '3px solid var(--color-primary-light)',
              }}>
                {instr.current_research_focus}
              </p>
            </div>
          )}

          {instr.bio && (
            <div style={{
              marginTop: 'var(--space-5)', paddingTop: 'var(--space-5)', borderTop: '1px solid var(--border-color)',
            }}>
              <SectionLabel>Bio</SectionLabel>
              <p style={{
                fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0,
                paddingLeft: 'var(--space-3)', borderLeft: '3px solid var(--color-primary-light)',
              }}>
                {instr.bio}
              </p>
            </div>
          )}
        </div>
      </div>

      <ResearchPortfolio proposals={proposals} publications={publications} conferences={conferences} />
    </div>
  );
}
