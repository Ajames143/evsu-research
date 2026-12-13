const path = require('path');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const { ensureDir } = require('../infrastructure/fileStore');

/**
 * Upload handling for custom Certificate Templates (.docx or .pdf).
 */
const certificateTemplatesDir = ensureDir(
  path.resolve(__dirname, '..', process.env.UPLOAD_PATH || 'uploads', 'certificate_templates')
);

const storedPathFor = (filename) => `uploads/certificate_templates/${filename}`;

const MAX_BYTES = 10 * 1024 * 1024; // 10MB

// Legacy binary .doc is not accepted: placeholders can only be filled inside
// the .docx format, and Word saves either on request.
const TEMPLATE_MIMES = new Map([
  ['.pdf', 'application/pdf'],
  ['.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
]);

// Some browsers and OSes send a .docx as a generic binary stream, so an
// unhelpful type is tolerated — but only alongside an allowed extension.
const NEUTRAL_MIMES = ['application/octet-stream', 'application/x-zip-compressed', ''];

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, certificateTemplatesDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${uuidv4()}${ext}`);
    },
  }),
  fileFilter: (_req, file, cb) => {
    // The extension decides, because the extension is what gets written to disk:
    // accepting on the declared MIME type alone would store an arbitrary
    // attacker-chosen extension under the uploads directory.
    const ext = path.extname(file.originalname).toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    const expectedMime = TEMPLATE_MIMES.get(ext);
    if (expectedMime && (expectedMime === mime || NEUTRAL_MIMES.includes(mime))) {
      file.mimetype = expectedMime;
      return cb(null, true);
    }
    cb(new Error('Invalid file type. Custom certificate template must be a Word document (.docx) or a PDF (.pdf).'), false);
  },
  limits: { fileSize: MAX_BYTES },
});

const uploadCertificateTemplate = upload.single('template');

module.exports = {
  certificateTemplatesDir,
  storedPathFor,
  uploadCertificateTemplate,
  MAX_BYTES,
};
