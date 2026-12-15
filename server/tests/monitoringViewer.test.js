jest.mock('../repositories/authRepository', () => ({ findSessionUser: jest.fn() }));

const jwt = require('jsonwebtoken');
const authRepository = require('../repositories/authRepository');
const { verifyToken } = require('../middleware/auth');

describe('M&E Officer session access', () => {
  const originalSecret = process.env.JWT_SECRET;
  let token;

  beforeAll(() => {
    process.env.JWT_SECRET = 'monitoring-viewer-test-secret';
    token = jwt.sign({ id: 42, tv: 0 }, process.env.JWT_SECRET);
    authRepository.findSessionUser.mockResolvedValue({
      role: 'monitoring_viewer', is_active: 1, token_version: 0,
    });
  });

  afterAll(() => {
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  });

  it.each([
    ['GET', '/api/monitoring', '/', true],
    ['GET', '/api/monitoring', '/summary', true],
    ['GET', '/api/monitoring', '/dashboard', true],
    ['GET', '/api/monitoring', '/export', true],
    ['GET', '/api/faculty', '/meta/departments', true],
    ['GET', '/api/faculty', '/1', true],
    ['PATCH', '/api/faculty', '/1', false],
    ['DELETE', '/api/monitoring', '/projects/1', false],
    ['PATCH', '/api/settings', '/password', true],
    ['PATCH', '/api/settings', '/profile', true],
    ['POST', '/api/settings', '/photo', false],
    ['GET', '/api/settings', '/', true],
    ['PATCH', '/api/settings', '/notifications', true],
    ['GET', '/api/notifications', '/', true],
    ['PATCH', '/api/notifications', '/read-all', true],
    ['DELETE', '/api/notifications', '/1', true],
    ['GET', '/api/categories', '/', true],
    ['GET', '/api/campuses', '/', true],
    ['GET', '/api/schools', '/', true],
    ['GET', '/api/verifications', '/counts', true],
    ['GET', '/api/chat', '/conversations', false],
    ['GET', '/api/certificates', '/pending-count', false],
    ['PATCH', '/api/notifications', '/1/read', true],
    ['GET', '/api/audit', '/', false],
    ['GET', '/api/monitoring', '/projects/1', true],
    ['POST', '/api/monitoring', '/projects/1/evaluations', true],
    ['PATCH', '/api/monitoring', '/projects/1/evaluations/2/resolve', true],
    ['PATCH', '/api/monitoring', '/projects/1/evaluations/2', true],
    ['POST', '/api/monitoring', '/projects/1/request-update', true],
    ['POST', '/api/proposals', '/1/request-update', false],
    ['POST', '/api/proposals', '/1/evaluations/2/response', false],
    ['GET', '/api/verifications', '/publication/1', true],
    ['GET', '/api/verifications', '/export', true],
    ['POST', '/api/verifications', '/import', false],
    ['PATCH', '/api/verifications', '/publication/1', false],
    ['GET', '/api/research-requirements', '/compliance', true],
    ['GET', '/uploads', '/proposals/proposal.pdf', true],
    ['POST', '/api/research-requirements', '/exemptions', false],
    ['PATCH', '/api/proposals', '/1/submit', false],
    ['GET', '/api/users', '/', false],
    ['GET', '/uploads', '/chat/private.pdf', false],
    ['GET', '/api/auth', '/me', true],
    ['POST', '/api/auth', '/logout', true],
    ['GET', '/api/monitoring', '/queue', false],
    ['PUT', '/api/monitoring', '/thresholds', false],
    ['GET', '/api/proposals', '/1', false],
    ['GET', '/uploads', '/proposal.pdf', false],
  ])('%s %s%s has allowed access %s', async (method, baseUrl, path, allowed) => {
    const req = { method, baseUrl, path, cookies: { token } };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const next = jest.fn();

    await verifyToken(req, res, next);

    if (allowed) {
      expect(next).toHaveBeenCalledWith();
      expect(req.user.role).toBe('monitoring_viewer');
    } else {
      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(403);
    }
  });
});
