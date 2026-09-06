import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useSocket } from '../../contexts/SocketContext.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { chatApi } from '../../api/chatApi';
import { getInitials } from '../../utils/helpers.js';

function formatTime(dateStr) {
  const d = new Date(dateStr);
  const now = new Date();
  const diff = now - d;
  if (diff < 60000) return 'now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

// ── Draggable bubble position ─────────────────────────────────────────────
const FAB_SIZE = 56;
const EDGE_MARGIN = 12;
const POS_STORAGE_KEY = 'rmeims_chat_widget_pos';
const CHAT_BUBBLE_KEY = 'rmeims_chat_bubble_visible';
const CHAT_BUBBLE_EVENT = 'rmeims:chat-bubble-toggle';

/* The area the bubble may occupy in the current viewport. */
function dragBounds() {
  return {
    minX: EDGE_MARGIN,
    minY: EDGE_MARGIN,
    maxX: Math.max(window.innerWidth  - FAB_SIZE - EDGE_MARGIN, EDGE_MARGIN),
    maxY: Math.max(window.innerHeight - FAB_SIZE - EDGE_MARGIN, EDGE_MARGIN),
  };
}

function clampPos({ x, y }) {
  const b = dragBounds();
  return {
    x: Math.min(Math.max(x, b.minX), b.maxX),
    y: Math.min(Math.max(y, b.minY), b.maxY),
  };
}

/* The dragged spot is remembered as a 0–1 fraction of the free area rather than
   as raw pixels, so the bubble keeps the same relative corner on every screen
   size instead of landing in the middle of the page on smaller viewports. */
function toRatio({ x, y }) {
  const b = dragBounds();
  const rangeX = b.maxX - b.minX;
  const rangeY = b.maxY - b.minY;
  return {
    rx: rangeX > 0 ? (x - b.minX) / rangeX : 1,
    ry: rangeY > 0 ? (y - b.minY) / rangeY : 1,
  };
}

function fromRatio({ rx, ry }) {
  const b = dragBounds();
  return clampPos({
    x: b.minX + rx * (b.maxX - b.minX),
    y: b.minY + ry * (b.maxY - b.minY),
  });
}

function loadStoredRatio() {
  try {
    const raw = localStorage.getItem(POS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.rx === 'number' && typeof parsed?.ry === 'number') {
      return { rx: Math.min(Math.max(parsed.rx, 0), 1), ry: Math.min(Math.max(parsed.ry, 0), 1) };
    }
    // Migrate positions saved by the older pixel-based format
    if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
      return toRatio(clampPos(parsed));
    }
    return null;
  } catch { return null; }
}

/**
 * ChatWidget — floating chat button on the bottom-right.
 * Shows unread badge + a mini chat panel with conversation list & quick reply.
 */
export default function ChatWidget() {
  const { user } = useAuth();
  const { socketRef, connected, isOnline, setActiveConversationId } = useSocket();
  const navigate = useNavigate();
  const location = useLocation();
  const onChatPage = location.pathname.startsWith('/chat');

  const [bubbleVisible, setBubbleVisible] = useState(() => localStorage.getItem(CHAT_BUBBLE_KEY) !== 'off');
  const [open, setOpen] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [selected, setSelected] = useState(null);    // Selected conversation
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [totalUnread, setTotalUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const typingTimerRef = useRef(null);
  const [typingUsers, setTypingUsers] = useState([]);

  // ── Draggable bubble ────────────────────────────────────────────────────
  // pos === null means "use the default bottom-right CSS corner" (nothing
  // dragged yet, or the user hasn't customized a position this session).
  const ratioRef = useRef(loadStoredRatio());
  const [pos, setPos] = useState(() => (ratioRef.current ? fromRatio(ratioRef.current) : null));
  const fabRef = useRef(null);
  const drag = useRef({ active: false, moved: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const handlePointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return; // left click / primary touch only
    const rect = fabRef.current.getBoundingClientRect();
    drag.current = {
      active: true, moved: false,
      startX: e.clientX, startY: e.clientY,
      origX: rect.left, origY: rect.top,
    };
    fabRef.current.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!drag.current.active) return;
    const dx = e.clientX - drag.current.startX;
    const dy = e.clientY - drag.current.startY;
    if (!drag.current.moved && Math.hypot(dx, dy) < 4) return; // ignore tiny jitter — still a click
    drag.current.moved = true;
    setPos(clampPos({ x: drag.current.origX + dx, y: drag.current.origY + dy }));
  };

  const handlePointerUp = (e) => {
    if (!drag.current.active) return;
    drag.current.active = false;
    fabRef.current?.releasePointerCapture?.(e.pointerId);
    if (drag.current.moved) {
      setPos((current) => {
        if (current) {
          ratioRef.current = toRatio(current);
          localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(ratioRef.current));
        }
        return current;
      });
    }
  };

  const handleFabClick = () => {
    // A drag that actually moved the bubble shouldn't also toggle the panel
    if (drag.current.moved) { drag.current.moved = false; return; }
    setOpen((o) => !o);
    if (!open) setSelected(null);
  };

  // Re-derive the bubble's pixel spot from its stored ratio whenever the
  // viewport changes, so it holds the same relative place on any screen size.
  useEffect(() => {
    const onResize = () => {
      if (ratioRef.current) setPos(fromRatio(ratioRef.current));
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  // Which corner the bubble currently occupies, so the panel opens toward
  // the free space instead of running off the edge of the screen.
  const inRightHalf  = pos ? pos.x + FAB_SIZE / 2 > window.innerWidth  / 2 : true;
  const inBottomHalf = pos ? pos.y + FAB_SIZE / 2 > window.innerHeight / 2 : true;

  // ── Load conversations ────────────────────────────────────────────────────
  const loadConversations = useCallback(async () => {
    try {
      const { data } = await chatApi.conversations();
      const convs = data.conversations || [];
      setConversations(convs);
      setTotalUnread(convs.reduce((sum, c) => sum + (c.unread_count || 0), 0));
    } catch { /* silent */ }
  }, []);

  useEffect(() => {
    if (user) loadConversations();
  }, [user, loadConversations]);

  // Reflect the Topbar's on/off toggle without needing a page reload
  useEffect(() => {
    const handler = (e) => setBubbleVisible(e.detail);
    window.addEventListener(CHAT_BUBBLE_EVENT, handler);
    return () => window.removeEventListener(CHAT_BUBBLE_EVENT, handler);
  }, []);

  // ── Socket events ─────────────────────────────────────────────────────────
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket) return;

    const handleNewMessage = (msg) => {
      // Update conversation list
      setConversations(prev => {
        const updated = prev.map(c => {
          if (c.id !== msg.conversation_id) return c;
          const isActive = selected?.id === msg.conversation_id && open;
          return {
            ...c,
            last_message: msg.content,
            last_message_at: msg.created_at,
            unread_count: isActive ? 0 : (c.unread_count || 0) + 1,
          };
        });
        return updated.sort((a, b) =>
          new Date(b.last_message_at || b.updated_at) - new Date(a.last_message_at || a.updated_at)
        );
      });

      // Add to messages if active conversation — with deduplication
      if (selected?.id === msg.conversation_id) {
        setMessages(prev => {
          // Skip if this message ID already exists
          if (prev.some(m => m.id === msg.id)) return prev;
          // Replace all optimistic (opt_) messages with the real confirmed one
          return [...prev.filter(m => !String(m.id).startsWith('opt_')), msg];
        });
        // Mark as read
        socket.emit('mark_read', { conversationId: msg.conversation_id });
      } else {
        setTotalUnread(n => n + 1);
      }
    };

    const handleTyping = ({ conversationId, userId: uid, name }) => {
      if (selected?.id !== conversationId) return;
      setTypingUsers(prev => prev.some(u => u.userId === uid) ? prev : [...prev, { userId: uid, name }]);
    };

    const handleStopTyping = ({ conversationId, userId: uid }) => {
      if (selected?.id !== conversationId) return;
      setTypingUsers(prev => prev.filter(u => u.userId !== uid));
    };

    socket.on('new_message', handleNewMessage);
    socket.on('user_typing', handleTyping);
    socket.on('user_stop_typing', handleStopTyping);

    return () => {
      socket.off('new_message', handleNewMessage);
      socket.off('user_typing', handleTyping);
      socket.off('user_stop_typing', handleStopTyping);
    };
    // `connected` (real state) drives re-binding when the socket (re)connects —
    // socketRef.current is a ref and mutating it would NOT re-run this effect.
  }, [connected, selected, open]); // eslint-disable-line

  // ── Open conversation ──────────────────────────────────────────────────────
  const openConversation = async (conv) => {
    setSelected(conv);
    setMessages([]);
    setTypingUsers([]);
    setLoading(true);
    try {
      const { data } = await chatApi.messages(conv.id);
      setMessages(data.messages || []);
      // Mark as read
      await chatApi.markRead(conv.id);
      setConversations(prev => prev.map(c =>
        c.id === conv.id ? { ...c, unread_count: 0 } : c
      ));
      setTotalUnread(prev => Math.max(0, prev - (conv.unread_count || 0)));
      window.dispatchEvent(new CustomEvent('rmeims:chat-read', { detail: { conversationId: conv.id } }));
      socketRef.current?.emit('join_conversation', { conversationId: conv.id });
      socketRef.current?.emit('mark_read', { conversationId: conv.id });
      // Register the active room so SocketContext can rejoin after a reconnect
      setActiveConversationId(conv.id);
    } catch { /* silent */ } finally {
      setLoading(false);
    }
  };

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Deregister room membership when the widget unmounts
  useEffect(() => () => setActiveConversationId(null), [setActiveConversationId]);

  // ── Send message ──────────────────────────────────────────────────────────
  const sendMessage = async () => {
    if (!text.trim() || !selected || sending) return;
    setSending(true);
    const content = text.trim();
    setText('');
    try {
      // Optimistic UI
      const optimistic = {
        id: `opt_${Date.now()}`,
        conversation_id: selected.id,
        sender_id: user.id,
        content,
        created_at: new Date().toISOString(),
        first_name: user.first_name,
        last_name: user.last_name,
        photo: user.photo,
        attachments: [],
      };
      setMessages(prev => [...prev, optimistic]);

      await chatApi.sendMessage(selected.id, content);
    } catch { /* silent */ } finally {
      setSending(false);
    }
  };

  // ── Typing indicator ──────────────────────────────────────────────────────
  const handleInput = (e) => {
    setText(e.target.value);
    if (selected && socketRef.current) {
      socketRef.current.emit('typing', { conversationId: selected.id });
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = setTimeout(() => {
        socketRef.current?.emit('stop_typing', { conversationId: selected.id });
      }, 2000);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };

  // The full Messages page already shows this exact conversation list and
  // thread — a floating copy of it here just duplicates the topbar's
  // message icon and its own visibility toggle, all doing the same job.
  if (!user || !bubbleVisible || onChatPage) return null;

  const getConvName = (conv) => {
    if (conv.type === 'proposal_group') return conv.name || 'Group Chat';
    return conv.other_name || 'Unknown';
  };

  const getConvPhoto = (conv) => {
    if (conv.type === 'direct' && conv.other_photo)
      return `/uploads/photos/${conv.other_photo}`;
    return null;
  };

  return (
    <div
      className="chat-widget"
      id="chat-widget"
      style={pos ? { left: pos.x, top: pos.y, right: 'auto', bottom: 'auto' } : undefined}
    >
      {/* ── Floating Button (drag to reposition, click to toggle) ── */}
      <button
        ref={fabRef}
        className="chat-widget__fab"
        onClick={handleFabClick}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        aria-label="Toggle chat (drag to move)"
        id="chat-widget-fab"
      >
        <i className={`fas ${open ? 'fa-times' : 'fa-comments'}`} />
        {totalUnread > 0 && (
          <span className="chat-widget__badge">{totalUnread > 99 ? '99+' : totalUnread}</span>
        )}
      </button>

      {/* ── Panel — opens toward whichever screen corner has room ── */}
      {open && (
        <div
          className={`chat-widget__panel ${inBottomHalf ? 'chat-widget__panel--anchor-bottom' : 'chat-widget__panel--anchor-top'} ${inRightHalf ? 'chat-widget__panel--anchor-right' : 'chat-widget__panel--anchor-left'}`}
          id="chat-widget-panel"
        >
          {/* Header */}
          <div className="chat-widget__header">
            {selected ? (
              <>
                <button
                  className="chat-widget__back"
                  onClick={() => setSelected(null)}
                  aria-label="Back to conversations"
                >
                  <i className="fas fa-arrow-left" />
                </button>
                <div className="chat-widget__header-info">
                  <span className="chat-widget__header-name">{getConvName(selected)}</span>
                  {isOnline(selected.other_user_id) && (
                    <span className="chat-widget__online-label">● Online</span>
                  )}
                </div>
              </>
            ) : (
              <>
                <span className="chat-widget__header-name">Messages</span>
              </>
            )}
          </div>

          {/* Conversation list */}
          {!selected && (
            <div className="chat-widget__list">
              {conversations.length === 0 && (
                <div className="chat-widget__empty">No conversations yet.<br />
                  <button className="chat-widget__start-btn" onClick={() => navigate('/chat')}>
                    Start a chat →
                  </button>
                </div>
              )}
              {conversations.map(conv => (
                <button
                  key={conv.id}
                  className={`chat-widget__conv ${conv.unread_count > 0 ? 'unread' : ''}`}
                  onClick={() => openConversation(conv)}
                >
                  <div className="chat-widget__conv-avatar-wrap">
                    {getConvPhoto(conv) ? (
                      <img src={getConvPhoto(conv)} alt="" className="chat-widget__conv-avatar" />
                    ) : (
                      <div className="chat-widget__conv-avatar chat-widget__conv-avatar--placeholder">
                        {conv.type === 'proposal_group'
                          ? <i className="fas fa-users" />
                          : getInitials(conv.other_name?.split(' ')[0], conv.other_name?.split(' ')[1])}
                      </div>
                    )}
                    {conv.type === 'direct' && isOnline(conv.other_user_id) && (
                      <span className="chat-widget__conv-online" />
                    )}
                  </div>
                  <div className="chat-widget__conv-body">
                    <div className="chat-widget__conv-name">{getConvName(conv)}</div>
                    <div className="chat-widget__conv-last">
                      {conv.last_message
                        ? conv.last_message.length > 35
                          ? conv.last_message.substring(0, 35) + '…'
                          : conv.last_message
                        : 'No messages yet'}
                    </div>
                  </div>
                  <div className="chat-widget__conv-meta">
                    {conv.last_message_at && (
                      <span className="chat-widget__conv-time">{formatTime(conv.last_message_at)}</span>
                    )}
                    {conv.unread_count > 0 && (
                      <span className="chat-widget__unread-badge">{conv.unread_count}</span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Message area */}
          {selected && (
            <>
              <div className="chat-widget__messages">
                {loading && <div className="chat-widget__loading"><i className="fas fa-circle-notch fa-spin" /></div>}
                {messages.map((msg, i) => {
                  const mine = msg.sender_id === user.id;
                  const name = [msg.first_name, msg.last_name].filter(Boolean).join(' ') || 'User';
                  const prev = messages[i - 1];
                  const showName = !mine && (!prev || prev.sender_id !== msg.sender_id);
                  return (
                    <div key={msg.id} className={`chat-widget__msg ${mine ? 'mine' : 'theirs'}`}>
                      {!mine && showName && (
                        <div className="chat-widget__msg-sender">{name}</div>
                      )}
                      <div className="chat-widget__msg-bubble">
                        {msg.content}
                        {msg.attachments?.length > 0 && (
                          <div className="chat-widget__msg-attachments">
                            {msg.attachments.map((a, ai) => (
                              <a key={ai} href={`/uploads/${a.file_path}`} download={a.file_name}
                                className="chat-widget__msg-file" target="_blank" rel="noreferrer">
                                <i className="fas fa-paperclip" /> {a.file_name}
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
                {typingUsers.length > 0 && (
                  <div className="chat-widget__typing">
                    <span>{typingUsers.map(u => u.name).join(', ')} {typingUsers.length === 1 ? 'is' : 'are'} typing</span>
                    <span className="chat-widget__typing-dots"><span /><span /><span /></span>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Input */}
              <div className="chat-widget__input-area">
                <textarea
                  ref={inputRef}
                  className="chat-widget__input"
                  rows={1}
                  placeholder="Type a message…"
                  value={text}
                  onChange={handleInput}
                  onKeyDown={handleKeyDown}
                />
                <button
                  className="chat-widget__send"
                  onClick={sendMessage}
                  disabled={!text.trim() || sending}
                  aria-label="Send"
                >
                  <i className="fab fa-telegram" />
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
