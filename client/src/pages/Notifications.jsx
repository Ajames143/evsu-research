import { useFetch } from '../hooks/useFetch.js';
import api          from '../api/axios.js';
import LoadingSpinner from '../components/ui/LoadingSpinner.jsx';

const ICON_COLOR = {
  'fa-check-circle':         'var(--color-success)',
  'fa-times-circle':         'var(--color-danger)',
  'fa-exclamation-triangle': 'var(--color-warning)',
  'fa-info-circle':          'var(--color-info)',
};

export default function Notifications() {
  const { data, loading, error, refetch } = useFetch('/notifications');

  const notifications = data?.notifications || [];
  const unread        = data?.unread        || 0;

  const markRead = async (id) => {
    await api.patch(`/notifications/${id}/read`);
    refetch();
  };

  const markAllRead = async () => {
    await api.patch('/notifications/read-all');
    refetch();
  };

  const deleteNotif = async (id) => {
    await api.delete(`/notifications/${id}`);
    refetch();
  };

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Notifications</h1>
          <p className="content__subtitle">{unread > 0 ? `${unread} unread notification${unread > 1 ? 's' : ''}` : 'All caught up!'}</p>
        </div>
        {unread > 0 && (
          <div className="content__actions">
            <button className="btn btn--ghost btn--sm" onClick={markAllRead}><i className="fas fa-check-double" /> Mark all read</button>
          </div>
        )}
      </div>

      {loading && <LoadingSpinner fullPage />}
      {error   && <div className="alert alert--danger">{error}</div>}

      {!loading && !error && (
        notifications.length === 0
          ? (
            <div className="card" style={{ padding: 'var(--space-12)', textAlign: 'center' }}>
              <i className="fas fa-bell-slash" style={{ fontSize: '3rem', color: 'var(--text-disabled)', display: 'block', marginBottom: 'var(--space-4)' }} />
              <h3>No notifications</h3>
              <p style={{ color: 'var(--text-muted)' }}>You're all caught up!</p>
            </div>
          )
          : (
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              {notifications.map((n, i) => (
                <div key={n.id} style={{
                  display: 'flex', alignItems: 'flex-start', gap: 'var(--space-4)',
                  padding: 'var(--space-4) var(--space-5)',
                  borderBottom: i < notifications.length - 1 ? '1px solid var(--border-color-subtle)' : 'none',
                  background: n.is_read ? 'transparent' : 'var(--color-primary-light)',
                  transition: 'background var(--transition-fast)',
                }}>
                  {/* Icon */}
                  <div style={{ width: 40, height: 40, borderRadius: '50%', background: `${ICON_COLOR[n.icon] || 'var(--color-info)'}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <i className={`fas ${n.icon || 'fa-bell'}`} style={{ color: ICON_COLOR[n.icon] || 'var(--color-info)' }} />
                  </div>

                  {/* Content */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: n.is_read ? 500 : 700, fontSize: 'var(--text-sm)', color: 'var(--text-primary)', marginBottom: 2 }}>{n.title}</div>
                    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', margin: 0 }}>{n.message}</p>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-disabled)', marginTop: 4, display: 'block' }}>{new Date(n.created_at).toLocaleString()}</span>
                  </div>

                  {/* Actions */}
                  <div style={{ display: 'flex', gap: 'var(--space-2)', flexShrink: 0 }}>
                    {!n.is_read && (
                      <button className="btn btn--ghost btn--sm" onClick={() => markRead(n.id)} title="Mark as read">
                        <i className="fas fa-check" />
                      </button>
                    )}
                    <button className="btn btn--ghost btn--sm" onClick={() => deleteNotif(n.id)} title="Delete" style={{ color: 'var(--color-danger)' }}>
                      <i className="fas fa-trash" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
      )}
    </div>
  );
}
