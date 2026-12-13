const jwt = require('jsonwebtoken');
const { validateSessionPayload, USER_CACHE_TTL_MS } = require('./auth');

/**
 * Socket.IO middleware — authenticates the connecting socket using a JWT.
 * Reads token from:
 *   1. socket.handshake.auth.token  (set by client: socket({ auth: { token } }))
 *   2. socket.handshake.headers.cookie  (httpOnly cookie fallback)
 *
 * On success: attaches socket.user = { id, role, first_name, last_name, ... }
 * On failure: calls next(Error) which disconnects the socket.
 */
async function socketAuth(socket, next) {
  try {
    // 1) Try auth object first (client sends via socket({ auth: { token } }))
    let token = socket.handshake.auth?.token;

    // 2) Fallback: parse httpOnly cookie
    if (!token) {
      const cookieHeader = socket.handshake.headers?.cookie || '';
      const match = cookieHeader.match(/(?:^|;\s*)token=([^;]+)/);
      if (match) token = decodeURIComponent(match[1]);
    }

    if (!token) {
      return next(new Error('Authentication required.'));
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const session = await validateSessionPayload(decoded);
    if (!session.ok) return next(new Error('Invalid or expired session.'));
    if (session.user.role === 'monitoring_viewer') return next(new Error('This account uses the M&E Officer workspace.'));

    socket.user = session.user;

    // Socket.IO connections can live much longer than an HTTP request. Recheck
    // account state periodically so logout, deactivation, role changes and
    // password resets revoke already-connected sockets as well as reconnects.
    const timer = setInterval(async () => {
      try {
        const current = await validateSessionPayload(decoded);
        if (!current.ok || current.user.role === 'monitoring_viewer') socket.disconnect(true);
        else socket.user = current.user;
      } catch {
        socket.disconnect(true); // fail closed when account state cannot be read
      }
    }, USER_CACHE_TTL_MS);
    timer.unref?.();
    socket.once?.('disconnect', () => clearInterval(timer));
    next();
  } catch {
    next(new Error('Invalid or expired session.'));
  }
}

module.exports = socketAuth;
