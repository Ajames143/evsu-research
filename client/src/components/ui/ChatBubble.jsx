import { useSocket } from '../../contexts/SocketContext.jsx';
import { getInitials } from '../../utils/helpers.js';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'];

function formatTime(dateStr) {
  const d = new Date(dateStr);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function AttachmentPreview({ attachment }) {
  const isImage = IMAGE_TYPES.includes(attachment.mime_type);
  const url = `/uploads/${attachment.file_path}`;

  if (isImage) {
    return (
      <a href={url} target="_blank" rel="noreferrer" className="chat-bubble__img-link">
        <img src={url} alt={attachment.file_name} className="chat-bubble__img" />
      </a>
    );
  }

  const icon = attachment.mime_type === 'application/pdf' ? 'fa-file-pdf'
    : attachment.mime_type?.includes('word')             ? 'fa-file-word'
    : attachment.mime_type?.includes('sheet') || attachment.mime_type?.includes('excel') ? 'fa-file-excel'
    : 'fa-file';

  const sizeKb = (attachment.file_size / 1024).toFixed(1);

  return (
    <a href={url} download={attachment.file_name} className="chat-bubble__file">
      <i className={`fas ${icon} chat-bubble__file-icon`} />
      <div className="chat-bubble__file-info">
        <span className="chat-bubble__file-name">{attachment.file_name}</span>
        <span className="chat-bubble__file-size">{sizeKb} KB</span>
      </div>
      <i className="fas fa-download chat-bubble__file-dl" />
    </a>
  );
}

/**
 * ChatBubble — renders a single chat message.
 *
 * Props:
 *   message   — message object from DB (sender_id, content, created_at, first_name, last_name, photo, attachments)
 *   isMine    — boolean, true if the logged-in user sent this message
 *   showAvatar — boolean, show sender avatar (false for consecutive messages from same sender)
 */
export default function ChatBubble({ message, isMine, showAvatar = true }) {
  const { isOnline } = useSocket();

  const name   = [message.first_name, message.last_name].filter(Boolean).join(' ') || 'User';
  const online = isOnline(message.sender_id);
  const hasAttachments = message.attachments?.length > 0;
  const hasContent     = message.content?.trim();

  return (
    <div className={`chat-bubble-wrapper ${isMine ? 'mine' : 'theirs'}`}>
      {/* Avatar */}
      {!isMine && showAvatar && (
        <div className="chat-bubble__avatar-wrap">
          {message.photo ? (
            <img
              src={`/uploads/photos/${message.photo}`}
              alt={name}
              className="chat-bubble__avatar"
            />
          ) : (
            <div className="chat-bubble__avatar chat-bubble__avatar--placeholder">
              {getInitials(message.first_name, message.last_name)}
            </div>
          )}
          <span className={`chat-bubble__online-dot ${online ? 'online' : ''}`} />
        </div>
      )}

      {/* Spacer for consecutive messages (no avatar) */}
      {!isMine && !showAvatar && <div className="chat-bubble__avatar-spacer" />}

      <div className="chat-bubble__body">
        {/* Sender name (only for others, first message in a group) */}
        {!isMine && showAvatar && (
          <div className="chat-bubble__sender">{name}</div>
        )}

        {/* Bubble */}
        <div className="chat-bubble__bubble">
          {/* Text content */}
          {hasContent && (
            <p className="chat-bubble__text">{message.content}</p>
          )}

          {/* Attachments */}
          {hasAttachments && (
            <div className="chat-bubble__attachments">
              {message.attachments.map((att, i) => (
                <AttachmentPreview key={i} attachment={att} />
              ))}
            </div>
          )}
        </div>

        {/* Timestamp */}
        <div className="chat-bubble__time">{formatTime(message.created_at)}</div>
      </div>
    </div>
  );
}
