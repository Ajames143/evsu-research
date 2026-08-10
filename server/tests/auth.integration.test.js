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

describe('Auth API Integration', () => {
  let app;

  beforeAll(() => {
    process.env.JWT_SECRET = 'test_jwt_secret';
    app = express();
    app.use(express.json());
    app.use(cookieParser());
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
          role: 'instructor', 
          is_active: 1,
          first_name: 'Test',
          last_name: 'User'
        }]]) // user lookup
        .mockResolvedValueOnce([[]]) // recordLoginAttempt
        .mockResolvedValueOnce([[]]); // UPDATE last_login

      const res = await request(app)
        .post('/api/auth/login')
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
        .send({ email: 'test@evsu.edu.ph', password: 'wrongpassword' });

      expect(res.status).toBe(429);
      expect(res.body.error).toMatch(/Account temporarily locked/);
    });
  });
});
