import { useState, useRef, useEffect } from 'react';
import { NavLink, Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import api from '../../api/axios.js';
import { timeAgo, getInitials } from '../../utils/helpers.js';

const NOTIF_ICON_MAP = {
  'fa-check-circle': { bg: 'var(--color-success-light)', color: 'var(--color-success)' },
  'fa-times-circle': { bg: 'var(--color-danger-light)', color: 'var(--color-danger)' },
  'fa-exclamation-triangle': { bg: 'var(--color-warning-light)', color: 'var(--color-warning)' },
  'fa-comment': { bg: 'var(--color-info-light)', color: 'var(--color-info)' },
  'fa-file-alt': { bg: 'var(--color-primary-light)', color: 'var(--color-primary)' },
  'fa-paper-plane': { bg: 'var(--color-primary-light)', color: 'var(--color-primary)' },
  'fa-clipboard-check': { bg: 'var(--color-accent-light)', color: 'var(--color-accent)' },
  'fa-clock': { bg: 'var(--color-accent-light)', color: 'var(--color-accent)' },
  'fa-flag-checkered': { bg: 'var(--color-success-light)', color: 'var(--color-success)' },
  'fa-spinner': { bg: 'var(--color-info-light)', color: 'var(--color-info)' },
};

/** Intelligent breadcrumb builder from pathname. */
const ROUTE_LABELS = {
  dashboard: 'Dashboard',
  proposals: 'Proposals',
  instructors: 'Instructors',
  reviews: 'Reviews',
  progress: 'Progress',
  reports: 'Reports',
  notifications: 'Notifications',
  categories: 'Categories',
  users: 'User Management',
  settings: 'Settings',
  chat: 'Messages',
  create: 'Create New',
  edit: 'Edit',
};

function buildBreadcrumbs(pathname) {
  const segments = pathname.split('/').filter(Boolean);
  const crumbs = [];

  let path = '';
  for (const seg of segments) {
    path += `/${seg}`;
    const label = ROUTE_LABELS[seg];
    if (label) {
      crumbs.push({ label, path });
    } else if (/^\d+$/.test(seg)) {
      // Numeric ID — label it as "Details"
      crumbs.push({ label: 'Details', path });
    }
  }

  return crumbs;
}

export default function Topbar({ collapsed, onToggle }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [notifOpen, setNotifOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [search, setSearch] = useState('');
  const notifRef = useRef();
  const userRef = useRef();

  const { data, refetch } = useFetch('/notifications');
  const notifications = (data?.notifications || []).slice(0, 5);
  const unread = data?.unread || 0;

  // Close dropdowns on outside click
  useEffect(() => {
    const handler = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
      if (userRef.current && !userRef.current.contains(e.target)) setUserOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Keep the dropdown live when a notification arrives over the socket
  useEffect(() => {
    const handler = () => refetch();
    window.addEventListener('rmeims:notification', handler);
    return () => window.removeEventListener('rmeims:notification', handler);
  }, [refetch]);

  const markAllRead = async (e) => {
    e.preventDefault();
    try {
      await api.patch('/notifications/read-all');
      refetch();
    } catch { /* transient failure — user can retry */ }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  // Intelligent breadcrumbs
  const breadcrumbs = buildBreadcrumbs(location.pathname);
  const pageTitle = breadcrumbs.length > 0 ? breadcrumbs[breadcrumbs.length - 1].label : 'Dashboard';

  const userInitials = getInitials(user?.first_name, user?.last_name);

  return (
    <header className="topbar">
      {/* Left */}
      <div className="topbar__left">
        <button className="topbar__toggle" id="sidebarToggle" aria-label="Toggle Sidebar" onClick={onToggle}>
          <i className="fas fa-bars" />
        </button>
        <div className="topbar__breadcrumb">
          <Link to="/dashboard">Home</Link>
          {breadcrumbs.map((crumb, i) => (
            <span key={crumb.path}>
              <span className="topbar__breadcrumb-separator"><i className="fas fa-chevron-right" /></span>
              {i === breadcrumbs.length - 1
                ? <span className="topbar__breadcrumb-current">{crumb.label}</span>
                : <Link to={crumb.path}>{crumb.label}</Link>
              }
            </span>
          ))}
          {breadcrumbs.length === 0 && (
            <>
              <span className="topbar__breadcrumb-separator"><i className="fas fa-chevron-right" /></span>
              <span className="topbar__breadcrumb-current"> Dashboard</span>
            </>
          )}
        </div>
      </div>

      {/* Right */}
      <div className="topbar__right">
        {/* Search */}
        <div className="topbar__search">
          <i className="fas fa-search topbar__search-icon" />
          <input
            type="text"
            className="topbar__search-input"
            placeholder="Search proposals, instructors..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && search.trim()) navigate(`/proposals?search=${encodeURIComponent(search)}`); }}
          />
        </div>

        {/* Notifications Dropdown */}
        <div className="dropdown" ref={notifRef}>
          <button className="topbar__icon-btn" id="notificationBtn" aria-label="Notifications" onClick={() => { setNotifOpen(v => !v); setUserOpen(false); }}>
            <i className="fas fa-bell" />
            {unread > 0 && <span className="notification-dot" id="notifBadgeDot" />}
          </button>
          <div className={`dropdown__menu ${notifOpen ? 'active' : ''}`} id="notificationDropdown" style={{ minWidth: 340, maxHeight: 420, overflowY: 'auto' }}>
            {/* Header */}
            <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: '0.875rem' }}>
                Notifications
                {unread > 0 && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: 18, height: 18, padding: '0 5px', borderRadius: 9, fontSize: '.65rem', fontWeight: 700, background: 'var(--color-primary)', color: '#fff', marginLeft: 6 }} id="notifBadgeCount">
                    {unread}
                  </span>
                )}
              </strong>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                {unread > 0 && <a href="#" onClick={markAllRead} style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Mark all read</a>}
                <Link to="/notifications" style={{ fontSize: '0.75rem' }} onClick={() => setNotifOpen(false)}>View All</Link>
              </div>
            </div>

            {/* Notification List */}
            <div className="notification-list" id="notifDropdownList">
              {notifications.length === 0 ? (
                <div style={{ padding: 'var(--space-6) var(--space-4)', textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
                  <i className="fas fa-bell-slash" style={{ fontSize: '1.5rem', marginBottom: 8, display: 'block' }} />
                  No notifications yet
                </div>
              ) : notifications.map(n => {
                const iconStyle = NOTIF_ICON_MAP[n.icon] || { bg: 'var(--color-secondary-light)', color: 'var(--color-secondary-vivid)' };
                return (
                  <Link key={n.id} to="/notifications" className={`notification-item ${n.is_read ? '' : 'unread'}`} style={{ textDecoration: 'none' }} onClick={() => setNotifOpen(false)}>
                    <div className="notification-item__icon" style={{ background: iconStyle.bg, color: iconStyle.color, flexShrink: 0 }}>
                      <i className={`fas ${n.icon || 'fa-bell'}`} />
                    </div>
                    <div className="notification-item__content" style={{ minWidth: 0 }}>
                      <div className="notification-item__title" style={{ fontWeight: n.is_read ? 500 : 600, fontSize: '.8rem' }}>{n.title}</div>
                      <div className="notification-item__message" style={{ fontSize: '.72rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{n.message}</div>
                    </div>
                    <div className="notification-item__time" style={{ fontSize: '.65rem', flexShrink: 0, marginLeft: 8 }}>{timeAgo(n.created_at)}</div>
                  </Link>
                );
              })}
            </div>

            <div style={{ padding: '10px 16px', borderTop: '1px solid var(--border-color)', textAlign: 'center' }}>
              <Link to="/notifications" style={{ fontSize: '0.78rem', color: 'var(--color-primary)', fontWeight: 500 }} onClick={() => setNotifOpen(false)}>
                See all notifications <i className="fas fa-arrow-right" style={{ fontSize: '.7rem' }} />
              </Link>
            </div>
          </div>
        </div>

        {/* User Menu Dropdown */}
        <div className="dropdown" ref={userRef}>
          <button className="topbar__icon-btn" id="userMenuBtn" aria-label="User menu" onClick={() => { setUserOpen(v => !v); setNotifOpen(false); }}>
            {user?.photo
              ? <img src={`/uploads/photos/${user.photo}`} alt="avatar" style={{ width: 28, height: 28, borderRadius: '50%', objectFit: 'cover' }} />
              : <span style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--color-primary)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.7rem', fontWeight: 700 }}>{userInitials}</span>
            }
          </button>
          <div className={`dropdown__menu ${userOpen ? 'active' : ''}`} id="userMenuDropdown">
            <Link to={user?.instructor_id ? `/instructors/${user.instructor_id}` : '/instructors'} className="dropdown__item" onClick={() => setUserOpen(false)}>
              <i className="fas fa-user" /> My Profile
            </Link>
            <Link to="/settings" className="dropdown__item" onClick={() => setUserOpen(false)}>
              <i className="fas fa-cog" /> Settings
            </Link>
            <div className="dropdown__divider" />
            <button className="dropdown__item dropdown__item--danger" onClick={handleLogout}>
              <i className="fas fa-sign-out-alt" /> Logout
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
