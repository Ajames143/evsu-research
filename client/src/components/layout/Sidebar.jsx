import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';

export default function Sidebar({ collapsed, mobileOpen }) {
  const { user } = useAuth();
  const location = useLocation();
  const role = user?.role; // 'admin' | 'coordinator' | 'faculty' | 'staff' | 'director'

  const isAdmin = role === 'admin';
  const isCoordinator = role === 'coordinator';
  const isManager = isAdmin || isCoordinator;
  const isFaculty = role === 'faculty';
  // Admin/coordinator see every researcher's files; faculty see the same
  // dropdown but the API scopes it to their own submissions (routes/proposals.js).
  const showFilesLinks = isManager || isFaculty;

  // Research group: Proposals, Complete Papers, and Ongoing live
  // under one dropdown — start open when the user is already on one of those
  // pages. The call-for-proposals calendar is a separate, single link.
  const onResearchSection = (location.pathname.startsWith('/research') && !location.pathname.startsWith('/research/call'))
    || location.pathname.startsWith('/progress');
  // Note: /publications is intentionally excluded here — it belongs to Plans.
  const [researchOpen, setResearchOpen] = useState(onResearchSection);
  useEffect(() => { if (onResearchSection) setResearchOpen(true); }, [onResearchSection]);

  const callLabel = isFaculty ? 'Call for Proposals' : 'Calendar';

  // Plans group: Policy, Technology Transfer, and the three Research Outputs
  // tabs (Publication/Commercialization/Presentation) all live under one
  // dropdown instead of five separate top-level links.
  const onPlansSection = location.pathname.startsWith('/policies')
    || location.pathname.startsWith('/tech-transfer')
    || location.pathname.startsWith('/publications')
    || location.pathname.startsWith('/commercialization')
    || location.pathname.startsWith('/presentations');
  const [plansOpen, setPlansOpen] = useState(onPlansSection);
  useEffect(() => { if (onPlansSection) setPlansOpen(true); }, [onPlansSection]);

  // Compliance group: Outcomes, Budget, Ethics
  const onComplianceSection = location.pathname.startsWith('/outcomes')
    || location.pathname.startsWith('/budget')
    || location.pathname.startsWith('/ethics');
  const [complianceOpen, setComplianceOpen] = useState(onComplianceSection);
  useEffect(() => { if (onComplianceSection) setComplianceOpen(true); }, [onComplianceSection]);

  // Settings group: Profile, Security and Notifications (plus admin-only
  // Review Rubrics / Form Instructions) live under one dropdown, deep-linking
  // into the Settings page's tabs via `?tab=`. NavLink can't tell these apart
  // since they all share the /settings pathname, so the active tab is read
  // from the query string directly.
  const onSettingsSection = location.pathname.startsWith('/settings');
  const settingsTab = new URLSearchParams(location.search).get('tab') || 'profile';
  const [settingsOpen, setSettingsOpen] = useState(onSettingsSection);
  useEffect(() => { if (onSettingsSection) setSettingsOpen(true); }, [onSettingsSection]);

  const canViewReports = isManager || role === 'staff' || role === 'director';

  // Fetch unread notification count for badge
  const { data: notifData, refetch: refetchNotifs } = useFetch('/notifications?page=1&per_page=1');
  const unreadCount = notifData?.unread_count || 0;

  // Pending-review count, surfaced directly in nav so admins/coordinators can
  // see at a glance whether anything needs their attention without opening
  // the Reviews page first.
  const { data: reviewData, refetch: refetchReviews } = useFetch(isManager ? '/reviews' : null);

  // A director or mentor is not a manager but can still be seated on a panel,
  // so the link has to follow the assignment rather than the role.
  const { data: myAssignmentData } = useFetch(isManager ? null : '/reviews/my-assignments?status=pending');
  const myPendingReviews = myAssignmentData?.meta?.total || 0;

  const pendingReviewCount = isManager ? (reviewData?.counts?.all_count || 0) : myPendingReviews;
  const showReviewsLink = isManager || myPendingReviews > 0;

  // Pending ethics protocols, same idea as the Reviews badge above.
  const { data: ethicsData, refetch: refetchEthics } = useFetch(isManager ? '/ethics?status=pending&per_page=1' : null);
  const pendingEthicsCount = ethicsData?.meta?.total || 0;

  // Keep badges live when a notification arrives over the socket (new
  // submissions and status changes both fire one)
  useEffect(() => {
    const handler = () => { refetchNotifs(); if (isManager) { refetchReviews(); refetchEthics(); } };
    window.addEventListener('rmeims:notification', handler);
    return () => window.removeEventListener('rmeims:notification', handler);
  }, [refetchNotifs, refetchReviews, refetchEthics, isManager]);

  return (
    <aside className={`sidebar${collapsed ? ' collapsed' : ''}${mobileOpen ? ' mobile-open' : ''}`} id="sidebar">
      {/* Brand */}
      <Link to="/dashboard" className="sidebar__brand" style={{ textDecoration: 'none' }}>
        <div className="sidebar__brand-seals">
          <img
            src="/evsu-logo.png"
            alt="EVSU Crest"
            className="sidebar__logo-img"
          />
          <img
            src="/rmeims-logo3.png"
            alt="RMEIMS Seal"
            className="sidebar__logo-img"
          />
        </div>
        <div className="sidebar__brand-titles">
          <div className="sidebar__title">EVSU RMEIMS</div>
          <div className="sidebar__subtitle">Research Portal</div>
        </div>
      </Link>

      {/* Navigation */}
      <nav className="sidebar__nav">
        {/* ── Administrative ── */}
        <div className="sidebar__section">
          <div className="sidebar__section-title">ADMINISTRATIVE</div>

          <NavLink to="/dashboard" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-th-large" /></span>
            <span className="sidebar__link-text">Dashboard</span>
          </NavLink>

          <div className="sidebar__group">
            <button
              type="button"
              className={`sidebar__link sidebar__link--toggle ${onResearchSection ? 'active' : ''}`}
              onClick={() => setResearchOpen(o => !o)}
              aria-expanded={researchOpen}
            >
              <span className="sidebar__link-icon"><i className="fas fa-file-alt" /></span>
              <span className="sidebar__link-text">Research</span>
              <i className={`fas fa-chevron-${researchOpen ? 'up' : 'down'}`} style={{ fontSize: '0.7rem', marginLeft: 'auto' }} />
            </button>

            {researchOpen && (
              <div className="sidebar__subnav">
                {isFaculty && (
                  <NavLink to="/research/create" className={({ isActive }) => `sidebar__link sidebar__link--sub ${isActive ? 'active' : ''}`}>
                    <span className="sidebar__link-icon"><i className="fas fa-plus-circle" /></span>
                    <span className="sidebar__link-text">New Submission</span>
                  </NavLink>
                )}
                <NavLink to={showFilesLinks ? '/research/files/proposal' : '/research'} className={({ isActive }) => `sidebar__link sidebar__link--sub ${isActive ? 'active' : ''}`}>
                  <span className="sidebar__link-icon"><i className="fas fa-file-lines" /></span>
                  <span className="sidebar__link-text">{isFaculty ? 'My Proposals' : 'Proposals'}</span>
                </NavLink>
                {showFilesLinks && (
                  <NavLink to="/research/files/complete_paper" className={({ isActive }) => `sidebar__link sidebar__link--sub ${isActive ? 'active' : ''}`}>
                    <span className="sidebar__link-icon"><i className="fas fa-file-circle-check" /></span>
                    <span className="sidebar__link-text">{isFaculty ? 'My Completed Papers' : 'Complete Papers'}</span>
                  </NavLink>
                )}

                <NavLink to="/progress" className={({ isActive }) => `sidebar__link sidebar__link--sub ${isActive ? 'active' : ''}`}>
                  <span className="sidebar__link-icon"><i className="fas fa-tasks" /></span>
                  <span className="sidebar__link-text">Ongoing</span>
                </NavLink>

                {(isManager || role === 'director') && (
                  <NavLink to="/research/funding-opportunities" className={({ isActive }) => `sidebar__link sidebar__link--sub ${isActive ? 'active' : ''}`}>
                    <span className="sidebar__link-icon"><i className="fas fa-hand-holding-dollar" /></span>
                    <span className="sidebar__link-text">Funding Opportunities</span>
                  </NavLink>
                )}
              </div>
            )}
          </div>

          <NavLink to="/research/call" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-calendar-alt" /></span>
            <span className="sidebar__link-text">{callLabel}</span>
          </NavLink>

          {isAdmin && (
            <NavLink to="/faculty" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
              <span className="sidebar__link-icon"><i className="fas fa-chalkboard-teacher" /></span>
              <span className="sidebar__link-text">Faculty</span>
            </NavLink>
          )}

          <div className="sidebar__group">
            <button
              type="button"
              className={`sidebar__link sidebar__link--toggle ${onPlansSection ? 'active' : ''}`}
              onClick={() => setPlansOpen(o => !o)}
              aria-expanded={plansOpen}
            >
              <span className="sidebar__link-icon"><i className="fas fa-diagram-project" /></span>
              <span className="sidebar__link-text">Plans</span>
              <i className={`fas fa-chevron-${plansOpen ? 'up' : 'down'}`} style={{ fontSize: '0.7rem', marginLeft: 'auto' }} />
            </button>

            {plansOpen && (
              <div className="sidebar__subnav">
                <NavLink to="/policies" className={({ isActive }) => `sidebar__link sidebar__link--sub ${isActive ? 'active' : ''}`}>
                  <span className="sidebar__link-icon"><i className="fas fa-gavel" /></span>
                  <span className="sidebar__link-text">Policies</span>
                </NavLink>
                <NavLink to="/tech-transfer" className={({ isActive }) => `sidebar__link sidebar__link--sub ${isActive ? 'active' : ''}`}>
                  <span className="sidebar__link-icon"><i className="fas fa-lightbulb" /></span>
                  <span className="sidebar__link-text">Technology Transfer</span>
                </NavLink>

                <NavLink to="/publications" className={({ isActive }) => `sidebar__link sidebar__link--sub ${isActive ? 'active' : ''}`}>
                  <span className="sidebar__link-icon"><i className="fas fa-book" /></span>
                  <span className="sidebar__link-text">Publication</span>
                </NavLink>
                <NavLink to="/commercialization" className={({ isActive }) => `sidebar__link sidebar__link--sub ${isActive ? 'active' : ''}`}>
                  <span className="sidebar__link-icon"><i className="fas fa-store" /></span>
                  <span className="sidebar__link-text">Commercialization</span>
                </NavLink>
                <NavLink to="/presentations" className={({ isActive }) => `sidebar__link sidebar__link--sub ${isActive ? 'active' : ''}`}>
                  <span className="sidebar__link-icon"><i className="fas fa-chalkboard" /></span>
                  <span className="sidebar__link-text">Presentation</span>
                </NavLink>
              </div>
            )}
          </div>

          <div className="sidebar__group">
            <button
              type="button"
              className={`sidebar__link sidebar__link--toggle ${onComplianceSection ? 'active' : ''}`}
              onClick={() => setComplianceOpen(o => !o)}
              aria-expanded={complianceOpen}
            >
              <span className="sidebar__link-icon"><i className="fas fa-shield-halved" /></span>
              <span className="sidebar__link-text">Compliance</span>
              <i className={`fas fa-chevron-${complianceOpen ? 'up' : 'down'}`} style={{ fontSize: '0.7rem', marginLeft: 'auto' }} />
            </button>

            {complianceOpen && (
              <div className="sidebar__subnav">
                <NavLink to="/outcomes" className={({ isActive }) => `sidebar__link sidebar__link--sub ${isActive ? 'active' : ''}`}>
                  <span className="sidebar__link-icon"><i className="fas fa-bullseye" /></span>
                  <span className="sidebar__link-text">Outcomes</span>
                </NavLink>

                <NavLink to="/budget" className={({ isActive }) => `sidebar__link sidebar__link--sub ${isActive ? 'active' : ''}`}>
                  <span className="sidebar__link-icon"><i className="fas fa-wallet" /></span>
                  <span className="sidebar__link-text">Budget</span>
                </NavLink>

                <NavLink to="/ethics" className={({ isActive }) => `sidebar__link sidebar__link--sub ${isActive ? 'active' : ''}`}>
                  <span className="sidebar__link-icon"><i className="fas fa-balance-scale" /></span>
                  <span className="sidebar__link-text">Ethics</span>
                  {isManager && pendingEthicsCount > 0 && (
                    <span className="sidebar__link-badge" title={`${pendingEthicsCount} protocol${pendingEthicsCount === 1 ? '' : 's'} awaiting review`}>
                      {pendingEthicsCount > 99 ? '99+' : pendingEthicsCount}
                    </span>
                  )}
                </NavLink>
              </div>
            )}
          </div>
        </div>

        {/* ── Management (Admin + Coordinator, plus read-only for Staff/Director).
             Also opens for a mentor seated on a review panel, whose only item
             here is Reviews. ── */}
        {(canViewReports || showReviewsLink) && (
          <div className="sidebar__section">
            <div className="sidebar__section-title">EVALUATION &amp; M&amp;E</div>

            {showReviewsLink && (
              <NavLink to="/reviews" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
                <span className="sidebar__link-icon"><i className="fas fa-clipboard-check" /></span>
                <span className="sidebar__link-text">Reviews</span>
                {pendingReviewCount > 0 && (
                  <span className="sidebar__link-badge" title={`${pendingReviewCount} proposal${pendingReviewCount === 1 ? '' : 's'} awaiting review`}>
                    {pendingReviewCount > 99 ? '99+' : pendingReviewCount}
                  </span>
                )}
              </NavLink>
            )}

            {isAdmin && (
              <NavLink to="/monitoring" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
                <span className="sidebar__link-icon"><i className="fas fa-chart-line" /></span>
                <span className="sidebar__link-text">Monitoring &amp; Evaluation</span>
              </NavLink>
            )}

            {canViewReports && (
              <NavLink to="/reports" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
                <span className="sidebar__link-icon"><i className="fas fa-chart-bar" /></span>
                <span className="sidebar__link-text">Reports</span>
              </NavLink>
            )}

            {isAdmin && (
              <NavLink to="/categories" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
                <span className="sidebar__link-icon"><i className="fas fa-tags" /></span>
                <span className="sidebar__link-text">Categories</span>
              </NavLink>
            )}

            {isAdmin && (
              <NavLink to="/form-options" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
                <span className="sidebar__link-icon"><i className="fas fa-list-check" /></span>
                <span className="sidebar__link-text">Form Options</span>
              </NavLink>
            )}

            {/* RMEO Head (Director) & Admin: set rank-based thresholds and review compliance */}
            {(isAdmin || role === 'director') && (
              <NavLink to="/research-requirements" end className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
                <span className="sidebar__link-icon"><i className="fas fa-clipboard-check" /></span>
                <span className="sidebar__link-text">Research Requirements</span>
              </NavLink>
            )}

            {(isAdmin || role === 'director') && (
              <NavLink to="/research-requirements/compliance" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
                <span className="sidebar__link-icon"><i className="fas fa-chart-pie" /></span>
                <span className="sidebar__link-text">Compliance Dashboard</span>
              </NavLink>
            )}
          </div>
        )}

        {/* ── Account ── */}
        <div className="sidebar__section">
          <div className="sidebar__section-title">USER SETTINGS</div>

          <NavLink to="/notifications" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon">
              <i className="fas fa-bell" />
            </span>
            <span className="sidebar__link-text">Notifications</span>
            {unreadCount > 0 && (
              <span className="sidebar__link-badge">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </NavLink>

          <div className="sidebar__group">
            <button
              type="button"
              className={`sidebar__link sidebar__link--toggle ${onSettingsSection ? 'active' : ''}`}
              onClick={() => setSettingsOpen(o => !o)}
              aria-expanded={settingsOpen}
            >
              <span className="sidebar__link-icon"><i className="fas fa-cog" /></span>
              <span className="sidebar__link-text">Settings</span>
              <i className={`fas fa-chevron-${settingsOpen ? 'up' : 'down'}`} style={{ fontSize: '0.7rem', marginLeft: 'auto' }} />
            </button>

            {settingsOpen && (
              <div className="sidebar__subnav">
                <Link to="/settings?tab=profile" className={`sidebar__link sidebar__link--sub ${onSettingsSection && settingsTab === 'profile' ? 'active' : ''}`}>
                  <span className="sidebar__link-icon"><i className="fas fa-user" /></span>
                  <span className="sidebar__link-text">Profile</span>
                </Link>
                <Link to="/settings?tab=security" className={`sidebar__link sidebar__link--sub ${onSettingsSection && settingsTab === 'security' ? 'active' : ''}`}>
                  <span className="sidebar__link-icon"><i className="fas fa-lock" /></span>
                  <span className="sidebar__link-text">Security</span>
                </Link>
                <Link to="/settings?tab=notifications" className={`sidebar__link sidebar__link--sub ${onSettingsSection && settingsTab === 'notifications' ? 'active' : ''}`}>
                  <span className="sidebar__link-icon"><i className="fas fa-bell" /></span>
                  <span className="sidebar__link-text">Notifications</span>
                </Link>
                {isAdmin && (
                  <>
                    <Link to="/settings?tab=rubrics" className={`sidebar__link sidebar__link--sub ${onSettingsSection && settingsTab === 'rubrics' ? 'active' : ''}`}>
                      <span className="sidebar__link-icon"><i className="fas fa-list-check" /></span>
                      <span className="sidebar__link-text">Review Rubrics</span>
                    </Link>
                    <Link to="/settings?tab=instructions" className={`sidebar__link sidebar__link--sub ${onSettingsSection && settingsTab === 'instructions' ? 'active' : ''}`}>
                      <span className="sidebar__link-icon"><i className="fas fa-file-lines" /></span>
                      <span className="sidebar__link-text">Form Instructions</span>
                    </Link>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Admin-only: User Management */}
          {isAdmin && (
            <NavLink to="/users" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
              <span className="sidebar__link-icon"><i className="fas fa-users-cog" /></span>
              <span className="sidebar__link-text">User Management</span>
            </NavLink>
          )}

          {/* Admin & Director: audit trail review */}
          {(isAdmin || role === 'director') && (
            <NavLink to="/audit" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
              <span className="sidebar__link-icon"><i className="fas fa-clipboard-list" /></span>
              <span className="sidebar__link-text">Audit Log</span>
            </NavLink>
          )}
        </div>
      </nav>
    </aside>
  );
}
