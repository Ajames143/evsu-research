const request = require('supertest');
const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');

const db = require('../config/db');
jest.mock('../config/db', () => ({ query: jest.fn(), getConnection: jest.fn() }));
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

    it('refuses a faculty member editing their own proposal once it is under review', async () => {
      db.query.mockResolvedValueOnce([[FACULTY.row]]);
      db.query.mockResolvedValueOnce([[{ id: 1, instructor_id: 50, status: 'under_review' }]]);
      const res = await request(app)
        .put('/api/proposals/1')
        .set('Authorization', `Bearer ${FACULTY.token}`)
        .send(body);

      expect(res.status).toBe(409);
    });

    // ── A-11: create stores abstract/objectives/methodology as ''; update used
    //          to reject all three as required, so a freshly created proposal
    //          could never be saved from the edit form.
    it('accepts an update that omits abstract, objectives and methodology', async () => {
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

    it('refuses a non-faculty role submitting a proposal for review', async () => {
      const res = await request(app)
        .patch('/api/proposals/1/submit')
        .set('Authorization', `Bearer ${asUser(ADMIN)}`);
      expect(res.status).toBe(403);
    });
  });

  // ── A-7: scoping must narrow, and must fail closed ──
  describe('GET / — row scoping', () => {
    const listMocks = () => {
      db.query.mockResolvedValueOnce([[{ total: 0 }]]);  // count
      db.query.mockResolvedValueOnce([[]]);              // rows
      db.query.mockResolvedValueOnce([[]]);              // status counts
      db.query.mockResolvedValueOnce([[]]);              // stage counts
      db.query.mockResolvedValueOnce([[]]);              // departments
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

  // ── Detail access ──
  describe('GET /:id', () => {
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
