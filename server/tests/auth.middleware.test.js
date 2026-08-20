const request = require('supertest');
const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');

const db = require('../config/db');
jest.mock('../config/db', () => ({ query: jest.fn() }));
jest.mock('../utils/logger', () => ({
  logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn() },
  requestLogger: (_req, _res, next) => next(),
}));

process.env.JWT_SECRET = 'test_jwt_secret';

const { verifyToken, invalidateUser } = require('../middleware/auth');

/**
 * Session revocation (audit finding A-3).
 *
 * verifyToken used to check only the JWT signature, so role, is_active and
 * deleted_at were frozen at login for the life of a 7-day token. Deactivating,
 * deleting or demoting a user had no effect on their open sessions.
 */
describe('verifyToken — account state is re-checked per request', () => {
  let app;

  const sign = (claims) => jwt.sign(claims, process.env.JWT_SECRET, { expiresIn: '7d' });
  const activeUser = { id: 7, role: 'faculty', position: null, is_active: 1, deleted_at: null, token_version: 0 };

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.get('/protected', verifyToken, (req, res) => res.json({ role: req.user.role, id: req.user.id }));
  });

  beforeEach(() => {
    jest.clearAllMocks();
    invalidateUser(7); // the middleware caches verified users for 15s
  });

  it('rejects a request with no token', async () => {
    const res = await request(app).get('/protected');
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Authentication required.');
  });

  it('rejects a token signed with the wrong secret', async () => {
    const forged = jwt.sign({ id: 7, tv: 0 }, 'not_the_secret');
    const res = await request(app).get('/protected').set('Authorization', `Bearer ${forged}`);
    expect(res.status).toBe(401);
  });

  it('allows a valid token for an active account', async () => {
    db.query.mockResolvedValueOnce([[activeUser]]);
    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${sign({ id: 7, role: 'faculty', tv: 0 })}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(7);
  });

  it('rejects a still-valid token once the account is deactivated', async () => {
    db.query.mockResolvedValueOnce([[{ ...activeUser, is_active: 0 }]]);
    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${sign({ id: 7, role: 'faculty', tv: 0 })}`);
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/no longer active/i);
  });

  it('rejects a still-valid token once the account is soft-deleted', async () => {
    db.query.mockResolvedValueOnce([[{ ...activeUser, deleted_at: new Date() }]]);
    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${sign({ id: 7, role: 'faculty', tv: 0 })}`);
    expect(res.status).toBe(401);
  });

  it('rejects a token whose version predates a revocation', async () => {
    // Admin reset the password / changed the role -> token_version bumped to 1.
    db.query.mockResolvedValueOnce([[{ ...activeUser, token_version: 1 }]]);
    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${sign({ id: 7, role: 'faculty', tv: 0 })}`);
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/session has ended/i);
  });

  it('reads the role from the database, not the token', async () => {
    // Token still claims admin; the account has since been demoted.
    db.query.mockResolvedValueOnce([[{ ...activeUser, role: 'faculty' }]]);
    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${sign({ id: 7, role: 'admin', tv: 0 })}`);
    expect(res.status).toBe(200);
    expect(res.body.role).toBe('faculty');
  });

  it('rejects a token for a user row that no longer exists', async () => {
    db.query.mockResolvedValueOnce([[]]);
    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${sign({ id: 7, role: 'faculty', tv: 0 })}`);
    expect(res.status).toBe(401);
  });

  it('accepts the token from an httpOnly cookie as well as a Bearer header', async () => {
    db.query.mockResolvedValueOnce([[activeUser]]);
    const res = await request(app)
      .get('/protected')
      .set('Cookie', [`token=${sign({ id: 7, role: 'faculty', tv: 0 })}`]);
    expect(res.status).toBe(200);
  });
});
