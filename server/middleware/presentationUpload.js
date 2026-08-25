const path   = require('path');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const { ensureDir, removeStored } = require('../infrastructure/fileStore');
const { PRESENTATION_DOC_TYPES, MAX_COMBINED_BYTES } = require('../domain/dissemination');

/**
 * Upload handling for presentation documents.
 *
 * Its own destination folder (not uploads/proposals) so fileAccess.js can apply
 * the presentation read rule to it rather than the proposal-ownership rule.
 */
const presentationUploadsDir = ensureDir(
  path.resolve(__dirname, '..', process.env.UPLOAD_PATH || 'uploads', 'presentations')
);

/** Where a saved file lives, as stored in the row. */
const storedPathFor = (filename) => `uploads/presentations/${filename}`;

// PDF only. These are documents of record — an abstract or a certificate is
// filed to be read years later and printed as-is, which an editable Word file
// does not promise.
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, presentationUploadsDir),
    filename: (_req, file, cb) => cb(null, `${uuidv4()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'application/pdf') return cb(null, true);
    cb(new Error('Invalid file type. Documents must be PDF.'), false);
  },
  // The ceiling is the combined packet's; the per-slot 10 MB rule is enforced
  // in the service, once multer has told us which field a file arrived on.
  limits: { fileSize: MAX_COMBINED_BYTES },
});

/** Every slot the document form may send, one file each. */
const uploadDocuments = upload.fields(PRESENTATION_DOC_TYPES.map(name => ({ name, maxCount: 1 })));

/** Flattens multer's { abstract: [file], ... } into [[docType, file], ...]. */
function pickUploaded(files) {
  return PRESENTATION_DOC_TYPES
    .map(type => [type, files && files[type] && files[type][0]])
    .filter(([, file]) => !!file);
}

/**
 * Discards uploads multer already wrote when validation fails afterwards.
 * Multer writes to disk before a handler runs, so a request rejected after that
 * point has to clean up after itself.
 */
function discardUploads(files) {
  for (const [, file] of pickUploaded(files)) removeStored(file.path);
}

module.exports = {
  presentationUploadsDir,
  storedPathFor,
  uploadDocuments,
  pickUploaded,
  discardUploads,
};
