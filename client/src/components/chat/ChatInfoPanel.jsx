import { getInitials } from '../../utils/helpers.js';
import { useSocket } from '../../contexts/SocketContext.jsx';

/**
 * ChatInfoPanel
 * Right-hand slide-in panel showing conversation participants and linked proposal.
 */
export default function ChatInfoPanel({ conversation, participants, onClose }) {
  const { isOnline } = useSocket();

  return (
    <aside className="chat-info">
      {/* Header */}
      <div className="chat-info__header">
        <h3>Info</h3>
        <button onClick={onClose} title="Close info panel">
          <i className="fas fa-times" />
        </button>
      </div>

      {/* Participants */}
      <div className="chat-info__section">
        <div className="chat-info__section-title">
          <i className="fas fa-users" /> Participants ({participants.length})
        </div>

        {participants.map((p) => (
          <div key={p.id} className="chat-info__participant">
            <div className="chat-info__part-avatar-wrap">
              {p.photo ? (
                <img src={`/uploads/photos/${p.photo}`} alt="" className="chat-info__part-avatar" />
              ) : (
                <div className="chat-info__part-avatar chat-info__part-avatar--placeholder">
                  {getInitials(p.first_name, p.last_name)}
                </div>
              )}
              <span className={`chat-info__online-dot ${isOnline(p.id) ? 'online' : ''}`} />
            </div>

            <div className="chat-info__part-info">
              <div className="chat-info__part-name">{p.first_name} {p.last_name}</div>
              <div className="chat-info__part-role">{p.role}</div>
            </div>

            {isOnline(p.id) && <span className="chat-info__part-status">Online</span>}
          </div>
        ))}
      </div>

      {/* Linked proposal */}
      {conversation.proposal_id && (
        <div className="chat-info__section">
          <div className="chat-info__section-title">
            <i className="fas fa-file-alt" /> Linked Proposal
          </div>
          <a
            href={`/proposals/${conversation.proposal_id}`}
            className="chat-info__proposal-link"
          >
            <i className="fas fa-external-link-alt" /> View Proposal
          </a>
        </div>
      )}
    </aside>
  );
}
