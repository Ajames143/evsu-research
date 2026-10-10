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
jest.mock('../services/notificationService', () => ({ notify: jest.fn().mockResolvedValue(null) }));

process.env.JWT_SECRET = 'test_jwt_secret';

const { invalidateUser } = require('../middleware/auth');
const budgetRouter = require('../routes/budget');
const progressRouter = require('../routes/progress');

function actor({ id, role, instructor_id = null }) {
  return {
    token: jwt.sign({ id, role, instructor_id, tv: 0 }, process.env.JWT_SECRET, { expiresIn: '1h' }),
    row: { id, role, position: null, is_active: 1, deleted_at: null, token_version: 0 },
    id,
  };
}

const ADMIN   = actor({ id: 1, role: 'admin' });
const FACULTY = actor({ id: 5, role: 'faculty', instructor_id: 50 });

describe('Budget and Progress filtered reads', () => {
  let app;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/budget', budgetRouter);
    app.use('/api/progress', progressRouter);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Aggregates over zero rows still return one row, as MySQL does.
    db.query.mockImplementation(async (sql) => (/SUM\(|COUNT\(\*\) AS total/.test(sql) ? [[{ total: 0 }]] : [[]]));
    [ADMIN, FACULTY].forEach(a => invalidateUser(a.id));
  });

  /** verifyToken's user lookup is the first query; everything after is the endpoint's. */
  const as = (a) => { db.query.mockResolvedValueOnce([[a.row]]); return `Bearer ${a.token}`; };
  const dataCalls = () => db.query.mock.calls.slice(1);

  describe('GET /budget/expenditures', () => {
    it('applies filters as parameters, charging category to the budget line', async () => {
      const res = await request(app)
        .get('/api/budget/expenditures')
        .query({ approval_status: 'pending', 'category[]': ['MOOE', 'Supplies, Materials'], date_from: '2026-01-01', amount_min: '500' })
        .set('Authorization', as(ADMIN));

      expect(res.status).toBe(200);
      const [sql, params] = dataCalls()[0];
      expect(sql).toContain('pe.deleted_at IS NULL');
      expect(sql).toContain('bl.category IN (?, ?)');
      expect(params).toEqual(['MOOE', 'Supplies, Materials', 'pending', '2026-01-01', 500]);
    });

    it('rejects an unknown approval status', async () => {
      const res = await request(app)
        .get('/api/budget/expenditures')
        .query({ approval_status: 'paid' })
        .set('Authorization', as(ADMIN));
      expect(res.status).toBe(400);
      expect(dataCalls()).toHaveLength(0);
    });

    it('keeps faculty scoped even when asking for another proposal', async () => {
      await request(app)
        .get('/api/budget/expenditures')
        .query({ proposal_id: '7' })
        .set('Authorization', as(FACULTY));

      const [sql, params] = dataCalls()[0];
      expect(sql).toContain('rp.instructor_id = ?');
      expect(params).toEqual([50, 50, 7]);
    });
  });

  it('GET /budget/lines ignores expenditure-only filters', async () => {
    await request(app)
      .get('/api/budget/lines')
      .query({ approval_status: 'pending', date_from: '2026-01-01', campus: 'Main' })
      .set('Authorization', as(ADMIN));

    const [sql, params] = dataCalls()[0];
    expect(sql).not.toContain('approval_status');
    expect(sql).not.toContain('expense_date');
    expect(params).toEqual(['Main']);
  });

  describe('GET /budget/analytics', () => {
    it('scopes every query to the faculty member', async () => {
      const res = await request(app)
        .get('/api/budget/analytics')
        .query({ group: 'year' })
        .set('Authorization', as(FACULTY));

      expect(res.status).toBe(200);
      expect(res.body.trend.group).toBe('year');
      expect(res.body.kpis.map(k => k.key)).toEqual(
        ['allocated', 'approved', 'pending', 'remaining', 'utilization', 'expenditures']
      );
      const calls = dataCalls();
      expect(calls.length).toBeGreaterThan(0);
      for (const [sql, params] of calls) {
        expect(sql).toContain('rp.instructor_id = ?');
        expect(params[0]).toBe(50);
      }
    });

    it('reports no utilization when nothing is allocated', async () => {
      const res = await request(app).get('/api/budget/analytics').set('Authorization', as(ADMIN));
      const utilization = res.body.kpis.find(k => k.key === 'utilization');
      expect(utilization.value).toBeNull();
    });
  });

  it('GET /budget/export returns formula-safe CSV of the filtered expenditures', async () => {
    db.query.mockResolvedValueOnce([[ADMIN.row]]);
    db.query.mockResolvedValueOnce([[{
      expense_date: '2026-08-17', description: '+cmd|calc', reference_no: 'OR-1', budget_line_category: 'MOOE',
      amount: '5000.00', approval_status: 'approved', proposal_title: 'Rice', campus: 'Main',
    }]]);
    const res = await request(app)
      .get('/api/budget/export')
      .query({ approval_status: 'approved' })
      .set('Authorization', `Bearer ${ADMIN.token}`);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.text).toContain("'+cmd|calc");
    const [sql, params] = dataCalls()[0];
    expect(sql).toContain('LIMIT ?');
    expect(params).toEqual(['approved', 5000]);
  });

  describe('GET /progress', () => {
    it('filters whole projects: a milestone search matches any of the project\'s updates', async () => {
      await request(app)
        .get('/api/progress')
        .query({ search: 'data collection', campus: 'Tanauan' })
        .set('Authorization', as(ADMIN));

      const [sql, params] = dataCalls()[0];
      expect(sql).toContain('FROM progress_updates x WHERE x.proposal_id = rp.id');
      expect(params).toContain('Tanauan');
      expect(params).toContain('%data collection%');
    });

    it('keeps faculty scoped when filtering by proposal', async () => {
      await request(app)
        .get('/api/progress')
        .query({ proposal_id: '9' })
        .set('Authorization', as(FACULTY));

      const [sql, params] = dataCalls()[0];
      expect(sql).toContain('rp.instructor_id = ?');
      expect(params).toEqual([50, 50, 9]);
    });
  });
});
