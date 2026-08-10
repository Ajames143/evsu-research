const request = require('supertest');
const express = require('express');

// Mock middlewares
jest.mock('../middleware/auth', () => ({
  authenticate: (req, res, next) => {
    req.user = { id: 1, role: 'admin' }; // Mock as admin for all requests by default
    next();
  },
  requireRole: (role) => (req, res, next) => {
    if (req.user.role === role || req.user.role === 'admin') {
      next();
    } else {
      res.status(403).json({ error: 'Forbidden' });
    }
  },
}));

// Mock Database
const db = require('../config/db');
jest.mock('../config/db', () => ({
  query: jest.fn(),
}));

// Mock logger to keep console clean
jest.mock('../utils/logger', () => ({
  logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn() },
}));

const categoriesRouter = require('../routes/categories');

describe('Categories API Integration', () => {
  let app;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use('/api/categories', categoriesRouter);
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/categories', () => {
    it('should return a list of active categories', async () => {
      db.query.mockResolvedValue([
        [
          { id: 1, name: 'Science', is_active: 1 },
          { id: 2, name: 'Tech', is_active: 1 }
        ]
      ]);

      const res = await request(app).get('/api/categories');
      
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.categories).toHaveLength(2);
      expect(res.body.data.categories[0].name).toBe('Science');
      expect(db.query).toHaveBeenCalledWith(expect.stringContaining('SELECT * FROM research_categories'));
    });

    it('should return 500 if database fails', async () => {
      db.query.mockRejectedValue(new Error('DB Error'));

      const res = await request(app).get('/api/categories');
      
      expect(res.status).toBe(500);
      expect(res.body.success).toBe(false);
      expect(res.body.error).toBe('Failed to fetch categories');
    });
  });

  describe('POST /api/categories', () => {
    it('should create a new category if admin', async () => {
      db.query.mockResolvedValue([{ insertId: 5 }]);

      const res = await request(app)
        .post('/api/categories')
        .send({ name: 'Mathematics', description: 'Math studies' });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.name).toBe('Mathematics');
      expect(res.body.data.slug).toBe('mathematics');
      expect(res.body.data.id).toBe(5);
    });

    it('should return 400 if name is missing', async () => {
      const res = await request(app)
        .post('/api/categories')
        .send({ description: 'No name provided' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('should return 409 if category name already exists', async () => {
      const error = new Error('Duplicate');
      error.code = 'ER_DUP_ENTRY';
      db.query.mockRejectedValue(error);

      const res = await request(app)
        .post('/api/categories')
        .send({ name: 'Science' });

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
      expect(res.body.error).toBe('Category name already exists');
    });
  });
});
