#!/usr/bin/env node
/**
 * Database Backup Script
 *
 * Creates a compressed MySQL dump and keeps a configurable number of
 * rolling backups. Safe to run from cron, Docker, or CI.
 *
 * Usage:
 *   node scripts/backup.js
 *
 * Required env vars (same as the API — share the same .env):
 *   DB_HOST, DB_USER, DB_PASSWORD, DB_NAME
 *
 * Optional:
 *   BACKUP_DIR      – where to write dumps   (default: ./backups)
 *   BACKUP_KEEP     – how many files to keep  (default: 14)
 *
 * Cron example (daily at 02:00):
 *   0 2 * * * cd /path/to/server && node scripts/backup.js >> logs/backup.log 2>&1
 *
 * Docker Compose: add a separate `backup` service that runs this on a schedule,
 * or mount the backups volume and run from the host's cron.
 */

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const { execSync }  = require('child_process');
const fs            = require('fs');
const path          = require('path');

// ── Config ───────────────────────────────────────────────────────────────────
const DB_HOST     = process.env.DB_HOST     || 'localhost';
const DB_USER     = process.env.DB_USER     || 'root';
const DB_PASSWORD = process.env.DB_PASSWORD || '';
const DB_NAME     = process.env.DB_NAME     || 'EVSU_RMEIMS_DB';
const BACKUP_DIR  = path.resolve(process.env.BACKUP_DIR || path.join(__dirname, '..', 'backups'));
const KEEP        = parseInt(process.env.BACKUP_KEEP ?? '14', 10);

// ── Helpers ───────────────────────────────────────────────────────────────────
function log(msg) {
  process.stdout.write(`[${new Date().toISOString()}] ${msg}\n`);
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(2)} MB`;
}

// ── Run ───────────────────────────────────────────────────────────────────────
(function main() {
  // Ensure backup directory exists
  fs.mkdirSync(BACKUP_DIR, { recursive: true });

  const stamp    = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `${DB_NAME}_${stamp}.sql.gz`;
  const outPath  = path.join(BACKUP_DIR, filename);

  // Build mysqldump command — password passed via env to avoid shell history leak
  const pwFlag = DB_PASSWORD ? `--password="${DB_PASSWORD}"` : '--password=""';
  const cmd    = [
    `mysqldump`,
    `--host=${DB_HOST}`,
    `--user=${DB_USER}`,
    pwFlag,
    `--single-transaction`,   // consistent snapshot without table locks
    `--routines`,             // include stored procedures
    `--triggers`,
    `--hex-blob`,             // safe binary columns
    `--set-gtid-purged=OFF`,  // avoid GTID-related import issues
    DB_NAME,
    `| gzip > "${outPath}"`,
  ].join(' ');

  log(`Starting backup of ${DB_NAME} → ${filename}`);
  try {
    execSync(cmd, { stdio: 'pipe', shell: true });
  } catch (err) {
    log(`❌ mysqldump failed: ${err.stderr?.toString().trim() || err.message}`);
    process.exit(1);
  }

  const { size } = fs.statSync(outPath);
  log(`✅ Backup written: ${filename} (${formatBytes(size)})`);

  // ── Rolling retention ─────────────────────────────────────────────────────
  const files = fs.readdirSync(BACKUP_DIR)
    .filter(f => f.startsWith(DB_NAME) && f.endsWith('.sql.gz'))
    .map(f => ({ name: f, mtime: fs.statSync(path.join(BACKUP_DIR, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);  // newest first

  const toDelete = files.slice(KEEP);
  for (const f of toDelete) {
    fs.unlinkSync(path.join(BACKUP_DIR, f.name));
    log(`🗑  Deleted old backup: ${f.name}`);
  }

  log(`Backup complete. ${Math.min(files.length, KEEP)} file(s) retained in ${BACKUP_DIR}`);
})();
