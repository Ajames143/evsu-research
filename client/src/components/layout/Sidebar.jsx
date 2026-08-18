import { useEffect } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useSocket } from '../../contexts/SocketContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { ROLE_LABELS, ADMIN_POSITION_LABELS } from '../../utils/constants.js';
import { getInitials } from '../../utils/helpers.js';

export default function Sidebar({ collapsed, mobileOpen }) {
  const { user } = useAuth();
  const role = user?.role; // 'admin' | 'coordinator' | 'faculty' | 'staff' | 'director'

  const isAdmin = role === 'admin';
  const isCoordinator = role === 'coordinator';
  const isManager = isAdmin || isCoordinator;
  const isFaculty = role === 'faculty';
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
  const pendingReviewCount = reviewData?.counts?.all_count || 0;

  // Keep badges live when a notification arrives over the socket (new
  // submissions and status changes both fire one)
  useEffect(() => {
    const handler = () => { refetchNotifs(); if (isManager) refetchReviews(); };
    window.addEventListener('rmeims:notification', handler);
    return () => window.removeEventListener('rmeims:notification', handler);
  }, [refetchNotifs, refetchReviews, isManager]);

  return (
    <aside className={`sidebar${collapsed ? ' collapsed' : ''}${mobileOpen ? ' mobile-open' : ''}`} id="sidebar">
      {/* Brand */}
      <div className="sidebar__brand">
        <img
          src="/evsu-logo.png"
          alt="EVSU Seal"
          className="sidebar__logo-img"
        />
        <div>
          <div className="sidebar__title">EVSU RMEIMS</div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="sidebar__nav">
        {/* ── Main ── */}
        <div className="sidebar__section">
          <div className="sidebar__section-title">Main</div>

          <NavLink to="/dashboard" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-th-large" /></span>
            <span className="sidebar__link-text">Dashboard</span>
          </NavLink>

          <NavLink to="/proposals" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-file-alt" /></span>
            <span className="sidebar__link-text">Proposals</span>
          </NavLink>

          {/* Quick action — skips the list page for the faculty member's most
              common task instead of "Proposals" then hunting for the button */}
          {isFaculty && (
            <NavLink to="/proposals/create" className={({ isActive }) => `sidebar__link sidebar__link--accent ${isActive ? 'active' : ''}`}>
              <span className="sidebar__link-icon"><i className="fas fa-plus-circle" /></span>
              <span className="sidebar__link-text">New Proposal</span>
            </NavLink>
          )}

          <NavLink to="/instructors" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-chalkboard-teacher" /></span>
            <span className="sidebar__link-text">Instructors</span>
          </NavLink>

          <NavLink to="/progress" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-tasks" /></span>
            <span className="sidebar__link-text">Progress</span>
          </NavLink>

          <NavLink to="/publications" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-book" /></span>
            <span className="sidebar__link-text">Publications</span>
          </NavLink>
        </div>

        {/* ── Management (Admin + Coordinator, plus read-only for Staff/Director) ── */}
        {canViewReports && (
          <div className="sidebar__section">
            <div className="sidebar__section-title">Management</div>

            {isManager && (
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

            <NavLink to="/reports" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
              <span className="sidebar__link-icon"><i className="fas fa-chart-bar" /></span>
              <span className="sidebar__link-text">Reports</span>
            </NavLink>

            {isAdmin && (
              <NavLink to="/categories" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
                <span className="sidebar__link-icon"><i className="fas fa-tags" /></span>
                <span className="sidebar__link-text">Categories</span>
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
        </div>
      </nav>

      {/* User Footer */}
      <div className="sidebar__footer">
        <Link
          to={user?.instructor_id ? `/instructors/${user.instructor_id}` : '/settings'}
          className="sidebar__user"
        >
          {user?.photo ? (
            <img
              src={`/uploads/photos/${user.photo}`}
              alt="Avatar"
              className="sidebar__avatar"
            />
          ) : (
            <div className="sidebar__avatar sidebar__avatar--placeholder">
              {getInitials(user?.first_name, user?.last_name)}
            </div>
          )}
          <div className="sidebar__user-info">
            <div className="sidebar__user-name">
              {[user?.first_name, user?.last_name].filter(Boolean).join(' ') || 'User'}
            </div>
            <div className="sidebar__user-role">
              {ROLE_LABELS[role] || 'User'}
              {isAdmin && user?.position && ` (${ADMIN_POSITION_LABELS[user.position] || user.position})`}
            </div>
          </div>
        </Link>
      </div>
    </aside>
  );
}
