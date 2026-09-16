/**
 * Save an axios `responseType: 'blob'` response as a file.
 *
 * Exports go through the axios instance rather than a plain link so the
 * session cookie, the 401 session-expiry handling and error messages behave
 * like every other request.
 */
export function saveBlobResponse(res, filename) {
  const blob = res.data instanceof Blob
    ? res.data
    : new Blob([res.data], { type: res.headers?.['content-type'] });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Today as YYYY-MM-DD in local time, for dated export filenames. */
export function todayStamp() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
