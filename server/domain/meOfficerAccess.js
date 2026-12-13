const READ_ENDPOINTS = new Set([
  '/api/auth/me',
  '/api/monitoring',
  '/api/monitoring/summary',
  '/api/monitoring/dashboard',
  '/api/monitoring/export',
  '/api/faculty',
  '/api/faculty/meta/departments',
  '/api/campuses',
  '/api/schools',
  '/api/categories',
  '/api/notifications',
  '/api/settings',
  '/api/research-requirements/compliance',
  '/api/verifications',
  '/api/verifications/counts',
]);

const RESEARCH_FILES = /^\/uploads\/(proposals|presentations|publications|photos)\/[^/]+$/;
const FACULTY = /^\/api\/faculty\/[1-9]\d*$/;
const NOTIFICATION = /^\/api\/notifications\/[1-9]\d*\/read$/;
const PROJECT = /^\/api\/monitoring\/projects\/[1-9]\d*$/;
const EVALUATION = /^\/api\/monitoring\/projects\/[1-9]\d*\/evaluations$/;
const OUTPUT = /^\/api\/verifications\/[a-z_]+\/[1-9]\d*$/;

function allowOfficerRequest(req) {
  const path = req.baseUrl + req.path.replace(/\/$/, '');
  if (req.method === 'GET' || req.method === 'HEAD') {
    return READ_ENDPOINTS.has(path) || RESEARCH_FILES.test(path) || PROJECT.test(path) || OUTPUT.test(path) || FACULTY.test(path);
  }
  if (req.method === 'POST') {
    return path === '/api/auth/logout' || EVALUATION.test(path);
  }
  if (req.method === 'DELETE') return /^\/api\/notifications\/[1-9]\d*$/.test(path);
  return req.method === 'PATCH' && (
    OUTPUT.test(path) || NOTIFICATION.test(path) ||
    ['/api/notifications/read-all', '/api/settings/password', '/api/settings/notifications'].includes(path)
  );
}

module.exports = { allowOfficerRequest };
