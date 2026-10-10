/**
 * Graceful shutdown handler.
 *
 * Listens for SIGTERM and SIGINT, drains in-flight HTTP requests up to a
 * configurable timeout, then exits cleanly. Without this, Docker / PM2 / the
 * OS would send SIGKILL and drop any requests that were mid-flight.
 *
 * Usage:
 *   const { registerShutdown } = require('./utils/shutdown');
 *   registerShutdown(httpServer);
 */

const { logger } = require('./logger');

const SHUTDOWN_TIMEOUT_MS = parseInt(process.env.SHUTDOWN_TIMEOUT_MS ?? '10000', 10);

/**
 * @param {import('http').Server} server
 * @param {import('mysql2/promise').Pool} [pool]  - optional DB pool to drain
 */
function registerShutdown(server, pool) {
  let shuttingDown = false;

  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`🛑 ${signal} received — graceful shutdown started`);

    // Stop accepting new connections immediately
    server.close(async () => {
      logger.info('✅ HTTP server closed — all connections drained');

      // Drain the DB pool if one was passed in
      if (pool) {
        try {
          await pool.end();
          logger.info('✅ MySQL pool closed');
        } catch (err) {
          logger.error('⚠️  Error closing MySQL pool:', err.message);
        }
      }

      logger.info('✅ Graceful shutdown complete');
      process.exit(0);
    });

    // Force-kill after timeout so a stuck request never blocks deployment
    setTimeout(() => {
      logger.error(`⚠️  Shutdown timeout (${SHUTDOWN_TIMEOUT_MS}ms) exceeded — forcing exit`);
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS).unref();
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT',  () => shutdown('SIGINT'));

  // Log unhandled rejections — don't crash on them in prod but do report them
  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection', { reason: String(reason) });
  });

  process.on('uncaughtException', (err) => {
    logger.error('Uncaught exception — shutting down', { error: err.message, stack: err.stack });
    shutdown('uncaughtException');
  });
}

module.exports = { registerShutdown };
