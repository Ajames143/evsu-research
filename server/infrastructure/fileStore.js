const fs   = require('fs');
const path = require('path');

/**
 * Filesystem access for stored uploads.
 *
 * Rows keep a relative path ("uploads/presentations/<uuid>.pdf"); resolving
 * that against the server directory belongs here rather than in a service, so
 * the layers above never touch `fs` directly.
 */
const SERVER_ROOT = path.resolve(__dirname, '..');

/** Absolute path of a stored file, from the relative path kept in its row. */
function resolveStored(storedPath) {
  return path.resolve(SERVER_ROOT, storedPath);
}

/** Removes a stored file. Missing files are not an error — the row is the record. */
function removeStored(storedPath) {
  if (!storedPath) return;
  fs.unlink(resolveStored(storedPath), () => {});
}

/** Removes a file by absolute path, ignoring one that has already gone. */
function removeFile(absolutePath) {
  try { fs.unlinkSync(absolutePath); } catch { /* already gone */ }
}

/** Creates a directory (and parents) if it does not exist yet. */
function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

module.exports = { SERVER_ROOT, resolveStored, removeStored, removeFile, ensureDir };
