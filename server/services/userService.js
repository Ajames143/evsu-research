const bcrypt = require('bcrypt');
const users = require('../repositories/userRepository');
const EmailService = require('./emailService');
const { revokeSessions, invalidateUser } = require('../middleware/auth');
const { parsePagination, buildMeta } = require('../core/pagination');
const { BadRequestError, NotFoundError, ConflictError } = require('../core/AppError');
const { validatePassword } = require('../utils/password');
const { ROLES, ADMIN_POSITIONS } = require('../constants/roles');
const OrgUnitService = require('./orgUnitService');
const OrgScopeService = require('./orgScopeService');
const { ACADEMIC_RANKS } = require('../constants/workflow');

const BCRYPT_ROUNDS = 12;

/**
 * Academic rank and campus are optional, but when given they must be values the
 * pickers actually offer — this writes straight into the faculty profile that
 * reports and the DOST survey read from.
 */
async function assertRosterFields({ academic_rank, campus, program_id, department_id }) {
  await OrgUnitService.resolveProgram(program_id, department_id);
  if (academic_rank && !ACADEMIC_RANKS.includes(academic_rank)) throw new BadRequestError('Invalid academic rank.');
  // Campuses are admin-managed data now (migration 069), not a constant.
  await OrgUnitService.assertKnown('campus', campus);
}

/** A position is a title an admin carries; nobody else has one. */
function assertPosition(position, role) {
  if (position && (role !== 'admin' || !ADMIN_POSITIONS.includes(position))) {
    throw new BadRequestError('Invalid position.');
  }
}

/** The position column's value for a role — null for anyone but an admin. */
const positionFor = (role, position) => (role === 'admin' ? (position || null) : null);

/** The profile fields, normalised out of a request body. */
function profileFrom(body, userId) {
  return {
    userId,
    departmentId: body.department_id || null,
    // Absent leaves the assignment alone; blank clears it.
    programId:    body.program_id === undefined ? undefined : (body.program_id ? parseInt(body.program_id, 10) : null),
    firstName:    body.first_name || null,
    lastName:     body.last_name || null,
    isMentor:     body.is_mentor ? 1 : 0,
    academicRank: body.academic_rank || null,
    campus:       body.campus || null,
  };
}

const UserService = {
  async list(query) {
    const pagination = parsePagination(query);

    const conds  = ['u.deleted_at IS NULL'];
    const params = [];

    if (query.search) {
      conds.push('(u.email LIKE ? OR i.first_name LIKE ? OR i.last_name LIKE ?)');
      params.push(`%${query.search}%`, `%${query.search}%`, `%${query.search}%`);
    }
    if (query.role) { conds.push('u.role = ?'); params.push(query.role); }

    const isActive = query.status === 'active' ? 1 : query.status === 'inactive' ? 0 : null;
    if (isActive !== null) { conds.push('u.is_active = ?'); params.push(isActive); }

    const where = `WHERE ${conds.join(' AND ')}`;

    const total = await users.count(where, params);
    const rows  = await users.findPage(where, params, pagination);
    const stats = await users.stats();

    return {
      data: rows,
      meta: buildMeta(total, pagination),
      stats: {
        total:    Number(stats.total),
        active:   Number(stats.active),
        inactive: Number(stats.inactive),
      },
    };
  },

  async create(body) {
    const { email, password, password_confirm, role, position, first_name, last_name, department_id } = body;

    if (!email || !password || !role) throw new BadRequestError('Email, password, and role are required.');
    if (!ROLES.includes(role)) throw new BadRequestError('Invalid role.');

    const passwordError = validatePassword(password);
    if (passwordError) throw new BadRequestError(passwordError);
    if (password !== password_confirm) throw new BadRequestError('Passwords do not match.');

    if (role === 'faculty' && (!first_name || !last_name || !department_id)) {
      throw new BadRequestError('First name, last name, and department are required for faculty.');
    }
    assertPosition(position, role);
    await assertRosterFields(body);

    if (await users.findByEmail(email)) throw new ConflictError('Email already in use.');
    const scope = await OrgScopeService.resolveScope(role, body);

    const userId = await users.createAccount({
      email,
      passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS),
      role,
      position: positionFor(role, position),
      scopeCampus: scope.scope_campus,
      scopeCollege: scope.scope_college,
    });

    if (role === 'faculty' && first_name && last_name && department_id) {
      await users.createProfile(profileFrom(body, userId));
    }

    // Non-blocking: a mail failure must not fail the account creation.
    EmailService.welcomeUser({
      toEmail: email,
      toName:  [first_name, last_name].filter(Boolean).join(' ') || email,
      role,
    }).catch(() => {});

    return { id: userId, audit: { email, role, department_id } };
  },

  async update(userId, body, actor) {
    if (userId === actor.id) throw new BadRequestError('Cannot update your own account from this screen.');

    const { email, role, position, password, password_confirm, department_id } = body;

    if (!email || !role) throw new BadRequestError('Email and role are required.');
    if (!ROLES.includes(role)) throw new BadRequestError('Invalid role.');
    assertPosition(position, role);
    await assertRosterFields(body);

    if (password) {
      const passwordError = validatePassword(password);
      if (passwordError) throw new BadRequestError(passwordError);
      if (password !== password_confirm) throw new BadRequestError('Passwords do not match.');
    }

    if (await users.findOtherWithEmail(email, userId)) throw new ConflictError('Email already in use.');

    const before = await users.findRoleAndEmail(userId);
    if (!before) throw new NotFoundError('User not found.');

    const scope = await OrgScopeService.resolveScope(role, body);
    const sets   = ['email = ?', 'role = ?', 'position = ?', 'scope_campus = ?', 'scope_college = ?', 'updated_at = NOW()'];
    const params = [email, role, positionFor(role, position), scope.scope_campus, scope.scope_college];

    if (password) {
      sets.push('password = ?');
      params.push(await bcrypt.hash(password, BCRYPT_ROUNDS));
    }

    await users.updateAccount(userId, sets, params);
    // Scope is read live per request; drop the cached row so a change applies now.
    invalidateUser(userId);

    if (role === 'faculty') {
      const profile = profileFrom(body, userId);
      if (await users.findProfileByUser(userId)) await users.updateProfile(profile);
      else await users.createProfile(profile);
    }
    // NOTE: when a user moves off the faculty role their `faculty` row is
    // deliberately left in place. It is the anchor for every piece of research
    // they own — research_proposals, publications, submission_authors,
    // proposal_documents, progress_updates, indicators, milestones, budget
    // lines, expenditures, ethics reviews and dissemination records all
    // reference it ON DELETE CASCADE. Deleting it (as this branch used to)
    // silently destroyed a researcher's entire history the moment an admin
    // promoted them to coordinator. The row is cheap to keep and the proposals
    // remain attributable; role is read from `users.role`, not from the
    // presence of this row.

    // A role change, an email change or a password reset all invalidate the
    // claims baked into any token this user already holds.
    if (before.role !== role || before.email !== email || password) {
      await revokeSessions(userId);
    }

    return {
      oldValues: { email: before.email, role: before.role },
      newValues: { email, role, department_id, ...scope },
    };
  },

  async toggleActive(userId, actor) {
    if (userId === actor.id) throw new BadRequestError('Cannot deactivate your own account.');
    await users.toggleActive(userId);
    // Deactivation must take effect now, not whenever the token happens to expire.
    await revokeSessions(userId);
  },

  async remove(userId, actor) {
    if (userId === actor.id) throw new BadRequestError('Cannot delete your own account.');
    await users.softDelete(userId);
    await revokeSessions(userId);
  },
};

module.exports = UserService;
