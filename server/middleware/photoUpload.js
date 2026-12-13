const path   = require('path');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const { ensureDir } = require('../infrastructure/fileStore');
const { extensionForMime } = require('./uploadTypes');

/** Profile photos. Small, image-only, and stored by filename on the faculty row. */
const PHOTO_DIR = path.resolve(__dirname, '..', process.env.UPLOAD_PATH || 'uploads', 'photos');

const PHOTO_MIMES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

const photoUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      // Created lazily: the directory need not exist until someone uploads.
      ensureDir(PHOTO_DIR);
      cb(null, PHOTO_DIR);
    },
    filename: (_req, file, cb) => cb(null, `${uuidv4()}${extensionForMime(file.mimetype)}`),
  }),
  fileFilter: (_req, file, cb) => {
    if (PHOTO_MIMES.includes(file.mimetype)) return cb(null, true);
    cb(new Error('Invalid image type. Allowed: JPG, PNG, GIF, WebP.'), false);
  },
  limits: { fileSize: 2 * 1024 * 1024 }, // 2 MB
});

/** The photo field on the settings form. */
const uploadPhoto = photoUpload.single('photo');

module.exports = { PHOTO_DIR, PHOTO_MIMES, uploadPhoto };
