const xss = require('xss');
const { cleanDate } = require('./fieldSchema');

/** The kinds of issuance the register holds, and where each one sits in its life. */
const DOC_TYPES = ['policy', 'guideline', 'memorandum', 'circular', 'manual'];
const STATUSES  = ['draft', 'active', 'superseded', 'archived'];

/** What a non-manager may see: a draft is not an issuance yet, and an archived
 *  one has been withdrawn. */
const PUBLIC_STATUSES = ['active', 'superseded'];

const TYPE_LABELS = {
  policy:     'Policy',
  guideline:  'Guideline',
  memorandum: 'Memorandum',
  circular:   'Circular',
  manual:     'Manual',
};

// multer-parsed bodies bypass the global sanitizeInput middleware, so policy
// fields are cleaned here instead.
const xssOptions = { whiteList: {}, stripIgnoreTag: true, stripIgnoreTagBody: ['script'] };

/** Trimmed, XSS-stripped text — or null for an empty field. */
const clean = (value) =>
  (value === undefined || value === null || value === '' ? null : xss(String(value).trim(), xssOptions));

module.exports = {
  DOC_TYPES,
  STATUSES,
  PUBLIC_STATUSES,
  TYPE_LABELS,
  clean,
  cleanDate,
};
