/**
 * Parses and validates a numeric ID from a route parameter.
 * Returns the integer if valid, or sends a 400 response and returns null.
 *
 * Usage:
 *   const id = parseId(req, res, 'id');
 *   if (id === null) return;  // response already sent
 *
 * @param {import('express').Request}  req   - Express request
 * @param {import('express').Response} res   - Express response
 * @param {string} [param='id']              - Name of the route param to parse
 * @returns {number|null}
 */
function parseId(req, res, param = 'id') {
  const raw = req.params[param];
  const parsed = parseInt(raw, 10);
  if (isNaN(parsed) || parsed <= 0 || String(parsed) !== String(raw).trim()) {
    res.status(400).json({ error: `Invalid ${param}: must be a positive integer.` });
    return null;
  }
  return parsed;
}

module.exports = { parseId };
