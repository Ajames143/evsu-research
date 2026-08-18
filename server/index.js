require('dotenv').config();
const http   = require('http');
const express = require('express');
const { Server } = require('socket.io');
const cors   = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const path   = require('path');

const { apiLimiter }    = require('./middleware/rateLimiter');
const { sanitizeInput } = require('./middleware/sanitize');
const { requestLogger } = require('./utils/logger');
const { logger }        = require('./utils/logger');
const socketAuth        = require('./middleware/socketAuth');
const { registerHandlers } = require('./services/socketHandlers');

const app = express();

// ── Trust Proxy ────────────────────────────────────────────────────────────────
// Controls how req.ip is derived (used by the login rate limiter, account
// lockout, and audit_log.ip_address). Only trust X-Forwarded-For when the app
// actually sits behind a reverse proxy/load balancer — otherwise a client can
// spoof the header and forge its logged/rate-limited IP. Set TRUST_PROXY to a
// hop count (e.g. "1" for a single proxy like nginx) or a specific IP/CIDR.
if (process.env.TRUST_PROXY) {
  const trustProxy = /^\d+$/.test(process.env.TRUST_PROXY)
    ? Number(process.env.TRUST_PROXY)
    : process.env.TRUST_PROXY;
  app.set('trust proxy', trustProxy);
}

// ── Security Headers (helmet) ─────────────────────────────────────────────────
const isProd = process.env.NODE_ENV === 'production';
app.use(helmet({
  crossOriginEmbedderPolicy: false,
  contentSecurityPolicy: isProd
    ? {
        directives: {
          defaultSrc:      ["'self'"],
          scriptSrc:       ["'self'"],
          scriptSrcAttr:   ["'none'"],
          styleSrc:        ["'self'", 'https://cdnjs.cloudflare.com', 'https://fonts.googleapis.com'],
          fontSrc:         ["'self'", 'https://cdnjs.cloudflare.com', 'https://fonts.gstatic.com'],
          imgSrc:          ["'self'", 'data:', 'blob:'],
          connectSrc:      ["'self'", 'wss:', 'ws:'],
          mediaSrc:        ["'self'", 'blob:'],
          objectSrc:       ["'none'"],
          frameSrc:        ["'none'"],
          upgradeInsecureRequests: [],
        },
      }
    : false,   // Disabled in dev — Vite HMR requires unsafe-eval / unsafe-inline
}));

// ── CORS ─────────────────────────────────────────────────────────────────────
const corsOptions = {
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true,
};
app.use(cors(corsOptions));

// ── Body Parsers ──────────────────────────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// ── Global Middleware ─────────────────────────────────────────────────────────
app.use(requestLogger);       // Structured request logging
app.use(sanitizeInput);       // XSS sanitization on all inputs
app.use('/api', apiLimiter);  // Rate limit all API routes

// ── Authenticated file serving ────────────────────────────────────────────────
// Files in /uploads require a valid session. This prevents unauthenticated
// access to proposal documents and chat attachments.
const { verifyToken: _verifyToken } = require('./middleware/auth');
app.get('/uploads/*', (req, res, next) => {
  // Verify JWT (cookie or Bearer header)
  const token =
    req.cookies?.token ||
    (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7)
      : null);

  if (!token) return res.status(401).json({ error: 'Authentication required to access files.' });

  try {
    const jwt = require('jsonwebtoken');
    jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session.' });
  }

  // Sanitize path to prevent directory traversal (e.g. ../../etc/passwd)
  const requestedPath = req.params[0];
  if (requestedPath.includes('..')) {
    return res.status(400).json({ error: 'Invalid file path.' });
  }

  next();
}, express.static(path.join(__dirname, 'uploads')));

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/api/auth',              require('./routes/auth'));
app.use('/api/dashboard',         require('./routes/dashboard'));
app.use('/api/instructors',       require('./routes/instructors'));
app.use('/api/proposals',         require('./routes/proposals'));
app.use('/api/reviews',           require('./routes/reviews'));
app.use('/api/progress',          require('./routes/progress'));
app.use('/api/reports',           require('./routes/reports'));
app.use('/api/notifications',     require('./routes/notifications'));
app.use('/api/users',             require('./routes/users'));
app.use('/api/settings',          require('./routes/settings'));
app.use('/api/categories',        require('./routes/categories'));
app.use('/api/authors',           require('./routes/authors'));
app.use('/api/chat',              require('./routes/chat'));
app.use('/api/publications',      require('./routes/publications'));

// ── Health check ──────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => res.json({ status: 'ok', ts: new Date() }));

// ── 404 ───────────────────────────────────────────────────────────────────────
app.use((req, res) => res.status(404).json({ error: 'Route not found.' }));

// ── Global Error Handler ──────────────────────────────────────────────────────
app.use(require('./middleware/errorHandler'));

// ── HTTP Server (shared with Socket.IO) ──────────────────────────────────────
const httpServer = http.createServer(app);

// ── Socket.IO ────────────────────────────────────────────────────────────────
const io = new Server(httpServer, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true,
  },
  // Use polling first, then upgrade to websocket for broader compatibility
  transports: ['polling', 'websocket'],
});

// Attach io to app so routes can emit events (e.g. chat.js REST fallback)
app.set('io', io);
require('./services/notificationService').setIO(io);

// JWT auth middleware for Socket.IO
io.use(socketAuth);

// Register event handlers for each connected socket
io.on('connection', (socket) => {
  logger.info(`🔌 Socket connected: ${socket.id} (user ${socket.user?.id})`);
  registerHandlers(io, socket);
  socket.on('disconnect', () => {
    logger.info(`🔌 Socket disconnected: ${socket.id}`);
  });
});

// ── Start ─────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
  logger.info(`🚀 EVSU Research API → http://localhost:${PORT}`);
  logger.info(`🔌 Socket.IO ready on ws://localhost:${PORT}`);
});
