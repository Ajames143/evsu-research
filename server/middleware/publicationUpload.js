const path   = require('path');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const { ensureDir } = require('../infrastructure/fileStore');

/**
 * Upload handling for the PDF of a publication.
 *
 * Its own destination folder (not uploads/proposals) so fileAccess.js can apply
 * the publication read rule to it rather than the proposal-ownership rule — the
 * same reason presentations have their own.
 */
const publicationUploadsDir = ensureDir(
  path.resolve(__dirname, '..', process.env.UPLOAD_PATH || 'uploads', 'publications')
);

/** Where a saved file lives, as stored in the row. */
const storedPathFor = (filename) => `uploads/publications/${filename}`;

/** One PDF per publication: the paper as it was published. */
const MAX_BYTES = 10 * 1024 * 1024;

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, publicationUploadsDir),
    filename: (_req, file, cb) => cb(null, `${uuidv4()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'application/pdf') return cb(null, true);
    cb(new Error('Invalid file type. The publication file must be a PDF.'), false);
  },
  limits: { fileSize: MAX_BYTES },
});

/** The single file slot the publication form sends. */
const uploadDocument = upload.single('document');

module.exports = { publicationUploadsDir, storedPathFor, uploadDocument, MAX_BYTES };
