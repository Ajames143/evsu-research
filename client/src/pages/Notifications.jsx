import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useFetch } from '../hooks/useFetch.js';
import { notificationsApi } from '../api/notificationsApi';
import { formatDate } from '../utils/helpers.js';
import { NotificationsSkeleton } from '../components/ui/Skeleton.jsx';
import LoadError from '../components/ui/LoadError.jsx';

const ICON_STYLE = {
  'fa-check-circle':         { bg: 'var(--color-success-light)',  color: 'var(--color-success)'  },
  'fa-times-circle':         { bg: 'var(--color-danger-light)',   color: 'var(--color-danger)'   },
  'fa-exclamation-triangle': { bg: 'var(--color-warning-light)',  color: 'var(--color-warning)'  },
  'fa-info-circle':          { bg: 'var(--color-info-light)',     color: 'var(--color-info)'     },
  'fa-file-alt':             { bg: 'var(--color-primary-light)',  color: 'var(--color-primary)'  },
  'fa-comment':              { bg: 'var(--color-info-light)',     color: 'var(--color-info)'     },
  'fa-clipboard-check':      { bg: 'var(--color-accent-light)',   color: 'var(--color-accent)'   },
};

export default function Notifications() {
  const { data, loading, error, refetch } = useFetch('/notifications');
  const navigate = useNavigate();

  const notifications = data?.notifications || [];
  const unread        = data?.unread        || 0;

  // Keep the list live when a notification arrives over the socket
  useEffect(() => {
    window.addEventListener('rmeims:notification', refetch);
    return () => window.removeEventListener('rmeims:notification', refetch);
  }, [refetch]);

  const markRead = async (id) => {
    try {
      await notificationsApi.markRead(id);
      refetch();
    } catch { /* transient failure — the item just stays marked unread */ }
  };

  const markAllRead = async () => {
    try {
      await notificationsApi.markAllRead();
      refetch();
    } catch { /* transient failure — user can retry */ }
  };

  // Notifications have always carried a `link` to the record they are about;
  // nothing rendered it, so every one of them was a dead end. Opening a
  // notification marks it read and navigates in one step.
  const open = async (n) => {
    if (!n.link) return;
    if (!n.is_read) {
      try { await notificationsApi.markRead(n.id); } catch { /* navigate anyway */ }
    }
    navigate(n.link);
  };

  const deleteNotif = async (id) => {
    try {
      await notificationsApi.remove(id);
      refetch();
    } catch { /* transient failure — item stays in the list */ }
  };

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Notifications</h1>
          <p className="content__subtitle">
            {unread > 0 ? `${unread} unread notification${unread > 1 ? 's' : ''}` : 'All caught up!'}
          </p>
        </div>
        {unread > 0 && (
          <div className="content__actions">
            <button className="btn btn--ghost btn--sm" onClick={markAllRead}>
              <i className="fas fa-check-double" /> Mark all read
            </button>
          </div>
        )}
      </div>

      {loading && <NotificationsSkeleton />}
      {error   && <LoadError message={error} onRetry={refetch} />}

      {!loading && !error && (
        notifications.length === 0
          ? (
            <div className="card">
              <div className="empty-state">
                <i className="fas fa-bell-slash empty-state__icon" />
                <h3 className="empty-state__title">No notifications</h3>
                <p className="empty-state__body">You're all caught up! We'll let you know when something needs your attention.</p>
              </div>
            </div>
          )
          : (
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              {notifications.map((n) => {
                const iconStyle = ICON_STYLE[n.icon] || { bg: 'var(--color-secondary-light)', color: 'var(--color-secondary-vivid)' };
                const clickable = Boolean(n.link);
                return (
                  <div
                    key={n.id}
                    className={`notif-item${n.is_read ? '' : ' notif-item--unread'}${clickable ? ' notif-item--clickable' : ''}`}
                  >
                    {/* Icon */}
                    <div
                      className="notif-item__icon"
                      style={{ background: iconStyle.bg, color: iconStyle.color }}
                    >
                      <i className={`fas ${n.icon || 'fa-bell'}`} />
                    </div>

                    {/* Content — the whole block is the target when there's a link */}
                    {clickable ? (
                      <button
                        type="button"
                        className="notif-item__content notif-item__content--button"
                        onClick={() => open(n)}
                      >
                        <div className="notif-item__title">{n.title}</div>
                        <p className="notif-item__message">{n.message}</p>
                        <span className="notif-item__time">{formatDate(n.created_at)}</span>
                      </button>
                    ) : (
                      <div className="notif-item__content">
                        <div className="notif-item__title">{n.title}</div>
                        <p className="notif-item__message">{n.message}</p>
                        <span className="notif-item__time">{formatDate(n.created_at)}</span>
                      </div>
                    )}

                    {/* Actions */}
                    <div className="notif-item__actions">
                      {!n.is_read && (
                        <button
                          className="btn btn--ghost btn--sm"
                          onClick={() => markRead(n.id)}
                          title="Mark as read"
                          aria-label={`Mark "${n.title}" as read`}
                        >
                          <i className="fas fa-check" />
                        </button>
                      )}
                      <button
                        className="btn btn--ghost btn--sm"
                        onClick={() => deleteNotif(n.id)}
                        title="Delete"
                        aria-label={`Delete "${n.title}"`}
                        style={{ color: 'var(--color-danger)' }}
                      >
                        <i className="fas fa-trash" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
      )}
    </div>
  );
}
