import { useState } from 'react';
import { getInitials } from '../../utils/helpers.js';
import { ROLE_LABELS } from '../../utils/constants.js';
import { useSocket } from '../../contexts/SocketContext.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';

/**
 * ChatInfoPanel
 * Right-hand slide-in panel showing conversation participants and linked proposal.
 * For group chats, admins/coordinators get an "Add People" button.
 */
export default function ChatInfoPanel({ conversation, participants, onClose, onAddParticipants, allUsers = [] }) {
  const { isOnline } = useSocket();
  const { user } = useAuth();
  const canAddPeople = (user?.role === 'admin' || user?.role === 'coordinator')
    && conversation?.type === 'proposal_group';

  // ── Add People picker state ──────────────────────────────────────────────
  const [showPicker,     setShowPicker]     = useState(false);
  const [pickerSearch,   setPickerSearch]   = useState('');
  const [pickerSelected, setPickerSelected] = useState(new Set());
  const [adding,         setAdding]         = useState(false);
  const [addError,       setAddError]       = useState('');

  const existingIds = new Set(participants.map(p => p.id));

  const eligibleUsers = allUsers.filter(u =>
    !existingIds.has(u.id) &&
    `${u.first_name} ${u.last_name}`.toLowerCase().includes(pickerSearch.toLowerCase())
  );

  const togglePick = (uid) => {
    setPickerSelected(prev => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  };

  const openPicker = () => {
    setPickerSelected(new Set());
    setPickerSearch('');
    setAddError('');
    setShowPicker(true);
  };

  const confirmAdd = async () => {
    if (pickerSelected.size === 0) return;
    setAdding(true);
    setAddError('');
    try {
      await onAddParticipants(conversation.id, [...pickerSelected]);
      setShowPicker(false);
    } catch (err) {
      setAddError(err?.response?.data?.error || 'Failed to add participants.');
    } finally {
      setAdding(false);
    }
  };

  return (
    <aside className="chat-info">
      {/* Header */}
      <div className="chat-info__header">
        <h3>Info</h3>
        <button onClick={onClose} title="Close info panel" aria-label="Close info panel">
          <i className="fas fa-times" />
        </button>
      </div>

      {/* Participants */}
      <div className="chat-info__section">
        <div className="chat-info__section-title" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span><i className="fas fa-users" /> Participants ({participants.length})</span>
          {canAddPeople && (
            <button
              onClick={openPicker}
              title="Add people to this chat"
              style={{
                background: 'none', border: 'none', cursor: 'pointer',
                color: 'var(--color-primary)', fontSize: 'var(--text-sm)',
                display: 'flex', alignItems: 'center', gap: 4, fontWeight: 600,
                padding: '2px 6px', borderRadius: 'var(--radius-sm)',
              }}
            >
              <i className="fas fa-user-plus" /> Add
            </button>
          )}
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
              <div className="chat-info__part-role">{ROLE_LABELS[p.role] || p.role}</div>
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
            href={`/research/${conversation.proposal_id}`}
            className="chat-info__proposal-link"
          >
            <i className="fas fa-external-link-alt" /> View Proposal
          </a>
        </div>
      )}

      {/* ── Add People picker (inline slide-down) ─────────────────────── */}
      {showPicker && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 1000,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'rgba(0,0,0,0.45)',
        }}>
          <div style={{
            background: 'var(--bg-card)',
            borderRadius: 'var(--radius-lg)',
            boxShadow: 'var(--shadow-xl)',
            width: 380, maxWidth: '92vw',
            display: 'flex', flexDirection: 'column',
            maxHeight: '80vh',
          }}>
            {/* Modal header */}
            <div style={{
              padding: '16px 20px',
              borderBottom: '1px solid var(--border-color)',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            }}>
              <h4 style={{ margin: 0, fontSize: 'var(--text-base)', fontWeight: 700 }}>
                Add People
              </h4>
              <button
                onClick={() => setShowPicker(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 18, color: 'var(--text-muted)' }}
              >
                <i className="fas fa-times" />
              </button>
            </div>

            {/* Search */}
            <div style={{ padding: '12px 20px 8px', borderBottom: '1px solid var(--border-color-subtle)' }}>
              <div style={{ position: 'relative' }}>
                <i className="fas fa-search" style={{
                  position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)',
                  color: 'var(--text-muted)', fontSize: 'var(--text-sm)',
                }} />
                <input
                  autoFocus
                  type="text"
                  className="form-input"
                  placeholder="Search users…"
                  value={pickerSearch}
                  onChange={e => setPickerSearch(e.target.value)}
                  style={{ paddingLeft: 32, height: 36 }}
                />
              </div>
              {pickerSelected.size > 0 && (
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-primary)', fontWeight: 600, marginTop: 6 }}>
                  {pickerSelected.size} selected
                </div>
              )}
            </div>

            {/* User list */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '8px 12px' }}>
              {eligibleUsers.length === 0 ? (
                <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '20px 0', fontSize: 'var(--text-sm)' }}>
                  {pickerSearch ? 'No users found.' : 'All users are already in this chat.'}
                </p>
              ) : eligibleUsers.map(u => {
                const isSelected = pickerSelected.has(u.id);
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => togglePick(u.id)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      width: '100%', padding: '8px 10px',
                      border: '2px solid ' + (isSelected ? 'var(--color-primary)' : 'transparent'),
                      borderRadius: 'var(--radius-md)',
                      background: isSelected ? 'var(--color-primary-light)' : 'transparent',
                      cursor: 'pointer', marginBottom: 2,
                      transition: 'all 0.12s',
                    }}
                  >
                    {/* Avatar */}
                    <div style={{
                      width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
                      background: isSelected ? 'var(--color-primary)' : 'var(--bg-input)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontWeight: 700, fontSize: 'var(--text-sm)',
                      color: isSelected ? '#fff' : 'var(--text-muted)',
                      overflow: 'hidden',
                    }}>
                      {u.photo
                        ? <img src={`/uploads/photos/${u.photo}`} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        : getInitials(u.first_name, u.last_name)}
                    </div>
                    {/* Info */}
                    <div style={{ flex: 1, textAlign: 'left' }}>
                      <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                        {u.first_name} {u.last_name}
                      </div>
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', textTransform: 'capitalize' }}>
                        {ROLE_LABELS[u.role] || u.role}
                      </div>
                    </div>
                    {/* Checkbox */}
                    <div style={{
                      width: 18, height: 18, borderRadius: 4,
                      border: '2px solid ' + (isSelected ? 'var(--color-primary)' : 'var(--border-color)'),
                      background: isSelected ? 'var(--color-primary)' : 'transparent',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                    }}>
                      {isSelected && <i className="fas fa-check" style={{ fontSize: 10, color: '#fff' }} />}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Error */}
            {addError && (
              <div style={{ padding: '0 20px 8px', fontSize: 'var(--text-sm)', color: 'var(--color-danger)' }}>
                <i className="fas fa-exclamation-circle" /> {addError}
              </div>
            )}

            {/* Footer */}
            <div style={{
              padding: '12px 20px',
              borderTop: '1px solid var(--border-color)',
              display: 'flex', gap: 8, justifyContent: 'flex-end',
            }}>
              <button className="btn btn--ghost btn--sm" onClick={() => setShowPicker(false)}>
                Cancel
              </button>
              <button
                className="btn btn--primary btn--sm"
                onClick={confirmAdd}
                disabled={adding || pickerSelected.size === 0}
              >
                {adding
                  ? <><i className="fas fa-circle-notch fa-spin" /> Adding…</>
                  : <><i className="fas fa-user-plus" /> Add {pickerSelected.size > 0 ? `(${pickerSelected.size})` : ''}</>}
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
