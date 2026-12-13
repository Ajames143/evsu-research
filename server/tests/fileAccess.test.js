const request = require('supertest');
const express = require('express');

jest.mock('../config/db', () => ({ query: jest.fn(), getConnection: jest.fn() }));

jest.mock('../repositories/fileAccessRepository', () => ({
  findProposalDocumentOwner:     jest.fn(),
  findAttachmentConversation:    jest.fn(),
  findPolicyStatus:              jest.fn(),
  findPresentationDocumentOwner: jest.fn(),
  findPhotoOwner:                jest.fn(),
}));
jest.mock('../repositories/proposalRepository', () => ({ findAuthorship: jest.fn() }));
jest.mock('../repositories/reviewRepository', () => ({ findOwnAssignment: jest.fn() }));
jest.mock('../repositories/chatRepository',     () => ({ findParticipation: jest.fn() }));
jest.mock('../services/orgScopeService', () => ({ covers: jest.fn() }));

const fileAccessRepository = require('../repositories/fileAccessRepository');
const proposalRepository   = require('../repositories/proposalRepository');
const reviewRepository     = require('../repositories/reviewRepository');
const chatRepository       = require('../repositories/chatRepository');
const OrgScopeService      = require('../services/orgScopeService');
const { authorizeFileAccess } = require('../middleware/fileAccess');
const { setProtectedUploadHeaders } = require('../middleware/uploadTypes');

it('uses a private, non-cacheable response for supported evidence', () => {
  const res = { setHeader: jest.fn() };
  setProtectedUploadHeaders(res, 'evidence.pdf');
  expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-store');
  expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'application/pdf');
  expect(res.setHeader).not.toHaveBeenCalledWith('Content-Disposition', expect.anything());
});

it('serves legacy files with unsupported extensions as inert downloads', () => {
  const res = { setHeader: jest.fn() };
  setProtectedUploadHeaders(res, 'attachment.unknown');
  expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'application/octet-stream');
  expect(res.setHeader).toHaveBeenCalledWith('Content-Disposition', 'attachment; filename="file.download"');
});

/**
 * Authorization for /uploads/* (audit finding A-13).
 *
 * This middleware is the only thing standing between a logged-in account and
 * every file on the server — the filenames are UUIDs, but entropy is not an
 * access rule. These tests pin the two halves that matter: each folder resolves
 * to the right ownership question, and anything unrecognised fails closed.
 *
 * The repositories are mocked because the rules under test are the middleware's,
 * not SQL's. Every lookup returns a single row or undefined, matching
 * BaseRepository.row() — a lookup that returned [] instead would be truthy and
 * silently open the gate, so the "miss" cases below assert on undefined.
 */
describe('authorizeFileAccess', () => {
  let app;
  let user;

  const OWNER   = { id: 7,  role: 'faculty',     instructor_id: 34 };
  const OTHER   = { id: 8,  role: 'faculty',     instructor_id: 99 };
  const MANAGER = { id: 9,  role: 'coordinator', instructor_id: null };

  beforeAll(() => {
    app = express();
    // verifyToken runs before this in production; stand in for what it populates.
    app.use('/uploads', (req, _res, next) => { req.user = user; next(); });
    app.use('/uploads', authorizeFileAccess);
    app.use('/uploads', (_req, res) => res.json({ served: true }));
    app.use((err, _req, res, _next) => res.status(500).json({ error: err.message }));
  });

  beforeEach(() => {
    jest.clearAllMocks();
    OrgScopeService.covers.mockResolvedValue(true);
    reviewRepository.findOwnAssignment.mockResolvedValue(undefined);
    user = OWNER;
  });

  const get = (p) => request(app).get(`/uploads${p}`);

  // ── Path handling ───────────────────────────────────────────────────────────
  describe('path traversal', () => {
    it.each([
      ['/%2e%2e%2fetc%2fpasswd',                      'encoded ../ at the root'],
      ['/proposals/%2e%2e%2f%2e%2e%2fconfig%2fdb.js', 'encoded ../ mid-path'],
    ])('rejects %s (%s) with 400 before any lookup', async (p) => {
      const res = await get(p);
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Invalid file path.');
      expect(fileAccessRepository.findProposalDocumentOwner).not.toHaveBeenCalled();
    });

    it('refuses a folder it does not recognise', async () => {
      const res = await get('/secrets/anything.pdf');
      expect(res.status).toBe(403);
    });

    it('refuses a bare filename at the uploads root', async () => {
      const res = await get('/loose.pdf');
      expect(res.status).toBe(403);
    });
  });

  // ── Proposal documents ──────────────────────────────────────────────────────
  describe('proposal documents', () => {
    it('serves the proposal owner their own document', async () => {
      fileAccessRepository.findProposalDocumentOwner.mockResolvedValue({ proposal_id: 13, instructor_id: 34 });
      const res = await get('/proposals/abc.pdf');
      expect(res.status).toBe(200);
      // The row is stored with the "uploads/" prefix; the lookup must add it back.
      expect(fileAccessRepository.findProposalDocumentOwner).toHaveBeenCalledWith('uploads/proposals/abc.pdf');
      expect(proposalRepository.findAuthorship).not.toHaveBeenCalled();
    });

    it('serves a named co-author who does not own the proposal', async () => {
      user = OTHER;
      fileAccessRepository.findProposalDocumentOwner.mockResolvedValue({ proposal_id: 13, instructor_id: 34 });
      proposalRepository.findAuthorship.mockResolvedValue({ id: 5 });
      const res = await get('/proposals/abc.pdf');
      expect(res.status).toBe(200);
      expect(proposalRepository.findAuthorship).toHaveBeenCalledWith(13, 99);
    });

    it('refuses a faculty member who is neither owner nor author', async () => {
      user = OTHER;
      fileAccessRepository.findProposalDocumentOwner.mockResolvedValue({ proposal_id: 13, instructor_id: 34 });
      proposalRepository.findAuthorship.mockResolvedValue(undefined);
      const res = await get('/proposals/abc.pdf');
      expect(res.status).toBe(403);
    });

    it('serves a manager any proposal document', async () => {
      user = MANAGER;
      fileAccessRepository.findProposalDocumentOwner.mockResolvedValue({ proposal_id: 13, instructor_id: 34 });
      const res = await get('/proposals/abc.pdf');
      expect(res.status).toBe(200);
      expect(OrgScopeService.covers).toHaveBeenCalledWith(MANAGER, 34);
      expect(proposalRepository.findAuthorship).not.toHaveBeenCalled();
    });

    it('serves a proposal document to its assigned external reviewer', async () => {
      user = { id: 44, role: 'external_reviewer', instructor_id: null };
      fileAccessRepository.findProposalDocumentOwner.mockResolvedValue({ proposal_id: 13, instructor_id: 34 });
      reviewRepository.findOwnAssignment.mockResolvedValue({ id: 91 });

      expect((await get('/proposals/abc.pdf')).status).toBe(200);
      expect(reviewRepository.findOwnAssignment).toHaveBeenCalledWith(13, 44);
    });

    it('refuses a manager whose organisational scope does not cover the proposal', async () => {
      user = MANAGER;
      OrgScopeService.covers.mockResolvedValue(false);
      fileAccessRepository.findProposalDocumentOwner.mockResolvedValue({ proposal_id: 13, instructor_id: 34 });
      expect((await get('/proposals/abc.pdf')).status).toBe(403);
    });

    it('refuses a faculty account with no faculty record', async () => {
      user = { id: 8, role: 'faculty', instructor_id: null };
      fileAccessRepository.findProposalDocumentOwner.mockResolvedValue({ proposal_id: 13, instructor_id: 34 });
      const res = await get('/proposals/abc.pdf');
      expect(res.status).toBe(403);
    });

    it('fails closed when the path matches no document', async () => {
      fileAccessRepository.findProposalDocumentOwner.mockResolvedValue(undefined);
      const res = await get('/proposals/ghost.pdf');
      expect(res.status).toBe(403);
    });

    it('fails closed for a manager too when the path matches no document', async () => {
      user = MANAGER;
      fileAccessRepository.findProposalDocumentOwner.mockResolvedValue(undefined);
      const res = await get('/proposals/ghost.pdf');
      expect(res.status).toBe(403);
    });
  });

  // ── Chat attachments ────────────────────────────────────────────────────────
  describe('chat attachments', () => {
    it('serves a participant of the conversation', async () => {
      fileAccessRepository.findAttachmentConversation.mockResolvedValue({ conversation_id: 3 });
      chatRepository.findParticipation.mockResolvedValue({ id: 1 });
      const res = await get('/chat/abc.png');
      expect(res.status).toBe(200);
      // message_attachments.file_path is stored WITHOUT the "uploads/" prefix.
      expect(fileAccessRepository.findAttachmentConversation).toHaveBeenCalledWith('chat/abc.png');
      expect(chatRepository.findParticipation).toHaveBeenCalledWith(3, 7);
    });

    it('refuses a non-participant', async () => {
      fileAccessRepository.findAttachmentConversation.mockResolvedValue({ conversation_id: 3 });
      chatRepository.findParticipation.mockResolvedValue(undefined);
      const res = await get('/chat/abc.png');
      expect(res.status).toBe(403);
    });

    it('refuses a manager who is not in the conversation — chat has no oversight role', async () => {
      user = MANAGER;
      fileAccessRepository.findAttachmentConversation.mockResolvedValue({ conversation_id: 3 });
      chatRepository.findParticipation.mockResolvedValue(undefined);
      const res = await get('/chat/abc.png');
      expect(res.status).toBe(403);
    });

    it('fails closed when the attachment is unknown', async () => {
      fileAccessRepository.findAttachmentConversation.mockResolvedValue(undefined);
      const res = await get('/chat/ghost.png');
      expect(res.status).toBe(403);
      expect(chatRepository.findParticipation).not.toHaveBeenCalled();
    });
  });

  // ── Policies ────────────────────────────────────────────────────────────────
  describe('policy issuances', () => {
    it.each(['active', 'superseded'])('serves a published (%s) issuance to any logged-in user', async (status) => {
      fileAccessRepository.findPolicyStatus.mockResolvedValue({ status });
      const res = await get('/policies/abc.pdf');
      expect(res.status).toBe(200);
    });

    it('keeps a draft with admin and coordinator', async () => {
      user = MANAGER;
      fileAccessRepository.findPolicyStatus.mockResolvedValue({ status: 'draft' });
      expect((await get('/policies/abc.pdf')).status).toBe(200);
    });

    it('refuses a draft to faculty', async () => {
      fileAccessRepository.findPolicyStatus.mockResolvedValue({ status: 'draft' });
      expect((await get('/policies/abc.pdf')).status).toBe(403);
    });

    it('refuses a draft to a director — manager status does not extend here', async () => {
      user = { id: 9, role: 'director', instructor_id: null };
      fileAccessRepository.findPolicyStatus.mockResolvedValue({ status: 'draft' });
      expect((await get('/policies/abc.pdf')).status).toBe(403);
    });

    it('fails closed on an unknown or soft-deleted policy', async () => {
      fileAccessRepository.findPolicyStatus.mockResolvedValue(undefined);
      expect((await get('/policies/ghost.pdf')).status).toBe(403);
    });
  });

  // ── Presentation documents ──────────────────────────────────────────────────
  describe('presentation documents', () => {
    it('serves the faculty member who owns the record', async () => {
      fileAccessRepository.findPresentationDocumentOwner.mockResolvedValue({ instructor_id: 34 });
      const res = await get('/presentations/abc.pdf');
      expect(res.status).toBe(200);
      expect(fileAccessRepository.findPresentationDocumentOwner)
        .toHaveBeenCalledWith('uploads/presentations/abc.pdf');
    });

    it('refuses another faculty member', async () => {
      user = OTHER;
      fileAccessRepository.findPresentationDocumentOwner.mockResolvedValue({ instructor_id: 34 });
      expect((await get('/presentations/abc.pdf')).status).toBe(403);
    });

    it('serves a manager', async () => {
      user = MANAGER;
      fileAccessRepository.findPresentationDocumentOwner.mockResolvedValue({ instructor_id: 34 });
      expect((await get('/presentations/abc.pdf')).status).toBe(200);
    });

    it('fails closed on an unknown or soft-deleted record', async () => {
      fileAccessRepository.findPresentationDocumentOwner.mockResolvedValue(undefined);
      expect((await get('/presentations/ghost.pdf')).status).toBe(403);
    });
  });

  // ── Photos ──────────────────────────────────────────────────────────────────
  describe('profile photos', () => {
    it('serves a photo that belongs to some faculty member', async () => {
      fileAccessRepository.findPhotoOwner.mockResolvedValue({ user_id: 12 });
      const res = await get('/photos/abc.jpg');
      expect(res.status).toBe(200);
      // Photos are matched on the bare filename, not the stored path.
      expect(fileAccessRepository.findPhotoOwner).toHaveBeenCalledWith('abc.jpg');
    });

    it('serves a photo whose faculty row has no linked user account', async () => {
      // SELECT user_id can be NULL; the row still proves the file is a real photo.
      fileAccessRepository.findPhotoOwner.mockResolvedValue({ user_id: null });
      expect((await get('/photos/abc.jpg')).status).toBe(200);
    });

    it("refuses a filename that is nobody's current photo", async () => {
      fileAccessRepository.findPhotoOwner.mockResolvedValue(undefined);
      expect((await get('/photos/ghost.jpg')).status).toBe(403);
    });
  });

  // ── Failure handling ────────────────────────────────────────────────────────
  it('passes a repository error to the error handler rather than allowing the read', async () => {
    fileAccessRepository.findProposalDocumentOwner.mockRejectedValue(new Error('db down'));
    const res = await get('/proposals/abc.pdf');
    expect(res.status).toBe(500);
    expect(res.body.served).toBeUndefined();
  });
});
