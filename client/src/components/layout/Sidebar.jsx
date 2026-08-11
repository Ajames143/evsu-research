import { NavLink, Link } from 'react-router-dom';
import { useAuth }        from '../../contexts/AuthContext.jsx';
import { useSocket }      from '../../contexts/SocketContext.jsx';
import { useFetch }       from '../../hooks/useFetch.js';
import { ROLE_LABELS }    from '../../utils/constants.js';
import { getInitials }    from '../../utils/helpers.js';

export default function Sidebar({ collapsed, mobileOpen }) {
  const { user } = useAuth();
  const role      = user?.role; // 'admin' | 'coordinator' | 'instructor'

  const isAdmin      = role === 'admin';
  const isCoordinator = role === 'coordinator';
  const isManager    = isAdmin || isCoordinator;

  // Fetch unread notification count for badge
  const { data: notifData } = useFetch('/notifications?page=1&per_page=1');
  const unreadCount = notifData?.unread_count || 0;

  // Chat unread count
  const { data: chatData } = useFetch('/chat/conversations');
  const chatUnreadCount = (chatData?.conversations || []).reduce((sum, c) => sum + (c.unread_count || 0), 0);

  return (
    <aside className={`sidebar${collapsed ? ' collapsed' : ''}${mobileOpen ? ' mobile-open' : ''}`} id="sidebar">
      {/* Brand */}
      <div className="sidebar__brand">
        <div className="sidebar__logo">E</div>
        <div>
          <div className="sidebar__title">EVSU Research</div>
          <div className="sidebar__subtitle">Research Portal</div>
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

          <NavLink to="/instructors" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-chalkboard-teacher" /></span>
            <span className="sidebar__link-text">Instructors</span>
          </NavLink>

          <NavLink to="/progress" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon"><i className="fas fa-tasks" /></span>
            <span className="sidebar__link-text">Progress</span>
          </NavLink>
        </div>

        {/* ── Management (Admin + Coordinator) ── */}
        {isManager && (
          <div className="sidebar__section">
            <div className="sidebar__section-title">Management</div>

            <NavLink to="/reviews" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
              <span className="sidebar__link-icon"><i className="fas fa-clipboard-check" /></span>
              <span className="sidebar__link-text">Reviews</span>
            </NavLink>

            <NavLink to="/reports" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
              <span className="sidebar__link-icon"><i className="fas fa-chart-bar" /></span>
              <span className="sidebar__link-text">Reports</span>
            </NavLink>
          </div>
        )}

        {/* ── Account ── */}
        <div className="sidebar__section">
          <div className="sidebar__section-title">Account</div>

          <NavLink to="/notifications" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon" style={{ position: 'relative' }}>
              <i className="fas fa-bell" />
              {unreadCount > 0 && (
                <span style={{
                  position: 'absolute', top: -4, right: -6,
                  background: 'var(--color-danger)', color: '#fff',
                  borderRadius: 'var(--radius-full)', minWidth: 16, height: 16,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '0.6rem', fontWeight: 700, padding: '0 4px',
                  border: '2px solid var(--bg-sidebar)',
                }}>
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </span>
            <span className="sidebar__link-text">Notifications</span>
          </NavLink>

          <NavLink to="/chat" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <span className="sidebar__link-icon" style={{ position: 'relative' }}>
              <i className="fas fa-comments" />
              {chatUnreadCount > 0 && (
                <span style={{
                  position: 'absolute', top: -4, right: -6,
                  background: 'var(--color-danger)', color: '#fff',
                  borderRadius: 'var(--radius-full)', minWidth: 16, height: 16,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '0.6rem', fontWeight: 700, padding: '0 4px',
                  border: '2px solid var(--bg-sidebar)',
                }}>
                  {chatUnreadCount > 99 ? '99+' : chatUnreadCount}
                </span>
              )}
            </span>
            <span className="sidebar__link-text">Messages</span>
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
            </div>
          </div>
        </Link>
      </div>
    </aside>
  );
}
