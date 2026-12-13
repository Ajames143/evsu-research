#!/usr/bin/env node
/** Create a compressed MySQL backup without invoking a command shell. */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { pipeline } = require('stream/promises');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = String(parseInt(process.env.DB_PORT, 10) || 3306);
const DB_USER = process.env.DB_USER || 'root';
const DB_PASSWORD = process.env.DB_PASSWORD || '';
const DB_NAME = process.env.DB_NAME || 'EVSU_RMEIMS_DB';
const BACKUP_DIR = path.resolve(process.env.BACKUP_DIR || path.join(__dirname, '..', 'backups'));
const KEEP = Math.max(1, parseInt(process.env.BACKUP_KEEP || '14', 10) || 14);

const log = message => process.stdout.write(`[${new Date().toISOString()}] ${message}\n`);
const formatBytes = bytes => bytes < 1024
  ? `${bytes} B`
  : bytes < 1024 ** 2
    ? `${(bytes / 1024).toFixed(1)} KB`
    : `${(bytes / 1024 ** 2).toFixed(2)} MB`;

async function createBackup(outPath) {
  const dump = spawn(process.env.MYSQLDUMP_BIN || 'mysqldump', [
    `--host=${DB_HOST}`,
    `--port=${DB_PORT}`,
    `--user=${DB_USER}`,
    '--single-transaction',
    '--routines',
    '--triggers',
    '--hex-blob',
    '--set-gtid-purged=OFF',
    '--', DB_NAME,
  ], {
    shell: false,
    windowsHide: true,
    env: { ...process.env, MYSQL_PWD: DB_PASSWORD },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stderr = '';
  dump.stderr.on('data', chunk => { stderr += chunk.toString(); });
  const exited = new Promise((resolve, reject) => {
    dump.on('error', reject);
    dump.on('close', code => code === 0
      ? resolve()
      : reject(new Error(stderr.trim() || `mysqldump exited with code ${code}`)));
  });

  try {
    await Promise.all([
      pipeline(dump.stdout, zlib.createGzip(), fs.createWriteStream(outPath, { flags: 'wx', mode: 0o600 })),
      exited,
    ]);
  } catch (err) {
    try { fs.unlinkSync(outPath); } catch { /* no partial file to remove */ }
    throw err;
  }
}

async function main() {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const safeDbName = DB_NAME.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `${safeDbName}_${stamp}.sql.gz`;
  const outPath = path.join(BACKUP_DIR, filename);

  log(`Starting backup of ${DB_NAME} -> ${filename}`);
  await createBackup(outPath);
  log(`Backup written: ${filename} (${formatBytes(fs.statSync(outPath).size)})`);

  const files = fs.readdirSync(BACKUP_DIR)
    .filter(name => name.startsWith(`${safeDbName}_`) && name.endsWith('.sql.gz'))
    .map(name => ({ name, mtime: fs.statSync(path.join(BACKUP_DIR, name)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);

  for (const file of files.slice(KEEP)) {
    fs.unlinkSync(path.join(BACKUP_DIR, file.name));
    log(`Deleted old backup: ${file.name}`);
  }
  log(`Backup complete. ${Math.min(files.length, KEEP)} file(s) retained.`);
}

main().catch(err => {
  log(`Backup failed: ${err.message}`);
  process.exitCode = 1;
});
