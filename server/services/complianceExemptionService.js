const repo = require('../repositories/complianceExemptionRepository');
const { BadRequestError, NotFoundError, ConflictError } = require('../core/AppError');

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MIN_FIELDS = ['min_proposals', 'min_publications', 'min_completed_papers'];

/** Blank means "keep the rank's threshold"; anything else must be a whole number. */
function optionalMin(value, field) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0) throw new BadRequestError(`${field} must be a non-negative whole number.`);
  return n;
}

const ComplianceExemptionService = {
  list(query = {}) {
    return repo.findAll({
      includeRevoked: query.include_revoked === 'true',
      facultyId: query.faculty_id ? Number(query.faculty_id) : null,
    });
  },

  /** The exemption covering a window, per faculty member (newest wins). */
  async byFacultyFor(window, facultyId = null) {
    const map = new Map();
    if (!window.starts_on && !window.ends_on) return map;
    for (const e of await repo.findOverlapping(window, facultyId)) {
      if (!map.has(e.faculty_id)) map.set(e.faculty_id, e);
    }
    return map;
  },

  async create(body = {}, user) {
    const facultyId = Number(body.faculty_id);
    if (!Number.isInteger(facultyId) || !(await repo.facultyExists(facultyId))) {
      throw new BadRequestError('Choose a faculty member.');
    }
    const { starts_on, ends_on } = body;
    if (!DATE.test(starts_on || '') || !DATE.test(ends_on || '')) {
      throw new BadRequestError('Start and end dates are required (YYYY-MM-DD).');
    }
    if (starts_on > ends_on) throw new BadRequestError('The start date must not be later than the end date.');
    const reason = String(body.reason || '').trim();
    if (!reason) throw new BadRequestError('State the reason and authority for this exemption.');
    if (reason.length > 500) throw new BadRequestError('The reason must be 500 characters or fewer.');

    const mins = Object.fromEntries(MIN_FIELDS.map(f => [f, optionalMin(body[f], f)]));
    const id = await repo.create({ faculty_id: facultyId, starts_on, ends_on, reason, ...mins }, user.id);
    return repo.find(id);
  },

  async revoke(id, user) {
    const existing = await repo.find(id);
    if (!existing) throw new NotFoundError('Exemption not found.');
    if (existing.revoked_at) throw new ConflictError('This exemption was already revoked.');
    await repo.revoke(id, user.id);
    return repo.find(id);
  },
};

module.exports = ComplianceExemptionService;
