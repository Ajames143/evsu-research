const path = require('path');
const fileAccessRepository = require('../repositories/fileAccessRepository');
const proposalRepository   = require('../repositories/proposalRepository');
const chatRepository       = require('../repositories/chatRepository');
const reviewRepository     = require('../repositories/reviewRepository');
const OrgScopeService      = require('../services/orgScopeService');

/**
 * Authorization for /uploads/*.
 *
 * The previous gate checked only that *a* valid JWT was present, so any logged-in
 * account could fetch any proposal document or chat attachment given its path —
 * authentication without authorization (audit finding A-13). Only the entropy of
 * the UUID filename stood between a curious user and every file on the server.
 *
 * This resolves the requested path back to the row that owns it and applies the
 * same rules the owning API route would:
 *
 *   uploads/proposals/<uuid>.<ext>  proposal document — the proposal's owner, any
 *                                   listed author, or a manager
 *   chat/<uuid>.<ext>               chat attachment — participants of the
 *                                   conversation the message belongs to
 *   uploads/photos/<uuid>.<ext>     profile photo — any authenticated user
 *                                   (these are shown in directories and chat)
 *   uploads/policies/<uuid>.<ext>   policy issuance — any authenticated user
 *                                   once published; drafts and archived
 *                                   issuances stay with admin/coordinator
 *   uploads/presentations/<uuid>    conference-presentation document — the
 *                                   faculty member who owns the record, or a
 *                                   manager
 *   uploads/publications/<uuid>     the PDF of a publication — its author, a
 *                                   linked co-author, or a manager
 *
 * Anything that resolves to no known row is refused. Failing closed matters more
 * than convenience here: an unrecognised path is either a stale reference or an
 * enumeration attempt.
 */

const MANAGER_ROLES = ['admin', 'coordinator', 'staff', 'director'];

/** Managers and oversight roles may read any submitted document. */
function isManager(role) {
  return MANAGER_ROLES.includes(role);
}

function mayReadResearchEvidence(role) {
  return isManager(role) || role === 'monitoring_viewer';
}

async function canReadProposalDocument(user, storedPath) {
  const doc = await fileAccessRepository.findProposalDocumentOwner(storedPath);
  if (!doc) return false;
  if (mayReadResearchEvidence(user.role)) return OrgScopeService.covers(user, doc.instructor_id);

  if (user.instructor_id && doc.instructor_id === user.instructor_id) return true;

  // A reviewer needs the paper's evidence to score it, but only while an
  // explicit assignment links this account to this submission.
  if (await reviewRepository.findOwnAssignment(doc.proposal_id, user.id)) return true;

  // Faculty: owner, or a named author on the submission.
  if (!user.instructor_id) return false;

  const authored = await proposalRepository.findAuthorship(doc.proposal_id, user.instructor_id);
  return !!authored;
}

async function canReadChatAttachment(user, storedPath) {
  const row = await fileAccessRepository.findAttachmentConversation(storedPath);
  if (!row) return false;

  const participation = await chatRepository.findParticipation(row.conversation_id, user.id);
  return !!participation;
}

/**
 * A published issuance is readable by everyone who is logged in — that is the
 * point of the register. A draft or an archived one follows the same rule the
 * policies route applies to the row itself.
 */
async function canReadPolicyDocument(user, storedPath) {
  const row = await fileAccessRepository.findPolicyStatus(storedPath);
  if (!row) return false;
  if (['active', 'superseded'].includes(row.status)) return true;
  return ['admin', 'coordinator'].includes(user.role);
}

/**
 * A presentation's abstract, acceptance letter, travel authority and
 * certificate are the faculty member's own paperwork, not a public register —
 * so unlike a published policy they stay with the owner and the office.
 */
async function canReadPresentationDocument(user, storedPath) {
  const row = await fileAccessRepository.findPresentationDocumentOwner(storedPath);
  if (!row) return false;
  if (mayReadResearchEvidence(user.role)) return OrgScopeService.covers(user, row.instructor_id);
  return !!user.instructor_id && row.instructor_id === user.instructor_id;
}

/**
 * The paper itself. Everyone named on it may read it — the author and the
 * co-authors who hold an account, which is the same set the publications list
 * shows the row to — plus the office.
 */
async function canReadPublicationFile(user, storedPath) {
  const row = await fileAccessRepository.findPublicationFileOwner(storedPath);
  if (!row) return false;
  if (mayReadResearchEvidence(user.role)) return OrgScopeService.covers(user, row.instructor_id);
  if (!user.instructor_id) return false;
  if (row.instructor_id === user.instructor_id) return true;

  return String(row.co_author_ids || '').split(',').includes(String(user.instructor_id));
}

async function canReadPhoto(storedFilename) {
  const row = await fileAccessRepository.findPhotoOwner(storedFilename);
  return !!row;
}

/**
 * Express middleware. Assumes verifyToken has already populated req.user.
 * Mounted with app.use('/uploads', ...), so req.path is the path beneath it,
 * e.g. "/proposals/<uuid>.pdf".
 */
async function authorizeFileAccess(req, res, next) {
  const requested = decodeURIComponent(req.path || '').replace(/^\/+/, '');

  // Reject traversal before touching the filesystem or the database. normalize()
  // collapses "a/../b" so a payload cannot smuggle segments past a naive check.
  const normalized = path.posix.normalize(requested.replace(/\\/g, '/'));
  if (normalized.startsWith('..') || normalized.includes('../') || path.posix.isAbsolute(normalized)) {
    return res.status(400).json({ error: 'Invalid file path.' });
  }

  try {
    const [folder, filename] = [
      normalized.split('/').slice(0, -1).join('/'),
      normalized.split('/').pop(),
    ];

    let allowed = false;
    if (folder === 'proposals') {
      // proposal_documents.file_path is stored with the "uploads/" prefix.
      allowed = await canReadProposalDocument(req.user, `uploads/${normalized}`);
    } else if (folder === 'chat') {
      // message_attachments.file_path is stored without it.
      allowed = await canReadChatAttachment(req.user, normalized);
    } else if (folder === 'photos') {
      allowed = await canReadPhoto(filename);
    } else if (folder === 'policies') {
      // policies.file_path is stored with the "uploads/" prefix.
      allowed = await canReadPolicyDocument(req.user, `uploads/${normalized}`);
    } else if (folder === 'presentations') {
      // presentation_documents.file_path is stored with the "uploads/" prefix.
      allowed = await canReadPresentationDocument(req.user, `uploads/${normalized}`);
    } else if (folder === 'publications') {
      // publications.file_path is stored with the "uploads/" prefix.
      allowed = await canReadPublicationFile(req.user, `uploads/${normalized}`);
    } else if (folder === 'certificate_templates') {
      // Certificate templates can be read by managers and authenticated faculty
      allowed = isManager(req.user.role) || req.user.role === 'faculty';
    }

    if (!allowed) {
      return res.status(403).json({ error: 'You do not have permission to access this file.' });
    }
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = { authorizeFileAccess };
