const multer = require('multer');
const path   = require('path');
const fs     = require('fs');
const { v4: uuidv4 } = require('uuid');

// path.resolve (not join) so UPLOAD_PATH may also be an absolute directory —
// the packaged desktop app points it at a writable folder outside the install.
const UPLOAD_DIR = path.resolve(__dirname, '..', process.env.UPLOAD_PATH || 'uploads', 'proposals');

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    // UUID-based filename preserving original extension for security
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${uuidv4()}${ext}`);
  },
});

const ALLOWED_MIMES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
];

/**
 * Magic byte signatures for allowed file types.
 * Validates actual file content, not just the MIME type header.
 */
const MAGIC_BYTES = {
  // PDF: %PDF
  pdf:  Buffer.from([0x25, 0x50, 0x44, 0x46]),
  // ZIP-based (docx, xlsx, pptx): PK\x03\x04
  zip:  Buffer.from([0x50, 0x4B, 0x03, 0x04]),
  // Legacy Office (doc, xls, ppt): D0 CF 11 E0
  ole:  Buffer.from([0xD0, 0xCF, 0x11, 0xE0]),
  // Images
  jpeg: Buffer.from([0xFF, 0xD8, 0xFF]),
  png:  Buffer.from([0x89, 0x50, 0x4E, 0x47]),
  gif:  Buffer.from([0x47, 0x49, 0x46, 0x38]),
  webp: Buffer.from([0x52, 0x49, 0x46, 0x46])
};

/**
 * Check file magic bytes after upload to verify content matches MIME type.
 * Returns true if the file content matches expected signatures.
 */
function validateMagicBytes(filePath, mimetype) {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(4);
    fs.readSync(fd, buf, 0, 4, 0);
    fs.closeSync(fd);

    if (mimetype === 'application/pdf') {
      return buf.compare(MAGIC_BYTES.pdf, 0, 4, 0, 4) === 0;
    }
    // ZIP-based Office formats (docx, xlsx, pptx)
    if (mimetype.includes('openxmlformats')) {
      return buf.compare(MAGIC_BYTES.zip, 0, 4, 0, 4) === 0;
    }
    // Legacy Office formats (doc, xls, ppt)
    if (mimetype.includes('msword') || mimetype.includes('ms-excel') || mimetype.includes('ms-powerpoint')) {
      return buf.compare(MAGIC_BYTES.ole, 0, 4, 0, 4) === 0;
    }
    // Images
    if (mimetype === 'image/jpeg') {
      return buf.compare(MAGIC_BYTES.jpeg, 0, 3, 0, 3) === 0;
    }
    if (mimetype === 'image/png') {
      return buf.compare(MAGIC_BYTES.png, 0, 4, 0, 4) === 0;
    }
    if (mimetype === 'image/gif') {
      return buf.compare(MAGIC_BYTES.gif, 0, 4, 0, 4) === 0;
    }
    if (mimetype === 'image/webp') {
      return buf.compare(MAGIC_BYTES.webp, 0, 4, 0, 4) === 0;
    }
    return false;
  } catch {
    return false;
  }
}

const fileFilter = (_req, file, cb) => {
  if (ALLOWED_MIMES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Allowed: PDF, Word, Excel, PowerPoint.'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
});

module.exports = upload;
module.exports.validateMagicBytes = validateMagicBytes;
