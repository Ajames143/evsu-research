const path   = require('path');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const { ensureDir, removeStored } = require('../infrastructure/fileStore');
const { extensionForMime } = require('./uploadTypes');

/**
 * Upload handling for policy attachments.
 *
 * Its own destination folder (not uploads/proposals) so fileAccess.js can apply
 * the policy read rule to it rather than the proposal-ownership rule.
 */
const policyUploadsDir = ensureDir(
  path.resolve(__dirname, '..', process.env.UPLOAD_PATH || 'uploads', 'policies')
);

const ALLOWED_POLICY_MIMES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, policyUploadsDir),
    filename: (_req, file, cb) => cb(null, `${uuidv4()}${extensionForMime(file.mimetype)}`),
  }),
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_POLICY_MIMES.includes(file.mimetype)) return cb(null, true);
    cb(new Error('Invalid file type. Allowed: PDF, Word.'), false);
  },
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
});

/** The attachment field on the policy form. */
const uploadDocument = upload.single('document');

/** Where a saved attachment lives, as stored in the row. */
const storedPathFor = (filename) => `uploads/policies/${filename}`;

/** Discards an upload multer already wrote when validation fails afterwards. */
function discardUpload(file) {
  if (file) removeStored(file.path);
}

module.exports = {
  ALLOWED_POLICY_MIMES,
  policyUploadsDir,
  uploadDocument,
  storedPathFor,
  discardUpload,
};
