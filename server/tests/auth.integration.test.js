const request = require('supertest');
const express = require('express');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcrypt');

// Mock Database
const db = require('../config/db');
jest.mock('../config/db', () => ({
  query: jest.fn(),
}));

// Mock logger
jest.mock('../utils/logger', () => ({
  logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn() },
}));

const authRouter = require('../routes/auth');
const { protectSessionWrites } = require('../middleware/csrf');

describe('Auth API Integration', () => {
  let app;

  beforeAll(() => {
    process.env.JWT_SECRET = 'test_jwt_secret';
    app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api', protectSessionWrites);
    app.use('/api/auth', authRouter);
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/auth/login', () => {
    it('should return 401 if user not found', async () => {
      db.query
        .mockResolvedValueOnce([[{ attempts: 0 }]]) // isAccountLocked
        .mockResolvedValueOnce([[]]) // user lookup
        .mockResolvedValueOnce([[]]); // recordLoginAttempt

      const res = await request(app)
        .post('/api/auth/login')
        .set('X-CSRF-Protection', '1')
        .send({ email: 'nonexistent@evsu.edu.ph', password: 'password123' });

      expect(res.status).toBe(401);
      expect(res.body.error).toBe('Invalid email or password.');
    });

    it('should return 200 and a token on successful login', async () => {
      // Create a hashed password for 'password123'
      const hashedPassword = await bcrypt.hash('password123', 10);
      
      db.query
        .mockResolvedValueOnce([[{ attempts: 0 }]]) // isAccountLocked
        .mockResolvedValueOnce([[{ 
          id: 1, 
          email: 'test@evsu.edu.ph', 
          password: hashedPassword, 
          role: 'faculty',
          is_active: 1,
          first_name: 'Test',
          last_name: 'User'
        }]]) // user lookup
        .mockResolvedValueOnce([[]]) // recordLoginAttempt
        .mockResolvedValueOnce([[]]); // UPDATE last_login

      const res = await request(app)
        .post('/api/auth/login')
        .set('X-CSRF-Protection', '1')
        .send({ email: 'test@evsu.edu.ph', password: 'password123' });

      expect(res.status).toBe(200);
      expect(res.body.message).toMatch(/Welcome back/);
      expect(res.body.user.email).toBe('test@evsu.edu.ph');
      expect(res.headers['set-cookie']).toBeDefined(); // Token cookie should be set
    });

    it('should return 429 after too many failed attempts', async () => {
      // Mock tracking attempts
      db.query.mockResolvedValueOnce([[{ attempts: 5 }]]); // isAccountLocked

      const res = await request(app)
        .post('/api/auth/login')
        .set('X-CSRF-Protection', '1')
        .send({ email: 'test@evsu.edu.ph', password: 'wrongpassword' });

      expect(res.status).toBe(429);
      expect(res.body.error).toMatch(/Account temporarily locked/);
    });
  });

  describe('POST /api/auth/logout', () => {
    const jwt = require('jsonwebtoken');
    const sign = (claims) => jwt.sign(claims, 'test_jwt_secret', { expiresIn: '7d' });
    const activeUser = { id: 1, role: 'faculty', position: null, is_active: 1, deleted_at: null, token_version: 0 };

    it('revokes the session and clears the cookie for an authenticated user', async () => {
      db.query
        .mockResolvedValueOnce([[activeUser]])           // verifyToken -> loadUser
        .mockResolvedValueOnce([{ affectedRows: 1 }]); // bumpTokenVersion

      const token = sign({ id: 1, role: 'faculty', tv: 0 });
      const res = await request(app)
        .post('/api/auth/logout')
        .set('X-CSRF-Protection', '1')
        .set('Cookie', [`token=${token}`]);

      expect(res.status).toBe(200);
      expect(res.body.message).toMatch(/logged out/i);
      // Cookie should be cleared
      const setCookie = res.headers['set-cookie'] ?? [];
      expect(setCookie.some((c) => c.startsWith('token=;') || c.includes('Expires=Thu, 01 Jan 1970'))).toBe(true);
      // bumpTokenVersion must have been called
      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('token_version = token_version + 1'),
        [1]
      );
    });

    it('returns 401 when no token is present', async () => {
      const res = await request(app).post('/api/auth/logout');
      expect(res.status).toBe(401);
    });

    it('requires the CSRF header before looking up a cookie session', async () => {
      const res = await request(app).post('/api/auth/logout').set('Cookie', 'token=test');
      expect(res.status).toBe(403);
      expect(db.query).not.toHaveBeenCalled();
    });
  });
});
