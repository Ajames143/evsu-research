
const request = require('supertest');
const express = require('express');

// Role of the caller for the request under test — flipped per-test so the
// same router can be exercised as faculty and as a manager.
let mockUser = { id: 1, role: 'admin' };

jest.mock('../middleware/auth', () => ({
  verifyToken: (req, res, next) => { req.user = mockUser; next(); },
}));

jest.mock('../middleware/auditLog', () => ({
  auditLog: () => (req, res, next) => next(),
}));

const db = require('../config/db');
jest.mock('../config/db', () => ({ query: jest.fn() }));

jest.mock('../utils/logger', () => ({
  logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn() },
}));

const callSchedulesRouter = require('../routes/callSchedules');

const validBody = {
  cycle_year: 2026,
  quarter: 3,
  submission_type: 'proposal',
  activity_start: '2026-09-16',
  activity_end: '2026-09-17',
  deadline_date: '2026-08-21',
  host_campuses: ['Tanauan Campus'],
  host_institutions: ['School of Technology', 'School of Education'],
};

describe('Call Schedules API', () => {
  let app;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use('/api/call-schedules', callSchedulesRouter);
    // Match the real error handler's shape closely enough to assert on status.
    app.use((err, req, res, _next) => res.status(500).json({ error: err.message }));
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockUser = { id: 1, role: 'admin' };
  });

  describe('GET /', () => {
    it('returns the calendar, the years it covers and the server date', async () => {
      db.query
        .mockResolvedValueOnce([[{ id: 1, cycle_year: 2026, quarter: 3, submission_type: 'proposal' }]])
        .mockResolvedValueOnce([[{ cycle_year: 2026 }]])
        .mockResolvedValueOnce([[{ today: '2026-08-20' }]]);

      const res = await request(app).get('/api/call-schedules');

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.meta.years).toEqual([2026]);
      // The countdown must not depend on the browser clock.
      expect(res.body.meta.today).toBe('2026-08-20');
    });

    it('returns dates as plain YYYY-MM-DD, never timezone-shifted timestamps', async () => {
      db.query.mockResolvedValue([[{ today: '2026-08-20' }]]);

      await request(app).get('/api/call-schedules');

      expect(db.query.mock.calls[0][0]).toContain("DATE_FORMAT(activity_start, '%Y-%m-%d')");
      expect(db.query.mock.calls[0][0]).toContain("DATE_FORMAT(deadline_date,  '%Y-%m-%d')");
    });

    it('hides unpublished rows from non-managers', async () => {
      mockUser = { id: 2, role: 'faculty' };
      db.query.mockResolvedValue([[]]);

      await request(app).get('/api/call-schedules');

      expect(db.query.mock.calls[0][0]).toContain('is_published = 1');
    });

    it('shows unpublished rows to managers', async () => {
      db.query.mockResolvedValue([[]]);

      await request(app).get('/api/call-schedules');

      expect(db.query.mock.calls[0][0]).not.toContain('is_published = 1');
    });

    it('rejects an invalid quarter', async () => {
      const res = await request(app).get('/api/call-schedules?quarter=9');
      expect(res.status).toBe(400);
      expect(db.query).not.toHaveBeenCalled();
    });
  });

  describe('PUT /', () => {
    it('denies non-managers', async () => {
      mockUser = { id: 2, role: 'faculty' };
      const res = await request(app).put('/api/call-schedules').send(validBody);
      expect(res.status).toBe(403);
      expect(db.query).not.toHaveBeenCalled();
    });

    it('inserts when the window has no schedule yet', async () => {
      db.query
        .mockResolvedValueOnce([[]])                       // siblings lookup
        .mockResolvedValueOnce([[]])                       // existing lookup
        .mockResolvedValueOnce([[{ today: '2026-01-01' }]]) // CURDATE()
        .mockResolvedValueOnce([{ insertId: 7 }])          // insert
        .mockResolvedValueOnce([[{ id: 7, ...validBody }]]); // read-back

      const res = await request(app).put('/api/call-schedules').send(validBody);

      expect(res.status).toBe(200);
      expect(db.query.mock.calls[3][0]).toContain('INSERT INTO call_schedules');
      expect(res.body.data.id).toBe(7);
    });

    it('updates the existing row for the same window', async () => {
      db.query
        .mockResolvedValueOnce([[]])                       // siblings lookup
        .mockResolvedValueOnce([[{ id: 7, host: 'Old host' }]])
        .mockResolvedValueOnce([[{ today: '2026-01-01' }]])
        .mockResolvedValueOnce([{ affectedRows: 1 }])
        .mockResolvedValueOnce([[{ id: 7, ...validBody }]]);

      const res = await request(app).put('/api/call-schedules').send(validBody);

      expect(res.status).toBe(200);
      expect(db.query.mock.calls[3][0]).toContain('UPDATE call_schedules');
    });

    it('audits a first publish as a create and a later save as an update', async () => {
      const actions = [];
      // The middleware is stubbed here, so read the action the handler chose
      // straight off res.locals via a probe mounted ahead of the router.
      const probeApp = express();
      probeApp.use(express.json());
      probeApp.use((req, res, next) => {
        res.on('finish', () => actions.push(res.locals.auditAction));
        next();
      });
      probeApp.use('/api/call-schedules', callSchedulesRouter);

      db.query
        .mockResolvedValueOnce([[]])                       // siblings lookup
        .mockResolvedValueOnce([[]])
        .mockResolvedValueOnce([[{ today: '2026-01-01' }]])
        .mockResolvedValueOnce([{ insertId: 9 }])
        .mockResolvedValueOnce([[{ id: 9 }]])
        .mockResolvedValueOnce([[]])                       // siblings lookup
        .mockResolvedValueOnce([[{ id: 9 }]])
        .mockResolvedValueOnce([[{ today: '2026-01-01' }]])
        .mockResolvedValueOnce([{ affectedRows: 1 }])
        .mockResolvedValueOnce([[{ id: 9 }]]);

      await request(probeApp).put('/api/call-schedules').send(validBody);
      await request(probeApp).put('/api/call-schedules').send(validBody);

      expect(actions).toEqual(['create', 'update']);
    });

    describe('host campuses and institutions', () => {
      it('composes the display line from the two lists, campuses first', async () => {
        db.query
          .mockResolvedValueOnce([[]])                       // siblings lookup
          .mockResolvedValueOnce([[]])
          .mockResolvedValueOnce([[{ today: '2026-01-01' }]])
          .mockResolvedValueOnce([{ insertId: 5 }])
          .mockResolvedValueOnce([[{ id: 5 }]]);

        await request(app).put('/api/call-schedules').send(validBody);

        const params = db.query.mock.calls[3][1];
        expect(params).toContain('Tanauan Campus, School of Technology, School of Education');
        expect(params).toContain(JSON.stringify(['Tanauan Campus']));
        expect(params).toContain(JSON.stringify(['School of Technology', 'School of Education']));
      });

      it('drops blank entries the editor leaves behind', async () => {
        db.query
          .mockResolvedValueOnce([[]])                       // siblings lookup
          .mockResolvedValueOnce([[]])
          .mockResolvedValueOnce([[{ today: '2026-01-01' }]])
          .mockResolvedValueOnce([{ insertId: 5 }])
          .mockResolvedValueOnce([[{ id: 5 }]]);

        await request(app).put('/api/call-schedules').send({
          ...validBody,
          host_campuses: ['Ormoc Campus', '   ', ''],
          host_institutions: [],
        });

        const params = db.query.mock.calls[3][1];
        expect(params).toContain(JSON.stringify(['Ormoc Campus']));
        expect(params).toContain('Ormoc Campus');   // the composed line
      });

      it('hands the client arrays back, not the stored JSON text', async () => {
        db.query
          .mockResolvedValueOnce([[{
            id: 1,
            host: 'Tanauan Campus, School of Technology',
            host_campuses: '["Tanauan Campus"]',
            host_institutions: '["School of Technology"]',
          }]])
          .mockResolvedValueOnce([[{ cycle_year: 2026 }]])
          .mockResolvedValueOnce([[{ today: '2026-08-20' }]]);

        const res = await request(app).get('/api/call-schedules');

        expect(res.body.data[0].host_campuses).toEqual(['Tanauan Campus']);
        expect(res.body.data[0].host_institutions).toEqual(['School of Technology']);
      });

      it('survives a row whose lists were never populated', async () => {
        db.query
          .mockResolvedValueOnce([[{ id: 1, host: 'Legacy text', host_campuses: null, host_institutions: null }]])
          .mockResolvedValueOnce([[{ cycle_year: 2026 }]])
          .mockResolvedValueOnce([[{ today: '2026-08-20' }]]);

        const res = await request(app).get('/api/call-schedules');

        expect(res.body.data[0].host_campuses).toEqual([]);
        expect(res.body.data[0].host).toBe('Legacy text');
      });
    });

    it('rejects a schedule whose dates have already passed', async () => {
      db.query
        .mockResolvedValueOnce([[]])                        // siblings lookup
        .mockResolvedValueOnce([[]])                        // no existing row
        .mockResolvedValueOnce([[{ today: '2026-10-01' }]]); // CURDATE()

      const res = await request(app).put('/api/call-schedules').send(validBody);

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/already passed/);
      expect(db.query).toHaveBeenCalledTimes(3);   // nothing was written
    });

    it('still saves an old window whose dates are unchanged', async () => {
      db.query
        .mockResolvedValueOnce([[]])                       // siblings lookup
        .mockResolvedValueOnce([[{ id: 7, ...validBody }]])
        .mockResolvedValueOnce([[{ today: '2026-10-01' }]])
        .mockResolvedValueOnce([{ affectedRows: 1 }])
        .mockResolvedValueOnce([[{ id: 7, ...validBody }]]);

      const res = await request(app).put('/api/call-schedules')
        .send({ ...validBody, notes: 'Venue moved to the AVR.' });

      expect(res.status).toBe(200);
      expect(db.query.mock.calls[3][0]).toContain('UPDATE call_schedules');
    });

    it.each([
      ['an out-of-range quarter',    { quarter: 7 }],
      ['a host list that is not a list', { host_campuses: 'Tanauan Campus' }],
      ['too many host entries',      { host_institutions: Array.from({ length: 11 }, (_, i) => `School ${i}`) }],
      ['an unknown submission type', { submission_type: 'poster' }],
      ['a missing activity date',    { activity_start: '' }],
      ['an end before the start',    { activity_end: '2026-09-15' }],
      ['a deadline after the activity', { deadline_date: '2026-09-30' }],
    ])('rejects %s', async (_label, override) => {
      const res = await request(app).put('/api/call-schedules').send({ ...validBody, ...override });
      expect(res.status).toBe(400);
      expect(db.query).not.toHaveBeenCalled();
    });
  });

  describe('DELETE /:id', () => {
    it('removes an existing schedule', async () => {
      db.query
        .mockResolvedValueOnce([[{ id: 7 }]])
        .mockResolvedValueOnce([{ affectedRows: 1 }]);

      const res = await request(app).delete('/api/call-schedules/7');

      expect(res.status).toBe(200);
      expect(db.query.mock.calls[1][0]).toContain('DELETE FROM call_schedules');
    });

    it('404s on an unknown id', async () => {
      db.query.mockResolvedValueOnce([[]]);
      const res = await request(app).delete('/api/call-schedules/999');
      expect(res.status).toBe(404);
    });

    it('rejects a non-numeric id', async () => {
      const res = await request(app).delete('/api/call-schedules/abc');
      expect(res.status).toBe(400);
    });
  });
});
