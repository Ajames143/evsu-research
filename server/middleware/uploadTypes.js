const path = require('path');

const extensions = new Map([
  ['application/pdf', '.pdf'],
  ['application/msword', '.doc'],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.docx'],
  ['application/vnd.ms-excel', '.xls'],
  ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.xlsx'],
  ['application/vnd.ms-powerpoint', '.ppt'],
  ['application/vnd.openxmlformats-officedocument.presentationml.presentation', '.pptx'],
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/gif', '.gif'],
  ['image/webp', '.webp'],
]);

const contentTypes = new Map([...extensions].map(([mime, extension]) => [extension, mime]));
contentTypes.set('.jpeg', 'image/jpeg');

function extensionForMime(mime) {
  return extensions.get(mime);
}

function setProtectedUploadHeaders(res, filePath) {
  const mime = contentTypes.get(path.extname(filePath).toLowerCase());
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', mime || 'application/octet-stream');
  if (!mime) {
    // Files uploaded before canonical naming may have an active document extension.
    res.setHeader('Content-Disposition', 'attachment; filename="file.download"');
  }
}

module.exports = { extensionForMime, setProtectedUploadHeaders };
