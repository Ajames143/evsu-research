import { useState, useRef, useEffect } from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useSocket } from '../../contexts/SocketContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { notificationsApi } from '../../api/notificationsApi';
import { timeAgo, getInitials } from '../../utils/helpers.js';
import { FEATURES } from '../../config/features.js';
import { ROLE_LABELS } from '../../utils/constants.js';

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
  const [pstTime, setPstTime] = useState('');
  const notifRef = useRef();
  const userRef = useRef();
  const chatRef = useRef();
  const searchRef = useRef();

  // Philippine Standard Time live clock
  useEffect(() => {
    const updateTime = () => {
      try {
        const now = new Date();
        const formatted = new Intl.DateTimeFormat('en-PH', {
          timeZone: 'Asia/Manila',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        }).format(now);
        setPstTime(formatted);
      } catch {
        setPstTime(new Date().toLocaleTimeString());
      }
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  const { data, refetch } = useFetch('/notifications');
  const notifications = (data?.notifications || []).slice(0, 5);
  const unread = data?.unread || 0;

  const { data: chatData, refetch: refetchChat } = useFetch(FEATURES.chat ? '/chat/conversations' : null);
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

  // Escape closes whichever dropdown is open; "/" jumps to the search box
  // (unless the user is already typing somewhere).
  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'Escape') {
        setNotifOpen(false); setUserOpen(false); setChatOpen(false);
        return;
      }
      const t = e.target;
      const typing = t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);

  // A notification in the dropdown opens the record it is about, the same as
  // on the Notifications page, and is marked read on the way.
  const openNotification = async (e, n) => {
    setNotifOpen(false);
    if (!n.link) return; // falls through to the Link's /notifications target
    e.preventDefault();
    if (!n.is_read) {
      try { await notificationsApi.markRead(n.id); refetch(); } catch { /* navigate anyway */ }
    }
    navigate(n.link);
  };

  const submitSearch = () => {
    const q = search.trim();
    if (q) navigate(`/research?search=${encodeURIComponent(q)}`);
  };

  // Keep the dropdown live when a notification arrives over the socket
  useEffect(() => {
    const handler = () => refetch();
    window.addEventListener('rmeims:notification', handler);
    return () => window.removeEventListener('rmeims:notification', handler);
  }, [refetch]);

  // Keep the message badge live when a chat message arrives over the socket
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !FEATURES.chat) return;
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
            ref={searchRef}
            type="search"
            className="topbar__search-input"
            placeholder="Search research…"
            title="Search research (shortcut: /)"
            aria-label="Search research"
            value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') submitSearch();
              if (e.key === 'Escape') { setSearch(''); e.currentTarget.blur(); }
            }}
          />
          {search && (
            <button
              type="button"
              className="topbar__search-clear"
              aria-label="Clear search"
              title="Clear search"
              onClick={() => { setSearch(''); searchRef.current?.focus(); }}
            >
              <i className="fas fa-times" />
            </button>
          )}
        </div>
        <div className="topbar__brand">
          {/*<img src="/evsu-logo.png" alt="EVSU Seal" className="topbar__brand-logo" />
          <span className="topbar__brand-rest">Research Monitoring and Evaluation Information Management System</span>*/}
        </div>
      </div>

      {/* Right */}
      <div className="topbar__right">
        {/* Philippine Standard Time (PST) live clock */}
        <div className="topbar__pst" title="Philippine Standard Time (Republic Act No. 10535)">
          <i className="far fa-clock" />
          <span className="topbar__pst-label">PST:</span>
          <strong className="topbar__pst-val">{pstTime || 'Loading...'}</strong>
        </div>

        {FEATURES.chat && (<>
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
            <div className="topbar-panel__header">
              <strong className="topbar-panel__header-title">
                Messages
                {chatUnread > 0 && (
                  <span className="topbar-panel__header-badge">{chatUnread}</span>
                )}
              </strong>
              <Link to="/chat" className="topbar-panel__link" onClick={() => setChatOpen(false)}>View All</Link>
            </div>

            {/* Conversation List */}
            <div className="notification-list">
              {recentChats.length === 0 ? (
                <div className="topbar-panel__empty">
                  <i className="fas fa-comment-slash topbar-panel__empty-icon" />
                  No one has messaged you yet
                </div>
              ) : recentChats.map(c => {
                const photo = getConvPhoto(c);
                return (
                  <Link
                    key={c.id}
                    to={`/chat?conversation=${c.id}`}
                    className={`notification-item ${c.unread_count > 0 ? 'unread' : ''}`}
                    onClick={() => { setChatOpen(false); markChatRead(c.id); }}
                  >
                    <div className="notification-item__icon topbar-panel__row-icon">
                      {photo
                        ? <img src={photo} alt="" />
                        : (c.type === 'proposal_group' ? <i className="fas fa-users" /> : getInitials(c.other_name?.split(' ')[0], c.other_name?.split(' ')[1]))
                      }
                    </div>
                    <div className="notification-item__content">
                      <div className={`notification-item__title topbar-panel__row-title ${c.unread_count > 0 ? 'topbar-panel__row-title--unread' : ''}`}>{getConvName(c)}</div>
                      <div className="notification-item__message topbar-panel__row-message">{c.last_message}</div>
                    </div>
                    {c.last_message_at && (
                      <div className="notification-item__time topbar-panel__row-time">{timeAgo(c.last_message_at)}</div>
                    )}
                  </Link>
                );
              })}
            </div>

            <div className="topbar-panel__footer">
              <Link to="/chat" className="topbar-panel__footer-link" onClick={() => setChatOpen(false)}>
                Open Messages <i className="fas fa-arrow-right" />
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
        </>)}

        {/* Notifications Dropdown */}
        <div className="dropdown" ref={notifRef}>
          <button className="topbar__icon-btn" id="notificationBtn" aria-label={unread > 0 ? `Notifications (${unread} unread)` : 'Notifications'} aria-haspopup="true" aria-expanded={notifOpen} title="Notifications" onClick={() => { setNotifOpen(v => !v); setUserOpen(false); setChatOpen(false); }}>
            <i className="fas fa-bell" />
            {unread > 0 && <span className="notification-dot" id="notifBadgeDot" />}
          </button>
          <div className={`dropdown__menu dropdown__menu--panel ${notifOpen ? 'active' : ''}`} id="notificationDropdown">
            {/* Header */}
            <div className="topbar-panel__header">
              <strong className="topbar-panel__header-title">
                Notifications
                {unread > 0 && (
                  <span className="topbar-panel__header-badge" id="notifBadgeCount">{unread}</span>
                )}
              </strong>
              <div className="topbar-panel__header-actions">
                {unread > 0 && <a href="#" onClick={markAllRead} className="topbar-panel__mark-read">Mark all read</a>}
                <Link to="/notifications" className="topbar-panel__link" onClick={() => setNotifOpen(false)}>View All</Link>
              </div>
            </div>

            {/* Notification List */}
            <div className="notification-list" id="notifDropdownList">
              {notifications.length === 0 ? (
                <div className="topbar-panel__empty">
                  <i className="fas fa-bell-slash topbar-panel__empty-icon" />
                  No notifications yet
                </div>
              ) : notifications.map(n => {
                const iconStyle = NOTIF_ICON_MAP[n.icon] || { bg: 'var(--color-secondary-light)', color: 'var(--color-secondary-vivid)' };
                return (
                  <Link key={n.id} to={n.link || '/notifications'} className={`notification-item ${n.is_read ? '' : 'unread'}`} onClick={(e) => openNotification(e, n)}>
                    <div className="notification-item__icon" style={{ background: iconStyle.bg, color: iconStyle.color }}>
                      <i className={`fas ${n.icon || 'fa-bell'}`} />
                    </div>
                    <div className="notification-item__content">
                      <div className={`notification-item__title topbar-panel__row-title ${!n.is_read ? 'topbar-panel__row-title--unread' : ''}`}>{n.title}</div>
                      <div className="notification-item__message topbar-panel__row-message">{n.message}</div>
                    </div>
                    <div className="notification-item__time topbar-panel__row-time">{timeAgo(n.created_at)}</div>
                  </Link>
                );
              })}
            </div>

            <div className="topbar-panel__footer">
              <Link to="/notifications" className="topbar-panel__footer-link" onClick={() => setNotifOpen(false)}>
                See all notifications <i className="fas fa-arrow-right" />
              </Link>
            </div>
          </div>
        </div>

        {/* User Menu Dropdown */}
        <div className="dropdown" ref={userRef}>
          <button className="topbar__icon-btn topbar__user-btn" id="userMenuBtn" aria-label="User menu" aria-haspopup="true" aria-expanded={userOpen} onClick={() => { setUserOpen(v => !v); setNotifOpen(false); setChatOpen(false); }}>
            {user?.photo
              ? <img src={`/uploads/photos/${user.photo}`} alt="avatar" className="topbar__user-avatar-img" />
              : <span className="topbar__user-avatar-placeholder">{userInitials}</span>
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
              {user?.role && (
                <div className="user-profile-dropdown__role">{ROLE_LABELS[user.role] || user.role}</div>
              )}
            </div>

            {/* Menu Items */}
            <div className="user-profile-dropdown__menu">
              <Link to={user?.instructor_id ? `/faculty/${user.instructor_id}` : '/settings'} className="user-profile-dropdown__item" onClick={() => setUserOpen(false)}>
                <i className="fas fa-user" /> My Profile
              </Link>
              <Link to="/settings?tab=profile" className="user-profile-dropdown__item" onClick={() => setUserOpen(false)}>
                <i className="fas fa-user-cog" /> Edit Profile &amp; Photo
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
