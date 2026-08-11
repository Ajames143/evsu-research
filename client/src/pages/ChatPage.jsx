import { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useSocket } from '../contexts/SocketContext.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import api from '../api/axios.js';
import ChatBubble from '../components/ui/ChatBubble.jsx';
import { getInitials } from '../utils/helpers.js';
import './chat.css';

function formatDate(dateStr) {
  const d = new Date(dateStr);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Today';
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
}

function groupByDate(messages) {
  const groups = [];
  let currentDate = null;
  messages.forEach(msg => {
    const d = new Date(msg.created_at).toDateString();
    if (d !== currentDate) { groups.push({ type: 'date', label: formatDate(msg.created_at), id: d }); currentDate = d; }
    groups.push({ type: 'message', ...msg });
  });
  return groups;
}

export default function ChatPage() {
  const { user } = useAuth();
  const { socketRef, isOnline } = useSocket();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  // ── State ─────────────────────────────────────────────────────────────────
  const [conversations, setConversations] = useState([]);
  const [selectedConv, setSelectedConv]   = useState(null);
  const [messages, setMessages]           = useState([]);
  const [participants, setParticipants]   = useState([]);
  const [text, setText]                   = useState('');
  const [files, setFiles]                 = useState([]);
  const [loading, setLoading]             = useState(false);
  const [sending, setSending]             = useState(false);
  const [loadingMore, setLoadingMore]     = useState(false);
  const [hasMore, setHasMore]             = useState(false);
  const [typingUsers, setTypingUsers]     = useState([]);
  const [showInfo, setShowInfo]           = useState(false);
  const [showNewChat, setShowNewChat]     = useState(false);
  const [allUsers, setAllUsers]           = useState([]);
  const [searchUsers, setSearchUsers]     = useState('');
  const [convSearch, setConvSearch]       = useState('');
  const [dragging, setDragging]           = useState(false);

  const messagesEndRef  = useRef(null);
  const messagesTopRef  = useRef(null);
  const fileInputRef    = useRef(null);
  const typingTimerRef  = useRef(null);
  const scrollableRef   = useRef(null);

  // ── Load conversations list ───────────────────────────────────────────────
  const loadConversations = useCallback(async () => {
    try {
      const { data } = await api.get('/chat/conversations');
      setConversations(data.conversations || []);
      return data.conversations || [];
    } catch { return []; }
  }, []);

  useEffect(() => { loadConversations(); }, [loadConversations]);

  // ── Deep-link: auto-open ?conversation=:id on mount ──────────────────────
  const deepLinked = useRef(false);
  useEffect(() => {
    if (deepLinked.current) return;
    const targetId = parseInt(searchParams.get('conversation'), 10);
    if (!targetId) return;
    deepLinked.current = true;
    // Wait for conversations to be loaded (simple poll with timeout)
    let tries = 0;
    const interval = setInterval(() => {
      tries++;
      setConversations(prev => {
        const conv = prev.find(c => c.id === targetId);
        if (conv) {
          clearInterval(interval);
          openConversation(conv);
        } else if (tries > 20) {
          clearInterval(interval); // give up after 2 s
        }
        return prev;
      });
    }, 100);
    return () => clearInterval(interval);
  // openConversation is stable (useCallback), searchParams intentionally once
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Load users for new chat dialog ───────────────────────────────────────
  const loadUsers = useCallback(async () => {
    try {
      const { data } = await api.get('/chat/users');
      setAllUsers(data.users || []);
    } catch { /* silent */ }
  }, []);

  useEffect(() => { if (showNewChat) loadUsers(); }, [showNewChat, loadUsers]);

  // ── Open a conversation ───────────────────────────────────────────────────
  const openConversation = useCallback(async (conv) => {
    setSelectedConv(conv);
    setMessages([]);
    setParticipants([]);
    setTypingUsers([]);
    setHasMore(false);
    setLoading(true);

    try {
      const [msgRes, partRes] = await Promise.all([
        api.get(`/chat/conversations/${conv.id}/messages?limit=30`),
        api.get(`/chat/conversations/${conv.id}/participants`),
      ]);
      setMessages(msgRes.data.messages || []);
      setHasMore(msgRes.data.hasMore || false);
      setParticipants(partRes.data.participants || []);

      // Mark as read
      await api.patch(`/chat/conversations/${conv.id}/read`);
      setConversations(prev => prev.map(c =>
        c.id === conv.id ? { ...c, unread_count: 0 } : c
      ));

      // Join socket room
      const socket = socketRef.current;
      if (socket) {
        socket.emit('join_conversation', { conversationId: conv.id });
        socket.emit('mark_read', { conversationId: conv.id });
      }
    } catch { /* silent */ } finally {
      setLoading(false);
    }
  }, [socketRef]);

  // Update URL when a conversation is opened (for bookmarking/back-nav)
  useEffect(() => {
    if (selectedConv) {
      setSearchParams({ conversation: selectedConv.id }, { replace: true });
    }
  }, [selectedConv, setSearchParams]);

  // ── Load older messages (infinite scroll up) ──────────────────────────────
  const loadMore = useCallback(async () => {
    if (!selectedConv || !hasMore || loadingMore || messages.length === 0) return;
    setLoadingMore(true);
    const oldestId = messages[0]?.id;
    const prevScrollHeight = scrollableRef.current?.scrollHeight;
    try {
      const { data } = await api.get(
        `/chat/conversations/${selectedConv.id}/messages?limit=30&before=${oldestId}`
      );
      const older = data.messages || [];
      setMessages(prev => [...older, ...prev]);
      setHasMore(data.hasMore || false);
      // Restore scroll position after prepending
      requestAnimationFrame(() => {
        if (scrollableRef.current) {
          const newHeight = scrollableRef.current.scrollHeight;
          scrollableRef.current.scrollTop = newHeight - prevScrollHeight;
        }
      });
    } catch { /* silent */ } finally {
      setLoadingMore(false);
    }
  }, [selectedConv, hasMore, loadingMore, messages]);

  // Detect scroll to top to load more
  const handleScroll = useCallback(() => {
    if (scrollableRef.current?.scrollTop === 0 && hasMore) loadMore();
  }, [hasMore, loadMore]);

  // Auto-scroll on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]); // eslint-disable-line

  // ── Socket events ─────────────────────────────────────────────────────────
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket) return;

    const onNewMessage = (msg) => {
      // Update conversation list
      setConversations(prev => {
        const updated = prev.map(c => {
          if (c.id !== msg.conversation_id) return c;
          const isActive = selectedConv?.id === msg.conversation_id;
          return { ...c, last_message: msg.content, last_message_at: msg.created_at,
            unread_count: isActive ? 0 : (c.unread_count || 0) + 1 };
        });
        return updated.sort((a, b) =>
          new Date(b.last_message_at || b.updated_at) - new Date(a.last_message_at || a.updated_at)
        );
      });

      if (selectedConv?.id === msg.conversation_id) {
        // Avoid duplicate from optimistic update
        setMessages(prev => {
          const exists = prev.some(m => m.id === msg.id);
          if (exists) return prev;
          // Replace optimistic message if it was from me
          const filtered = prev.filter(m => !String(m.id).startsWith('opt_'));
          return [...filtered, msg];
        });
        socket.emit('mark_read', { conversationId: msg.conversation_id });
      }
    };

    const onTyping = ({ conversationId, name }) => {
      if (selectedConv?.id !== conversationId) return;
      setTypingUsers(prev => prev.includes(name) ? prev : [...prev, name]);
    };

    const onStopTyping = ({ conversationId }) => {
      if (selectedConv?.id !== conversationId) return;
      setTypingUsers([]);
    };

    socket.on('new_message', onNewMessage);
    socket.on('user_typing', onTyping);
    socket.on('user_stop_typing', onStopTyping);

    return () => {
      socket.off('new_message', onNewMessage);
      socket.off('user_typing', onTyping);
      socket.off('user_stop_typing', onStopTyping);
    };
  }, [socketRef.current, selectedConv]); // eslint-disable-line

  // ── Send message ──────────────────────────────────────────────────────────
  const sendMessage = async () => {
    if ((!text.trim() && files.length === 0) || !selectedConv || sending) return;
    setSending(true);

    const content = text.trim();
    setText('');
    const sentFiles = [...files];
    setFiles([]);

    // Optimistic UI (text only; files confirmed after upload)
    if (content) {
      setMessages(prev => [...prev, {
        id: `opt_${Date.now()}`,
        conversation_id: selectedConv.id,
        sender_id: user.id,
        content,
        created_at: new Date().toISOString(),
        first_name: user.first_name,
        last_name: user.last_name,
        photo: user.photo,
        attachments: [],
      }]);
    }

    try {
      if (sentFiles.length > 0) {
        // Use FormData for file uploads
        const fd = new FormData();
        fd.append('content', content);
        sentFiles.forEach(f => fd.append('files', f));
        const { data } = await api.post(
          `/chat/conversations/${selectedConv.id}/messages`,
          fd,
          { headers: { 'Content-Type': 'multipart/form-data' } }
        );
        // Server will also emit via socket; REST response is confirmation
        setMessages(prev => {
          const filtered = prev.filter(m => !String(m.id).startsWith('opt_'));
          const exists = filtered.some(m => m.id === data.message?.id);
          return exists ? filtered : [...filtered, data.message];
        });
      } else {
        // Pure text — use socket for lowest latency
        const socket = socketRef.current;
        if (socket) {
          socket.emit('send_message', { conversationId: selectedConv.id, content });
        } else {
          await api.post(`/chat/conversations/${selectedConv.id}/messages`, { content });
        }
      }
    } catch { /* silent */ } finally {
      setSending(false);
    }
  };

  // ── Typing indicator ──────────────────────────────────────────────────────
  const handleInput = (e) => {
    setText(e.target.value);
    const socket = socketRef.current;
    if (selectedConv && socket) {
      socket.emit('typing', { conversationId: selectedConv.id });
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = setTimeout(() => {
        socket.emit('stop_typing', { conversationId: selectedConv.id });
      }, 2000);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };

  // ── Drag & drop ───────────────────────────────────────────────────────────
  const handleDrop = (e) => {
    e.preventDefault(); setDragging(false);
    const dropped = [...e.dataTransfer.files];
    setFiles(prev => [...prev, ...dropped].slice(0, 5));
  };

  // ── Start new direct conversation ─────────────────────────────────────────
  const startDirectChat = async (targetUser) => {
    try {
      const { data } = await api.post('/chat/conversations', {
        type: 'direct',
        targetUserId: targetUser.id,
      });
      setShowNewChat(false);
      await loadConversations();
      // Find or use returned conversation
      const conv = data.conversation;
      openConversation({ ...conv, other_name: `${targetUser.first_name} ${targetUser.last_name}` });
    } catch { /* silent */ }
  };

  // ── Filtered conversations ────────────────────────────────────────────────
  const filteredConvs = conversations.filter(c => {
    const name = c.type === 'proposal_group' ? (c.name || 'Group Chat') : (c.other_name || '');
    return name.toLowerCase().includes(convSearch.toLowerCase());
  });

  const filteredUsers = allUsers.filter(u => {
    const name = `${u.first_name} ${u.last_name}`.toLowerCase();
    return name.includes(searchUsers.toLowerCase());
  });

  // ── Helpers ───────────────────────────────────────────────────────────────
  const getConvName = (conv) => conv.type === 'proposal_group' ? (conv.name || 'Group Chat') : (conv.other_name || 'Unknown');
  const getConvPhoto = (conv) => conv.type === 'direct' && conv.other_photo ? `/uploads/photos/${conv.other_photo}` : null;

  const grouped = groupByDate(messages);

  return (
    <div className="chat-page">
      {/* ── Sidebar: Conversation List ─────────────────────────────────── */}
      <aside className="chat-sidebar">
        <div className="chat-sidebar__header">
          <h2 className="chat-sidebar__title">Messages</h2>
          <button
            className="chat-sidebar__new-btn"
            onClick={() => setShowNewChat(true)}
            title="New conversation"
            id="new-chat-btn"
          >
            <i className="fas fa-edit" />
          </button>
        </div>

        <div className="chat-sidebar__search">
          <i className="fas fa-search" />
          <input
            type="text"
            placeholder="Search conversations…"
            value={convSearch}
            onChange={e => setConvSearch(e.target.value)}
            className="chat-sidebar__search-input"
          />
        </div>

        <div className="chat-sidebar__list">
          {filteredConvs.length === 0 && (
            <div className="chat-sidebar__empty">
              <i className="fas fa-comments" />
              <p>{convSearch ? 'No results found.' : 'No conversations yet. Start a new chat!'}</p>
            </div>
          )}
          {filteredConvs.map(conv => (
            <button
              key={conv.id}
              className={`chat-sidebar__conv ${selectedConv?.id === conv.id ? 'active' : ''} ${conv.unread_count > 0 ? 'unread' : ''}`}
              onClick={() => openConversation(conv)}
            >
              <div className="chat-sidebar__conv-avatar-wrap">
                {getConvPhoto(conv) ? (
                  <img src={getConvPhoto(conv)} alt="" className="chat-sidebar__conv-avatar" />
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
              <div className="chat-sidebar__conv-body">
                <div className="chat-sidebar__conv-name">{getConvName(conv)}</div>
                <div className="chat-sidebar__conv-last">
                  {conv.last_message ? (conv.last_message.length > 40 ? conv.last_message.slice(0, 40) + '…' : conv.last_message) : 'No messages yet'}
                </div>
              </div>
              <div className="chat-sidebar__conv-meta">
                {conv.last_message_at && (
                  <span className="chat-sidebar__conv-time">
                    {new Date(conv.last_message_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                )}
                {conv.unread_count > 0 && (
                  <span className="chat-sidebar__unread">{conv.unread_count > 99 ? '99+' : conv.unread_count}</span>
                )}
              </div>
            </button>
          ))}
        </div>
      </aside>

      {/* ── Main: Message Area ─────────────────────────────────────────── */}
      <main className="chat-main">
        {!selectedConv ? (
          <div className="chat-main__empty">
            <i className="fas fa-comments chat-main__empty-icon" />
            <h3>Select a conversation</h3>
            <p>Choose a conversation from the left, or start a new one.</p>
            <button className="btn btn--primary" onClick={() => setShowNewChat(true)}>
              <i className="fas fa-edit" /> New Chat
            </button>
          </div>
        ) : (
          <>
            {/* Chat header */}
            <div className="chat-main__header">
              <div className="chat-main__header-avatar-wrap">
                {getConvPhoto(selectedConv) ? (
                  <img src={getConvPhoto(selectedConv)} alt="" className="chat-main__header-avatar" />
                ) : (
                  <div className="chat-main__header-avatar chat-main__header-avatar--placeholder">
                    {selectedConv.type === 'proposal_group'
                      ? <i className="fas fa-users" />
                      : getInitials(selectedConv.other_name?.split(' ')[0], selectedConv.other_name?.split(' ')[1])}
                  </div>
                )}
                {selectedConv.type === 'direct' && isOnline(selectedConv.other_user_id) && (
                  <span className="chat-main__header-online" />
                )}
              </div>
              <div className="chat-main__header-info">
                <div className="chat-main__header-name">{getConvName(selectedConv)}</div>
                {selectedConv.type === 'direct' && (
                  <div className="chat-main__header-status">
                    {isOnline(selectedConv.other_user_id) ? '● Online' : 'Offline'}
                  </div>
                )}
                {selectedConv.type === 'proposal_group' && (
                  <div className="chat-main__header-status">
                    {participants.length} participant{participants.length !== 1 ? 's' : ''}
                  </div>
                )}
              </div>
              <button
                className={`chat-main__info-btn ${showInfo ? 'active' : ''}`}
                onClick={() => setShowInfo(v => !v)}
                title="View info"
              >
                <i className="fas fa-info-circle" />
              </button>
            </div>

            {/* Messages */}
            <div
              className="chat-main__messages"
              ref={scrollableRef}
              onScroll={handleScroll}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
            >
              {dragging && (
                <div className="chat-main__drop-overlay">
                  <i className="fas fa-cloud-upload-alt" />
                  <p>Drop files to attach</p>
                </div>
              )}
              {loadingMore && (
                <div className="chat-main__load-more">
                  <i className="fas fa-circle-notch fa-spin" /> Loading older messages…
                </div>
              )}
              {hasMore && !loadingMore && (
                <button className="chat-main__load-more-btn" onClick={loadMore}>
                  Load older messages
                </button>
              )}
              {loading && (
                <div className="chat-main__loading">
                  <i className="fas fa-circle-notch fa-spin" />
                </div>
              )}
              {!loading && grouped.map((item, i) => {
                if (item.type === 'date') {
                  return (
                    <div key={item.id} className="chat-main__date-sep">
                      <span>{item.label}</span>
                    </div>
                  );
                }
                const isMine = item.sender_id === user.id;
                const prev = grouped[i - 1];
                const showAvatar = !prev || prev.type === 'date' || prev.sender_id !== item.sender_id;
                return (
                  <ChatBubble
                    key={item.id}
                    message={item}
                    isMine={isMine}
                    showAvatar={showAvatar}
                  />
                );
              })}
              {typingUsers.length > 0 && (
                <div className="chat-main__typing">
                  <span>{typingUsers.join(', ')} {typingUsers.length === 1 ? 'is' : 'are'} typing</span>
                  <span className="chat-main__typing-dots"><span /><span /><span /></span>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* File preview strip */}
            {files.length > 0 && (
              <div className="chat-main__file-preview">
                {files.map((f, i) => (
                  <div key={i} className="chat-main__file-chip">
                    <i className="fas fa-paperclip" />
                    <span>{f.name}</span>
                    <button onClick={() => setFiles(prev => prev.filter((_, j) => j !== i))}>
                      <i className="fas fa-times" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Input bar */}
            <div className="chat-main__input-bar">
              <button
                className="chat-main__attach-btn"
                onClick={() => fileInputRef.current?.click()}
                title="Attach files"
              >
                <i className="fas fa-paperclip" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                style={{ display: 'none' }}
                onChange={(e) => setFiles(prev => [...prev, ...[...e.target.files]].slice(0, 5))}
              />
              <textarea
                className="chat-main__input"
                rows={1}
                placeholder="Type a message… (Enter to send, Shift+Enter for newline)"
                value={text}
                onChange={handleInput}
                onKeyDown={handleKeyDown}
              />
              <button
                className="chat-main__send-btn"
                onClick={sendMessage}
                disabled={(!text.trim() && files.length === 0) || sending}
                id="send-message-btn"
              >
                {sending ? <i className="fas fa-circle-notch fa-spin" /> : <i className="fas fa-paper-plane" />}
              </button>
            </div>
          </>
        )}
      </main>

      {/* ── Info Panel ────────────────────────────────────────────────── */}
      {selectedConv && showInfo && (
        <aside className="chat-info">
          <div className="chat-info__header">
            <h3>Info</h3>
            <button onClick={() => setShowInfo(false)}><i className="fas fa-times" /></button>
          </div>
          <div className="chat-info__section">
            <div className="chat-info__section-title">
              <i className="fas fa-users" /> Participants ({participants.length})
            </div>
            {participants.map(p => (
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
          {selectedConv.proposal_id && (
            <div className="chat-info__section">
              <div className="chat-info__section-title">
                <i className="fas fa-file-alt" /> Linked Proposal
              </div>
              <a
                href={`/proposals/${selectedConv.proposal_id}`}
                className="chat-info__proposal-link"
              >
                <i className="fas fa-external-link-alt" /> View Proposal
              </a>
            </div>
          )}
        </aside>
      )}

      {/* ── New Chat Modal ─────────────────────────────────────────────── */}
      {showNewChat && (
        <div className="chat-modal-overlay" onClick={() => setShowNewChat(false)}>
          <div className="chat-modal" onClick={e => e.stopPropagation()}>
            <div className="chat-modal__header">
              <h3>New Conversation</h3>
              <button onClick={() => setShowNewChat(false)}><i className="fas fa-times" /></button>
            </div>
            <div className="chat-modal__search">
              <i className="fas fa-search" />
              <input
                type="text"
                placeholder="Search users…"
                value={searchUsers}
                onChange={e => setSearchUsers(e.target.value)}
                autoFocus
              />
            </div>
            <div className="chat-modal__list">
              {filteredUsers.map(u => (
                <button
                  key={u.id}
                  className="chat-modal__user"
                  onClick={() => startDirectChat(u)}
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
                    <div className="chat-modal__user-role">{u.role}</div>
                  </div>
                  {isOnline(u.id) && <span className="chat-modal__online">● Online</span>}
                </button>
              ))}
              {filteredUsers.length === 0 && (
                <div className="chat-modal__empty">No users found.</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
