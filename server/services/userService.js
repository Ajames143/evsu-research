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
const { withTransaction } = require('../data/transaction');
const reviewRepository = require('../repositories/reviewRepository');
const callScheduleRepository = require('../repositories/callScheduleRepository');
const NotificationService = require('./notificationService');
const { currentRound } = require('../utils/reviewPanel');

const BCRYPT_ROUNDS = 12;

function employmentStatusFor(value) {
  if (value == null || value === '') return null;
  if (value === 'Permanent' || value === 'Temporary') return value;
  throw new BadRequestError('Invalid employment status.');
}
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

function externalProfileFrom(body, userId) {
  return {
    userId,
    firstName: String(body.first_name || '').trim(),
    lastName: String(body.last_name || '').trim(),
    institution: String(body.external_institution || '').trim() || null,
    academicRank: body.academic_rank || null,
  };
}

function ethicsProfileFrom(body, userId) {
  return {
    userId,
    firstName: String(body.first_name || '').trim(),
    lastName: String(body.last_name || '').trim(),
    institution: String(body.external_institution || '').trim() || null,
  };
}

const MAX_NAME_LENGTH = 100;

/** The M&E Officer's name, kept on monitoring_officer_profiles (migration 108). */
function officerProfileFrom(body, userId) {
  return {
    userId,
    firstName: String(body.first_name || '').trim(),
    lastName: String(body.last_name || '').trim(),
  };
}

function assertOfficerName(body) {
  const { firstName, lastName } = officerProfileFrom(body);
  if (!firstName || !lastName) {
    throw new BadRequestError('First name and last name are required for the M&E Officer.');
  }
  if (firstName.length > MAX_NAME_LENGTH || lastName.length > MAX_NAME_LENGTH) {
    throw new BadRequestError(`Name fields must be ${MAX_NAME_LENGTH} characters or less.`);
  }
}

function externalAssignmentIds(body) {
  if (!Array.isArray(body.assigned_proposal_ids)) return [];
  return [...new Set(body.assigned_proposal_ids.map(Number).filter(Number.isInteger))];
}

const UserService = {
  async list(query) {
    const pagination = parsePagination(query);

    const conds  = ['u.deleted_at IS NULL'];
    const params = [];

    if (query.search) {
      conds.push('(u.email LIKE ? OR i.first_name LIKE ? OR i.last_name LIKE ? OR erp.first_name LIKE ? OR erp.last_name LIKE ? OR erp.institution LIKE ? OR ercp.first_name LIKE ? OR ercp.last_name LIKE ? OR ercp.institution LIKE ? OR mop.first_name LIKE ? OR mop.last_name LIKE ? OR ap.first_name LIKE ? OR ap.last_name LIKE ?)');
      params.push(...Array(13).fill(`%${query.search}%`));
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

  async create(body, actor) {
    const { email, password, password_confirm, role, position, first_name, last_name, department_id } = body;
    const employmentStatus = employmentStatusFor(body.employment_status);

    if (!email || !password || !role) throw new BadRequestError('Email, password, and role are required.');
    if (!ROLES.includes(role)) throw new BadRequestError('Invalid role.');

    const passwordError = validatePassword(password);
    if (passwordError) throw new BadRequestError(passwordError);
    if (password !== password_confirm) throw new BadRequestError('Passwords do not match.');

    if (role === 'faculty' && (!first_name || !last_name || !department_id)) {
      throw new BadRequestError('First name, last name, and department are required for faculty.');
    }
    const assignmentIds = externalAssignmentIds(body);
    if (role === 'external_reviewer' || role === 'ethics_reviewer') {
      if (!String(first_name || '').trim() || !String(last_name || '').trim()) {
        throw new BadRequestError('First name and last name are required for a reviewer.');
      }
    }
    if (role === 'monitoring_viewer') assertOfficerName(body);
    if (role === 'external_reviewer' && !String(body.external_institution || '').trim()) {
        throw new BadRequestError('Institution is required for an external reviewer.');
    }
    if (role === 'external_reviewer') {
      if (assignmentIds.length > 0) {
        throw new BadRequestError('Create the reviewer account first, then tag papers through a review schedule.');
      }
      if (body.review_due_date && !/^\d{4}-\d{2}-\d{2}$/.test(body.review_due_date)) {
        throw new BadRequestError('Invalid review due date.');
      }
    }
    assertPosition(position, role);
    await assertRosterFields(body);

    if (await users.findByEmail(email)) throw new ConflictError('Email already in use.');
    const scope = await OrgScopeService.resolveScope(role, body);

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    let userId;
    await withTransaction(async (conn) => {
      userId = await users.createAccount({
        email,
        passwordHash,
        role,
        position: positionFor(role, position),
        employmentStatus,
        scopeCampus: scope.scope_campus,
        scopeCollege: scope.scope_college,
        scopeDepartmentId: scope.scope_department_id,
      }, conn);

      if (role === 'faculty' && first_name && last_name && department_id) {
        await users.createProfile(profileFrom(body, userId), conn);
      }
      if (role === 'external_reviewer') {
        await users.createExternalReviewerProfile(externalProfileFrom(body, userId), conn);
      }
      if (role === 'ethics_reviewer') {
        await users.createEthicsReviewerProfile(ethicsProfileFrom(body, userId), conn);
      }
      if (role === 'monitoring_viewer') {
        await users.saveOfficerProfile(officerProfileFrom(body, userId), conn);
      }
    });

    // Non-blocking: a mail failure must not fail the account creation.
    EmailService.welcomeUser({
      toEmail: email,
      toName:  [first_name, last_name].filter(Boolean).join(' ') || email,
      role,
    }).catch(() => {});

    return { id: userId, audit: { email, role, department_id, employment_status: employmentStatus, assigned_proposal_ids: assignmentIds } };
  },

  async assignExternalReviewer(userId, body, actor) {
    const reviewer = await users.findRoleAndEmail(userId);
    if (!reviewer || reviewer.role !== 'external_reviewer' || !reviewer.is_active) {
      throw new NotFoundError('External reviewer not found.');
    }

    const proposalIds = externalAssignmentIds({ assigned_proposal_ids: body.proposal_ids });
    if (proposalIds.length === 0) throw new BadRequestError('Select at least one paper to tag.');

    const scheduleId = Number(body.schedule_id);
    if (!Number.isInteger(scheduleId) || scheduleId < 1) throw new BadRequestError('Select a review schedule.');
    const schedule = await callScheduleRepository.findById(scheduleId);
    if (!schedule) throw new NotFoundError('Review schedule not found.');
    if (body.due_date && !/^\d{4}-\d{2}-\d{2}$/.test(body.due_date)) {
      throw new BadRequestError('Invalid review due date.');
    }

    const expectedStage = schedule.submission_type === 'complete_paper'
      ? 'in_house_review'
      : 'research_hearing';
    const assigned = [];
    await withTransaction(async (conn) => {
      for (const proposalId of proposalIds) {
        const proposal = await reviewRepository.findProposal(proposalId, conn);
        if (!proposal) throw new NotFoundError(`Paper ${proposalId} was not found.`);
        const belongsToSchedule = Number(proposal.cycle_year) === Number(schedule.cycle_year)
          && Number(proposal.quarter) === Number(schedule.quarter)
          && proposal.submission_type === schedule.submission_type;
        if (!belongsToSchedule) {
          throw new BadRequestError(`"${proposal.title}" was not submitted for the selected schedule.`);
        }
        if (proposal.stage !== expectedStage) {
          throw new BadRequestError(`"${proposal.title}" is not currently open for ${expectedStage === 'in_house_review' ? 'In-House Review' : 'Research Hearing'}.`);
        }
        const round = await currentRound(proposalId, proposal.stage, conn);
        await reviewRepository.seatReviewer({
          proposalId,
          reviewerId: userId,
          stage: proposal.stage,
          round,
          dueDate: body.due_date || null,
          assignedBy: actor.id,
        }, conn);
        assigned.push({ id: proposalId, title: proposal.title });
      }
    });

    for (const proposal of assigned) {
      NotificationService.notify({
        userId,
        title: 'Review assignment',
        message: `You have been assigned to review "${proposal.title}".`,
        icon: 'fa-clipboard-check',
        link: '/reviews?tab=mine',
        category: 'proposal_updates',
      }).catch(() => {});
    }

    return {
      audit: {
        reviewer_id: userId,
        schedule_id: scheduleId,
        proposal_ids: proposalIds,
        due_date: body.due_date || null,
      },
    };
  },

  async update(userId, body, actor) {
    if (userId === actor.id) throw new BadRequestError('Cannot update your own account from this screen.');

    const { email, role, position, password, password_confirm, department_id } = body;

    if (!email || !role) throw new BadRequestError('Email and role are required.');
    if (!ROLES.includes(role)) throw new BadRequestError('Invalid role.');
    if (role === 'external_reviewer' || role === 'ethics_reviewer') {
      if (!String(body.first_name || '').trim() || !String(body.last_name || '').trim()) {
        throw new BadRequestError('First name and last name are required for a reviewer.');
      }
    }
    if (role === 'monitoring_viewer') assertOfficerName(body);
    if (role === 'external_reviewer' && !String(body.external_institution || '').trim()) {
        throw new BadRequestError('Institution is required for an external reviewer.');
    }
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

    const employmentStatus = body.employment_status === undefined
      ? before.employment_status
      : employmentStatusFor(body.employment_status);

    const scope = await OrgScopeService.resolveScope(role, body);
    const sets   = ['email = ?', 'role = ?', 'position = ?', 'scope_campus = ?', 'scope_college = ?', 'scope_department_id = ?', 'updated_at = NOW()'];
    const params = [email, role, positionFor(role, position), scope.scope_campus, scope.scope_college, scope.scope_department_id];

    if (body.employment_status !== undefined) {
      sets.push('employment_status = ?');
      params.push(employmentStatus);
    }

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
    if (role === 'external_reviewer') {
      const profile = externalProfileFrom(body, userId);
      await users.updateExternalReviewerProfile(profile);
    }
    if (role === 'ethics_reviewer') {
      await users.updateEthicsReviewerProfile(ethicsProfileFrom(body, userId));
    }
    if (role === 'monitoring_viewer') {
      // An officer drawn from the faculty roster keeps their name on the
      // faculty row, which sign-in reads first.
      const officer = officerProfileFrom(body, userId);
      const onFaculty = await users.updateFacultyName(officer);
      if (!onFaculty.affectedRows) await users.saveOfficerProfile(officer);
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
      oldValues: { email: before.email, role: before.role, employment_status: before.employment_status },
      newValues: { email, role, department_id, employment_status: employmentStatus, ...scope },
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
