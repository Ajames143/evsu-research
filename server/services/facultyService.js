const bcrypt = require('bcrypt');
const faculty = require('../repositories/facultyRepository');
const EmailService = require('./emailService');
const { withTransaction } = require('../data/transaction');
const { parsePagination, buildMeta } = require('../core/pagination');
const { buildPatch } = require('../core/sqlPatch');
const { BadRequestError, NotFoundError, ConflictError } = require('../core/AppError');
const { validatePassword } = require('../utils/password');
const OrgUnitService = require('./orgUnitService');
const { ACADEMIC_RANKS } = require('../constants/workflow');

const BCRYPT_ROUNDS = 12;

/**
 * Validate the roster-backed fields. settings.js already rejected off-roster
 * values; the admin-side form did not, so the same column could hold "Prof I"
 * from one screen and "Professor I" from the other.
 */
async function assertRosterFields({ academic_rank, campus }) {
  if (academic_rank && !ACADEMIC_RANKS.includes(academic_rank)) {
    throw new BadRequestError('Invalid academic rank selection.');
  }
  // Campuses are admin-managed data now (migration 069), not a constant.
  await OrgUnitService.assertKnown('campus', campus);
}

/** Reject a department_id that does not exist rather than surfacing an FK error as a 500. */
async function assertDepartmentExists(departmentId) {
  if (!await faculty.departmentExists(departmentId)) {
    throw new BadRequestError('That department does not exist.');
  }
}

const FacultyService = {
  async list(query) {
    const pagination = parsePagination(query, { defaultPerPage: 50, maxPerPage: 100 });

    // A faculty row survives its user's soft-delete (see userService.update),
    // but a deleted account has no business still appearing in the roster —
    // User Management already hides it, so the faculty list must match.
    const conds  = ['(u.id IS NULL OR u.deleted_at IS NULL)'];
    const params = [];

    if (query.search) {
      conds.push('(f.first_name LIKE ? OR f.last_name LIKE ? OR u.email LIKE ? OR d.name LIKE ?)');
      const like = `%${query.search}%`;
      params.push(like, like, like, like);
    }
    if (query.department) { conds.push('d.name = ?'); params.push(query.department); }
    if (query.campus) { conds.push('COALESCE(f.campus, d.campus) = ?'); params.push(query.campus); }
    if (query.academic_rank) { conds.push('f.academic_rank = ?'); params.push(query.academic_rank); }
    if (query.status === 'active') conds.push('u.is_active = 1');
    if (query.status === 'inactive') conds.push('COALESCE(u.is_active, 0) = 0');

    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';

    const total = await faculty.count(where, params);
    const rows  = await faculty.findPage(where, params, { ...pagination, sort: query.sort });

    return { data: rows, meta: buildMeta(total, pagination) };
  },

  listDepartments() {
    return faculty.findDepartments();
  },

  /** A researcher's whole record: profile, submissions, papers and conferences. */
  async profile(facultyId) {
    const profile = await faculty.findProfile(facultyId);
    if (!profile) throw new NotFoundError('Faculty member not found.');

    const proposals            = await faculty.findProposals(facultyId);
    const publications         = await faculty.findPublications(facultyId);
    const completePapers       = await faculty.findCompletePapers(facultyId);
    const conferences          = await faculty.findConferences(facultyId);
    const coAuthoredProposals  = await faculty.findCoAuthoredProposals(facultyId);

    return { faculty: profile, proposals, publications, completePapers, conferences, coAuthoredProposals };
  },

  /**
   * Create the account and the profile together — a faculty record with no
   * login, or a login with no record, is a half-made user.
   */
  async create(body) {
    const {
      first_name, last_name, middle_name, email, password,
      department_id, employee_id, academic_rank,
      specialization, highest_degree, phone, bio,
    } = body;

    if (!first_name || !last_name || !email || !password || !department_id) {
      throw new BadRequestError('Required fields missing.');
    }

    await assertRosterFields(body);
    await assertDepartmentExists(department_id);

    const passwordError = validatePassword(password);
    if (passwordError) throw new BadRequestError(passwordError);

    if (await faculty.findUserByEmail(email)) throw new ConflictError('Email already in use.');

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    const facultyId = await withTransaction(async (conn) => {
      const userId = await faculty.createAccount({ email, passwordHash }, conn);
      return faculty.createProfile({
        userId,
        departmentId:   department_id,
        employeeId:     employee_id || null,
        firstName:      first_name,
        middleName:     middle_name || null,
        lastName:       last_name,
        academicRank:   academic_rank || null,
        specialization: specialization || null,
        highestDegree:  highest_degree || null,
        phone:          phone || null,
        bio:            bio || null,
      }, conn);
    });

    // Non-blocking: a mail failure must not fail the account creation.
    EmailService.welcomeUser({
      toEmail: email,
      toName:  [first_name, last_name].filter(Boolean).join(' '),
      role:    'faculty',
    }).catch(() => {});

    return facultyId;
  },

  async update(facultyId, body) {
    const {
      department_id, employee_id, first_name, middle_name, last_name,
      academic_rank, specialization, highest_degree, phone, bio,
    } = body;

    const current = await faculty.findById(facultyId);
    if (!current) throw new NotFoundError('Faculty member not found.');

    await assertRosterFields(body);

    if (department_id !== undefined && department_id !== null) {
      await assertDepartmentExists(department_id);
    }

    // A program belongs to one department (migration 082); a department move
    // without a new program clears the old one rather than leave it mismatched.
    let program_id = await OrgUnitService.resolveProgram(body.program_id, department_id ?? current.department_id);
    if (program_id === undefined && department_id != null && Number(department_id) !== Number(current.department_id)) {
      program_id = null;
    }

    await faculty.patch(facultyId, buildPatch({
      first_name, middle_name, last_name, department_id, program_id, employee_id,
      academic_rank, specialization, highest_degree, phone, bio,
    }));
  },
};

module.exports = FacultyService;
