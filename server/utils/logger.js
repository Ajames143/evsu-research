const { createLogger, format, transports } = require('winston');
const path = require('path');

const isDev = process.env.NODE_ENV !== 'production';

// path.resolve so LOG_DIR may be absolute — the packaged desktop app writes its
// logs under the user's app-data folder, since the install dir is read-only.
const LOG_DIR = path.resolve(__dirname, '..', process.env.LOG_DIR || 'logs');

const logger = createLogger({
  level: isDev ? 'debug' : 'info',
  format: format.combine(
    format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    format.errors({ stack: true }),
    isDev
      ? format.combine(format.colorize(), format.printf(({ timestamp, level, message, stack, ...meta }) => {
          const metaStr = Object.keys(meta).length ? ' ' + JSON.stringify(meta) : '';
          return `${timestamp} [${level}]: ${stack || message}${metaStr}`;
        }))
      : format.json()
  ),
  transports: [
    new transports.Console(),
    ...(isDev ? [] : [
      new transports.File({ filename: path.join(LOG_DIR, 'error.log'), level: 'error', maxsize: 5242880, maxFiles: 5 }),
      new transports.File({ filename: path.join(LOG_DIR, 'combined.log'), maxsize: 5242880, maxFiles: 5 }),
    ]),
  ],
  defaultMeta: { service: 'evsu-research-api' },
});

/**
 * Express request logging middleware.
 * Logs method, path, status code, and response time.
 */
const requestLogger = (req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    logger.log(level, `${req.method} ${req.originalUrl} ${res.statusCode} ${duration}ms`, {
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      duration,
      ip: req.ip,
    });
  });
  next();
};

module.exports = { logger, requestLogger };
