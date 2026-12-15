import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext.jsx';
import api from '../api/axios.js';

const SocketContext = createContext(null);

/** How often an account without a socket checks for new notifications. */
export const NOTIFICATION_POLL_MS = 60_000;

export function SocketProvider({ children, enabled = true }) {
  const { user } = useAuth();
  const socketRef = useRef(null);
  const [onlineUsers, setOnlineUsers]   = useState([]);
  const [connected, setConnected]       = useState(false);
  // Tracks the conversation room the client is currently joined to.
  // Updated by chat consumers (ChatPage, ChatWidget) via setActiveConversationId.
  const activeConvIdRef = useRef(null);

  useEffect(() => {
    if (!user || !enabled) {
      // Disconnect if user logs out
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
        setConnected(false);
        setOnlineUsers([]);
      }
      return;
    }

    // Create socket connection (auth token sent via cookie automatically)
    const socket = io('/', {
      withCredentials: true,
      transports: ['polling', 'websocket'],
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    // Socket.IO restores the transport on reconnect but NOT room membership.
    // Re-join the active conversation room so messages aren't silently dropped
    // after a network blip without requiring a page reload.
    socket.io.on('reconnect', () => {
      const convId = activeConvIdRef.current;
      if (convId) {
        socket.emit('join_conversation', { conversationId: convId });
        console.debug('[Socket] Reconnected — rejoined conversation room', convId);
      }
    });

    socket.on('online_users', (userIds) => {
      setOnlineUsers(userIds);
    });

    // Server pushes this whenever NotificationService creates a notification
    // for this user. Re-broadcast as a DOM event so any mounted component
    // (Sidebar badge, Topbar dropdown, Notifications page) can react without
    // everyone needing to share one big context/store.
    socket.on('notification', (notification) => {
      window.dispatchEvent(new CustomEvent('rmeims:notification', { detail: notification }));
    });

    // Server pushes this to admin/coordinator/director sockets ('role:monitors'
    // room) whenever a proposal is submitted or changes status — a lightweight
    // refresh signal, not the full record. Re-broadcast as a DOM event so the
    // proposals list can re-fetch without a manual page refresh.
    socket.on('proposal_updated', (payload) => {
      window.dispatchEvent(new CustomEvent('rmeims:proposal_updated', { detail: payload }));
    });

    // Server pushes this to every signed-in socket after a successful write to
    // verification or research output records (server/middleware/liveChanges.js).
    // Only the kind of record is named; pages re-fetch via useLiveRefresh.
    socket.on('data_changed', (payload) => {
      window.dispatchEvent(new CustomEvent('rmeims:data_changed', { detail: payload }));
    });

    socket.on('connect_error', (err) => {
      console.warn('[Socket] Connection error:', err.message);
    });

    return () => {
      socket.io.off('reconnect');
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
  }, [user, enabled]);

  // An account that runs without a socket (the M&E Officer: the socket also
  // carries chat, which is outside that workspace) polls instead, and raises
  // the same 'rmeims:notification' event the socket would for each new arrival.
  useEffect(() => {
    if (!user || enabled) return undefined;
    let newestId = null;
    let stopped = false;
    const check = async () => {
      if (document.hidden) return;
      try {
        const { data } = await api.get('/notifications', { params: { page: 1, per_page: 10 } });
        if (stopped) return;
        const rows = data?.notifications || [];
        if (newestId !== null) {
          rows.filter(n => n.id > newestId).reverse().forEach(n => {
            window.dispatchEvent(new CustomEvent('rmeims:notification', { detail: n }));
          });
        }
        newestId = Math.max(newestId ?? 0, ...rows.map(n => n.id));
      } catch { /* the next tick retries; an expired session is handled by axios */ }
    };
    check();
    const timer = setInterval(check, NOTIFICATION_POLL_MS);
    return () => { stopped = true; clearInterval(timer); };
  }, [user, enabled]);

  /** Convenience: check if a given userId is online */
  const isOnline = useCallback((userId) => onlineUsers.includes(Number(userId)), [onlineUsers]);

  /**
   * Register the conversation room the client is currently viewing.
   * Call with `null` when leaving chat (unmount / closing widget).
   * The context uses this to automatically re-join the room after a reconnect.
   */
  const setActiveConversationId = useCallback((id) => {
    activeConvIdRef.current = id ?? null;
  }, []);

  const value = {
    socket: socketRef.current,
    socketRef,   // Use ref in event handlers to always get latest socket
    connected,
    onlineUsers,
    isOnline,
    setActiveConversationId,
  };

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  );
}

/** The socket context, or null outside a SocketProvider (tests, public pages). */
export const useOptionalSocket = () => useContext(SocketContext);

export const useSocket = () => {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used within SocketProvider');
  return ctx;
};
