const path   = require('path');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const { ensureDir, removeFile } = require('../infrastructure/fileStore');
const { extensionForMime } = require('./uploadTypes');

/** Chat attachments: images and office documents, up to five per message. */
const chatUploadsDir = ensureDir(
  path.resolve(__dirname, '..', process.env.UPLOAD_PATH || 'uploads', 'chat')
);

const ALLOWED_CHAT_MIMES = [
  'image/jpeg', 'image/png', 'image/gif', 'image/webp',
  'application/pdf', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
];

const MAX_FILES = 5;

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, chatUploadsDir),
    // UUID-based filename prevents filename enumeration (H-5 fix).
    filename: (_req, file, cb) => cb(null, `${uuidv4()}${extensionForMime(file.mimetype)}`),
  }),
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_CHAT_MIMES.includes(file.mimetype)) return cb(null, true);
    cb(new Error('Invalid file type. Only images and documents are allowed.'), false);
  },
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB max
});

/** The attachment field on the message form. */
const uploadAttachments = upload.array('files', MAX_FILES);

/** Where a saved attachment lives, as stored in the row. */
const storedPathFor = (filename) => `chat/${filename}`;

function discardAttachments(files = []) {
  for (const file of files) removeFile(file.path);
}

module.exports = {
  ALLOWED_CHAT_MIMES,
  MAX_FILES,
  chatUploadsDir,
  uploadAttachments,
  storedPathFor,
  discardAttachments,
};
