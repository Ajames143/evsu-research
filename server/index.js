// Sentry MUST be initialised before any other require so its auto-instrumentation works.
require('./utils/sentry');
require('dotenv').config();
require('./config/env').validateProductionEnv();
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
const { cacheHeaders }  = require('./middleware/cacheHeaders');
const { protectSessionWrites, socketOriginAllowed } = require('./middleware/csrf');
const { registerShutdown } = require('./utils/shutdown');
const socketAuth        = require('./middleware/socketAuth');
const { registerHandlers } = require('./services/socketHandlers');
const db = require('./config/db');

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
          scriptSrc:       ["'self'", 'https://challenges.cloudflare.com'],
          scriptSrcAttr:   ["'none'"],
          styleSrc:        ["'self'", 'https://cdnjs.cloudflare.com', 'https://fonts.googleapis.com'],
          fontSrc:         ["'self'", 'https://cdnjs.cloudflare.com', 'https://fonts.gstatic.com'],
          imgSrc:          ["'self'", 'data:', 'blob:'],
          connectSrc:      ["'self'", 'wss:', 'ws:', 'https://challenges.cloudflare.com'],
          mediaSrc:        ["'self'", 'blob:'],
          objectSrc:       ["'none'"],
          frameSrc:        ["'self'", 'https://challenges.cloudflare.com'],
          // The desktop app is served over plain http://localhost — never upgrade there.
          ...(process.env.SERVE_CLIENT === 'true' ? {} : { upgradeInsecureRequests: [] }),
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
app.use(cookieParser());
app.use('/api', protectSessionWrites);

// ── Body Parsers ──────────────────────────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ── Global Middleware ─────────────────────────────────────────────────────────
app.use(requestLogger);       // Structured request logging
app.use(cacheHeaders);        // Cache-Control headers on every response
app.use(sanitizeInput);       // XSS sanitization on all inputs
app.use('/api', apiLimiter);  // Rate limit all API routes

// ── Authorized file serving ───────────────────────────────────────────────────
// Files under /uploads require a valid session AND permission for that specific
// file. verifyToken also re-checks that the account is still active, so a
// deactivated user cannot keep pulling documents with an unexpired token.
const { verifyToken } = require('./middleware/auth');
// Successful writes on these routes refresh open pages on other accounts.
const { liveChanges } = require('./middleware/liveChanges');
const { authorizeFileAccess } = require('./middleware/fileAccess');
const { setProtectedUploadHeaders } = require('./middleware/uploadTypes');
app.use('/uploads', verifyToken, authorizeFileAccess, express.static(
  path.resolve(__dirname, process.env.UPLOAD_PATH || 'uploads'),
  { setHeaders: setProtectedUploadHeaders }
));

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/api/auth',              require('./routes/auth'));
app.use('/api/dashboard',         require('./routes/dashboard'));
app.use('/api/faculty', liveChanges('faculty'), require('./routes/faculty'));
app.use('/api/proposals', liveChanges('research'), require('./routes/proposals'));
app.use('/api/call-schedules',    require('./routes/callSchedules'));
// Review decisions and progress updates move a proposal's stage, so they are
// research changes as far as open lists and the dashboard are concerned.
app.use('/api/reviews', liveChanges('research'), require('./routes/reviews'));
app.use('/api/panel-members',     require('./routes/panelMembers'));
app.use('/api/rubrics',           require('./routes/rubrics'));
app.use('/api/progress', liveChanges('research'), require('./routes/progress'));
app.use('/api/monitoring',        require('./routes/monitoring'));
app.use('/api/reports',           require('./routes/reports'));
app.use('/api/notifications',     require('./routes/notifications'));
app.use('/api/users', liveChanges('faculty'), require('./routes/users'));
app.use('/api/settings',          require('./routes/settings'));
app.use('/api/categories',        require('./routes/categories'));
app.use('/api/form-options',      require('./routes/formOptions'));
app.use('/api/authors',           require('./routes/authors'));
app.use('/api/chat',              require('./routes/chat'));
app.use('/api/publications', liveChanges('publication'), require('./routes/publications'));
app.use('/api/outcomes', liveChanges('outcome'), require('./routes/outcomes'));
app.use('/api/budget',            require('./routes/budget'));
app.use('/api/ethics',            require('./routes/ethics'));
app.use('/api/policies', liveChanges('policy'), require('./routes/policies'));
app.use('/api/dissemination', liveChanges('presentation'), require('./routes/dissemination'));
app.use('/api/tech-transfers', liveChanges('tech_transfer'), require('./routes/techTransfer'));
app.use('/api/commercialization', liveChanges('commercialization'), require('./routes/commercialization'));
app.use('/api/reminders',         require('./routes/reminders'));
app.use('/api/audit',             require('./routes/audit'));
app.use('/api/site-settings',     require('./routes/siteSettings'));
app.use('/api/research-requirements', require('./routes/researchRequirements'));
app.use('/api/clearance',             require('./routes/clearance'));
app.use('/api/certificates',          require('./routes/certificates'));
app.use('/api/verifications', liveChanges('verification'), require('./routes/verifications'));
app.use('/api/policy-utilizations', liveChanges('policy'), require('./routes/policyUtilizations'));
app.use('/api/update-cycles',         require('./routes/updateCycles'));
app.use('/api/reporting-periods',     require('./routes/reportingPeriods'));
// Campuses and schools share one router factory — same resource, two tables.
app.use('/api/campuses',          require('./routes/orgUnits')('campus'));
app.use('/api/schools',           require('./routes/orgUnits')('school'));
app.use('/api/programs',          require('./routes/orgUnits')('program'));

// ── Health check ──────────────────────────────────────────────────────────────
app.get('/api/health', async (_req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ status: 'ok', database: 'ready', ts: new Date() });
  } catch {
    res.status(503).json({ status: 'degraded', database: 'unavailable', ts: new Date() });
  }
});

// ── Desktop client hosting ────────────────────────────────────────────────────
// The packaged desktop app runs the API and the built React SPA on one origin so
// /api, /uploads and /socket.io stay same-origin and the httpOnly session cookie
// keeps working without CORS. Off by default — the web/dev setup uses Vite.
if (process.env.SERVE_CLIENT === 'true') {
  const clientDist = process.env.CLIENT_DIST_PATH
    || path.join(__dirname, '..', 'client', 'dist');
  app.use(express.static(clientDist));
  // SPA fallback for client-side routes (everything except the API/asset paths).
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const p = req.path;
    if (p.startsWith('/api/') || p.startsWith('/uploads/') || p.startsWith('/socket.io/')) return next();
    res.sendFile(path.join(clientDist, 'index.html'), (err) => { if (err) next(); });
  });
}

// ── 404 ───────────────────────────────────────────────────────────────────────
app.use((req, res) => res.status(404).json({ error: 'Route not found.' }));

// ── Global Error Handler ──────────────────────────────────────────────────────
app.use(require('./middleware/errorHandler'));

// ── HTTP Server (shared with Socket.IO) ──────────────────────────────────────
const httpServer = http.createServer(app);

// ── Socket.IO ────────────────────────────────────────────────────────────────
const io = new Server(httpServer, {
  cors: corsOptions,
  allowRequest: (req, callback) => callback(null, socketOriginAllowed(req.headers, corsOptions.origin)),
  // Use polling first, then upgrade to websocket for broader compatibility
  transports: ['polling', 'websocket'],
});

// Attach io to app so routes can emit events (e.g. chat.js REST fallback)
app.set('io', io);
require('./services/notificationService').setIO(io);
if (process.env.NODE_ENV !== 'test') require('./services/reminderService').start();
if (process.env.NODE_ENV !== 'test') require('./services/scheduledSendService').start();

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

// ── Graceful shutdown (SIGTERM / SIGINT / uncaughtException) ──────────────────
// Pass the DB pool so it is drained cleanly before exit.
registerShutdown(httpServer, db);
