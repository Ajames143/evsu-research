const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const request = require('supertest');

const SECRET = 'test-secret';

/** A fresh limiter module with small ceilings, mounted like index.js does. */
function makeApp({ ipMax = 3, userMax = 5 } = {}) {
  let app;
  jest.isolateModules(() => {
    process.env.JWT_SECRET = SECRET;
    process.env.RATE_LIMIT_MAX = String(ipMax);
    process.env.RATE_LIMIT_USER_MAX = String(userMax);
    const { apiLimiter } = require('../middleware/rateLimiter');
    app = express();
    app.use(cookieParser());
    app.use('/api', apiLimiter);
    app.get('/api/things', (req, res) => res.json({ ok: true }));
    app.get('/api/auth/me', (req, res) => res.json({ ok: true }));
  });
  return app;
}

const tokenFor = id => jwt.sign({ id }, SECRET);
const hit = (app, path, token) => {
  const r = request(app).get(path);
  return token ? r.set('Cookie', `token=${token}`) : r;
};

afterAll(() => {
  delete process.env.RATE_LIMIT_MAX;
  delete process.env.RATE_LIMIT_USER_MAX;
});

describe('apiLimiter', () => {
  it('counts signed-in users separately, so one busy user does not lock out others on the same IP', async () => {
    const app = makeApp({ userMax: 2 });
    expect((await hit(app, '/api/things', tokenFor(1))).status).toBe(200);
    expect((await hit(app, '/api/things', tokenFor(1))).status).toBe(200);
    expect((await hit(app, '/api/things', tokenFor(1))).status).toBe(429);
    // Same IP (supertest), different account: its own budget.
    expect((await hit(app, '/api/things', tokenFor(2))).status).toBe(200);
  });

  it('gives a signed-in user the higher per-account ceiling', async () => {
    const app = makeApp({ ipMax: 1, userMax: 4 });
    for (let i = 0; i < 4; i++) expect((await hit(app, '/api/things', tokenFor(7))).status).toBe(200);
    expect((await hit(app, '/api/things', tokenFor(7))).status).toBe(429);
  });

  it('counts anonymous requests per IP with the lower ceiling', async () => {
    const app = makeApp({ ipMax: 2 });
    expect((await hit(app, '/api/things')).status).toBe(200);
    expect((await hit(app, '/api/things')).status).toBe(200);
    expect((await hit(app, '/api/things')).status).toBe(429);
  });

  it('counts a forged token by IP, so it cannot buy a fresh budget', async () => {
    const app = makeApp({ ipMax: 1, userMax: 10 });
    const forged = jwt.sign({ id: 99 }, 'wrong-secret');
    expect((await hit(app, '/api/things', forged)).status).toBe(200);
    expect((await hit(app, '/api/things', jwt.sign({ id: 98 }, 'other-wrong'))).status).toBe(429);
  });

  it('never throttles a signed-in session check, so a busy user is not shown as signed out', async () => {
    const app = makeApp({ userMax: 1 });
    expect((await hit(app, '/api/things', tokenFor(3))).status).toBe(200);
    expect((await hit(app, '/api/things', tokenFor(3))).status).toBe(429);
    expect((await hit(app, '/api/auth/me', tokenFor(3))).status).toBe(200);
  });

  it('still throttles an anonymous session check', async () => {
    const app = makeApp({ ipMax: 1 });
    expect((await hit(app, '/api/auth/me')).status).toBe(200);
    expect((await hit(app, '/api/auth/me')).status).toBe(429);
  });
});
