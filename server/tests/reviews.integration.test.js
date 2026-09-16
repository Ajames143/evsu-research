const request = require('supertest');
const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');

const db = require('../config/db');
jest.mock('../config/db', () => ({ query: jest.fn(), getConnection: jest.fn() }));
// Campus/college scoping has its own tests (orgScope.test.js).
jest.mock('../services/orgScopeService', () => ({ assertCovers: jest.fn(), covers: jest.fn(() => Promise.resolve(true)) }));
jest.mock('../utils/logger', () => ({
  logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn() },
  requestLogger: (_req, _res, next) => next(),
}));
jest.mock('../services/notificationService', () => ({
  notify: jest.fn().mockResolvedValue(null),
  notifyProposalStatusChange: jest.fn().mockResolvedValue(null),
  emitToMonitors: jest.fn(),
}));

process.env.JWT_SECRET = 'test_jwt_secret';

const { invalidateUser } = require('../middleware/auth');
const reviewsRouter = require('../routes/reviews');

function actor({ id, role, instructor_id = null }) {
  return {
    token: jwt.sign({ id, role, instructor_id, tv: 0 }, process.env.JWT_SECRET, { expiresIn: '1h' }),
    row: { id, role, position: null, is_active: 1, deleted_at: null, token_version: 0 },
    id,
  };
}

const ADMIN    = actor({ id: 1, role: 'admin' });
const COORD    = actor({ id: 2, role: 'coordinator' });
const MENTOR   = actor({ id: 7, role: 'faculty', instructor_id: 70 });
const OUTSIDER = actor({ id: 8, role: 'faculty', instructor_id: 80 });

/** A connection stub standing in for db.getConnection() in a transaction. */
function txn() {
  const conn = {
    query: jest.fn().mockResolvedValue([[]]),
    beginTransaction: jest.fn().mockResolvedValue(),
    commit: jest.fn().mockResolvedValue(),
    rollback: jest.fn().mockResolvedValue(),
    release: jest.fn(),
  };
  db.getConnection.mockResolvedValue(conn);
  return conn;
}

describe('Reviews API', () => {
  let app;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/reviews', reviewsRouter);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // clearAllMocks leaves queued mockResolvedValueOnce values in place; a test
    // that does not consume all of its own would shift the next test's mocks.
    db.query.mockReset();
    db.getConnection.mockReset();
    db.query.mockResolvedValue([[]]);
    [ADMIN, COORD, MENTOR, OUTSIDER].forEach(a => invalidateUser(a.id));
  });

  const asUser = (a) => { db.query.mockResolvedValueOnce([[a.row]]); return a.token; };

  // ── The router no longer role-gates every endpoint, so the reviewer-facing
  //    ones must authorize on assignment ownership instead. ──
  describe('assignment ownership is the authorization, not role', () => {
    it('refuses a score sheet on an assignment belonging to someone else', async () => {
      const conn = txn();
      conn.query.mockResolvedValueOnce([[{
        id: 9, proposal_id: 3, reviewer_id: MENTOR.id, stage: 'research_hearing',
        round: 1, status: 'pending', submission_type: 'proposal',
      }]]);

      const res = await request(app)
        .post('/api/reviews/assignments/9/submit')
        .set('Cookie', [`token=${asUser(OUTSIDER)}`])
        .send({ scores: [{ criterion_id: 1, score: 5 }], comments: 'Looks fine.' });

      expect(res.status).toBe(403);
      expect(conn.rollback).toHaveBeenCalled();
    });

    it('refuses to open an assignment belonging to someone else', async () => {
      const token = asUser(OUTSIDER);
      db.query.mockResolvedValueOnce([[{
        id: 9, proposal_id: 3, reviewer_id: MENTOR.id, status: 'pending',
        title: 'X', submission_type: 'proposal',
      }]]);

      const res = await request(app)
        .get('/api/reviews/assignments/9')
        .set('Cookie', [`token=${token}`]);

      expect(res.status).toBe(403);
    });

    it('refuses a second score sheet on an assignment already submitted', async () => {
      const conn = txn();
      conn.query.mockResolvedValueOnce([[{
        id: 9, proposal_id: 3, reviewer_id: MENTOR.id, stage: 'research_hearing',
        round: 1, status: 'submitted', submission_type: 'proposal',
      }]]);

      const res = await request(app)
        .post('/api/reviews/assignments/9/submit')
        .set('Cookie', [`token=${asUser(MENTOR)}`])
        .send({ scores: [{ criterion_id: 1, score: 5 }], comments: 'Again.' });

      expect(res.status).toBe(409);
    });
  });

  // ── Panel management stays chair-only. ──
  describe('panel management is chair-only', () => {
    it('refuses a non-chair seating a panel', async () => {
      const res = await request(app)
        .post('/api/reviews/3/assignments')
        .set('Cookie', [`token=${asUser(MENTOR)}`])
        .send({ reviewer_ids: [7] });

      expect(res.status).toBe(403);
    });

    it('refuses a non-chair reading the eligible pool', async () => {
      const res = await request(app)
        .get('/api/reviews/eligible-reviewers?proposal_id=3')
        .set('Cookie', [`token=${asUser(OUTSIDER)}`]);

      expect(res.status).toBe(403);
    });
  });

  // ── The quorum gate: the point of the whole feature. ──
  describe('quorum', () => {
    /** Queues the reads recordDecision performs up to the quorum check. */
    function queueDecisionReads(conn, { stage, submittedCount }) {
      conn.query
        // the proposal
        .mockResolvedValueOnce([[{ title: 'T', submission_type: 'proposal', stage, user_id: 99 }]])
        // reviewSettings
        .mockResolvedValueOnce([[
          { setting_key: 'review_min_reviewers', setting_value: '2' },
          { setting_key: 'review_band_approve',  setting_value: '80' },
          { setting_key: 'review_band_revise',   setting_value: '60' },
        ]])
        // currentRound
        .mockResolvedValueOnce([[{ r: 1 }]])
        // submitted count
        .mockResolvedValueOnce([[{ n: submittedCount }]]);
    }

    it('refuses a decision while the panel is short, and says by how much', async () => {
      const conn = txn();
      queueDecisionReads(conn, { stage: 'research_hearing', submittedCount: 1 });

      const res = await request(app)
        .post('/api/reviews/3/decision')
        .set('Cookie', [`token=${asUser(COORD)}`])
        .send({ decision: 'approve', comments: 'Good work.' });

      expect(res.status).toBe(409);
      expect(res.body.reason).toBe('quorum');
      expect(res.body.submitted_count).toBe(1);
      expect(res.body.min_reviewers).toBe(2);
      expect(conn.rollback).toHaveBeenCalled();
    });

    it('proceeds when an override reason is given, and records it', async () => {
      const conn = txn();
      queueDecisionReads(conn, { stage: 'research_hearing', submittedCount: 1 });

      const res = await request(app)
        .post('/api/reviews/3/decision')
        .set('Cookie', [`token=${asUser(ADMIN)}`])
        .send({ decision: 'approve', comments: 'Good work.', override_reason: 'Second reviewer on leave.' });

      expect(res.status).toBe(200);
      const insert = conn.query.mock.calls.find(c => /INSERT INTO reviews/.test(c[0]));
      expect(insert).toBeTruthy();
      // The override is part of the permanent record, not a silent bypass.
      expect(insert[1][4]).toContain('[Quorum override]');
      expect(insert[1][4]).toContain('Second reviewer on leave.');
      expect(conn.commit).toHaveBeenCalled();
    });

    it('proceeds without an override once the panel has filed enough', async () => {
      const conn = txn();
      queueDecisionReads(conn, { stage: 'research_hearing', submittedCount: 2 });

      const res = await request(app)
        .post('/api/reviews/3/decision')
        .set('Cookie', [`token=${asUser(COORD)}`])
        .send({ decision: 'approve', comments: 'Cleared by the panel.' });

      expect(res.status).toBe(200);
      const insert = conn.query.mock.calls.find(c => /INSERT INTO reviews/.test(c[0]));
      expect(insert[1][4]).not.toContain('[Quorum override]');
    });

    it('does not apply a quorum before a hearing has been convened', async () => {
      // At 'submitted' there is no panel to be short of, so revise/reject must
      // stay available exactly as they were before the rubric existed.
      const conn = txn();
      conn.query
        .mockResolvedValueOnce([[{ title: 'T', submission_type: 'proposal', stage: 'submitted', user_id: 99 }]])
        .mockResolvedValueOnce([[{ setting_key: 'review_min_reviewers', setting_value: '2' }]]);

      const res = await request(app)
        .post('/api/reviews/3/decision')
        .set('Cookie', [`token=${asUser(COORD)}`])
        .send({ decision: 'revise', comments: 'Tighten the objectives.' });

      expect(res.status).toBe(200);
      expect(conn.commit).toHaveBeenCalled();
    });

    it('still refuses a transition the workflow forbids', async () => {
      const conn = txn();
      conn.query.mockResolvedValueOnce([[
        { title: 'T', submission_type: 'proposal', stage: 'submitted', user_id: 99 },
      ]]);

      const res = await request(app)
        .post('/api/reviews/3/decision')
        .set('Cookie', [`token=${asUser(ADMIN)}`])
        .send({ decision: 'approve', comments: 'Skipping the hearing.' });

      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/Cannot move/);
    });
  });

  // ── The legacy alias must behave identically. ──
  describe('POST / alias', () => {
    it('routes through the same decision handler', async () => {
      const conn = txn();
      conn.query
        .mockResolvedValueOnce([[{ title: 'T', submission_type: 'proposal', stage: 'submitted', user_id: 99 }]])
        .mockResolvedValueOnce([[{ setting_key: 'review_min_reviewers', setting_value: '2' }]]);

      const res = await request(app)
        .post('/api/reviews')
        .set('Cookie', [`token=${asUser(COORD)}`])
        .send({ proposal_id: 3, decision: 'revise', comments: 'Needs work.' });

      expect(res.status).toBe(200);
    });
  });
});
