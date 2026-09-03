import { useState, useRef, useEffect } from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useSocket } from '../../contexts/SocketContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { notificationsApi } from '../../api/notificationsApi';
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

const CHAT_BUBBLE_KEY = 'rmeims_chat_bubble_visible';
const CHAT_BUBBLE_EVENT = 'rmeims:chat-bubble-toggle';

export default function Topbar({ collapsed, onToggle }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [notifOpen, setNotifOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [bubbleVisible, setBubbleVisible] = useState(() => localStorage.getItem(CHAT_BUBBLE_KEY) !== 'off');
  const notifRef = useRef();
  const userRef = useRef();
  const chatRef = useRef();

  const { data, refetch } = useFetch('/notifications');
  const notifications = (data?.notifications || []).slice(0, 5);
  const unread = data?.unread || 0;

  const { data: chatData, refetch: refetchChat } = useFetch('/chat/conversations');
  const { socketRef } = useSocket();

  // A local copy of the conversation list, re-seeded from `chatData` on every
  // fetch but writable in between so opening a conversation can zero its
  // unread count immediately instead of waiting on the next fetch/socket tick.
  const [chatConvos, setChatConvos] = useState([]);
  useEffect(() => { setChatConvos(chatData?.conversations || []); }, [chatData]);
  const chatUnread = chatConvos.reduce((sum, c) => sum + (c.unread_count || 0), 0);

  const markChatRead = (conversationId) => {
    setChatConvos(prev => prev.map(c => c.id === conversationId ? { ...c, unread_count: 0 } : c));
  };

  // Close dropdowns on outside click
  useEffect(() => {
    const handler = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
      if (userRef.current && !userRef.current.contains(e.target)) setUserOpen(false);
      if (chatRef.current && !chatRef.current.contains(e.target)) setChatOpen(false);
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

  // Keep the message badge live when a chat message arrives over the socket
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket) return;
    socket.on('new_message', refetchChat);
    return () => socket.off('new_message', refetchChat);
  }, [socketRef.current, refetchChat]);

  // Zero a conversation's badge the instant it's read anywhere (this dropdown,
  // the sidebar list, or the floating chat bubble) instead of waiting for a fetch
  useEffect(() => {
    const handler = (e) => markChatRead(e.detail.conversationId);
    window.addEventListener('rmeims:chat-read', handler);
    return () => window.removeEventListener('rmeims:chat-read', handler);
  }, []);

  const markAllRead = async (e) => {
    e.preventDefault();
    try {
      await notificationsApi.markAllRead();
      refetch();
    } catch { /* transient failure — user can retry */ }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const toggleBubble = () => {
    setBubbleVisible(v => {
      const next = !v;
      localStorage.setItem(CHAT_BUBBLE_KEY, next ? 'on' : 'off');
      window.dispatchEvent(new CustomEvent(CHAT_BUBBLE_EVENT, { detail: next }));
      return next;
    });
  };

  const userInitials = getInitials(user?.first_name, user?.last_name);

  const recentChats = chatConvos
    .filter(c => c.last_message)
    .sort((a, b) => new Date(b.last_message_at) - new Date(a.last_message_at))
    .slice(0, 5);

  const getConvName = (c) => c.type === 'proposal_group' ? (c.name || 'Group Chat') : (c.other_name || 'Unknown');
  const getConvPhoto = (c) => c.type === 'direct' && c.other_photo ? `/uploads/photos/${c.other_photo}` : null;

  return (
    <header className="topbar">
      {/* Left */}
      <div className="topbar__left">
        <button className="topbar__toggle" id="sidebarToggle" aria-label="Toggle Sidebar" onClick={onToggle}>
          <i className="fas fa-bars" />
        </button>
        {/* Search */}
        <div className="topbar__search">
          <i className="fas fa-search topbar__search-icon" />
          <input
            type="text"
            className="topbar__search-input"
            placeholder="Search proposals, faculty..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && search.trim()) navigate(`/research?search=${encodeURIComponent(search)}`); }}
          />
        </div>
        <div className="topbar__brand">
          {/*<img src="/evsu-logo.png" alt="EVSU Seal" className="topbar__brand-logo" />
          <span className="topbar__brand-rest">Research Monitoring and Evaluation Information Management System</span>*/}
        </div>
      </div>

      {/* Right */}
      <div className="topbar__right">
        {/* Messages Dropdown */}
        <div className="dropdown" ref={chatRef}>
          <button
            type="button"
            className="topbar__icon-btn"
            aria-label="Messages"
            title="Messages"
            onClick={() => { setChatOpen(v => !v); setNotifOpen(false); setUserOpen(false); }}
          >
            <i className="fas fa-comments" />
            {chatUnread > 0 && (
              <span className="topbar__count-badge">{chatUnread > 99 ? '99+' : chatUnread}</span>
            )}
          </button>
          <div className={`dropdown__menu dropdown__menu--panel ${chatOpen ? 'active' : ''}`}>
            {/* Header */}
            <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: '0.875rem' }}>
                Messages
                {chatUnread > 0 && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: 18, height: 18, padding: '0 5px', borderRadius: 9, fontSize: '.65rem', fontWeight: 700, background: 'var(--color-primary)', color: '#fff', marginLeft: 6 }}>
                    {chatUnread}
                  </span>
                )}
              </strong>
              <Link to="/chat" style={{ fontSize: '0.75rem' }} onClick={() => setChatOpen(false)}>View All</Link>
            </div>

            {/* Conversation List */}
            <div className="notification-list">
              {recentChats.length === 0 ? (
                <div style={{ padding: 'var(--space-6) var(--space-4)', textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
                  <i className="fas fa-comment-slash" style={{ fontSize: '1.5rem', marginBottom: 8, display: 'block' }} />
                  No one has messaged you yet
                </div>
              ) : recentChats.map(c => {
                const photo = getConvPhoto(c);
                return (
                  <Link
                    key={c.id}
                    to={`/chat?conversation=${c.id}`}
                    className={`notification-item ${c.unread_count > 0 ? 'unread' : ''}`}
                    style={{ textDecoration: 'none' }}
                    onClick={() => { setChatOpen(false); markChatRead(c.id); }}
                  >
                    <div className="notification-item__icon" style={{ background: 'var(--color-secondary-light)', color: 'var(--color-secondary-vivid)', flexShrink: 0, overflow: 'hidden', padding: 0 }}>
                      {photo
                        ? <img src={photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
                        : (c.type === 'proposal_group' ? <i className="fas fa-users" /> : getInitials(c.other_name?.split(' ')[0], c.other_name?.split(' ')[1]))
                      }
                    </div>
                    <div className="notification-item__content" style={{ minWidth: 0 }}>
                      <div className="notification-item__title" style={{ fontWeight: c.unread_count > 0 ? 600 : 500, fontSize: '.8rem' }}>{getConvName(c)}</div>
                      <div className="notification-item__message" style={{ fontSize: '.72rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.last_message}</div>
                    </div>
                    {c.last_message_at && (
                      <div className="notification-item__time" style={{ fontSize: '.65rem', flexShrink: 0, marginLeft: 8 }}>{timeAgo(c.last_message_at)}</div>
                    )}
                  </Link>
                );
              })}
            </div>

            <div style={{ padding: '10px 16px', borderTop: '1px solid var(--border-color)', textAlign: 'center' }}>
              <Link to="/chat" style={{ fontSize: '0.78rem', color: 'var(--color-primary)', fontWeight: 500 }} onClick={() => setChatOpen(false)}>
                Open Messages <i className="fas fa-arrow-right" style={{ fontSize: '.7rem' }} />
              </Link>
            </div>
          </div>
        </div>

        {/* Chat bubble on/off */}
        <button
          type="button"
          className="topbar__icon-btn"
          aria-label={bubbleVisible ? 'Hide chat bubble' : 'Show chat bubble'}
          title={bubbleVisible ? 'Hide chat bubble' : 'Show chat bubble'}
          onClick={toggleBubble}
        >
          <i className={`fas ${bubbleVisible ? 'fa-toggle-on' : 'fa-toggle-off'}`} />
        </button>

        {/* Notifications Dropdown */}
        <div className="dropdown" ref={notifRef}>
          <button className="topbar__icon-btn" id="notificationBtn" aria-label="Notifications" title="Notifications" onClick={() => { setNotifOpen(v => !v); setUserOpen(false); setChatOpen(false); }}>
            <i className="fas fa-bell" />
            {unread > 0 && <span className="notification-dot" id="notifBadgeDot" />}
          </button>
          <div className={`dropdown__menu dropdown__menu--panel ${notifOpen ? 'active' : ''}`} id="notificationDropdown">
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
          <button className="topbar__icon-btn topbar__user-btn" id="userMenuBtn" aria-label="User menu" onClick={() => { setUserOpen(v => !v); setNotifOpen(false); setChatOpen(false); }}>
            {user?.photo
              ? <img src={`/uploads/photos/${user.photo}`} alt="avatar" style={{ width: 28, height: 28, borderRadius: '50%', objectFit: 'cover' }} />
              : <span style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--color-primary)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.7rem', fontWeight: 700 }}>{userInitials}</span>
            }
            <span className="topbar__user-name">{user?.first_name}</span>
            <i className="fas fa-chevron-down topbar__user-caret" />
          </button>
          <div className={`dropdown__menu user-profile-dropdown ${userOpen ? 'active' : ''}`} id="userMenuDropdown">
            {/* Profile Header */}
            <div className="user-profile-dropdown__header">
              <div className="user-profile-dropdown__avatar">
                {user?.photo
                  ? <img src={`/uploads/photos/${user.photo}`} alt="avatar" />
                  : <span>{userInitials}</span>
                }
              </div>
              <div className="user-profile-dropdown__name">
                {user?.first_name} {user?.last_name}
              </div>
            </div>

            {/* Menu Items */}
            <div className="user-profile-dropdown__menu">
              <Link to={user?.instructor_id ? `/faculty/${user.instructor_id}` : '/settings'} className="user-profile-dropdown__item" onClick={() => setUserOpen(false)}>
                <i className="fas fa-user" /> My Profile
              </Link>
              <Link to="/settings?tab=profile" className="user-profile-dropdown__item" onClick={() => setUserOpen(false)}>
                <i className="fas fa-image" /> Update Photo
              </Link>
              <Link to="/settings?tab=profile" className="user-profile-dropdown__item" onClick={() => setUserOpen(false)}>
                <i className="fas fa-user-cog" /> Account Settings
              </Link>
              <Link to="/settings?tab=security" className="user-profile-dropdown__item" onClick={() => setUserOpen(false)}>
                <i className="fas fa-lock" /> Change Password
              </Link>
            </div>

            {/* Logout */}
            <div className="user-profile-dropdown__footer">
              <button className="user-profile-dropdown__logout" onClick={handleLogout}>
                <i className="fas fa-sign-out-alt" /> Logout
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
