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

  // Research is a single link now: Proposals, Complete Papers, Ongoing and
  // New Submission are picked from the dropdown on /research/hub rather than
  // from separate sidebar items. The old per-view routes still resolve, so
  // keep highlighting Research on them. The call-for-proposals calendar and
  // Funding Opportunities (now under Plans) stay outside the group.
  const onResearchSection = (location.pathname.startsWith('/research')
    && !location.pathname.startsWith('/research/call')
    && !location.pathname.startsWith('/research/funding-opportunities'))
    || location.pathname.startsWith('/progress');

  const callLabel = isFaculty ? 'Call for Proposals' : 'Calendar';

  // Plans is a single link now: Policy, Technology Transfer, Funding
  // Opportunities and the three Research Outputs views are picked from the
  // dropdown on /plans itself rather than from six sidebar items. The old
  // per-view routes still resolve, so keep highlighting Plans on them.
  const onPlansSection = location.pathname.startsWith('/plans')
    || location.pathname.startsWith('/policies')
    || location.pathname.startsWith('/research/funding-opportunities')
    || location.pathname.startsWith('/tech-transfer')
    || location.pathname.startsWith('/publications')
    || location.pathname.startsWith('/commercialization')
    || location.pathname.startsWith('/presentations');

  // Compliance is a single link now: Outcomes, Budget and Ethics are picked
  // from the dropdown on /compliance rather than from three sidebar items.
  // The old per-view routes still resolve, so keep highlighting it on them.
  const onComplianceSection = location.pathname.startsWith('/compliance')
    || location.pathname.startsWith('/outcomes')
    || location.pathname.startsWith('/budget')
    || location.pathname.startsWith('/ethics');

  // Settings group: Profile, Security and Notifications (plus admin-only
  // Review Rubrics / Form Instructions) live under one dropdown, deep-linking
  // into the Settings page's tabs via `?tab=`. NavLink can't tell these apart
  // since they all share the /settings pathname, so the active tab is read
  // from the query string directly.
  const onSettingsSection = location.pathname.startsWith('/settings');
  const settingsTab = new URLSearchParams(location.search).get('tab') || 'profile';
  const [settingsOpen, setSettingsOpen] = useState(onSettingsSection);
  useEffect(() => { if (onSettingsSection) setSettingsOpen(true); }, [onSettingsSection]);

  // System Configuration is a single link: the section is picked from the
  // dropdown on the page itself. Categories, Form Options and User Management
  // have no sidebar entries of their own — they are sections of this hub — but
  // their routes still resolve, so highlight it when one is open directly.
  const onConfigSection = location.pathname.startsWith('/system-configuration')
    || location.pathname.startsWith('/categories')
    || location.pathname.startsWith('/form-options')
    || location.pathname.startsWith('/users');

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

          <NavLink to="/research/hub" className={() => `sidebar__link ${onResearchSection ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-file-alt" /></span>
            <span className="sidebar__link-text">Research</span>
          </NavLink>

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

          <NavLink to="/plans" className={() => `sidebar__link ${onPlansSection ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-diagram-project" /></span>
            <span className="sidebar__link-text">Plans</span>
          </NavLink>

          <NavLink to="/compliance" className={() => `sidebar__link ${onComplianceSection ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-shield-halved" /></span>
            <span className="sidebar__link-text">Compliance</span>
            {isManager && pendingEthicsCount > 0 && (
              <span className="sidebar__link-badge" title={`${pendingEthicsCount} protocol${pendingEthicsCount === 1 ? '' : 's'} awaiting review`}>
                {pendingEthicsCount > 99 ? '99+' : pendingEthicsCount}
              </span>
            )}
          </NavLink>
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

            {/* One hub for every configurable list: campuses, schools, user
                accounts, categories, the submission forms and the rubrics. */}
            {isAdmin && (
              <NavLink to="/system-configuration" className={() => `sidebar__link ${onConfigSection ? 'active' : ''}`}>
                <span className="sidebar__link-icon"><i className="fas fa-sliders" /></span>
                <span className="sidebar__link-text">System Configuration</span>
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
                {/* Review Rubrics and Form Instructions moved to System
                    Configuration, where the rest of the system-wide settings
                    live. Their /settings?tab= routes still work. */}
              </div>
            )}
          </div>

          {/* User Management is the Users tab of System Configuration now,
              alongside the other admin-maintained lists. */}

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
