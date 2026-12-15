import ControlPanelIcon from '../ui/ControlPanelIcon.jsx';
import { useEffect, useState, useCallback } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { FEATURES } from '../../config/features.js';
import { OFFICER_HOME, OFFICER_NAV } from '../../config/officerWorkspace.js';

// Counts can arrive as strings (MySQL SUM/COUNT through some paths). Adding
// "0" to 1 gives "10", so every badge count is made a number when read.
const toCount = value => Number(value) || 0;

export default function Sidebar({ collapsed, mobileOpen }) {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const role = user?.role; // 'admin' | 'coordinator' | 'faculty' | 'staff' | 'director'

  const isAdmin = role === 'admin';
  const isCoordinator = role === 'coordinator';
  const isManager = isAdmin || isCoordinator;
  const isFaculty = role === 'faculty';
  const isOfficer = role === 'monitoring_viewer';
  const isExternalReviewer = role === 'external_reviewer';
  const isEthicsReviewer = role === 'ethics_reviewer';

  // -- Active-section helpers -----------------------------------------------

  const searchView = new URLSearchParams(location.search).get('view') || '';
  const searchTab = new URLSearchParams(location.search).get('tab') || '';

  // Research
  const onResearchSection = (location.pathname.startsWith('/research')
    && !location.pathname.startsWith('/research-requirements')
    && !location.pathname.startsWith('/research/funding-opportunities')
    && !location.pathname.startsWith('/research/call'))
    || location.pathname.startsWith('/progress');
  const onOngoing = onResearchSection && (searchView === 'ongoing' || location.pathname === '/progress' || location.pathname === '/research');
  const onResearchOutput = location.pathname.startsWith('/research-output');
  const myProfilePath = !isOfficer && user?.instructor_id ? `/faculty/${user.instructor_id}` : '/settings?tab=profile';
  const onMyProfile = user?.instructor_id
    ? location.pathname === `/faculty/${user.instructor_id}`
    : (location.pathname === '/settings' && searchTab === 'profile');
  const onRequirements = location.pathname.startsWith('/research-requirements');

  // Compliance
  const onComplianceSection = location.pathname.startsWith('/compliance')
    || location.pathname.startsWith('/outcomes')
    || location.pathname.startsWith('/budget')
    || location.pathname.startsWith('/ethics');
  const onOutcomes = onComplianceSection && (searchView === 'outcomes' || location.pathname.startsWith('/outcomes'));
  const onBudget = onComplianceSection && (searchView === 'budget' || location.pathname.startsWith('/budget'));
  const onEthics = onComplianceSection && (searchView === 'ethics' || location.pathname.startsWith('/ethics'));

  // Monitoring & Evaluation dropdown (verifier-only sub-items)
  const onMESection = location.pathname.startsWith('/needs-attention')
    || location.pathname.startsWith('/update-cycles')
    || location.pathname.startsWith('/verification')
    || location.pathname.startsWith('/monitoring');

  // Settings
  const onSettingsSection = location.pathname.startsWith('/settings');

  // System Configuration
  const onConfigSection = location.pathname.startsWith('/system-configuration')
    || location.pathname.startsWith('/categories')
    || location.pathname.startsWith('/form-options')
    || location.pathname.startsWith('/users');

  const onCallSchedule = location.pathname.startsWith('/research/call');
  const onHearingSection = location.pathname.startsWith('/reviews') || onCallSchedule;
  const onSubmissions = location.pathname.startsWith('/reviews') && (searchView === 'submissions' || (!searchView && !searchTab));
  const onReviewers = location.pathname.startsWith('/reviews') && (searchView === 'assign' || searchView === 'reviewers' || searchTab === 'panel');
  const onResults = location.pathname.startsWith('/reviews') && searchView === 'results';
  const onMyAssignments = location.pathname.startsWith('/reviews') && searchTab === 'mine';

  const canViewReports = isManager || role === 'staff' || role === 'director' || role === 'executive';

  // ORME Head (admin) and ORME Staff verify faculty-reported outputs. The M&E
  // Officer only reads them (server/domain/verification.js).
  const isVerifier = isAdmin || role === 'staff';

  // Fetch unread notification count for badge
  const { data: notifData, refetch: refetchNotifs } = useFetch('/notifications?page=1&per_page=1');
  const unreadCount = toCount(notifData?.unread);

  // Pending-review count, surfaced directly in nav so admins/coordinators can
  // see at a glance whether anything needs their attention without opening
  // the Reviews page first.
  const { data: reviewData, refetch: refetchReviews } = useFetch(isManager ? '/reviews' : null);

  // A director or mentor is not a manager but can still be seated on a panel,
  // so the link has to follow the assignment rather than the role.
  // Panel seats show even with scoring hidden (config/features.js): the member
  // needs to know which hearings they sit on, though they score outside the system.
  const { data: myAssignmentData, refetch: refetchMyAssignments } = useFetch(isOfficer ? null : '/reviews/my-assignments?status=pending');
  const myPendingReviews = toCount(myAssignmentData?.meta?.total);

  const pendingReviewCount = isManager ? toCount(reviewData?.counts?.all_count) : myPendingReviews;
  const showReviewsLink = isManager || isExternalReviewer || myPendingReviews > 0;

  // Pending ethics protocols, same idea as the Reviews badge above.
  const { data: ethicsData, refetch: refetchEthics } = useFetch(
    FEATURES.ethics && (isManager || isEthicsReviewer) ? '/ethics?status=pending&per_page=1' : null
  );
  const pendingEthicsCount = toCount(ethicsData?.meta?.total);

  // Faculty-reported outputs waiting for ORME's evidence check.
  const { data: verificationCounts, refetch: refetchVerification } = useFetch(isVerifier ? '/verifications/counts' : null);
  const pendingVerificationCount = toCount(verificationCounts?.for_verification);

  // Records the Monitoring Queue flags for follow-up.
  const { data: queueSummary, refetch: refetchQueue } = useFetch(isVerifier ? '/monitoring/queue/summary' : null);
  const needsAttentionCount = toCount(queueSummary?.total);

  // An open research update this faculty member has not submitted yet.
  const { data: myUpdate, refetch: refetchMyUpdate } = useFetch(isFaculty ? '/update-cycles/mine' : null);
  const updateDue = !!myUpdate?.cycle && !myUpdate?.submission;
  const updateOverdue = updateDue && myUpdate?.today > myUpdate?.cycle?.due_on;

  // Number of faculty who have NOT yet submitted for the current open cycle —
  // shown as a badge on the Update Cycles admin link so ORME can tell at a
  // glance whether chasing-up is needed.
  const { data: cycleAdminData, refetch: refetchCycleAdmin } = useFetch(isVerifier ? '/update-cycles' : null);
  const pendingUpdateCount = (() => {
    if (!isVerifier) return 0;
    const activeCycle = cycleAdminData?.data?.find(c => c.status === 'open');
    return activeCycle ? toCount(activeCycle.faculty_count) - toCount(activeCycle.submitted_count) : 0;
  })();

  // Pending research certificates count
  const { data: certCountData, refetch: refetchCertCount } = useFetch(isExternalReviewer || isOfficer ? null : '/certificates/pending-count');
  const pendingCertCount = toCount(certCountData?.count);

  // Keep badges live when a notification arrives over the socket (new
  // submissions and status changes both fire one)
  useEffect(() => {
    const handler = () => {
      refetchNotifs();
      refetchCertCount();
      if (isManager) { refetchReviews(); refetchEthics(); }
      if (isVerifier) { refetchVerification(); refetchQueue(); refetchCycleAdmin(); }
      if (isFaculty) refetchMyUpdate();
      if (!isOfficer) refetchMyAssignments();
    };
    window.addEventListener('rmeims:notification', handler);
    return () => window.removeEventListener('rmeims:notification', handler);
  }, [refetchNotifs, refetchCertCount, refetchReviews, refetchEthics, refetchVerification, refetchQueue, refetchMyUpdate, refetchCycleAdmin, isManager, isVerifier, isFaculty, refetchMyAssignments, isOfficer]);

  // The pending-review badge follows the queue: a status change anywhere (the
  // server pushes proposal_updated to managers, the acting admin included) and
  // opening the Hearing & In-House page both re-count it, so it never shows a
  // submission someone has already decided.
  useEffect(() => {
    if (!isManager) return undefined;
    const onProposalUpdated = () => refetchReviews();
    window.addEventListener('rmeims:proposal_updated', onProposalUpdated);
    return () => window.removeEventListener('rmeims:proposal_updated', onProposalUpdated);
  }, [isManager, refetchReviews]);

  useEffect(() => {
    if (isManager && location.pathname.startsWith('/reviews')) refetchReviews();
    // Re-count on each visit to the page, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isManager, location.pathname, location.search]);

  // ── Dropdown open/close state ────────────────────────────────────────────
  const [researchOpen, setResearchOpen] = useState(onResearchSection);
  const [hearingOpen, setHearingOpen] = useState(onHearingSection);
  const [complianceOpen, setComplianceOpen] = useState(onComplianceSection);
  const [sysConfigOpen, setSysConfigOpen] = useState(onConfigSection);
  const [meOpen, setMeOpen] = useState(onMESection);

  useEffect(() => { if (onHearingSection) setHearingOpen(true); }, [onHearingSection]);
  useEffect(() => { if (onResearchSection) setResearchOpen(true); }, [onResearchSection]);
  useEffect(() => { if (onMESection) setMeOpen(true); }, [onMESection]);

  /** Chevron that rotates 180° when the group is open. */
  const Chevron = useCallback(({ open }) => (
    <ControlPanelIcon 
      className="fas fa-chevron-down"
      style={{
        marginLeft: 'auto',
        fontSize: '0.65rem',
        transition: 'transform 0.22s ease',
        transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
        flexShrink: 0,
      }}
    />
  ), []);

  /** Reusable toggle button for any sidebar group. */
  // badge: the total of the group's own link badges, so a closed (or open)
  // group shows there is something waiting inside, as Monitoring & Evaluation does.
  function GroupToggle({ active, open, onToggle, fallbackHref, icon, label, badge = 0, badgeTitle }) {
    return (
      <button
        type="button"
        className={`sidebar__link sidebar__link--toggle${active ? ' active' : ''}`}
        title={collapsed ? label : undefined}
        aria-expanded={open && !collapsed}
        onClick={() => collapsed ? navigate(fallbackHref) : onToggle()}
      >
        <span className="sidebar__link-icon"><ControlPanelIcon className={`fas ${icon}`} /></span>
        <span className="sidebar__link-text">{label}</span>
        {badge > 0 && (
          <span className="sidebar__link-badge" title={badgeTitle}>{badge > 99 ? '99+' : badge}</span>
        )}
        <Chevron open={open} />
      </button>
    );
  }

  return (
    <aside className={`sidebar${collapsed ? ' collapsed' : ''}${mobileOpen ? ' mobile-open' : ''}`} id="sidebar">
      {/* Brand */}
      <Link to={isOfficer ? OFFICER_HOME : '/dashboard'} className="sidebar__brand" style={{ textDecoration: 'none' }}>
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

      <Link to={myProfilePath} className="control-panel-profile" title="My profile">
        {user?.photo ? <img src={'/uploads/photos/' + user.photo} alt="" />
          : <span className="control-panel-profile__avatar" aria-hidden="true"><ControlPanelIcon className="fas fa-user" /></span>}
        <span><small>Welcome!</small><strong>{user?.first_name || (isOfficer ? 'M&E Officer' : 'Researcher')}</strong></span>
      </Link>
      {/* Navigation */}
      <nav className="sidebar__nav" aria-label="Main navigation">
        {isOfficer ? OFFICER_NAV.map(([section, links]) => (
          <div className="sidebar__section" key={section}>
            <div className="sidebar__section-title">{section}</div>
            {links.map(([label, path, icon]) => (
              <NavLink key={path} to={path} end={path.startsWith('/monitoring')}
                aria-label={label} title={collapsed ? label : undefined}
                className={({ isActive }) => `sidebar__link${isActive || (path === '/monitoring' && location.pathname.startsWith('/monitoring/projects/')) ? ' active' : ''}`}>
                <span className="sidebar__link-icon"><ControlPanelIcon className={`fas ${icon}`} /></span>
                <span className="sidebar__link-text">{label}</span>
                {path === '/notifications' && unreadCount > 0 && <span className="sidebar__link-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>}
              </NavLink>
            ))}
          </div>
        )) : <>
        {/* â”€â”€ Administrative â”€â”€ */}
        {!isExternalReviewer && <div className="sidebar__section">
          <div className="sidebar__section-title">ADMINISTRATIVE</div>

          <NavLink to="/dashboard" title={collapsed ? 'Dashboard' : undefined} className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-th-large" /></span>
            <span className="sidebar__link-text">Dashboard</span>
          </NavLink>

          {/* -- Research collapsible group -- */}
          <div className="sidebar__nav-group">
            <GroupToggle
              active={onResearchSection}
              open={researchOpen}
              onToggle={() => setResearchOpen(o => !o)}
              fallbackHref="/research"
              icon="fa-file-alt"
              label="Research"
            />

            {/* Sub-nav — hidden when sidebar is collapsed (CSS) or group closed */}
            {researchOpen && !collapsed && (
              <div className="sidebar__subnav" role="group" aria-label="Research sub-navigation">

                {/* All Research */}
                <NavLink
                  to="/research"
                  className={() => `sidebar__link sidebar__link--sub${onOngoing ? ' active' : ''}`}
                  title="All Research"
                >
                  <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-layer-group" /></span>
                  <span className="sidebar__link-text">All Research</span>
                </NavLink>

              </div>
            )}
          </div>

          {(isAdmin || role === 'director') && (
            <NavLink
              to="/research-requirements?view=thresholds"
              className={() => `sidebar__link${onRequirements ? ' active' : ''}`}
              title={collapsed ? 'Set Requirements' : undefined}
            >
              <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-list-check" /></span>
              <span className="sidebar__link-text">Set Requirements</span>
            </NavLink>
          )}

          {/* Personal research links live at the main sidebar level. */}
          {isFaculty && (
            <NavLink
              to="/research-output"
              className={() => `sidebar__link${onResearchOutput ? ' active' : ''}`}
              title={collapsed ? 'My Requirements' : undefined}
            >
              <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-list-check" /></span>
              <span className="sidebar__link-text">My Requirements</span>
            </NavLink>
          )}

          <NavLink
            to={myProfilePath}
            className={() => `sidebar__link${onMyProfile ? ' active' : ''}`}
            title={collapsed ? 'My Profile' : undefined}
          >
            <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-id-badge" /></span>
            <span className="sidebar__link-text">My Profile</span>
          </NavLink>

          {isAdmin && (
            <NavLink to="/faculty" title={collapsed ? 'Faculty' : undefined} className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
              <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-chalkboard-teacher" /></span>
              <span className="sidebar__link-text">Faculty</span>
            </NavLink>
          )}

          {isFaculty && (
            <NavLink
              to="/my-update"
              title={collapsed ? (updateDue ? 'Research Update — ACTION REQUIRED' : 'Updates') : undefined}
              className={({ isActive }) =>
                `sidebar__link ${isActive ? 'active' : ''} ${updateDue ? 'sidebar__link--update-due' : ''}`
              }
            >
              <span className="sidebar__link-icon">
                <ControlPanelIcon className={`fas ${updateDue ? 'fa-circle-exclamation' : 'fa-pen-to-square'}`} />
              </span>
              <span className="sidebar__link-text">Research Update</span>
              {updateDue && (
                <span
                  className="sidebar__link-badge sidebar__link-badge--urgent"
                  title={`Your research update for ${myUpdate.cycle.name} is ${updateOverdue ? 'OVERDUE' : 'due'} — please submit`}
                >
                  {updateOverdue ? 'OVERDUE' : 'DUE'}
                </span>
              )}
            </NavLink>
          )}

          {/* ── Compliance collapsible group ── */}
          {FEATURES.compliance && (
            <div className="sidebar__nav-group">
              <GroupToggle
                active={onComplianceSection}
                open={complianceOpen}
                onToggle={() => setComplianceOpen(o => !o)}
                fallbackHref="/compliance"
                icon="fa-shield-halved"
                label="Compliance"
                badge={FEATURES.ethics && isManager ? pendingEthicsCount : 0}
                badgeTitle={`${pendingEthicsCount} protocol${pendingEthicsCount === 1 ? '' : 's'} awaiting review`}
              />
              {complianceOpen && !collapsed && (
                <div className="sidebar__subnav" role="group" aria-label="Compliance sub-navigation">
                  <NavLink to="/compliance?view=outcomes" className={() => `sidebar__link sidebar__link--sub${onOutcomes ? ' active' : ''}`}>
                    <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-bullseye" /></span>
                    <span className="sidebar__link-text">Outcomes</span>
                  </NavLink>
                  {FEATURES.budget && (
                    <NavLink to="/compliance?view=budget" className={() => `sidebar__link sidebar__link--sub${onBudget ? ' active' : ''}`}>
                      <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-wallet" /></span>
                      <span className="sidebar__link-text">Budget</span>
                    </NavLink>
                  )}
                  {FEATURES.ethics && (
                    <NavLink to="/compliance?view=ethics" className={() => `sidebar__link sidebar__link--sub${onEthics ? ' active' : ''}`}>
                      <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-balance-scale" /></span>
                      <span className="sidebar__link-text">Ethics</span>
                      {isManager && pendingEthicsCount > 0 && (
                        <span className="sidebar__link-badge" title={`${pendingEthicsCount} protocol${pendingEthicsCount === 1 ? '' : 's'} awaiting review`}>
                          {pendingEthicsCount > 99 ? '99+' : pendingEthicsCount}
                        </span>
                      )}
                    </NavLink>
                  )}
                </div>
              )}
            </div>
          )}

          <NavLink to="/certificates" title={collapsed ? 'Certifications' : undefined} className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-certificate" /></span>
            <span className="sidebar__link-text">Certifications</span>
            {isManager && pendingCertCount > 0 && (
              <span className="sidebar__link-badge" title={`${pendingCertCount} certificate request${pendingCertCount === 1 ? '' : 's'} awaiting review`}>
                {pendingCertCount > 99 ? '99+' : pendingCertCount}
              </span>
            )}
          </NavLink>
        </div>}

        {/* â”€â”€ Management (Admin + Coordinator, plus read-only for Staff/Director).
             Also opens for a mentor seated on a review panel, whose only item
             here is Reviews. â”€â”€ */}
        {(canViewReports || isVerifier || isAdmin || showReviewsLink) && (
          <div className="sidebar__section">
            <div className="sidebar__section-title">MANAGEMENT</div>

            {showReviewsLink && !isManager && (
              <NavLink
                to="/reviews?tab=mine"
                className={() => `sidebar__link${onHearingSection ? ' active' : ''}`}
                title={collapsed ? 'My Review Assignments' : undefined}
              >
                <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-clipboard-check" /></span>
                <span className="sidebar__link-text">My Review Assignments</span>
                {pendingReviewCount > 0 && <span className="sidebar__link-badge">{pendingReviewCount > 99 ? '99+' : pendingReviewCount}</span>}
              </NavLink>
            )}

            {showReviewsLink && isManager && (
              <div className="sidebar__nav-group">
                <GroupToggle
                  active={onHearingSection}
                  open={hearingOpen}
                  onToggle={() => setHearingOpen(o => !o)}
                  fallbackHref="/reviews?view=submissions"
                  icon="fa-clipboard-check"
                  label="Hearing & In-House"
                  badge={pendingReviewCount + myPendingReviews}
                  badgeTitle={`${pendingReviewCount + myPendingReviews} item${pendingReviewCount + myPendingReviews === 1 ? '' : 's'} awaiting review`}
                />
                {hearingOpen && !collapsed && (
                  <div className="sidebar__subnav" role="group" aria-label="Hearing and in-house sub-navigation">
                    {isAdmin && (
                      <NavLink
                        to="/research/call"
                        className={() => `sidebar__link sidebar__link--sub${onCallSchedule ? ' active' : ''}`}
                        title="Set Call Schedule"
                      >
                        <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-calendar-plus" /></span>
                        <span className="sidebar__link-text">Set Call Schedule</span>
                      </NavLink>
                    )}
                    <NavLink
                      to="/reviews?view=submissions"
                      className={() => `sidebar__link sidebar__link--sub${onSubmissions ? ' active' : ''}`}
                      title="View Submissions"
                    >
                      <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-file-lines" /></span>
                      <span className="sidebar__link-text">View Submissions</span>
                      {pendingReviewCount > 0 && (
                        <span className="sidebar__link-badge" title={`${pendingReviewCount} proposal${pendingReviewCount === 1 ? '' : 's'} awaiting review`}>
                          {pendingReviewCount > 99 ? '99+' : pendingReviewCount}
                        </span>
                      )}
                    </NavLink>
                    <NavLink
                      to="/reviews?view=assign"
                      className={() => `sidebar__link sidebar__link--sub${onReviewers ? ' active' : ''}`}
                      title="Assign Reviewers"
                    >
                      <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-user-check" /></span>
                      <span className="sidebar__link-text">Assign Reviewers</span>
                    </NavLink>
                    <NavLink
                      to="/reviews?view=results"
                      className={() => `sidebar__link sidebar__link--sub${onResults ? ' active' : ''}`}
                      title="Results"
                    >
                      <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-square-poll-vertical" /></span>
                      <span className="sidebar__link-text">Results</span>
                    </NavLink>
                    {myPendingReviews > 0 && (
                      <NavLink
                        to="/reviews?tab=mine"
                        className={() => `sidebar__link sidebar__link--sub${onMyAssignments ? ' active' : ''}`}
                        title="My Panel Assignments"
                      >
                        <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-user-tie" /></span>
                        <span className="sidebar__link-text">My Panel Assignments</span>
                        <span className="sidebar__link-badge" title={`${myPendingReviews} panel assignment${myPendingReviews === 1 ? '' : 's'} pending`}>
                          {myPendingReviews > 99 ? '99+' : myPendingReviews}
                        </span>
                      </NavLink>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ── Monitoring & Evaluation collapsible group (verifier only) ── */}
            {isVerifier && (
              <div className="sidebar__nav-group">
                {/* Toggle row — shows a combined badge so urgency is visible even when closed */}
                <button
                  type="button"
                  className={`sidebar__link sidebar__link--toggle${onMESection ? ' active' : ''}`}
                  title={collapsed ? 'Monitoring & Evaluation' : undefined}
                  aria-expanded={meOpen && !collapsed}
                  onClick={() => collapsed ? navigate('/needs-attention') : setMeOpen(o => !o)}
                >
                  <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-chart-line" /></span>
                  <span className="sidebar__link-text">Monitoring &amp; Evaluation</span>
                  {/* Combined badge: shows the highest-priority pending count */}
                  {(() => {
                    const total = needsAttentionCount + pendingUpdateCount + pendingVerificationCount;
                    if (total === 0) return null;
                    const isUrgent = pendingUpdateCount > 0;
                    return (
                      <span
                        className={`sidebar__link-badge${isUrgent ? ' sidebar__link-badge--urgent' : ''}`}
                        title={`${total} item${total === 1 ? '' : 's'} need attention`}
                      >
                        {total > 99 ? '99+' : total}
                      </span>
                    );
                  })()}
                  <Chevron open={meOpen} />
                </button>

                {meOpen && !collapsed && (
                  <div className="sidebar__subnav" role="group" aria-label="Monitoring and Evaluation sub-navigation">

                    {/* Needs Attention */}
                    <NavLink
                      to="/needs-attention"
                      className={() => `sidebar__link sidebar__link--sub${location.pathname.startsWith('/needs-attention') ? ' active' : ''}`}
                      title="Needs Attention"
                    >
                      <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-triangle-exclamation" /></span>
                      <span className="sidebar__link-text">Needs Attention</span>
                      {needsAttentionCount > 0 && (
                        <span className="sidebar__link-badge" title={`${needsAttentionCount} item${needsAttentionCount === 1 ? '' : 's'} need follow-up`}>
                          {needsAttentionCount > 99 ? '99+' : needsAttentionCount}
                        </span>
                      )}
                    </NavLink>

                    {/* Update Cycles */}
                    <NavLink
                      to="/update-cycles"
                      className={() => `sidebar__link sidebar__link--sub${location.pathname.startsWith('/update-cycles') ? ' active' : ''}`}
                      title="Update Cycles"
                    >
                      <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-calendar-check" /></span>
                      <span className="sidebar__link-text">Update Cycles</span>
                      {pendingUpdateCount > 0 && (
                        <span
                          className="sidebar__link-badge sidebar__link-badge--urgent"
                          title={`${pendingUpdateCount} faculty member${pendingUpdateCount === 1 ? '' : 's'} have not yet submitted their research update`}
                        >
                          {pendingUpdateCount > 99 ? '99+' : pendingUpdateCount}
                        </span>
                      )}
                    </NavLink>

                    {/* Verification */}
                    <NavLink
                      to="/verification"
                      className={() => `sidebar__link sidebar__link--sub${location.pathname.startsWith('/verification') ? ' active' : ''}`}
                      title="Verification"
                    >
                      <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-circle-check" /></span>
                      <span className="sidebar__link-text">Verification</span>
                      {pendingVerificationCount > 0 && (
                        <span className="sidebar__link-badge" title={`${pendingVerificationCount} record${pendingVerificationCount === 1 ? '' : 's'} waiting for verification`}>
                          {pendingVerificationCount > 99 ? '99+' : pendingVerificationCount}
                        </span>
                      )}
                    </NavLink>

                    {/* M&E Dashboard — admin only */}
                    {isAdmin && (
                      <NavLink
                        to="/monitoring"
                        className={() => `sidebar__link sidebar__link--sub${location.pathname.startsWith('/monitoring') ? ' active' : ''}`}
                        title="M&E Dashboard"
                      >
                        <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-chart-line" /></span>
                        <span className="sidebar__link-text">M&amp;E Dashboard</span>
                      </NavLink>
                    )}

                  </div>
                )}
              </div>
            )}



            {canViewReports && (
              <NavLink to="/decision-support" title={collapsed ? 'Decision Support' : undefined} className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
                <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-lightbulb" /></span>
                <span className="sidebar__link-text">Decision Support</span>
              </NavLink>
            )}

            {canViewReports && (
              <NavLink to="/reports" title={collapsed ? 'Analytics' : undefined} className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
                <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-chart-bar" /></span>
                <span className="sidebar__link-text">Analytics</span>
              </NavLink>
            )}


          </div>
        )}

        {/* â”€â”€ Account â”€â”€ */}
        <div className="sidebar__section">
          <div className="sidebar__section-title">USER SETTINGS</div>

          {/* System Configuration collapsible group (admin only) */}
          {isAdmin && (
            <div className="sidebar__nav-group">
              <GroupToggle
                active={onConfigSection}
                open={sysConfigOpen}
                onToggle={() => setSysConfigOpen(o => !o)}
                fallbackHref="/system-configuration"
                icon="fa-sliders"
                label="System Configuration"
              />
              {sysConfigOpen && !collapsed && (
                <div className="sidebar__subnav" role="group" aria-label="System Configuration sub-navigation">
                  <NavLink to="/system-configuration?tab=campuses" className={() => `sidebar__link sidebar__link--sub${searchTab === 'campuses' && onConfigSection ? ' active' : ''}`}>
                    <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-building-columns" /></span>
                    <span className="sidebar__link-text">Campuses</span>
                  </NavLink>
                  <NavLink to="/system-configuration?tab=schools" className={() => `sidebar__link sidebar__link--sub${searchTab === 'schools' && onConfigSection ? ' active' : ''}`}>
                    <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-school" /></span>
                    <span className="sidebar__link-text">Schools</span>
                  </NavLink>
                  <NavLink to="/system-configuration?tab=programs" className={() => `sidebar__link sidebar__link--sub${searchTab === 'programs' && onConfigSection ? ' active' : ''}`}>
                    <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-graduation-cap" /></span>
                    <span className="sidebar__link-text">Programs</span>
                  </NavLink>
                  <NavLink to="/system-configuration?tab=periods" className={() => `sidebar__link sidebar__link--sub${searchTab === 'periods' && onConfigSection ? ' active' : ''}`}>
                    <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-calendar-days" /></span>
                    <span className="sidebar__link-text">Reporting Periods</span>
                  </NavLink>
                  <NavLink to="/system-configuration?tab=monitoring" className={() => `sidebar__link sidebar__link--sub${searchTab === 'monitoring' && onConfigSection ? ' active' : ''}`}>
                    <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-triangle-exclamation" /></span>
                    <span className="sidebar__link-text">Monitoring Rules</span>
                  </NavLink>
                  <NavLink to="/system-configuration?tab=users" className={() => `sidebar__link sidebar__link--sub${(searchTab === 'users' || location.pathname.startsWith('/users')) && onConfigSection ? ' active' : ''}`}>
                    <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-users-cog" /></span>
                    <span className="sidebar__link-text">Users</span>
                  </NavLink>
                  <NavLink to="/system-configuration?tab=categories" className={() => `sidebar__link sidebar__link--sub${(searchTab === 'categories' || location.pathname.startsWith('/categories')) && onConfigSection ? ' active' : ''}`}>
                    <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-tags" /></span>
                    <span className="sidebar__link-text">Categories</span>
                  </NavLink>
                  <NavLink to="/system-configuration?tab=forms" className={() => `sidebar__link sidebar__link--sub${(searchTab === 'forms' || location.pathname.startsWith('/form-options')) && onConfigSection ? ' active' : ''}`}>
                    <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-list-check" /></span>
                    <span className="sidebar__link-text">Form Options</span>
                  </NavLink>
                  <NavLink to="/system-configuration?tab=instructions" className={() => `sidebar__link sidebar__link--sub${searchTab === 'instructions' && onConfigSection ? ' active' : ''}`}>
                    <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-file-lines" /></span>
                    <span className="sidebar__link-text">Form Instructions</span>
                  </NavLink>
                  {FEATURES.evaluatorScoring && (
                    <NavLink to="/system-configuration?tab=rubrics" className={() => `sidebar__link sidebar__link--sub${searchTab === 'rubrics' && onConfigSection ? ' active' : ''}`}>
                      <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-clipboard-check" /></span>
                      <span className="sidebar__link-text">Review Rubrics</span>
                    </NavLink>
                  )}
                </div>
              )}
            </div>
          )}

          <NavLink to="/notifications" title={collapsed ? 'Notifications' : undefined} className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon">
              <ControlPanelIcon className="fas fa-bell" />
            </span>
            <span className="sidebar__link-text">Notifications</span>
            {unreadCount > 0 && (
              <span className="sidebar__link-badge">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </NavLink>

          {!isExternalReviewer && (
            <NavLink to="/settings" title={collapsed ? 'Account Settings' : undefined} className={() => `sidebar__link ${onSettingsSection ? 'active' : ''}`}>
              <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-cog" /></span>
              <span className="sidebar__link-text">Account Settings</span>
            </NavLink>
          )}

          {FEATURES.ethics && (isManager || isEthicsReviewer || isFaculty) && (
            <NavLink
              to="/ethics"
              title={collapsed ? (isEthicsReviewer ? 'Ethics Committee' : 'Ethics Review') : undefined}
              className={() => `sidebar__link ${location.pathname.startsWith('/ethics') ? 'active' : ''}`}
            >
              <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-scale-balanced" /></span>
              <span className="sidebar__link-text">{isEthicsReviewer ? 'Ethics Committee' : isFaculty ? 'Ethics Clearance' : 'Ethics Review'}</span>
              {pendingEthicsCount > 0 && (
                <span className="sidebar__link-badge" title={`${pendingEthicsCount} ethics protocol${pendingEthicsCount === 1 ? '' : 's'} awaiting review`}>
                  {pendingEthicsCount > 99 ? '99+' : pendingEthicsCount}
                </span>
              )}
            </NavLink>
          )}

          {/* User Management is the Users tab of System Configuration now,
              alongside the other admin-maintained lists. */}

          {/* Admin & Director: audit trail review */}
          {(isAdmin || role === 'director') && (
            <NavLink to="/audit" title={collapsed ? 'Audit Log' : undefined} className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
              <span className="sidebar__link-icon"><ControlPanelIcon className="fas fa-clipboard-list" /></span>
              <span className="sidebar__link-text">Audit Log</span>
            </NavLink>
          )}
        </div>
        </>}
      </nav>
    </aside>
  );
}
