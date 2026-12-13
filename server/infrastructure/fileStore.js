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
const configuredUploadPath = process.env.UPLOAD_PATH || 'uploads';
const UPLOAD_ROOT = path.resolve(SERVER_ROOT, configuredUploadPath);

function isInside(parent, candidate) {
  const relative = path.relative(parent, candidate);
  return relative === '' || (relative && !relative.startsWith('..') && !path.isAbsolute(relative));
}

/** Absolute path of a stored file, from the relative path kept in its row. */
function resolveStored(storedPath) {
  if (!storedPath) return null;
  if (path.isAbsolute(storedPath)) {
    const absolute = path.resolve(storedPath);
    if (!isInside(UPLOAD_ROOT, absolute)) throw new Error('Stored file path escapes the upload directory.');
    return absolute;
  }

  // Database rows historically contain either `uploads/<area>/file` or
  // `<area>/file`. Both forms refer to the configured upload volume.
  const normalized = String(storedPath).replaceAll('\\', '/').replace(/^\/+/, '');
  const relative = normalized === 'uploads' || normalized.startsWith('uploads/')
    ? normalized.slice('uploads'.length).replace(/^\/+/, '')
    : normalized;
  const resolved = path.resolve(UPLOAD_ROOT, relative);
  if (!isInside(UPLOAD_ROOT, resolved)) throw new Error('Stored file path escapes the upload directory.');
  return resolved;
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

module.exports = { SERVER_ROOT, UPLOAD_ROOT, resolveStored, removeStored, removeFile, ensureDir };
