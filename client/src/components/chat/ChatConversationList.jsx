import { getInitials } from '../../utils/helpers.js';
import { useSocket } from '../../contexts/SocketContext.jsx';
import { ChatConversationSkeleton } from '../ui/Skeleton.jsx';

/**
 * ChatConversationList
 * Renders the sidebar conversation list with search, avatars, unread badges.
 */
export default function ChatConversationList({
  conversations,
  selectedConvId,
  search,
  onSearchChange,
  onSelect,
  onNewChat,
  loading = false,
}) {
  const { isOnline } = useSocket();

  const filtered = conversations.filter((c) => {
    const name = c.type === 'proposal_group' ? (c.name || 'Group Chat') : (c.other_name || '');
    return name.toLowerCase().includes(search.toLowerCase());
  });

  function getConvName(conv) {
    return conv.type === 'proposal_group' ? (conv.name || 'Group Chat') : (conv.other_name || 'Unknown');
  }

  function getConvPhoto(conv) {
    return conv.type === 'direct' && conv.other_photo
      ? `/uploads/photos/${conv.other_photo}`
      : null;
  }

  return (
    <aside className="chat-sidebar">
      {/* Header */}
      <div className="chat-sidebar__header">
        <h2 className="chat-sidebar__title">Messages</h2>
        <button
          className="chat-sidebar__new-btn"
          onClick={onNewChat}
          title="New conversation"
          aria-label="Start a new conversation"
          id="new-chat-btn"
        >
          <i className="fas fa-edit" />
        </button>
      </div>

      {/* Search */}
      <div className="chat-sidebar__search">
        <i className="fas fa-search" />
        <input
          type="text"
          placeholder="Search conversations…"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          className="chat-sidebar__search-input"
        />
      </div>

      {/* List */}
      <div className="chat-sidebar__list">
        {loading && <ChatConversationSkeleton items={7} />}

        {!loading && filtered.length === 0 && (
          <div className="chat-sidebar__empty">
            <i className="fas fa-comments" />
            <p>{search ? 'No results found.' : 'No conversations yet. Start a new chat!'}</p>
          </div>
        )}

        {filtered.map((conv) => {
          const photo = getConvPhoto(conv);
          const isActive = selectedConvId === conv.id;
          const hasUnread = conv.unread_count > 0;

          return (
            <button
              key={conv.id}
              className={`chat-sidebar__conv ${isActive ? 'active' : ''} ${hasUnread ? 'unread' : ''}`}
              onClick={() => onSelect(conv)}
            >
              {/* Avatar */}
              <div className="chat-sidebar__conv-avatar-wrap">
                {photo ? (
                  <img src={photo} alt="" className="chat-sidebar__conv-avatar" />
                ) : (
                  <div className="chat-sidebar__conv-avatar chat-sidebar__conv-avatar--placeholder">
                    {conv.type === 'proposal_group'
                      ? <i className="fas fa-users" style={{ fontSize: '0.85rem' }} />
                      : getInitials(conv.other_name?.split(' ')[0], conv.other_name?.split(' ')[1])}
                  </div>
                )}
                {conv.type === 'direct' && isOnline(conv.other_user_id) && (
                  <span className="chat-sidebar__conv-online" />
                )}
              </div>

              {/* Body */}
              <div className="chat-sidebar__conv-body">
                <div className="chat-sidebar__conv-name">{getConvName(conv)}</div>
                <div className="chat-sidebar__conv-last">
                  {conv.last_message
                    ? (conv.last_message.length > 40 ? conv.last_message.slice(0, 40) + '…' : conv.last_message)
                    : 'No messages yet'}
                </div>
              </div>

              {/* Meta */}
              <div className="chat-sidebar__conv-meta">
                {conv.last_message_at && (
                  <span className="chat-sidebar__conv-time">
                    {new Date(conv.last_message_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                )}
                {hasUnread && (
                  <span className="chat-sidebar__unread">
                    {conv.unread_count > 99 ? '99+' : conv.unread_count}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
