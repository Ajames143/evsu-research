const jwt = require('jsonwebtoken');

/**
 * Socket.IO middleware — authenticates the connecting socket using a JWT.
 * Reads token from:
 *   1. socket.handshake.auth.token  (set by client: socket({ auth: { token } }))
 *   2. socket.handshake.headers.cookie  (httpOnly cookie fallback)
 *
 * On success: attaches socket.user = { id, role, first_name, last_name, ... }
 * On failure: calls next(Error) which disconnects the socket.
 */
function socketAuth(socket, next) {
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
    socket.user = decoded; // Attach user payload to socket
    next();
  } catch {
    next(new Error('Invalid or expired session.'));
  }
}

module.exports = socketAuth;
