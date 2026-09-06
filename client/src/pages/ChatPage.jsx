import { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSocket } from '../contexts/SocketContext.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { chatApi } from '../api/chatApi';
import ChatBubble from '../components/ui/ChatBubble.jsx';
import ChatConversationList from '../components/chat/ChatConversationList.jsx';
import ChatInfoPanel from '../components/chat/ChatInfoPanel.jsx';
import NewChatModal from '../components/chat/NewChatModal.jsx';
import { ChatMessagesSkeleton } from '../components/ui/Skeleton.jsx';
import './chat.css';

/* ── Utility: group messages by date with separator labels ── */
function formatDate(dateStr) {
  const d = new Date(dateStr);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
}

function groupByDate(messages) {
  const groups = [];
  let currentDate = null;
  messages.forEach((msg) => {
    const d = new Date(msg.created_at).toDateString();
    if (d !== currentDate) {
      groups.push({ type: 'date', label: formatDate(msg.created_at), id: d });
      currentDate = d;
    }
    groups.push({ type: 'message', ...msg });
  });
  return groups;
}

/* ── Main Page ── */
export default function ChatPage() {
  const { user } = useAuth();
  const { socketRef, connected, setActiveConversationId } = useSocket();
  const [searchParams, setSearchParams] = useSearchParams();

  // ── Conversations & selection
  const [conversations, setConversations] = useState([]);
  const [selectedConv, setSelectedConv] = useState(null);
  const [convSearch, setConvSearch] = useState('');
  const [convLoading, setConvLoading] = useState(true);
  // True while a ?conversation=:id in the URL hasn't been resolved yet, so the
  // "Select a conversation" empty state doesn't flash before it opens.
  const [resolvingDeepLink, setResolvingDeepLink] = useState(
    () => !!parseInt(new URLSearchParams(window.location.search).get('conversation'), 10)
  );

  // ── Messages
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [typingUsers, setTypingUsers] = useState([]);

  // ── Composer
  const [text, setText] = useState('');
  const [files, setFiles] = useState([]);
  const [dragging, setDragging] = useState(false);

  // ── Panels
  const [participants, setParticipants] = useState([]);
  const [showInfo, setShowInfo] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);
  const [allUsers, setAllUsers] = useState([]);
  const [searchUsers, setSearchUsers] = useState('');

  // ── Refs
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const typingTimerRef = useRef(null);
  const scrollableRef = useRef(null);
  const selectedConvRef = useRef(null); // always-current ref for socket handlers
  // Id of the conversation `openConversation` was last asked to open, set
  // synchronously (before any await) the instant it's called — from any
  // caller (sidebar click, this deep link, the New Chat modal). Lets the
  // deep-link effect below tell "already opening/open" from "genuinely a
  // different target" without waiting on `selectedConv` state to catch up,
  // which React Strict Mode's double-invoked mount effect otherwise races.
  const openingIdRef = useRef(null);

  /* ── Load conversation list ────────────────────────────────────── */
  const loadConversations = useCallback(async () => {
    setConvLoading(true);
    try {
      const { data } = await chatApi.conversations();
      setConversations(data.conversations || []);
      return data.conversations || [];
    } catch { return []; } finally {
      setConvLoading(false);
    }
  }, []);

  useEffect(() => {
    // If there's a deep-link target, the deep-link effect below handles loading
    const targetId = parseInt(new URLSearchParams(window.location.search).get('conversation'), 10);
    if (!targetId) loadConversations();
  }, [loadConversations]);

  /* ── Deep-link: the only place that calls openConversation, reacting to
     the URL's ?conversation=:id (set here on mount/back-forward/an
     external link, or by `selectConversation` for every in-page pick —
     see the comment above it). Guarded against `openingIdRef` rather than
     `selectedConv` state because, in dev, Strict Mode double-invokes this
     effect on mount before state from the first pass has committed; the
     ref updates synchronously, so the second invocation sees it. */
  useEffect(() => {
    const targetId = parseInt(searchParams.get('conversation'), 10);
    if (!targetId || targetId === openingIdRef.current) return;

    const already = conversations.find((c) => c.id === targetId);
    if (already) { openConversation(already); setResolvingDeepLink(false); return; }

    // Not loaded yet (first mount, or a conversation not yet in the list)
    openingIdRef.current = targetId;
    loadConversations().then((convList) => {
      const conv = convList.find((c) => c.id === targetId);
      if (conv) openConversation(conv);
      setResolvingDeepLink(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);


  /* ── Load users for new-chat dialog ───────────────────────────── */
  const loadUsers = useCallback(async () => {
    try {
      const { data } = await chatApi.users();
      setAllUsers(data.users || []);
    } catch { /* silent */ }
  }, []);

  useEffect(() => { if (showNewChat) loadUsers(); }, [showNewChat, loadUsers]);
  // Also load users when info panel opens (needed for Add People picker)
  useEffect(() => { if (showInfo && allUsers.length === 0) loadUsers(); }, [showInfo, allUsers.length, loadUsers]);

  /* ── Open conversation ─────────────────────────────────────────── */
  const openConversation = useCallback(async (conv) => {
    openingIdRef.current = conv.id;
    setSelectedConv(conv);
    setMessages([]);
    setParticipants([]);
    setTypingUsers([]);
    setHasMore(false);
    setLoading(true);

    try {
      const [msgRes, partRes] = await Promise.all([
        chatApi.messages(conv.id),
        chatApi.participants(conv.id),
      ]);
      setMessages(msgRes.data.messages || []);
      setHasMore(msgRes.data.hasMore || false);
      setParticipants(partRes.data.participants || []);

      chatApi.markRead(conv.id).catch(() => { });
      setConversations((prev) =>
        prev.map((c) => (c.id === conv.id ? { ...c, unread_count: 0 } : c))
      );
      window.dispatchEvent(new CustomEvent('rmeims:chat-read', { detail: { conversationId: conv.id } }));

      const socket = socketRef.current;
      if (socket) {
        socket.emit('join_conversation', { conversationId: conv.id });
        socket.emit('mark_read', { conversationId: conv.id });
      }
      // Register the active room so SocketContext can rejoin after a reconnect
      setActiveConversationId(conv.id);
    } catch (err) {
      console.error('[Chat] openConversation error:', err?.response?.data || err?.message || err);
    } finally {
      setLoading(false);
    }
  }, [socketRef, setActiveConversationId]);

  // Keep ref in sync with state (for stale-closure-safe socket handlers)
  useEffect(() => { selectedConvRef.current = selectedConv; }, [selectedConv]);

  // Deregister room membership when the chat page unmounts
  useEffect(() => () => setActiveConversationId(null), [setActiveConversationId]);

  /* ── Select a conversation (sidebar click, New Chat, topbar/faculty deep
     link) ───────────────────────────────────────────────────────────────
     The URL's `?conversation=` param is the single source of truth for
     which conversation is open; this is the only thing any click handler
     does. The deep-link effect below is the *only* place that reacts to
     that param and calls openConversation — previously, selecting a
     conversation called openConversation() directly AND updated the URL,
     and a separate effect also opened conversations from the URL, so the
     two effects fed each other: opening one conversation updated the URL,
     which the other effect saw as "a new target" and opened again, which
     updated the URL again, ad infinitum (visible as the message pane
     flickering between conversations and, under load, a barrage of
     duplicate requests). Routing everything through the URL removes the
     second writer, so there's nothing left to loop with. */
  const selectConversation = (conv) => setSearchParams({ conversation: String(conv.id) });

  /* ── Load older messages (scroll up) ──────────────────────────── */
  const loadMore = useCallback(async () => {
    if (!selectedConv || !hasMore || loadingMore || messages.length === 0) return;
    setLoadingMore(true);
    const oldestId = messages[0]?.id;
    const prevScrollHeight = scrollableRef.current?.scrollHeight;
    try {
      const { data } = await chatApi.messages(selectedConv.id, oldestId);
      setMessages((prev) => [...(data.messages || []), ...prev]);
      setHasMore(data.hasMore || false);
      requestAnimationFrame(() => {
        if (scrollableRef.current) {
          scrollableRef.current.scrollTop = scrollableRef.current.scrollHeight - prevScrollHeight;
        }
      });
    } catch { /* silent */ } finally {
      setLoadingMore(false);
    }
  }, [selectedConv, hasMore, loadingMore, messages]);

  const handleScroll = useCallback(() => {
    if (scrollableRef.current?.scrollTop === 0 && hasMore) loadMore();
  }, [hasMore, loadMore]);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]); // eslint-disable-line

  /* ── Socket events ─────────────────────────────────────────────── */
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket) return;

    const onNewMessage = (msg) => {
      // Use ref so we always get the current selectedConv (avoids stale closure)
      const activeConv = selectedConvRef.current;

      setConversations((prev) => {
        const updated = prev.map((c) => {
          if (c.id !== msg.conversation_id) return c;
          const isActive = activeConv?.id === msg.conversation_id;
          return {
            ...c,
            last_message: msg.content,
            last_message_at: msg.created_at,
            unread_count: isActive ? 0 : (c.unread_count || 0) + 1,
          };
        });
        return updated.sort(
          (a, b) => new Date(b.last_message_at || b.updated_at) - new Date(a.last_message_at || a.updated_at)
        );
      });

      if (activeConv?.id === msg.conversation_id) {
        setMessages((prev) => {
          // Deduplicate: if real message already exists, skip
          if (prev.some((m) => m.id === msg.id)) return prev;
          // Replace all optimistic messages with the confirmed one
          return [...prev.filter((m) => !String(m.id).startsWith('opt_')), msg];
        });
        socket.emit('mark_read', { conversationId: msg.conversation_id });
      }
    };

    const onTyping = ({ conversationId, userId: uid, name }) => {
      if (selectedConv?.id !== conversationId) return;
      setTypingUsers((prev) => (prev.some((u) => u.userId === uid) ? prev : [...prev, { userId: uid, name }]));
    };

    const onStopTyping = ({ conversationId, userId: uid }) => {
      if (selectedConv?.id !== conversationId) return;
      setTypingUsers((prev) => prev.filter((u) => u.userId !== uid));
    };

    socket.on('new_message', onNewMessage);
    socket.on('user_typing', onTyping);
    socket.on('user_stop_typing', onStopTyping);
    return () => {
      socket.off('new_message', onNewMessage);
      socket.off('user_typing', onTyping);
      socket.off('user_stop_typing', onStopTyping);
    };
    // `connected` (real state) drives re-binding when the socket (re)connects —
    // socketRef.current is a ref and mutating it would NOT re-run this effect.
  }, [connected, selectedConv]); // eslint-disable-line

  /* ── Send message ──────────────────────────────────────────────── */
  const sendMessage = async () => {
    if ((!text.trim() && files.length === 0) || !selectedConv || sending) return;
    setSending(true);
    const content = text.trim();
    const sentFiles = [...files];
    setText('');
    setFiles([]);

    // Optimistic text bubble
    if (content) {
      setMessages((prev) => [...prev, {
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
        const fd = new FormData();
        fd.append('content', content);
        sentFiles.forEach((f) => fd.append('files', f));
        const { data } = await chatApi.sendMessageWithFiles(selectedConv.id, fd);
        setMessages((prev) => {
          const filtered = prev.filter((m) => !String(m.id).startsWith('opt_'));
          return filtered.some((m) => m.id === data.message?.id)
            ? filtered
            : [...filtered, data.message];
        });
      } else {
        const socket = socketRef.current;
        if (socket) {
          socket.emit('send_message', { conversationId: selectedConv.id, content });
        } else {
          await chatApi.sendMessage(selectedConv.id, content);
        }
      }
    } catch { /* silent */ } finally {
      setSending(false);
    }
  };

  /* ── Typing indicator ──────────────────────────────────────────── */
  const handleInput = (e) => {
    setText(e.target.value);
    const socket = socketRef.current;
    if (selectedConv && socket) {
      socket.emit('typing', { conversationId: selectedConv.id });
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = setTimeout(
        () => socket.emit('stop_typing', { conversationId: selectedConv.id }),
        2000
      );
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };

  /* ── Drag & drop ───────────────────────────────────────────────── */
  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    setFiles((prev) => [...prev, ...[...e.dataTransfer.files]].slice(0, 5));
  };

  /* ── Start direct chat ─────────────────────────────────────────── */
  const startDirectChat = async (targetUser) => {
    try {
      const { data } = await chatApi.startDirect(targetUser.id);
      setShowNewChat(false);
      await loadConversations();
      selectConversation(data.conversation);
    } catch { /* silent */ }
  };

  /* ── Add participants to group chat ────────────────────────────── */
  const handleAddParticipants = useCallback(async (convId, userIds) => {
    const { data } = await chatApi.addParticipants(convId, userIds);
    // Immediately update local participants list — no round-trip refetch
    if (data.added?.length > 0) {
      setParticipants(prev => {
        const existingIds = new Set(prev.map(p => p.id));
        const fresh = data.added.filter(u => !existingIds.has(u.id));
        return [...prev, ...fresh];
      });
    }
  }, []);

  /* ── Render ────────────────────────────────────────────────────── */
  const grouped = groupByDate(messages);

  return (
    <div className={`chat-page${selectedConv ? ' chat-page--thread' : ''}${showInfo ? ' chat-page--info' : ''}`}>

      {/* Sidebar */}
      <ChatConversationList
        conversations={conversations}
        selectedConvId={selectedConv?.id}
        search={convSearch}
        onSearchChange={setConvSearch}
        onSelect={selectConversation}
        onNewChat={() => setShowNewChat(true)}
        loading={convLoading}
      />

      {/* Main message area */}
      <main className="chat-main">
        {!selectedConv ? (
          resolvingDeepLink ? (
            <div className="chat-main__empty">
              <i className="fas fa-circle-notch fa-spin chat-main__empty-icon" />
            </div>
          ) : (
            <div className="chat-main__empty">
              <i className="fas fa-comments chat-main__empty-icon" />
              <h3>Select a conversation</h3>
              <p>Choose a conversation from the left, or start a new one.</p>
              <button className="btn btn--primary" onClick={() => setShowNewChat(true)}>
                <i className="fas fa-edit" /> New Chat
              </button>
            </div>
          )
        ) : (
          <>
            {/* Chat header */}
            <div className="chat-main__header">
              <button
                className="chat-main__back-btn"
                onClick={() => setSelectedConv(null)}
                aria-label="Back to conversations"
              >
                <i className="fas fa-arrow-left" />
              </button>
              <div className="chat-main__header-info">
                <div className="chat-main__header-name">
                  {selectedConv.type === 'proposal_group'
                    ? (selectedConv.name || 'Group Chat')
                    : (selectedConv.other_name || 'Unknown')}
                </div>
              </div>
              <button
                className={`chat-main__info-btn ${showInfo ? 'active' : ''}`}
                onClick={() => setShowInfo((v) => !v)}
                title="View info"
              >
                <i className="fas fa-info-circle" />
              </button>
            </div>

            {/* Messages list */}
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

              {loading && <ChatMessagesSkeleton />}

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
                  <ChatBubble key={item.id} message={item} isMine={isMine} showAvatar={showAvatar} />
                );
              })}

              {typingUsers.length > 0 && (
                <div className="chat-main__typing">
                  <span>{typingUsers.map((u) => u.name).join(', ')} {typingUsers.length === 1 ? 'is' : 'are'} typing</span>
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
                    <button onClick={() => setFiles((prev) => prev.filter((_, j) => j !== i))}>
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
                onChange={(e) => setFiles((prev) => [...prev, ...[...e.target.files]].slice(0, 5))}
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
                {sending
                  ? <i className="fas fa-circle-notch fa-spin" />
                  : <i className="fas fa-paper-plane" />}
              </button>
            </div>
          </>
        )}
      </main>

      {/* Info panel */}
      {selectedConv && showInfo && (
        <ChatInfoPanel
          conversation={selectedConv}
          participants={participants}
          onClose={() => setShowInfo(false)}
          onAddParticipants={handleAddParticipants}
          allUsers={allUsers}
        />
      )}

      {/* New chat modal */}
      {showNewChat && (
        <NewChatModal
          users={allUsers}
          search={searchUsers}
          onSearchChange={setSearchUsers}
          onSelect={startDirectChat}
          onClose={() => setShowNewChat(false)}
        />
      )}
    </div>
  );
}
