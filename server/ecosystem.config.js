/**
 * PM2 Ecosystem Configuration — Production
 *
 * Runs the API in cluster mode using all available CPU cores.
 * Each worker gets its own V8 heap, so the total memory footprint
 * scales linearly with core count — tune `instances` if RAM is limited.
 *
 * Start:     pm2 start ecosystem.config.js --env production
 * Reload:    pm2 reload ecosystem.config.js --env production   (zero-downtime)
 * Stop:      pm2 stop evsu-rmeims-api
 * Monitor:   pm2 monit
 * Logs:      pm2 logs evsu-rmeims-api
 * Save list: pm2 save   (persists across reboots when pm2 startup is set)
 *
 * Install PM2 globally once:  npm install -g pm2
 * Configure startup on boot:  pm2 startup  (follow the printed command)
 */
module.exports = {
  apps: [
    {
      name: 'evsu-rmeims-api',
      script: 'index.js',
      cwd: __dirname,

      // ── Clustering ─────────────────────────────────────────────────────────
      // 'max' = one worker per logical CPU core.
      // NOTE: Socket.IO requires a shared session layer (Redis adapter) when
      //       running with more than one worker. Set instances to 1 until
      //       the Redis adapter is in place, or use REDIS_URL to enable it.
      // Keep one process until a real Socket.IO cross-process adapter is wired.
      instances: 1,
      exec_mode: 'fork',

      // ── Environment ────────────────────────────────────────────────────────
      env: {
        NODE_ENV: 'development',
      },
      env_production: {
        NODE_ENV: 'production',
      },

      // ── Memory guard ───────────────────────────────────────────────────────
      // Restart a worker that leaks past 512 MB. Adjust for your server's RAM.
      max_memory_restart: '512M',

      // ── Restart policy ─────────────────────────────────────────────────────
      // Back off exponentially between crash–restart cycles so a bad deploy
      // doesn't hammer the DB with reconnection storms.
      restart_delay: 5000,
      max_restarts: 10,
      min_uptime: '10s',
      autorestart: true,

      // ── Logging ────────────────────────────────────────────────────────────
      // Winston writes its own structured logs to server/logs/*.  PM2's
      // combined output is useful for process lifecycle events.
      out_file: './logs/pm2-out.log',
      error_file: './logs/pm2-err.log',
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',

      // ── Graceful shutdown ──────────────────────────────────────────────────
      // Give in-flight requests up to 10 s to finish before SIGKILL.
      kill_timeout: 10000,
      listen_timeout: 8000,

      // ── Watch (dev only, disabled in prod) ─────────────────────────────────
      watch: false,
      ignore_watch: ['node_modules', 'logs', 'uploads', 'coverage'],
    },
  ],
};
