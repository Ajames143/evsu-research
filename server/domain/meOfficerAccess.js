/**
 * Every API call the M&E Officer (role monitoring_viewer) may make. verifyToken
 * answers anything else with 403. The pages behind these calls are listed in
 * client/src/config/officerWorkspace.js — keep the two in step, and add a case
 * to tests/monitoringViewer.test.js for each endpoint added here.
 */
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
  '/api/verifications/export',
]);

const RESEARCH_FILES = /^\/uploads\/(proposals|presentations|publications|photos)\/[^/]+$/;
const FACULTY = /^\/api\/faculty\/[1-9]\d*$/;
const NOTIFICATION = /^\/api\/notifications\/[1-9]\d*\/read$/;
const PROJECT = /^\/api\/monitoring\/projects\/[1-9]\d*$/;
const EVALUATION = /^\/api\/monitoring\/projects\/[1-9]\d*\/evaluations$/;
const EVALUATION_ITEM = /^\/api\/monitoring\/projects\/[1-9]\d*\/evaluations\/[1-9]\d*$/;
const REQUEST_UPDATE = /^\/api\/monitoring\/projects\/[1-9]\d*\/request-update$/;
const RESOLVE = /^\/api\/monitoring\/projects\/[1-9]\d*\/evaluations\/[1-9]\d*\/resolve$/;
const OUTPUT = /^\/api\/verifications\/[a-z_]+\/[1-9]\d*$/;

function allowOfficerRequest(req) {
  const path = req.baseUrl + req.path.replace(/\/$/, '');
  if (req.method === 'GET' || req.method === 'HEAD') {
    return READ_ENDPOINTS.has(path) || RESEARCH_FILES.test(path) || PROJECT.test(path) || OUTPUT.test(path) || FACULTY.test(path);
  }
  if (req.method === 'POST') {
    return path === '/api/auth/logout' || EVALUATION.test(path) || REQUEST_UPDATE.test(path);
  }
  if (req.method === 'DELETE') return /^\/api\/notifications\/[1-9]\d*$/.test(path);
  return req.method === 'PATCH' && (
    NOTIFICATION.test(path) || RESOLVE.test(path) || EVALUATION_ITEM.test(path) ||
    ['/api/notifications/read-all', '/api/settings/profile', '/api/settings/password', '/api/settings/notifications'].includes(path)
  );
}

module.exports = { allowOfficerRequest };
