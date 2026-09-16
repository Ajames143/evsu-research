import { useEffect } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { FEATURES } from '../../config/features.js';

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

  // Settings is a single link: Profile, Security and Notifications are picked
  // from the dropdown on the page itself, which still drives `?tab=`.
  const onSettingsSection = location.pathname.startsWith('/settings');

  // System Configuration is a single link: the section is picked from the
  // dropdown on the page itself. Categories, Form Options and User Management
  // have no sidebar entries of their own — they are sections of this hub — but
  // their routes still resolve, so highlight it when one is open directly.
  const onConfigSection = location.pathname.startsWith('/system-configuration')
    || location.pathname.startsWith('/categories')
    || location.pathname.startsWith('/form-options')
    || location.pathname.startsWith('/users');

  // Research Requirements is a single link now: Thresholds, Compliance and
  // Clearance are picked from the dropdown on the page itself rather than from
  // three sidebar items. The old per-view routes still resolve, so keep
  // highlighting it on them.
  const onRequirementsSection = location.pathname.startsWith('/research-requirements');

  const canViewReports = isManager || role === 'staff' || role === 'director' || role === 'executive';

  // ORME Head (admin) and ORME Staff verify faculty-reported outputs.
  const isVerifier = isAdmin || role === 'staff';

  // Fetch unread notification count for badge
  const { data: notifData, refetch: refetchNotifs } = useFetch('/notifications?page=1&per_page=1');
  const unreadCount = notifData?.unread_count || 0;

  // Pending-review count, surfaced directly in nav so admins/coordinators can
  // see at a glance whether anything needs their attention without opening
  // the Reviews page first.
  const { data: reviewData, refetch: refetchReviews } = useFetch(isManager ? '/reviews' : null);

  // A director or mentor is not a manager but can still be seated on a panel,
  // so the link has to follow the assignment rather than the role.
  // With evaluator scoring hidden (config/features.js) nobody holds assignments.
  const { data: myAssignmentData } = useFetch(isManager || !FEATURES.evaluatorScoring ? null : '/reviews/my-assignments?status=pending');
  const myPendingReviews = myAssignmentData?.meta?.total || 0;

  const pendingReviewCount = isManager ? (reviewData?.counts?.all_count || 0) : myPendingReviews;
  const showReviewsLink = isManager || myPendingReviews > 0;

  // Pending ethics protocols, same idea as the Reviews badge above.
  const { data: ethicsData, refetch: refetchEthics } = useFetch(isManager && FEATURES.ethics ? '/ethics?status=pending&per_page=1' : null);
  const pendingEthicsCount = ethicsData?.meta?.total || 0;

  // Faculty-reported outputs waiting for ORME's evidence check.
  const { data: verificationCounts, refetch: refetchVerification } = useFetch(isVerifier ? '/verifications/counts' : null);
  const pendingVerificationCount = verificationCounts?.for_verification || 0;

  // Records the Monitoring Queue flags for follow-up.
  const { data: queueSummary, refetch: refetchQueue } = useFetch(isVerifier ? '/monitoring/queue/summary' : null);
  const needsAttentionCount = queueSummary?.total || 0;

  // An open research update this faculty member has not submitted yet.
  const { data: myUpdate, refetch: refetchMyUpdate } = useFetch(isFaculty ? '/update-cycles/mine' : null);
  const updateDue = !!myUpdate?.cycle && !myUpdate?.submission;

  // Pending research certificates count
  const { data: certCountData, refetch: refetchCertCount } = useFetch('/certificates/pending-count');
  const pendingCertCount = certCountData?.count || 0;

  // Keep badges live when a notification arrives over the socket (new
  // submissions and status changes both fire one)
  useEffect(() => {
    const handler = () => {
      refetchNotifs();
      refetchCertCount();
      if (isManager) { refetchReviews(); refetchEthics(); }
      if (isVerifier) { refetchVerification(); refetchQueue(); }
      if (isFaculty) refetchMyUpdate();
    };
    window.addEventListener('rmeims:notification', handler);
    return () => window.removeEventListener('rmeims:notification', handler);
  }, [refetchNotifs, refetchCertCount, refetchReviews, refetchEthics, refetchVerification, refetchQueue, refetchMyUpdate, isManager, isVerifier, isFaculty]);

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

          {isFaculty && (
            <NavLink to="/my-update" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
              <span className="sidebar__link-icon"><i className="fas fa-clipboard-check" /></span>
              <span className="sidebar__link-text">Updates</span>
              {updateDue && (
                <span className="sidebar__link-badge" title={`Your research update for ${myUpdate.cycle.name} is due`}>!</span>
              )}
            </NavLink>
          )}

          <NavLink to="/plans" className={() => `sidebar__link ${onPlansSection ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-diagram-project" /></span>
            <span className="sidebar__link-text">Accomplishment</span>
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

          <NavLink to="/certificates" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-certificate" /></span>
            <span className="sidebar__link-text">Certificates</span>
            {isManager && pendingCertCount > 0 && (
              <span className="sidebar__link-badge" title={`${pendingCertCount} certificate request${pendingCertCount === 1 ? '' : 's'} awaiting review`}>
                {pendingCertCount > 99 ? '99+' : pendingCertCount}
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

            {isVerifier && (
              <NavLink to="/needs-attention" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
                <span className="sidebar__link-icon"><i className="fas fa-triangle-exclamation" /></span>
                <span className="sidebar__link-text">Needs Attention</span>
                {needsAttentionCount > 0 && (
                  <span className="sidebar__link-badge" title={`${needsAttentionCount} item${needsAttentionCount === 1 ? '' : 's'} need follow-up`}>
                    {needsAttentionCount > 99 ? '99+' : needsAttentionCount}
                  </span>
                )}
              </NavLink>
            )}

            {isVerifier && (
              <NavLink to="/update-cycles" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
                <span className="sidebar__link-icon"><i className="fas fa-calendar-check" /></span>
                <span className="sidebar__link-text">Update Cycles</span>
              </NavLink>
            )}

            {isVerifier && (
              <NavLink to="/verification" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
                <span className="sidebar__link-icon"><i className="fas fa-circle-check" /></span>
                <span className="sidebar__link-text">Verification</span>
                {pendingVerificationCount > 0 && (
                  <span className="sidebar__link-badge" title={`${pendingVerificationCount} record${pendingVerificationCount === 1 ? '' : 's'} waiting for verification`}>
                    {pendingVerificationCount > 99 ? '99+' : pendingVerificationCount}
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
              <NavLink to="/decision-support" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
                <span className="sidebar__link-icon"><i className="fas fa-lightbulb" /></span>
                <span className="sidebar__link-text">Decision Support</span>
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

            {/* RMEO Head (Director) & Admin: rank thresholds, the compliance
                report and clearance — one link, three views on the page. */}
            {(isAdmin || role === 'director') && (
              <NavLink to="/research-requirements" className={() => `sidebar__link ${onRequirementsSection ? 'active' : ''}`}>
                <span className="sidebar__link-icon"><i className="fas fa-clipboard-check" /></span>
                <span className="sidebar__link-text">Requirements</span>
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

          <NavLink to="/settings" className={() => `sidebar__link ${onSettingsSection ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-cog" /></span>
            <span className="sidebar__link-text">Account Settings</span>
          </NavLink>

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
