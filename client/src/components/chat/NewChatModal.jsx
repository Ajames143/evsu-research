import { getInitials } from '../../utils/helpers.js';
import { ROLE_LABELS } from '../../utils/constants.js';
import { useSocket } from '../../contexts/SocketContext.jsx';

/**
 * NewChatModal
 * Modal dialog for starting a new direct conversation.
 * Searches through available users and fires onSelect(user) when one is picked.
 */
export default function NewChatModal({ users, search, onSearchChange, onSelect, onClose }) {
  const { isOnline } = useSocket();

  const filtered = users.filter((u) => {
    const name = `${u.first_name} ${u.last_name}`.toLowerCase();
    return name.includes(search.toLowerCase());
  });

  return (
    <div className="chat-modal-overlay" onClick={onClose}>
      <div className="chat-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="chat-modal__header">
          <h3>New Conversation</h3>
          <button onClick={onClose} title="Close" aria-label="Close dialog">
            <i className="fas fa-times" />
          </button>
        </div>

        {/* Search */}
        <div className="chat-modal__search">
          <i className="fas fa-search" />
          <input
            type="text"
            placeholder="Search users…"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            autoFocus
          />
        </div>

        {/* User list */}
        <div className="chat-modal__list">
          {filtered.map((u) => (
            <button
              key={u.id}
              className="chat-modal__user"
              onClick={() => onSelect(u)}
            >
              {u.photo ? (
                <img src={`/uploads/photos/${u.photo}`} alt="" className="chat-modal__user-avatar" />
              ) : (
                <div className="chat-modal__user-avatar chat-modal__user-avatar--placeholder">
                  {getInitials(u.first_name, u.last_name)}
                </div>
              )}
              <div className="chat-modal__user-info">
                <div className="chat-modal__user-name">{u.first_name} {u.last_name}</div>
                <div className="chat-modal__user-role">{ROLE_LABELS[u.role] || u.role}</div>
              </div>
              {isOnline(u.id) && <span className="chat-modal__online">● Online</span>}
            </button>
          ))}

          {filtered.length === 0 && (
            <div className="chat-modal__empty">No users found.</div>
          )}
        </div>
      </div>
    </div>
  );
}
