const request = require('supertest');
const express = require('express');

/**
 * Campuses and schools API (migration 069).
 *
 * Mirrors tests/categories.integration.test.js: mocked auth, mocked pool,
 * the router mounted on its own. The cases worth pinning are the ones that
 * are easy to regress — the admin-only guard on writes, the rename cascade
 * into the profile columns, and the refusal to hard-delete a unit that
 * records still reference.
 */
// Named with the `mock` prefix so jest.mock factories may close over it.
let mockCurrentUser = { id: 1, role: 'admin' };

jest.mock('../middleware/auth', () => ({
  verifyToken: (req, res, next) => { req.user = mockCurrentUser; next(); },
  authenticate: (req, res, next) => { req.user = mockCurrentUser; next(); },
}));

jest.mock('../middleware/roles', () => ({
  requireRole: (...roles) => (req, res, next) => (
    roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'Forbidden' })
  ),
}));

// The audit middleware only listens for the response to finish.
jest.mock('../middleware/auditLog', () => ({ auditLog: () => (req, res, next) => next() }));

const db = require('../config/db');
jest.mock('../config/db', () => ({
  query: jest.fn(),
  getConnection: jest.fn(),
}));

jest.mock('../utils/logger', () => ({
  logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn() },
}));

const orgUnitRoutes = require('../routes/orgUnits');

describe('Org units API (campuses & schools)', () => {
  let app;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use('/api/campuses', orgUnitRoutes('campus'));
    app.use('/api/schools', orgUnitRoutes('school'));
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockCurrentUser = { id: 1, role: 'admin' };
  });

  /** A transaction connection whose statements land in `db.query`'s mock. */
  function mockTransaction() {
    const conn = {
      beginTransaction: jest.fn(),
      commit: jest.fn(),
      rollback: jest.fn(),
      release: jest.fn(),
      query: db.query,
    };
    db.getConnection.mockResolvedValue(conn);
    return conn;
  }

  describe('GET', () => {
    it('returns the active campuses', async () => {
      db.query.mockResolvedValue([[{ id: 1, name: 'Main', is_active: 1 }]]);

      const res = await request(app).get('/api/campuses');

      expect(res.status).toBe(200);
      expect(res.body.data.units).toHaveLength(1);
      expect(db.query.mock.calls[0][0]).toContain('FROM campuses');
      expect(db.query.mock.calls[0][0]).toContain('WHERE u.is_active = 1');
    });

    it('includes retired units for an admin asking for all', async () => {
      db.query.mockResolvedValue([[]]);

      await request(app).get('/api/campuses?all=1');

      expect(db.query.mock.calls[0][0]).not.toContain('is_active = 1');
    });

    it('reads a school with its campus name', async () => {
      db.query.mockResolvedValue([[{ id: 3, name: 'School of Technology', campus_name: 'Main' }]]);

      const res = await request(app).get('/api/schools');

      expect(res.status).toBe(200);
      expect(res.body.data.units[0].campus_name).toBe('Main');
      expect(db.query.mock.calls[0][0]).toContain('LEFT JOIN campuses');
    });

    it('is open to a non-admin — every campus picker needs the list', async () => {
      mockCurrentUser = { id: 9, role: 'faculty' };
      db.query.mockResolvedValue([[]]);

      const res = await request(app).get('/api/campuses');

      expect(res.status).toBe(200);
    });
  });

  describe('writes are admin-only', () => {
    it.each([
      ['post', '/api/campuses'],
      ['put', '/api/campuses/1'],
      ['patch', '/api/campuses/1/toggle'],
      ['delete', '/api/campuses/1'],
    ])('rejects %s from a faculty user', async (method, path) => {
      mockCurrentUser = { id: 9, role: 'faculty' };

      const res = await request(app)[method](path).send({ name: 'Nope' });

      expect(res.status).toBe(403);
      expect(db.query).not.toHaveBeenCalled();
    });
  });

  describe('POST', () => {
    it('creates a campus', async () => {
      db.query.mockResolvedValue([{ insertId: 7 }]);

      const res = await request(app)
        .post('/api/campuses')
        .send({ name: '  Tanauan  ', code: 'TAN', sort_order: 6 });

      expect(res.status).toBe(201);
      expect(res.body.data.id).toBe(7);
      // Trimmed before it reaches SQL.
      expect(db.query.mock.calls[0][1]).toContain('Tanauan');
    });

    it('rejects a blank name', async () => {
      const res = await request(app).post('/api/campuses').send({ name: '   ' });

      expect(res.status).toBe(400);
      expect(db.query).not.toHaveBeenCalled();
    });

    it('reports a duplicate name as a conflict', async () => {
      db.query.mockRejectedValue(Object.assign(new Error('dup'), { code: 'ER_DUP_ENTRY' }));

      const res = await request(app).post('/api/campuses').send({ name: 'Main' });

      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/already exists/);
    });

    it('rejects a school whose campus does not exist', async () => {
      db.query.mockResolvedValue([[]]); // campus lookup finds nothing

      const res = await request(app).post('/api/schools').send({ name: 'QA', campus_id: 4242 });

      expect(res.status).toBe(404);
    });
  });

  describe('PUT', () => {
    it('rewrites the profile columns when a campus is renamed', async () => {
      mockTransaction();
      db.query
        .mockResolvedValueOnce([[{ id: 1, name: 'Main', is_active: 1 }]]) // findById
        .mockResolvedValue([{ affectedRows: 1 }]);                        // update + rewrites

      const res = await request(app).put('/api/campuses/1').send({ name: 'Tacloban' });

      expect(res.status).toBe(200);
      expect(res.body.data.renamed).toBe(true);

      const statements = db.query.mock.calls.map(c => c[0]).join('\n');
      expect(statements).toContain('UPDATE campuses');
      expect(statements).toContain('UPDATE faculty SET campus = ?');
      expect(statements).toContain('UPDATE departments SET campus = ?');
    });

    it('leaves the profile columns alone when the name is unchanged', async () => {
      mockTransaction();
      db.query
        .mockResolvedValueOnce([[{ id: 1, name: 'Main', is_active: 1 }]])
        .mockResolvedValue([{ affectedRows: 1 }]);

      const res = await request(app).put('/api/campuses/1').send({ name: 'Main', code: 'MN' });

      expect(res.status).toBe(200);
      expect(res.body.data.renamed).toBe(false);
      expect(db.query.mock.calls.map(c => c[0]).join('\n')).not.toContain('UPDATE faculty');
    });

    it('404s on a campus that does not exist', async () => {
      db.query.mockResolvedValue([[]]);

      const res = await request(app).put('/api/campuses/999').send({ name: 'Ghost' });

      expect(res.status).toBe(404);
    });
  });

  describe('DELETE', () => {
    it('refuses while records still reference the unit', async () => {
      db.query
        .mockResolvedValueOnce([[{ id: 1, name: 'Main' }]])       // findById
        .mockResolvedValueOnce([[{ 'COUNT(*)': 3 }]]);            // faculty count

      const res = await request(app).delete('/api/campuses/1');

      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/Disable it instead/);
      expect(db.query.mock.calls.map(c => c[0]).join('\n')).not.toContain('DELETE FROM campuses');
    });

    it('deletes a unit nothing references', async () => {
      db.query
        .mockResolvedValueOnce([[{ id: 5, name: 'Unused' }]])
        .mockResolvedValueOnce([[{ 'COUNT(*)': 0 }]])
        .mockResolvedValueOnce([[{ 'COUNT(*)': 0 }]])
        .mockResolvedValueOnce([[{ 'COUNT(*)': 0 }]])
        .mockResolvedValueOnce([{ affectedRows: 1 }]);

      const res = await request(app).delete('/api/campuses/5');

      expect(res.status).toBe(200);
      expect(db.query.mock.calls.map(c => c[0]).join('\n')).toContain('DELETE FROM campuses');
    });
  });

  describe('PATCH toggle', () => {
    it('soft-retires rather than deleting', async () => {
      db.query.mockResolvedValue([{ affectedRows: 1 }]);

      const res = await request(app).patch('/api/campuses/1/toggle').send({ is_active: 0 });

      expect(res.status).toBe(200);
      expect(res.body.message).toMatch(/disabled/);
      expect(db.query.mock.calls[0][0]).toContain('SET is_active = ?');
      expect(db.query.mock.calls[0][1]).toEqual([0, 1]);
    });
  });
});
