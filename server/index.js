require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const path = require('path');

const { apiLimiter }    = require('./middleware/rateLimiter');
const { sanitizeInput } = require('./middleware/sanitize');
const { requestLogger } = require('./utils/logger');
const { logger }        = require('./utils/logger');

const app = express();

// ── Security Headers (helmet) ─────────────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: process.env.NODE_ENV === 'production' ? undefined : false,
  crossOriginEmbedderPolicy: false,
}));

// ── CORS ─────────────────────────────────────────────────────────────────────
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true,
}));

// ── Body Parsers ──────────────────────────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// ── Global Middleware ─────────────────────────────────────────────────────────
app.use(requestLogger);       // Structured request logging
app.use(sanitizeInput);       // XSS sanitization on all inputs
app.use('/api', apiLimiter);  // Rate limit all API routes

// ── Static uploads ────────────────────────────────────────────────────────────
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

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
app.use('/api/co-investigators',  require('./routes/coInvestigators'));

// ── Health check ──────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => res.json({ status: 'ok', ts: new Date() }));

// ── 404 ───────────────────────────────────────────────────────────────────────
app.use((req, res) => res.status(404).json({ error: 'Route not found.' }));

// ── Global Error Handler ──────────────────────────────────────────────────────
app.use(require('./middleware/errorHandler'));

// ── Start ─────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  logger.info(`🚀 EVSU Research API → http://localhost:${PORT}`);
});
