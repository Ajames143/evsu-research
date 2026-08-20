import { useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useSocket } from '../../contexts/SocketContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';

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

          <NavLink to="/research/call" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-bullhorn" /></span>
            <span className="sidebar__link-text">Call for Proposals/Complete Papers</span>
          </NavLink>

          {/* Quick action — skips the list page for the faculty member's most
              common task instead of "Proposals" then hunting for the button */}
          {isFaculty && (
            <NavLink to="/research/create" className={({ isActive }) => `sidebar__link sidebar__link--accent ${isActive ? 'active' : ''}`}>
              <span className="sidebar__link-icon"><i className="fas fa-plus-circle" /></span>
              <span className="sidebar__link-text">Submission</span>
            </NavLink>
          )}

          <NavLink to="/faculty" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-chalkboard-teacher" /></span>
            <span className="sidebar__link-text">Faculty</span>
          </NavLink>

          <NavLink to="/progress" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-tasks" /></span>
            <span className="sidebar__link-text">Progress</span>
          </NavLink>

          <NavLink to="/publications" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-book" /></span>
            <span className="sidebar__link-text">Publications</span>
          </NavLink>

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
