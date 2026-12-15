const request = require('supertest');
const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const { removeFile, resolveStored } = require('../infrastructure/fileStore');

const db = require('../config/db');
jest.mock('../config/db', () => ({ query: jest.fn(), getConnection: jest.fn() }));
// Keep the shared write limit from carrying request counts across test cases.
jest.mock('../middleware/rateLimiter', () => ({
  ...jest.requireActual('../middleware/rateLimiter'),
  strictLimiter: (_req, _res, next) => next(),
}));
// Campus/college scoping has its own tests (orgScope.test.js).
jest.mock('../services/orgScopeService', () => ({ assertCovers: jest.fn(), covers: jest.fn(() => Promise.resolve(true)) }));
jest.mock('../utils/logger', () => ({
  logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn() },
  requestLogger: (_req, _res, next) => next(),
}));
jest.mock('../services/emailService', () => ({
  newProposalSubmitted: jest.fn().mockResolvedValue(true),
  proposalStatusChanged: jest.fn().mockResolvedValue(true),
}));
jest.mock('../services/notificationService', () => ({
  notifyReviewersNewSubmission: jest.fn().mockResolvedValue(null),
  notifyProposalStatusChange: jest.fn().mockResolvedValue(null),
  emitToMonitors: jest.fn(),
}));

process.env.JWT_SECRET = 'test_jwt_secret';

const { invalidateUser } = require('../middleware/auth');
const proposalsRouter = require('../routes/proposals');

/** A signed token plus the users-table row verifyToken will look up for it. */
function actor({ id, role, instructor_id = null }) {
  return {
    token: jwt.sign({ id, role, instructor_id, tv: 0 }, process.env.JWT_SECRET, { expiresIn: '1h' }),
    row: { id, role, position: null, is_active: 1, deleted_at: null, token_version: 0 },
    id,
  };
}

const ADMIN    = actor({ id: 1, role: 'admin' });
const COORD    = actor({ id: 2, role: 'coordinator' });
const STAFF    = actor({ id: 3, role: 'staff' });
const DIRECTOR = actor({ id: 4, role: 'director' });
const FACULTY  = actor({ id: 5, role: 'faculty', instructor_id: 50 });

describe('Proposals API', () => {
  let app;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/proposals', proposalsRouter);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Default for any call the test does not queue explicitly — notably the
    // audit-log write, which fires asynchronously on response 'finish'.
    db.query.mockResolvedValue([[]]);
    [ADMIN, COORD, STAFF, DIRECTOR, FACULTY].forEach(a => invalidateUser(a.id));
  });

  /** First query in every authenticated request is verifyToken's user lookup. */
  const asUser = (a) => { db.query.mockResolvedValueOnce([[a.row]]); return a.token; };

  it('stores separate Venue and Host values from a Summary Form draft', async () => {
    const conn = {
      query: jest.fn().mockResolvedValue([[]])
        .mockResolvedValueOnce([{ insertId: 42 }])
        .mockResolvedValueOnce([[{ name: 'Faculty Author' }]])
        .mockResolvedValueOnce([[{ id: 50, name: 'Faculty Author', email: null }]]),
      beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
    };
    db.getConnection.mockResolvedValue(conn);

    const res = await request(app)
      .post('/api/proposals/quick')
      .set('Authorization', `Bearer ${asUser(FACULTY)}`)
      .field('submission_type', 'complete_paper')
      .field('title', 'Coastal monitoring study')
      .field('venue', '  EVSU Main Campus  ')
      .field('host', '  RMEO  ');

    expect(res.status).toBe(201);
    const [sql, params] = conn.query.mock.calls[0];
    expect(sql).toMatch(/venue,host,status/);
    expect(params.slice(-2)).toEqual(['EVSU Main Campus', 'RMEO']);
    expect(conn.commit).toHaveBeenCalled();
  });

  describe('PUT /:id/draft-form', () => {
    it('saves only summary fields and leaves full form answers intact', async () => {
      const draft = { id: 42, instructor_id: 50, status: 'draft', submission_type: 'proposal' };
      const conn = {
        query: jest.fn().mockResolvedValue([[]]).mockResolvedValueOnce([[draft]]),
        beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
      };
      db.getConnection.mockResolvedValue(conn);
      const token = asUser(FACULTY);
      db.query.mockResolvedValueOnce([[draft]]);

      const res = await request(app)
        .put('/api/proposals/42/draft-form')
        .set('Authorization', `Bearer ${token}`)
        .field('form_mode', 'summary')
        .field('title', 'Updated summary')
        .field('quarter', '')
        .field('venue', '')
        .field('host', 'RMEO')
        .field('presenter_name', 'Another presenter');

      expect(res.status).toBe(200);
      expect(conn.query).toHaveBeenNthCalledWith(2,
        'UPDATE research_proposals SET title=?,updated_at=NOW(),quarter=?,venue=?,host=? WHERE id=? AND deleted_at IS NULL',
        ['Updated summary', null, null, 'RMEO', 42]);
      expect(conn.commit).toHaveBeenCalled();
    });

    it.each([
      ['draft', 50, 200], ['revision', 50, 200], ['submitted', 50, 409], ['draft', 99, 403],
    ])('handles a %s record owned by %s', async (status, instructorId, expectedStatus) => {
      const conn = {
        query: jest.fn().mockResolvedValue([[]])
          .mockResolvedValueOnce([[{ id: 42, instructor_id: instructorId, status, submission_type: 'complete_paper' }]]),
        beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
      };
      db.getConnection.mockResolvedValue(conn);
      const token = asUser(FACULTY);
      db.query.mockResolvedValueOnce([[{ id: 42, instructor_id: instructorId, status, submission_type: 'complete_paper' }]]);

      const res = await request(app)
        .put('/api/proposals/42/draft-form')
        .set('Authorization', `Bearer ${token}`)
        .field('title', 'Coastal monitoring study')
        .field('quarter', '3')
        .field('venue', 'EVSU Main Campus')
        .field('host', 'RMEO');

      expect(res.status).toBe(expectedStatus);
      if (expectedStatus === 200) {
        expect(res.body.id).toBe(42);
        expect(conn.query).toHaveBeenNthCalledWith(2,
          expect.stringMatching(/UPDATE research_proposals SET .+quarter=\?,venue=\?,host=\?/),
          ['Coastal monitoring study', 0, null, null, null, 3, 'EVSU Main Campus', 'RMEO', 42]);
        expect(conn.commit).toHaveBeenCalled();
      } else {
        if (expectedStatus === 409) expect(conn.rollback).toHaveBeenCalled();
        expect(conn.commit).not.toHaveBeenCalled();
      }
    });

    it('appends a new research file to the existing draft', async () => {
      const conn = {
        query: jest.fn().mockResolvedValue([[]])
          .mockResolvedValueOnce([[{ id: 42, instructor_id: 50, status: 'draft', submission_type: 'complete_paper' }]])
          .mockResolvedValueOnce([[{ docCount: 1 }]]),
        beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
      };
      db.getConnection.mockResolvedValue(conn);
      const token = asUser(FACULTY);
      db.query.mockResolvedValueOnce([[{ id: 42, instructor_id: 50, status: 'draft', submission_type: 'complete_paper' }]]);
      const file = Buffer.from('%PDF-1.7');

      try {
        const res = await request(app)
          .put('/api/proposals/42/draft-form')
          .set('Authorization', `Bearer ${token}`)
          .field('title', 'Coastal monitoring study')
          .attach('documents', file, { filename: 'appendix.pdf', contentType: 'application/pdf' });

        expect(res.status).toBe(200);
        expect(conn.query).toHaveBeenNthCalledWith(3,
          expect.stringMatching(/INSERT INTO proposal_documents/),
          [42, 'complete_paper', 'appendix.pdf', expect.stringMatching(/^uploads\/proposals\/.*\.pdf$/), file.length, 'application/pdf']);
        expect(conn.query.mock.calls.some(([sql]) => /DELETE FROM proposal_documents/.test(sql))).toBe(false);
      } finally {
        const insert = conn.query.mock.calls.find(([sql]) => /INSERT INTO proposal_documents/.test(sql));
        if (insert) removeFile(resolveStored(insert[1][3]));
      }
    });
  });

  describe('POST / — drafts without a call', () => {
    it('saves original form details as an unscheduled draft', async () => {
      const conn = {
        query: jest.fn().mockResolvedValue([[]])
          .mockResolvedValueOnce([{ insertId: 42 }])
          .mockResolvedValueOnce([[{ name: 'Faculty Author' }]])
          .mockResolvedValueOnce([[{ id: 50, name: 'Faculty Author', email: null }]]),
        beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
      };
      db.getConnection.mockResolvedValue(conn);

      const res = await request(app)
        .post('/api/proposals')
        .set('Authorization', `Bearer ${asUser(FACULTY)}`)
        .field('action', 'draft')
        .field('submission_type', 'proposal')
        .field('title', 'Research outside a call')
        .field('presenter_name', 'Faculty Author');

      expect(res.body).toEqual(expect.objectContaining({ id: 42 }));
      expect(res.status).toBe(201);
      expect(conn.query).toHaveBeenNthCalledWith(1,
        expect.stringMatching(/INSERT INTO research_proposals/),
        [50, 'proposal', null, null, 'Faculty Author', null, null, null, 'Research outside a call',
          0, null, null, null, null, null, null, null, null, null, null, null, null, 0, null, null, null, null]);
      expect(conn.commit).toHaveBeenCalled();
    });

    it('saves a draft under a cycle that has no open call, such as an old paper', async () => {
      const conn = {
        query: jest.fn().mockResolvedValue([[]])
          .mockResolvedValueOnce([{ insertId: 43 }])
          .mockResolvedValueOnce([[{ name: 'Faculty Author' }]])
          .mockResolvedValueOnce([[{ id: 50, name: 'Faculty Author', email: null }]]),
        beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
      };
      db.getConnection.mockResolvedValue(conn);

      const res = await request(app)
        .post('/api/proposals')
        .set('Authorization', `Bearer ${asUser(FACULTY)}`)
        .field('action', 'draft')
        .field('submission_type', 'complete_paper')
        .field('cycle_year', '2024')
        .field('quarter', '2')
        .field('title', 'Paper finished in 2024');

      expect(res.status).toBe(201);
      const [, values] = conn.query.mock.calls[0];
      expect(values.slice(1, 4)).toEqual(['complete_paper', 2024, 2]);
    });

    it('requires a call to submit for review', async () => {
      const res = await request(app)
        .post('/api/proposals')
        .set('Authorization', `Bearer ${asUser(FACULTY)}`)
        .field('action', 'submit')
        .field('title', 'Research outside a call');

      expect(res.status).toBe(422);
      expect(res.body.reason).toBe('no_window');
      expect(db.getConnection).not.toHaveBeenCalled();
    });
  });

  describe('POST /quick', () => {
    it.each([['3', 3], [undefined, null]])('saves the draft with quarter %s', async (input, expected) => {
      const conn = {
        query: jest.fn().mockResolvedValue([[]])
          .mockResolvedValueOnce([{ insertId: 42 }])
          .mockResolvedValueOnce([[{ name: 'Faculty Author' }]])
          .mockResolvedValueOnce([[{ id: 50, name: 'Faculty Author', email: null }]]),
        beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
      };
      db.getConnection.mockResolvedValue(conn);

      const draft = request(app)
        .post('/api/proposals/quick')
        .set('Authorization', `Bearer ${asUser(FACULTY)}`)
        .field('submission_type', 'complete_paper')
        .field('title', 'Summary draft');
      if (input !== undefined) draft.field('quarter', input);
      const res = await draft;

      expect(res.status).toBe(201);
      expect(conn.query.mock.calls[0][0]).toMatch(/INSERT INTO research_proposals/);
      expect(conn.query.mock.calls[0][1].slice(0, 4)).toEqual([50, 'complete_paper', null, expected]);
      expect(conn.commit).toHaveBeenCalled();
    });

    it('saves the draft with the cycle year chosen on the Short Form', async () => {
      const conn = {
        query: jest.fn().mockResolvedValue([[]])
          .mockResolvedValueOnce([{ insertId: 42 }])
          .mockResolvedValueOnce([[{ name: 'Faculty Author' }]])
          .mockResolvedValueOnce([[{ id: 50, name: 'Faculty Author', email: null }]]),
        beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
      };
      db.getConnection.mockResolvedValue(conn);

      const res = await request(app)
        .post('/api/proposals/quick')
        .set('Authorization', `Bearer ${asUser(FACULTY)}`)
        .field('submission_type', 'complete_paper')
        .field('title', 'Summary draft')
        .field('cycle_year', '2025')
        .field('quarter', '1');

      expect(res.status).toBe(201);
      expect(conn.query.mock.calls[0][1].slice(0, 4)).toEqual([50, 'complete_paper', 2025, 1]);
    });

    it.each(['1999', '2101', 'abc'])('rejects cycle year %s before writing a draft', async (year) => {
      const res = await request(app)
        .post('/api/proposals/quick')
        .set('Authorization', `Bearer ${asUser(FACULTY)}`)
        .field('title', 'Summary draft')
        .field('cycle_year', year);

      expect(res.status).toBe(400);
      expect(db.getConnection).not.toHaveBeenCalled();
    });

    it('rejects an out-of-range quarter before writing a draft', async () => {
      const res = await request(app)
        .post('/api/proposals/quick')
        .set('Authorization', `Bearer ${asUser(FACULTY)}`)
        .field('title', 'Summary draft')
        .field('quarter', '5');

      expect(res.status).toBe(400);
      expect(db.getConnection).not.toHaveBeenCalled();
    });
  });

  // ── A-4: PUT had no role guard, so read-only roles could rewrite proposals ──
  describe('PUT /:id — write access', () => {
    const body = { title: 'Rewritten title' };

    it.each([['staff', STAFF], ['director', DIRECTOR]])(
      'refuses %s, which is a read-only oversight role', async (_label, who) => {
        const res = await request(app)
          .put('/api/proposals/1')
          .set('Authorization', `Bearer ${asUser(who)}`)
          .send(body);

        expect(res.status).toBe(403);
        // The guard must run before any proposal is loaded.
        expect(db.query).toHaveBeenCalledTimes(1);
      });

    it('lets a coordinator through the role guard', async () => {
      db.query.mockResolvedValueOnce([[COORD.row]]);       // verifyToken
      db.query.mockResolvedValueOnce([[]]);                 // proposal lookup -> not found
      const res = await request(app)
        .put('/api/proposals/1')
        .set('Authorization', `Bearer ${COORD.token}`)
        .send(body);

      expect(res.status).toBe(404);   // past authorization, failed on existence
    });

    it('refuses a faculty member editing a proposal they do not own', async () => {
      db.query.mockResolvedValueOnce([[FACULTY.row]]);
      db.query.mockResolvedValueOnce([[{ id: 1, instructor_id: 99, status: 'draft' }]]);
      const res = await request(app)
        .put('/api/proposals/1')
        .set('Authorization', `Bearer ${FACULTY.token}`)
        .send(body);

      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/only edit your own/i);
    });

    it('allows a faculty member to edit their own proposal while it is under review', async () => {
      const conn = {
        query: jest.fn().mockResolvedValue([{}]),
        beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
      };
      db.getConnection.mockResolvedValue(conn);
      db.query.mockResolvedValueOnce([[FACULTY.row]]);
      db.query.mockResolvedValueOnce([[{ id: 1, instructor_id: 50, status: 'under_review' }]]);
      const res = await request(app)
        .put('/api/proposals/1')
        .set('Authorization', `Bearer ${FACULTY.token}`)
        .send(body);

      expect(res.status).toBe(200);
      expect(conn.commit).toHaveBeenCalled();
    });

    // ── A-11: update used to reject abstract/objectives/methodology as
    //          required, so a freshly created proposal could never be saved
    //          from the edit form. Those fields are gone now (migration 064);
    //          title is the only one an update has to carry.
    it('accepts an update that carries nothing but a title', async () => {
      const conn = {
        query: jest.fn().mockResolvedValue([{}]),
        beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
      };
      db.getConnection.mockResolvedValue(conn);
      db.query.mockResolvedValueOnce([[FACULTY.row]]);
      db.query.mockResolvedValueOnce([[{ id: 1, instructor_id: 50, status: 'draft' }]]);

      const res = await request(app)
        .put('/api/proposals/1')
        .set('Authorization', `Bearer ${FACULTY.token}`)
        .send({ title: 'Title only' });

      expect(res.status).toBe(200);
      expect(conn.commit).toHaveBeenCalled();
    });

    it('still rejects an update with no title', async () => {
      db.query.mockResolvedValueOnce([[FACULTY.row]]);
      db.query.mockResolvedValueOnce([[{ id: 1, instructor_id: 50, status: 'draft' }]]);
      const res = await request(app)
        .put('/api/proposals/1')
        .set('Authorization', `Bearer ${FACULTY.token}`)
        .send({ title: '   ' });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/title is required/i);
    });

    it('rejects unknown Ways Forward pathways', async () => {
      db.query.mockResolvedValueOnce([[FACULTY.row]]);
      db.query.mockResolvedValueOnce([[{ id: 1, instructor_id: 50, status: 'draft' }]]);

      const res = await request(app)
        .put('/api/proposals/1')
        .set('Authorization', `Bearer ${FACULTY.token}`)
        .send({ title: 'Valid title', future_plan_pathways: ['policy_utilization', 'unknown_pathway'] });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/ways forward selections are invalid/i);
      expect(db.getConnection).not.toHaveBeenCalled();
    });
  });

  // ── DELETE and status changes stay manager-only ──
  describe('role guards on the remaining mutations', () => {
    it.each([['staff', STAFF], ['director', DIRECTOR], ['faculty', FACULTY]])(
      'refuses %s deleting a proposal', async (_label, who) => {
        const res = await request(app)
          .delete('/api/proposals/1')
          .set('Authorization', `Bearer ${asUser(who)}`);
        expect(res.status).toBe(403);
      });

    it.each([['staff', STAFF], ['director', DIRECTOR], ['faculty', FACULTY]])(
      'refuses %s changing workflow status', async (_label, who) => {
        const res = await request(app)
          .patch('/api/proposals/1/status')
          .set('Authorization', `Bearer ${asUser(who)}`)
          .send({ action: 'approve' });
        expect(res.status).toBe(403);
      });

    it('refuses an admin with no faculty profile submitting a proposal for review', async () => {
      const res = await request(app)
        .patch('/api/proposals/1/submit')
        .set('Authorization', `Bearer ${asUser(ADMIN)}`);
      expect(res.status).toBe(403);
    });
  });

  // An admin or coordinator who is also on the faculty roster files their own research.
  describe('research filing by an admin or coordinator with a faculty profile', () => {
    it.each([['admin', 7, 54], ['coordinator', 9, 51]])(
      'lets a %s with a profile through the filing guard to the service', async (role, id, instructorId) => {
        const who = actor({ id, role, instructor_id: instructorId });
        invalidateUser(who.id);
        // A blank title is the service's first check, so a 400 here means the
        // route guard passed and nothing was written.
        const res = await request(app)
          .post('/api/proposals/quick')
          .set('Authorization', `Bearer ${asUser(who)}`)
          .send({ title: '' });
        expect(res.status).toBe(400);
        expect(res.body.error).toMatch(/title is required/i);
      });

    it.each([['admin', ADMIN], ['coordinator', COORD]])(
      'still refuses a %s without a faculty profile', async (_label, who) => {
        const res = await request(app)
          .post('/api/proposals/quick')
          .set('Authorization', `Bearer ${asUser(who)}`)
          .send({ title: 'A draft' });
        expect(res.status).toBe(403);
      });

    it.each(['staff', 'director'])(
      'still refuses a %s even with a faculty profile', async (role) => {
        const who = actor({ id: 8, role, instructor_id: 55 });
        invalidateUser(who.id);
        const res = await request(app)
          .post('/api/proposals/quick')
          .set('Authorization', `Bearer ${asUser(who)}`)
          .send({ title: 'A draft' });
        expect(res.status).toBe(403);
      });
  });

  // ── PATCH /:id/status — quorum enforcement (mirrors POST /reviews/:id/decision) ──
  describe('PATCH /:id/status — quorum enforcement', () => {
    /** Stubs a getConnection transaction for changeStage(). */
    function txn() {
      const conn = {
        query:            jest.fn().mockResolvedValue([[]]),
        beginTransaction: jest.fn().mockResolvedValue(),
        commit:           jest.fn().mockResolvedValue(),
        rollback:         jest.fn().mockResolvedValue(),
        release:          jest.fn(),
      };
      db.getConnection.mockResolvedValue(conn);
      return conn;
    }

    /**
     * Queue the db reads changeStage() issues inside the transaction, up to
     * (and including) countSubmittedInRound.
     *
     *  1. proposals.findStage          → proposal row
     *  2. reviewRepository.findSettings → settings rows
     *  3. reviewRepository.findMaxRound → round row
     *  4. reviewRepository.countSubmittedInRound → count row
     */
    function queueChangeStageReads(conn, { stage, submittedCount }) {
      conn.query
        // 1. proposal
        .mockResolvedValueOnce([[{ id: 1, stage, submission_type: 'proposal' }]])
        // 2. reviewSettings
        .mockResolvedValueOnce([[
          { setting_key: 'review_min_reviewers', setting_value: '2' },
          { setting_key: 'review_band_approve',  setting_value: '80' },
          { setting_key: 'review_band_revise',   setting_value: '60' },
        ]])
        // 3. currentRound
        .mockResolvedValueOnce([[{ r: 1 }]])
        // 4. submitted count
        .mockResolvedValueOnce([[{ n: submittedCount }]]);
    }

    it('refuses approve at research_hearing when panel is short, and surfaces quorum details', async () => {
      const conn = txn();
      queueChangeStageReads(conn, { stage: 'research_hearing', submittedCount: 1 });

      const res = await request(app)
        .patch('/api/proposals/1/status')
        .set('Authorization', `Bearer ${asUser(COORD)}`)
        .send({ action: 'approve' });

      expect(res.status).toBe(409);
      expect(res.body.reason).toBe('quorum');
      expect(res.body.submitted_count).toBe(1);
      expect(res.body.min_reviewers).toBe(2);
      expect(conn.rollback).toHaveBeenCalled();
    });

    it('refuses to complete a proposal by hand: its In-House Review completes it', async () => {
      const conn = txn();
      conn.query.mockResolvedValueOnce([[{ id: 1, stage: 'ongoing', submission_type: 'proposal' }]]);

      const res = await request(app)
        .patch('/api/proposals/1/status')
        .set('Authorization', `Bearer ${asUser(COORD)}`)
        .send({ action: 'completed' });

      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/In-House Review/);
      expect(conn.commit).not.toHaveBeenCalled();
    });

    it('proceeds when the required number of reviews have been filed', async () => {
      const conn = txn();
      queueChangeStageReads(conn, { stage: 'research_hearing', submittedCount: 2 });
      // Remaining writes: recordDecision INSERT + applyStageChange UPDATE
      conn.query.mockResolvedValue([{}]);

      const res = await request(app)
        .patch('/api/proposals/1/status')
        .set('Authorization', `Bearer ${asUser(COORD)}`)
        .send({ action: 'approve', comments: 'Panel reviewed.' });

      expect(res.status).toBe(200);
      expect(conn.commit).toHaveBeenCalled();
    });

    it('does not apply a quorum check before a hearing has been convened', async () => {
      // At 'submitted' the proposal has no panel, so revise/reject must stay
      // available — exactly as they are on the panel-decision endpoint.
      const conn = txn();
      conn.query
        // proposal at 'submitted' — canTransition(proposal, submitted → revision) = OK
        .mockResolvedValueOnce([[{ id: 1, stage: 'submitted', submission_type: 'proposal' }]])
        // no quorum queries should follow
        .mockResolvedValue([{}]);

      const res = await request(app)
        .patch('/api/proposals/1/status')
        .set('Authorization', `Bearer ${asUser(COORD)}`)
        .send({ action: 'revise', comments: 'Needs more detail.' });

      expect(res.status).toBe(200);
      expect(conn.commit).toHaveBeenCalled();
    });

    it('still refuses a transition the workflow forbids, regardless of quorum', async () => {
      // 'submitted' → 'approved' is not a valid edge in TRANSITIONS.
      const conn = txn();
      conn.query.mockResolvedValueOnce([[{ id: 1, stage: 'submitted', submission_type: 'proposal' }]]);

      const res = await request(app)
        .patch('/api/proposals/1/status')
        .set('Authorization', `Bearer ${asUser(ADMIN)}`)
        .send({ action: 'approve' });

      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/Cannot move/);
    });

    it('lets ORME (admin) accept a saved complete paper directly as completed research', async () => {
      const conn = txn();
      conn.query
        .mockResolvedValueOnce([[{ id: 1, stage: 'draft', submission_type: 'complete_paper' }]])
        .mockResolvedValue([{}]);

      const res = await request(app)
        .patch('/api/proposals/1/status')
        .set('Authorization', `Bearer ${asUser(ADMIN)}`)
        .send({ action: 'approve', comments: 'Reviewed at the 2025 in-house review.' });

      expect(res.status).toBe(200);
      expect(conn.commit).toHaveBeenCalled();
      const stageUpdate = conn.query.mock.calls.find(([sql]) => /UPDATE research_proposals/i.test(sql));
      expect(stageUpdate[1]).toEqual(expect.arrayContaining(['completed']));
    });

    it('refuses a coordinator accepting a saved complete paper directly', async () => {
      const conn = txn();
      conn.query.mockResolvedValueOnce([[{ id: 1, stage: 'draft', submission_type: 'complete_paper' }]]);

      const res = await request(app)
        .patch('/api/proposals/1/status')
        .set('Authorization', `Bearer ${asUser(COORD)}`)
        .send({ action: 'approve' });

      expect(res.status).toBe(403);
      expect(conn.rollback).toHaveBeenCalled();
    });

    it('still refuses approving a saved proposal directly', async () => {
      const conn = txn();
      conn.query.mockResolvedValueOnce([[{ id: 1, stage: 'draft', submission_type: 'proposal' }]]);

      const res = await request(app)
        .patch('/api/proposals/1/status')
        .set('Authorization', `Bearer ${asUser(ADMIN)}`)
        .send({ action: 'approve' });

      expect(res.status).toBe(409);
    });

    it('lets the lead author mark their own approved proposal as ongoing', async () => {
      const conn = txn();
      conn.query
        .mockResolvedValueOnce([[{ stage: 'approved', submission_type: 'proposal', instructor_id: 50 }]])
        .mockResolvedValue([{}]);

      const res = await request(app)
        .patch('/api/proposals/1/status')
        .set('Authorization', `Bearer ${asUser(FACULTY)}`)
        .send({ action: 'ongoing' });

      expect(res.status).toBe(200);
      expect(conn.commit).toHaveBeenCalled();
    });

    it('refuses faculty marking someone else\'s proposal as ongoing', async () => {
      const conn = txn();
      conn.query.mockResolvedValueOnce([[{ stage: 'approved', submission_type: 'proposal', instructor_id: 99 }]]);

      const res = await request(app)
        .patch('/api/proposals/1/status')
        .set('Authorization', `Bearer ${asUser(FACULTY)}`)
        .send({ action: 'ongoing' });

      expect(res.status).toBe(403);
      expect(conn.rollback).toHaveBeenCalled();
    });
  });

  // ── A-7: scoping must narrow, and must fail closed ──
  describe('GET / — row scoping', () => {
    // Filter options moved to GET /filter-options, so the list is two queries.
    const listMocks = () => {
      db.query.mockResolvedValueOnce([[{ total: 0 }]]);  // count
      db.query.mockResolvedValueOnce([[]]);              // rows
    };

    it('restricts a faculty member to their own instructor_id', async () => {
      db.query.mockResolvedValueOnce([[FACULTY.row]]);
      listMocks();
      await request(app).get('/api/proposals').set('Authorization', `Bearer ${FACULTY.token}`);

      const [sql, params] = db.query.mock.calls[1];
      expect(sql).toContain('rp.instructor_id = ?');
      expect(params).toContain(50);
    });

    it('restricts a faculty member with no profile to an id matching nothing', async () => {
      const orphan = actor({ id: 6, role: 'faculty', instructor_id: null });
      invalidateUser(6);
      db.query.mockResolvedValueOnce([[orphan.row]]);
      listMocks();
      await request(app).get('/api/proposals').set('Authorization', `Bearer ${orphan.token}`);

      const [sql, params] = db.query.mock.calls[1];
      expect(sql).toContain('rp.instructor_id = ?');
      // -1, not "no filter at all" — the old guard returned every proposal here.
      expect(params).toContain(-1);
    });

    it.each([['admin', ADMIN], ['coordinator', COORD], ['staff', STAFF], ['director', DIRECTOR]])(
      'does not scope %s', async (_label, who) => {
        db.query.mockResolvedValueOnce([[who.row]]);
        listMocks();
        await request(app).get('/api/proposals').set('Authorization', `Bearer ${who.token}`);

        const [sql] = db.query.mock.calls[1];
        expect(sql).not.toContain('rp.instructor_id = ?');
      });
  });

  // ── Filters, analytics, filter options, export ──
  describe('filtered reads', () => {
    /** Every db.query call after verifyToken's user lookup. */
    const dataCalls = () => db.query.mock.calls.slice(1);

    // An aggregate over zero rows still returns one row of NULLs, as MySQL does.
    beforeEach(() => {
      db.query.mockImplementation(async (sql) => (/COUNT\(\*\) AS total,/.test(sql) ? [[{ total: 0 }]] : [[]]));
    });

    it('applies filters as parameters after the role scope', async () => {
      db.query.mockResolvedValueOnce([[COORD.row]]);
      db.query.mockResolvedValueOnce([[{ total: 0 }]]);
      db.query.mockResolvedValueOnce([[]]);
      const res = await request(app)
        .get('/api/proposals')
        .query({ stage: 'ongoing,completed', campus: 'Tanauan', search: '50%' })
        .set('Authorization', `Bearer ${COORD.token}`);

      expect(res.status).toBe(200);
      const [sql, params] = dataCalls()[0];
      expect(sql).toContain('rp.stage IN (?, ?)');
      expect(params).toEqual(expect.arrayContaining(['ongoing', 'completed', 'Tanauan', '%50\\%%']));
      expect(sql).not.toContain('Tanauan');
    });

    it('rejects an unknown stage with 400 before querying', async () => {
      const res = await request(app)
        .get('/api/proposals')
        .query({ stage: 'deleted' })
        .set('Authorization', `Bearer ${asUser(ADMIN)}`);

      expect(res.status).toBe(400);
      expect(dataCalls()).toHaveLength(0);
    });

    it('keeps a faculty member scoped in analytics whatever the query asks for', async () => {
      db.query.mockResolvedValueOnce([[FACULTY.row]]);
      const res = await request(app)
        .get('/api/proposals/analytics')
        // Attempts to widen the scope: none of these are filters that can.
        .query({ instructor_id: '99', scope: 'all', role: 'admin' })
        .set('Authorization', `Bearer ${FACULTY.token}`);

      expect(res.status).toBe(200);
      const calls = dataCalls();
      expect(calls.length).toBeGreaterThan(0);
      for (const [sql, params] of calls) {
        expect(sql).toContain('rp.instructor_id = ?');
        expect(params[0]).toBe(50);
        expect(params).not.toContain('99');
      }
    });

    it('returns the analytics shape for an empty slice', async () => {
      db.query.mockResolvedValueOnce([[ADMIN.row]]);
      const res = await request(app)
        .get('/api/proposals/analytics')
        .query({ group: 'quarter' })
        .set('Authorization', `Bearer ${ADMIN.token}`);

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        total: 0,
        trend: { group: 'quarter', points: [] },
        numeric: { budget: { sum: 0 } },
      });
      expect(res.body.kpis.map(k => k.key)).toContain('approval_rate');
      expect(Object.keys(res.body.byField)).toEqual(expect.arrayContaining(['stage', 'campus', 'college']));
    });

    it('rejects an unknown trend grouping', async () => {
      const res = await request(app)
        .get('/api/proposals/analytics')
        .query({ group: 'week' })
        .set('Authorization', `Bearer ${asUser(ADMIN)}`);
      expect(res.status).toBe(400);
    });

    it('scopes filter options to the faculty member too', async () => {
      db.query.mockResolvedValueOnce([[FACULTY.row]]);
      const res = await request(app)
        .get('/api/proposals/filter-options')
        .set('Authorization', `Bearer ${FACULTY.token}`);

      expect(res.status).toBe(200);
      for (const [sql, params] of dataCalls()) {
        expect(sql).toContain('rp.instructor_id = ?');
        expect(params[0]).toBe(50);
      }
    });

    it('exports the filtered slice as formula-safe CSV', async () => {
      db.query.mockResolvedValueOnce([[ADMIN.row]]);
      db.query.mockResolvedValueOnce([[{
        reference_code: 'PROP-2026-Q3-0001', title: '=HYPERLINK("x")', submission_type: 'proposal',
        first_name: 'Ana', last_name: 'Niño', stage: 'ongoing', budget: '1000.00',
      }]]);
      const res = await request(app)
        .get('/api/proposals/export')
        .query({ format: 'csv', stage: 'ongoing' })
        .set('Authorization', `Bearer ${ADMIN.token}`);

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/csv');
      expect(res.headers['content-disposition']).toContain('proposals.csv');
      expect(res.text).toContain('Reference Code,Title');
      expect(res.text).toContain(`"'=HYPERLINK(""x"")"`);
      expect(res.text).toContain('Ana Niño');
      expect(dataCalls()[0][1]).toContain('ongoing');
    });

    it('rejects an unknown export format', async () => {
      const res = await request(app)
        .get('/api/proposals/export')
        .query({ format: 'pdf' })
        .set('Authorization', `Bearer ${asUser(ADMIN)}`);
      expect(res.status).toBe(400);
    });
  });

  // ── Detail access ──
  describe('GET /:id', () => {
    it.each([
      ['Summary Form draft', '', null, 14, undefined],
      ['Summary Form draft opened for editing', '?readiness=1', null, 14, ['type_of_research']],
      ['filled In-House Review form', '', 'Applied research', 15, undefined],
    ])('reports required fields filled for a %s', async (_label, query, researchType, completed, missingFields) => {
      const paper = { id: 42, instructor_id: 50, status: 'draft', submission_type: 'complete_paper', progress_percent: 0 };
      db.query.mockResolvedValueOnce([[FACULTY.row]]).mockResolvedValueOnce([[paper]]);
      db.query.mockImplementation(async (sql) => {
        if (sql.includes('SELECT rp.title, rp.submission_type')) return [[{
          ...paper, title: 'Coastal study', first_name: 'Faculty', last_name: 'Author', department_id: 1,
          cycle_year: 2026, quarter: 1, presenter_name: 'Faculty Author', presenter_campus: 'Main',
          presenter_college: 'Science', start_date: '2025-01-01', end_date: '2025-12-31',
          is_ongoing_study: 0, is_published_study: 0, type_of_research: researchType,
          socioeconomic_objective: 'Environment', urdea_agenda: 'Coastal resources', research_cluster: 'Science',
        }]];
        if (sql.includes('AS leadCount')) return [[{ leadCount: 1 }]];
        if (sql.includes('AS docCount')) return [[{ docCount: 1 }]];
        if (sql.includes('SELECT name, qualification, specialization')) return [[{
          qualification: 'Master’s degree', specialization: 'Marine science', age: 30, sex: 'Female',
          time_spent_percent: 20, source_of_funding: 'EVSU',
        }]];
        return [[]];
      });

      const res = await request(app)
        .get(`/api/proposals/42${query}`)
        .set('Authorization', `Bearer ${FACULTY.token}`);

      expect(res.status).toBe(200);
      expect(res.body.submission_readiness).toEqual({ completed, total: 15 });
      expect(res.body.missing_fields).toEqual(missingFields);
    });

    it('rejects a non-numeric id before querying', async () => {
      const res = await request(app)
        .get('/api/proposals/abc')
        .set('Authorization', `Bearer ${asUser(FACULTY)}`);
      expect(res.status).toBe(400);
    });

    it('denies a faculty member who neither owns nor co-authored the proposal', async () => {
      db.query.mockResolvedValueOnce([[FACULTY.row]]);
      db.query.mockResolvedValueOnce([[{ id: 1, instructor_id: 99 }]]);  // someone else's
      db.query.mockResolvedValueOnce([[]]);                              // not an author either
      const res = await request(app)
        .get('/api/proposals/1')
        .set('Authorization', `Bearer ${FACULTY.token}`);

      expect(res.status).toBe(403);
    });
  });
});
