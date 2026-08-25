import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useSocket } from '../../contexts/SocketContext.jsx';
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

  // The call/files item expands into the calendar plus the submitted-files
  // views — start open when the user is already on one of those pages.
  // Faculty only ever see their own submissions in there, so the
  // manager-facing "Call for Proposals/Complete Papers" wording is swapped out.
  const onCallSection = location.pathname.startsWith('/research/call') || location.pathname.startsWith('/research/files');
  const [callOpen, setCallOpen] = useState(onCallSection);
  useEffect(() => { if (onCallSection) setCallOpen(true); }, [onCallSection]);

  const callLabel = isFaculty ? 'My Submissions' : 'Call for Proposals/Complete Papers';
  const callIcon = isFaculty ? 'fa-folder-open' : 'fa-bullhorn';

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

  const canViewReports = isManager || role === 'staff' || role === 'director';

  // Fetch unread notification count for badge
  const { data: notifData, refetch: refetchNotifs } = useFetch('/notifications?page=1&per_page=1');
  const unreadCount = notifData?.unread_count || 0;

  // Chat unread count
  const { data: chatData } = useFetch('/chat/conversations');
  const chatUnreadCount = (chatData?.conversations || []).reduce((sum, c) => sum + (c.unread_count || 0), 0);

  // Pending-review count, surfaced directly in nav so admins/coordinators can
  // see at a glance whether anything needs their attention without opening
  // the Reviews page first.
  const { data: reviewData, refetch: refetchReviews } = useFetch(isManager ? '/reviews' : null);

  // A director or mentor is not a manager but can still be seated on a panel,
  // so the link has to follow the assignment rather than the role.
  const { data: myAssignmentData } = useFetch(isManager ? null : '/reviews/my-assignments?status=pending');
  const myPendingReviews = myAssignmentData?.assignments?.length || 0;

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
      {/* Navigation */}
      <nav className="sidebar__nav">
        {/* ── Main ── */}
        <div className="sidebar__section">
          <div className="sidebar__section-title">Main</div>

          <NavLink to="/dashboard" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-th-large" /></span>
            <span className="sidebar__link-text">Dashboard</span>
          </NavLink>

          <NavLink to="/research" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-file-alt" /></span>
            <span className="sidebar__link-text">Research</span>
          </NavLink>

          {showFilesLinks ? (
            <div className="sidebar__group">
              <button
                type="button"
                className={`sidebar__link sidebar__link--toggle ${onCallSection ? 'active' : ''}`}
                onClick={() => setCallOpen(o => !o)}
                aria-expanded={callOpen}
              >
                <span className="sidebar__link-icon"><i className={`fas ${callIcon}`} /></span>
                <span className="sidebar__link-text">{callLabel}</span>
                <i className={`fas fa-chevron-${callOpen ? 'up' : 'down'}`} style={{ fontSize: '0.7rem', marginLeft: 'auto' }} />
              </button>

              {callOpen && (
                <div className="sidebar__subnav">
                  <NavLink to="/research/call" className={({ isActive }) => `sidebar__link sidebar__link--sub ${isActive ? 'active' : ''}`}>
                    <span className="sidebar__link-icon"><i className="fas fa-calendar-alt" /></span>
                    <span className="sidebar__link-text">{isFaculty ? 'Call for Proposals' : 'Calendar'}</span>
                  </NavLink>
                  <NavLink to="/research/files/proposal" className={({ isActive }) => `sidebar__link sidebar__link--sub ${isActive ? 'active' : ''}`}>
                    <span className="sidebar__link-icon"><i className="fas fa-file-lines" /></span>
                    <span className="sidebar__link-text">{isFaculty ? 'My Proposals' : 'Proposals'}</span>
                  </NavLink>
                  <NavLink to="/research/files/complete_paper" className={({ isActive }) => `sidebar__link sidebar__link--sub ${isActive ? 'active' : ''}`}>
                    <span className="sidebar__link-icon"><i className="fas fa-file-circle-check" /></span>
                    <span className="sidebar__link-text">{isFaculty ? 'My Completed Papers' : 'Completed Papers'}</span>
                  </NavLink>
                </div>
              )}
            </div>
          ) : (
            <NavLink to="/research/call" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
              <span className="sidebar__link-icon"><i className="fas fa-bullhorn" /></span>
              <span className="sidebar__link-text">Call for Proposals/Complete Papers</span>
            </NavLink>
          )}

          {isAdmin && (
            <NavLink to="/faculty" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
              <span className="sidebar__link-icon"><i className="fas fa-chalkboard-teacher" /></span>
              <span className="sidebar__link-text">Faculty</span>
            </NavLink>
          )}

          <NavLink to="/progress" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-tasks" /></span>
            <span className="sidebar__link-text">Progress</span>
          </NavLink>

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
                  <span className="sidebar__link-text">Policy</span>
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

          <NavLink to="/outcomes" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-bullseye" /></span>
            <span className="sidebar__link-text">Outcomes</span>
          </NavLink>

          <NavLink to="/budget" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-wallet" /></span>
            <span className="sidebar__link-text">Budget</span>
          </NavLink>

          <NavLink to="/ethics" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-balance-scale" /></span>
            <span className="sidebar__link-text">Ethics</span>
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
            <div className="sidebar__section-title">Management</div>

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
          </div>
        )}

        {/* ── Account ── */}
        <div className="sidebar__section">
          <div className="sidebar__section-title">Account</div>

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

          <NavLink to="/chat" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon">
              <i className="fas fa-comments" />
            </span>
            <span className="sidebar__link-text">Messages</span>
            {chatUnreadCount > 0 && (
              <span className="sidebar__link-badge">
                {chatUnreadCount > 99 ? '99+' : chatUnreadCount}
              </span>
            )}
          </NavLink>

          <NavLink to="/settings" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-cog" /></span>
            <span className="sidebar__link-text">Settings</span>
          </NavLink>

          {/* Admin-only: User Management */}
          {isAdmin && (
            <NavLink to="/users" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
              <span className="sidebar__link-icon"><i className="fas fa-users-cog" /></span>
              <span className="sidebar__link-text">User Management</span>
            </NavLink>
          )}

          {/* Admin-only: the audit trail was written but unreadable until now */}
          {isAdmin && (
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
