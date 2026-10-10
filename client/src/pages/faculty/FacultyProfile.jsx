import { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useFetch } from '../../hooks/useFetch.js';
import { formatDate } from '../../utils/helpers.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { chatApi } from '../../api/chatApi';
import { FEATURES } from '../../config/features.js';
import FlashMessage from '../../components/ui/FlashMessage.jsx';
import { FacultyProfileSkeleton } from '../../components/ui/Skeleton.jsx';
import ResearchPortfolio from '../../components/faculty/ResearchPortfolio.jsx';
import CertificateViewModal from '../../components/certificates/CertificateViewModal.jsx';
import { parseIndexTypes } from '../../utils/constants.js';
import LoadError from '../../components/ui/LoadError.jsx';

/* ── Academic Impact Metric Card ── */
function ImpactStatCard({ icon, value, label, subtext, color = 'var(--color-primary)', bg = 'var(--color-primary-light)' }) {
  return (
    <div
      className="card"
      style={{
        padding: 'var(--space-4) var(--space-5)',
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-4)',
        border: '1px solid var(--border-color)',
        borderRadius: 'var(--radius-lg)',
        boxShadow: 'var(--shadow-xs)',
        transition: 'transform 0.15s ease, box-shadow 0.15s ease',
      }}
    >
      <div
        style={{
          width: 44,
          height: 44,
          borderRadius: 12,
          background: bg,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <i className={`fas ${icon}`} style={{ color, fontSize: '1.15rem' }} />
      </div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontSize: '1.45rem', fontWeight: 800, fontFamily: 'var(--font-heading)', color: 'var(--text-primary)', lineHeight: 1.1 }}>
          {value}
        </div>
        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', letterSpacing: '0.02em', textTransform: 'uppercase', marginTop: 2 }}>
          {label}
        </div>
        {subtext && (
          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {subtext}
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Scholarly Identifier Badge (ORCID, Google Scholar, Scopus) ── */
function ScholarlyBadge({ icon, label, id, href, brandColor = '#475569' }) {
  if (!href && !id) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        padding: '6px 12px',
        borderRadius: 'var(--radius-full)',
        background: '#ffffff',
        border: '1px solid var(--border-color)',
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        color: 'var(--text-primary)',
        textDecoration: 'none',
        fontSize: '0.78rem',
        fontWeight: 600,
        transition: 'all 0.15s ease',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = brandColor;
        e.currentTarget.style.transform = 'translateY(-1px)';
        e.currentTarget.style.boxShadow = '0 4px 10px rgba(0,0,0,0.08)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = 'var(--border-color)';
        e.currentTarget.style.transform = 'translateY(0)';
        e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.04)';
      }}
    >
      <i className={`fab ${icon}`} style={{ color: brandColor, fontSize: '0.95rem' }} />
      <span>{label}</span>
      {id && (
        <span style={{ color: 'var(--text-muted)', fontWeight: 500, borderLeft: '1px solid var(--border-color-subtle)', paddingLeft: 6 }}>
          {id}
        </span>
      )}
      <i className="fas fa-arrow-up-right-from-square" style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginLeft: 2 }} />
    </a>
  );
}

/* ── Detail Info Field ── */
function InfoRow({ icon, label, value, copyable = false, onCopy }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-3)', padding: '8px 0' }}>
      <div
        style={{
          width: 32,
          height: 32,
          borderRadius: 8,
          background: 'var(--color-primary-light)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          marginTop: 2,
        }}
      >
        <i className={`fas ${icon}`} style={{ color: 'var(--color-primary)', fontSize: '0.8rem' }} />
      </div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          {label}
        </div>
        <div style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-primary)', wordBreak: 'break-word', marginTop: 1 }}>
          {value || '—'}
        </div>
      </div>
      {copyable && value && (
        <button
          type="button"
          onClick={() => onCopy(value)}
          title={`Copy ${label}`}
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--text-muted)',
            cursor: 'pointer',
            padding: '4px 6px',
            borderRadius: 4,
            fontSize: '0.8rem',
            transition: 'color 0.15s ease',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--color-primary)')}
          onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-muted)')}
        >
          <i className="fas fa-copy" />
        </button>
      )}
    </div>
  );
}

export default function FacultyProfile() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { data, loading, error, refetch } = useFetch(`/faculty/${id}`);
  const { data: certData } = useFetch(id ? `/certificates?faculty_id=${id}` : null);
  const certificates = certData?.data || [];

  const [msgLoading, setMsgLoading] = useState(false);
  const [msgError, setMsgError] = useState('');
  const [viewCert, setViewCert] = useState(null);

  const openDirectMessage = async (targetUserId) => {
    if (!targetUserId) return;
    setMsgLoading(true);
    try {
      const { data: chat } = await chatApi.startDirect(targetUserId);
      navigate(`/chat?conversation=${chat.conversation.id}`);
    } catch (err) {
      setMsgError(err.response?.data?.error || 'Could not open chat conversation.');
    } finally {
      setMsgLoading(false);
    }
  };

  const copyToClipboard = (text, label = 'Copied') => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied to clipboard.`);
  };

  const handleShare = () => {
    copyToClipboard(window.location.href, 'Profile link');
  };

  if (loading) return <FacultyProfileSkeleton />;
  if (error) return <LoadError message={error} onRetry={refetch} />;

  const { faculty: instr, proposals = [], publications = [], completePapers = [], conferences = [], coAuthoredProposals = [] } = data || {};
  if (!instr) return null;

  const fullName = `${instr.first_name || ''} ${instr.middle_name ? instr.middle_name + ' ' : ''}${instr.last_name || ''}`.trim();
  const initials = `${instr.first_name?.[0] || ''}${instr.last_name?.[0] || ''}`.toUpperCase();
  const isOwnProfile = user?.instructor_id === instr.id;
  const isUserLinked = !!instr.user_id;

  // Output stats
  const isCompleted = (p) => p.stage === 'completed' || p.status === 'completed' || Number(p.progress_percent) >= 100;
  const proposalsCount = proposals.filter((p) => p.submission_type !== 'complete_paper' && !isCompleted(p)).length;
  const papersCount = proposals.filter((p) => p.submission_type === 'complete_paper' || isCompleted(p)).length || completePapers.length;
  const scopusCount = publications.filter((p) => parseIndexTypes(p.index_type).includes('scopus')).length;
  const specializations = instr.specialization
    ? instr.specialization.split(',').map((s) => s.trim()).filter(Boolean)
    : [];

  return (
    <div className="content animate-in">
      {msgError && <FlashMessage type="danger" message={msgError} onClose={() => setMsgError('')} />}

      {/* ── Master Academic Hero Card ── */}
      <div
        className="card"
        style={{
          padding: 0,
          overflow: 'hidden',
          borderRadius: 'var(--radius-xl)',
          border: '1px solid var(--border-color)',
          boxShadow: 'var(--shadow-sm)',
          marginBottom: 'var(--space-6)',
        }}
      >
        {/* Decorative EVSU Maroon Gradient Banner */}
        <div
          style={{
            height: 140,
            background: 'linear-gradient(135deg, #7C3338 0%, #5F272B 50%, #381215 100%)',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          {/* Subtle grid pattern overlay */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              opacity: 0.08,
              backgroundImage: 'radial-gradient(#ffffff 1px, transparent 1px)',
              backgroundSize: '16px 16px',
            }}
          />
          {/* Institutional research watermark emblem */}
          <div
            style={{
              position: 'absolute',
              right: 32,
              top: '50%',
              transform: 'translateY(-50%)',
              fontSize: '7rem',
              color: '#ffffff',
              opacity: 0.05,
              pointerEvents: 'none',
            }}
          >
            <i className="fas fa-graduation-cap" />
          </div>
        </div>

        {/* Hero Body Info */}
        <div
          style={{
            padding: '0 var(--space-6) var(--space-6)',
            position: 'relative',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 'var(--space-4)',
              marginTop: -56,
              marginBottom: 'var(--space-4)',
            }}
          >
            {/* Avatar Photo Frame */}
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 'var(--space-4)', flexWrap: 'wrap' }}>
              <div
                style={{
                  width: 116,
                  height: 116,
                  borderRadius: 'var(--radius-xl)',
                  border: '4px solid #ffffff',
                  background: '#ffffff',
                  boxShadow: '0 10px 25px -5px rgba(0,0,0,0.18)',
                  overflow: 'hidden',
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {instr.photo ? (
                  <img
                    src={`/uploads/photos/${instr.photo}`}
                    alt={fullName}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      background: 'linear-gradient(135deg, #7C3338, #A07830)',
                      color: '#ffffff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontFamily: 'var(--font-heading)',
                      fontWeight: 800,
                      fontSize: '2.5rem',
                    }}
                  >
                    {initials}
                  </div>
                )}
              </div>

              {/* Identity & Rank Meta */}
              <div style={{ paddingBottom: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <h1
                    style={{
                      fontSize: 'var(--text-2xl)',
                      fontWeight: 800,
                      fontFamily: 'var(--font-heading)',
                      color: 'var(--text-primary)',
                      margin: 0,
                      lineHeight: 1.2,
                    }}
                  >
                    {fullName}
                  </h1>
                  {isUserLinked && (
                    <span
                      title="Verified Faculty Account"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        color: 'var(--color-primary)',
                        fontSize: '1.15rem',
                      }}
                    >
                      <i className="fas fa-certificate" />
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
                  {/* Academic Rank Pill */}
                  <span
                    className="badge badge--primary"
                    style={{
                      fontSize: '0.78rem',
                      padding: '3px 10px',
                      fontWeight: 700,
                      letterSpacing: '0.01em',
                    }}
                  >
                    <i className="fas fa-award" style={{ marginRight: 5 }} />
                    {instr.academic_rank || 'Faculty Member'}
                  </span>

                  {/* Designation — the school this member heads, assigned in
                      System Configuration → Schools (migration 071). */}
                  {instr.head_of_schools && (
                    <span
                      className="badge badge--primary"
                      style={{
                        fontSize: '0.78rem',
                        padding: '3px 10px',
                        fontWeight: 700,
                      }}
                    >
                      <i className="fas fa-user-tie" style={{ marginRight: 5 }} />
                      Head — {instr.head_of_schools}
                    </span>
                  )}

                  {/* Senior Mentor Badge */}
                  {FEATURES.evaluatorScoring && instr.is_mentor === 1 && (
                    <span
                      className="badge badge--warning"
                      style={{
                        background: 'rgba(160, 120, 48, 0.12)',
                        color: 'var(--color-accent)',
                        border: '1px solid rgba(160, 120, 48, 0.25)',
                        fontSize: '0.78rem',
                        padding: '3px 10px',
                        fontWeight: 700,
                      }}
                    >
                      <i className="fas fa-star" style={{ marginRight: 5 }} />
                      Senior Research Mentor
                    </span>
                  )}

                  {/* Campus Tag */}
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 'var(--text-xs)',
                      color: 'var(--text-muted)',
                      fontWeight: 600,
                    }}
                  >
                    <i className="fas fa-location-dot" style={{ color: 'var(--color-primary)' }} />
                    {instr.campus || 'Main Campus'}
                  </span>
                </div>
              </div>
            </div>

            {/* Department & College Chips & Quick Actions */}
            <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 'var(--text-sm)',
                  fontWeight: 600,
                  color: 'var(--text-primary)',
                }}
              >
                <i className="fas fa-building-columns" style={{ color: 'var(--color-primary)' }} />
                {instr.college || 'College of Engineering'}
              </div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', fontWeight: 500 }}>
                {instr.department ? `Department of ${instr.department}` : 'Department of Information Technology'}
                {instr.program && ` · ${instr.program}`}
              </div>

              {/* Quick Actions */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginTop: 4 }}>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={handleShare}
                  title="Share or copy profile link"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <i className="fas fa-share-nodes" /> Share
                </button>

                {isOwnProfile ? (
                  <Link
                    to="/settings"
                    className="btn btn--primary btn--sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    <i className="fas fa-user-pen" /> Edit Profile
                  </Link>
                ) : FEATURES.chat && (
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => openDirectMessage(instr.user_id)}
                    disabled={msgLoading || !isUserLinked}
                    title={isUserLinked ? `Send direct message to ${fullName}` : 'Faculty has no linked account yet'}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    {msgLoading ? <i className="fas fa-circle-notch fa-spin" /> : <i className="fas fa-comment-dots" />}
                    Send Message
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Scholarly Identifiers Row (ORCID, Google Scholar, Scopus) */}
          {(instr.orcid || instr.google_scholar_url || instr.scopus_url || instr.email) && (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 'var(--space-2)',
                paddingTop: 'var(--space-3)',
                borderTop: '1px solid var(--border-color-subtle)',
                marginTop: 'var(--space-2)',
              }}
            >
              <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', letterSpacing: '0.04em', marginRight: 4 }}>
                Scholarly Profiles:
              </span>

              {instr.orcid && (
                <ScholarlyBadge
                  icon="fa-orcid"
                  label="ORCID"
                  id={instr.orcid}
                  href={`https://orcid.org/${instr.orcid}`}
                  brandColor="#A6CE39"
                />
              )}

              {instr.google_scholar_url && (
                <ScholarlyBadge
                  icon="fa-google-scholar"
                  label="Google Scholar"
                  href={instr.google_scholar_url}
                  brandColor="#4285F4"
                />
              )}

              {instr.scopus_url && (
                <ScholarlyBadge
                  icon="fa-searchengin"
                  label="Scopus Author ID"
                  href={instr.scopus_url}
                  brandColor="#FF8200"
                />
              )}

              {instr.email && (
                <button
                  type="button"
                  onClick={() => copyToClipboard(instr.email, 'Email address')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 12px',
                    borderRadius: 'var(--radius-full)',
                    background: '#ffffff',
                    border: '1px solid var(--border-color)',
                    color: 'var(--text-secondary)',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = 'var(--color-primary)';
                    e.currentTarget.style.color = 'var(--color-primary)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = 'var(--border-color)';
                    e.currentTarget.style.color = 'var(--text-secondary)';
                  }}
                >
                  <i className="fas fa-envelope" />
                  <span>{instr.email}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── Academic Impact Metrics Strip ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 'var(--space-4)',
          marginBottom: 'var(--space-6)',
        }}
      >
        <ImpactStatCard
          icon="fa-file-lines"
          value={proposalsCount}
          label="R&D Proposals"
          subtext="Institutional Submissions"
          color="#7C3338"
          bg="rgba(124, 51, 56, 0.10)"
        />
        <ImpactStatCard
          icon="fa-file-circle-check"
          value={papersCount}
          label="Completed Papers"
          subtext="In-House Reviews"
          color="#16A34A"
          bg="rgba(22, 163, 74, 0.10)"
        />
        <ImpactStatCard
          icon="fa-user-group"
          value={coAuthoredProposals.length}
          label="Co-Authored"
          subtext="Collaborative Works"
          color="#0891B2"
          bg="rgba(8, 145, 178, 0.10)"
        />
        <ImpactStatCard
          icon="fa-book-bookmark"
          value={publications.length}
          label="Publications"
          subtext="Peer-Reviewed Works"
          color="#2563EB"
          bg="rgba(37, 99, 235, 0.10)"
        />
        <ImpactStatCard
          icon="fa-award"
          value={scopusCount}
          label="Scopus Works"
          subtext="High-Impact Indexing"
          color="#D97706"
          bg="rgba(217, 119, 6, 0.10)"
        />
        <ImpactStatCard
          icon="fa-microphone-lines"
          value={conferences.length}
          label="Conferences"
          subtext="External Dissemination"
          color="#8B5CF6"
          bg="rgba(139, 92, 246, 0.10)"
        />
      </div>

      {/* ── Two-Column Layout (Credentials Sidebar + Portfolio Main) ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(280px, 340px) 1fr',
          gap: 'var(--space-6)',
          alignItems: 'start',
        }}
      >
        {/* ── Left Column: Faculty Credentials & Contact Card ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          {/* Contact & Institutional Placement */}
          <div className="card" style={{ padding: 'var(--space-5)' }}>
            <h3
              style={{
                fontSize: 'var(--text-sm)',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                color: 'var(--text-muted)',
                marginBottom: 'var(--space-4)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <i className="fas fa-id-card" style={{ color: 'var(--color-primary)' }} />
              Contact & Affiliation
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <InfoRow
                icon="fa-envelope"
                label="Institutional Email"
                value={instr.email}
                copyable
                onCopy={(val) => copyToClipboard(val, 'Email')}
              />
              <InfoRow
                icon="fa-building"
                label="Academic Department"
                value={instr.department}
              />
              <InfoRow
                icon="fa-graduation-cap"
                label="Program"
                value={instr.program || '—'}
              />
              <InfoRow
                icon="fa-building-columns"
                label="College"
                value={instr.college}
              />
              <InfoRow
                icon="fa-location-dot"
                label="Assigned Campus"
                value={instr.campus || 'Main Campus (Tacloban)'}
              />
              <InfoRow
                icon="fa-id-badge"
                label="Employee Number"
                value={instr.employee_id || 'Not Assigned'}
                copyable={!!instr.employee_id}
                onCopy={(val) => copyToClipboard(val, 'Employee ID')}
              />
            </div>
          </div>

          {/* Academic Background & Qualifications */}
          <div className="card" style={{ padding: 'var(--space-5)' }}>
            <h3
              style={{
                fontSize: 'var(--text-sm)',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                color: 'var(--text-muted)',
                marginBottom: 'var(--space-4)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <i className="fas fa-graduation-cap" style={{ color: 'var(--color-primary)' }} />
              Academic Credentials
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <InfoRow
                icon="fa-award"
                label="Academic Rank"
                value={instr.academic_rank}
              />
              <InfoRow
                icon="fa-user-graduate"
                label="Highest Degree"
                value={instr.highest_degree || 'Doctorate / Masterate Degree'}
              />
              {instr.h_index != null && (
                <InfoRow
                  icon="fa-chart-line"
                  label="H-Index Score"
                  value={`${instr.h_index}${instr.metrics_updated_at ? ` (as of ${formatDate(instr.metrics_updated_at)})` : ''}`}
                />
              )}
              {instr.citation_count != null && (
                <InfoRow
                  icon="fa-quote-right"
                  label="Total Citations"
                  value={`${instr.citation_count}${instr.metrics_updated_at ? ` (as of ${formatDate(instr.metrics_updated_at)})` : ''}`}
                />
              )}
            </div>

            {/* Specialization Tags */}
            {specializations.length > 0 && (
              <div style={{ marginTop: 'var(--space-4)', paddingTop: 'var(--space-4)', borderTop: '1px solid var(--border-color-subtle)' }}>
                <div
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    color: 'var(--text-muted)',
                    letterSpacing: '0.04em',
                    marginBottom: 'var(--space-2)',
                  }}
                >
                  Fields of Specialization
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {specializations.map((spec) => (
                    <span
                      key={spec}
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        color: 'var(--color-primary)',
                        background: 'var(--color-primary-light)',
                        border: '1px solid var(--color-primary-border)',
                        borderRadius: 'var(--radius-full)',
                        padding: '3px 10px',
                      }}
                    >
                      {spec}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── Right Column: Research Statements & Portfolio ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          {/* Current Research Focus Banner (if present) */}
          {instr.current_research_focus && (
            <div
              className="card"
              style={{
                padding: 'var(--space-5)',
                borderLeft: '4px solid var(--color-primary)',
                background: 'linear-gradient(to right, rgba(124, 51, 56, 0.04), var(--bg-card))',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: 'var(--color-primary)',
                  marginBottom: 'var(--space-2)',
                }}
              >
                <i className="fas fa-lightbulb" />
                Current Research Focus
              </div>
              <p
                style={{
                  fontSize: 'var(--text-sm)',
                  color: 'var(--text-secondary)',
                  lineHeight: 1.65,
                  margin: 0,
                  fontStyle: 'italic',
                }}
              >
                &ldquo;{instr.current_research_focus}&rdquo;
              </p>
            </div>
          )}

          {/* Faculty Biography Statement (if present) */}
          {instr.bio && (
            <div className="card" style={{ padding: 'var(--space-5)' }}>
              <div
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: 'var(--text-muted)',
                  marginBottom: 'var(--space-2)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <i className="fas fa-align-left" style={{ color: 'var(--color-primary)' }} />
                Academic Biography
              </div>
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', lineHeight: 1.7, margin: 0 }}>
                {instr.bio}
              </p>
            </div>
          )}

          {/* Comprehensive Research Portfolio Component */}
          <ResearchPortfolio
            facultyId={instr.id}
            proposals={proposals}
            publications={publications}
            conferences={conferences}
            certificates={certificates}
            coAuthoredProposals={coAuthoredProposals}
            onViewCertificate={(cert) => setViewCert(cert)}
          />
        </div>
      </div>

      {/* View & Print Certificate Modal */}
      <CertificateViewModal
        open={!!viewCert}
        onClose={() => setViewCert(null)}
        certificate={viewCert}
      />
    </div>
  );
}
