const orgUnits = require('../repositories/orgUnitRepository');
const faculty = require('../repositories/facultyRepository');
const { withTransaction } = require('../data/transaction');
const { kindOf, MAX_CODE } = require('../domain/orgUnit');
const { BadRequestError, ConflictError, NotFoundError } = require('../core/AppError');
const { isManager } = require('../utils/scope');

/** Resolve a kind string to its config, or reject it. */
function config(kind) {
  const cfg = kindOf(kind);
  if (!cfg) throw new BadRequestError('Unknown organisational unit type');
  return cfg;
}

/** A trimmed string, or null for blank/absent. */
function text(value) {
  const trimmed = typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim();
  return trimmed === '' ? null : trimmed;
}

function assertName(cfg, name) {
  if (!name) throw new BadRequestError(`${cfg.label} name is required`);
  if (name.length > cfg.maxName) {
    throw new BadRequestError(`${cfg.label} name must be ${cfg.maxName} characters or fewer`);
  }
}

function sortOrder(value) {
  if (value === undefined || value === null || value === '') return undefined;
  const n = parseInt(value, 10);
  if (Number.isNaN(n) || n < 0 || n > 9999) throw new BadRequestError('Sort order must be between 0 and 9999');
  return n;
}

/** The optional campus a school belongs to, validated to exist. */
async function campusId(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const id = parseInt(value, 10);
  if (Number.isNaN(id) || id <= 0) throw new BadRequestError('Invalid campus id');
  const campus = await orgUnits.findById(kindOf('campus'), id);
  if (!campus) throw new NotFoundError('Campus not found');
  return id;
}

/** The department a program belongs to, validated to exist. */
async function departmentId(value, required) {
  if (value === undefined && !required) return undefined;
  const id = parseInt(value, 10);
  if (Number.isNaN(id) || id <= 0) throw new BadRequestError('Choose the department this program belongs to');
  if (!await orgUnits.departmentExists(id)) throw new NotFoundError('Department not found');
  return id;
}

/**
 * The faculty member heading a school (migration 071), validated to exist.
 * An empty value clears the headship, which is how a school is marked vacant.
 */
async function headFacultyId(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const id = parseInt(value, 10);
  if (Number.isNaN(id) || id <= 0) throw new BadRequestError('Invalid faculty id');
  const member = await faculty.findById(id);
  if (!member) throw new NotFoundError('Faculty member not found');
  return id;
}

const OrgUnitService = {
  /**
   * Retired units stay visible to the people who manage them, so an admin can
   * re-enable one; everyone else — every dropdown in the app — sees only the
   * active list.
   */
  list(kind, user, { all } = {}) {
    return orgUnits.findAll(config(kind), all === '1' && isManager(user));
  },

  /**
   * Reject a campus/school string that isn't an active unit.
   *
   * This replaces the CAMPUS_OPTIONS membership test the profile services used
   * to run against constants/workflow.js. That list can no longer be the
   * authority: a campus an admin adds here has to be accepted by the profile
   * forms, and a campus they retire has to stop being selectable.
   */
  async assertKnown(kind, name) {
    if (!name) return;
    const cfg = config(kind);
    const unit = await orgUnits.findByName(cfg, name);
    if (!unit || !unit.is_active) {
      throw new BadRequestError(`Invalid ${cfg.label.toLowerCase()} selection.`);
    }
  },

  /**
   * The program a faculty member is assigned to (migration 082): an active
   * program of their own department, or null to clear it.
   */
  async resolveProgram(programId, departmentId) {
    if (programId === undefined) return undefined;
    if (programId === null || programId === '') return null;
    const program = await orgUnits.findActiveProgram(parseInt(programId, 10) || 0);
    if (!program) throw new BadRequestError('Invalid program selection.');
    if (departmentId != null && Number(program.department_id) !== Number(departmentId)) {
      throw new BadRequestError('That program belongs to a different department.');
    }
    return program.id;
  },

  async create(kind, body) {
    const cfg = config(kind);
    const name = text(body.name);
    assertName(cfg, name);

    const code = text(body.code);
    if (code && code.length > MAX_CODE) {
      throw new BadRequestError(`Code must be ${MAX_CODE} characters or fewer`);
    }

    const fields = { name, code };
    const order = sortOrder(body.sort_order);
    if (order !== undefined) fields.sort_order = order;
    if (cfg.extra.includes('address'))   fields.address   = text(body.address);
    if (cfg.extra.includes('department_id')) fields.department_id = await departmentId(body.department_id, true);
    if (cfg.extra.includes('campus_id')) fields.campus_id = (await campusId(body.campus_id)) ?? null;
    if (cfg.extra.includes('head_faculty_id')) {
      fields.head_faculty_id = (await headFacultyId(body.head_faculty_id)) ?? null;
    }

    try {
      const id = await orgUnits.create(cfg, fields);
      return { id, name };
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') throw new ConflictError(`${cfg.label} "${name}" already exists`);
      throw err;
    }
  },

  /**
   * Rename/edit one unit.
   *
   * A rename has to carry through to the profile columns that store the unit's
   * display string (domain/orgUnit.js renameTargets), or every faculty member
   * on the renamed campus would be left pointing at a name that no longer
   * exists. The rewrite shares the unit's own UPDATE transaction so a failure
   * cannot rename the unit without moving its members. Historical submission
   * fields (research_proposals.presenter_campus) are deliberately left as
   * filed — they record what was submitted at the time.
   */
  async update(kind, id, body) {
    const cfg = config(kind);
    const existing = await orgUnits.findById(cfg, id);
    if (!existing) throw new NotFoundError(`${cfg.label} not found`);

    const fields = {};

    if (body.name !== undefined) {
      const name = text(body.name);
      assertName(cfg, name);
      fields.name = name;
    }
    if (body.code !== undefined) {
      const code = text(body.code);
      if (code && code.length > MAX_CODE) {
        throw new BadRequestError(`Code must be ${MAX_CODE} characters or fewer`);
      }
      fields.code = code;
    }
    if (body.is_active !== undefined) fields.is_active = body.is_active ? 1 : 0;

    const order = sortOrder(body.sort_order);
    if (order !== undefined) fields.sort_order = order;

    if (body.address !== undefined && cfg.extra.includes('address')) {
      fields.address = text(body.address);
    }
    if (body.department_id !== undefined && cfg.extra.includes('department_id')) {
      fields.department_id = await departmentId(body.department_id, true);
    }
    if (body.campus_id !== undefined && cfg.extra.includes('campus_id')) {
      fields.campus_id = await campusId(body.campus_id);
    }
    if (body.head_faculty_id !== undefined && cfg.extra.includes('head_faculty_id')) {
      fields.head_faculty_id = await headFacultyId(body.head_faculty_id);
    }

    const renamed = fields.name && fields.name !== existing.name;

    try {
      await withTransaction(async (conn) => {
        await orgUnits.update(cfg, id, fields, conn);
        if (renamed) {
          for (const target of cfg.renameTargets) {
            await orgUnits.rewriteReference(target, existing.name, fields.name, conn);
          }
        }
      });
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') throw new ConflictError(`${cfg.label} "${fields.name}" already exists`);
      throw err;
    }

    return { id: Number(id), renamed: Boolean(renamed) };
  },

  async setActive(kind, id, isActive) {
    const cfg = config(kind);
    const result = await orgUnits.setActive(cfg, id, isActive);
    if (result.affectedRows === 0) throw new NotFoundError(`${cfg.label} not found`);
  },

  /**
   * Hard delete, refused while anything still references the unit by name.
   * Disabling is the everyday action; this exists only to clear a row added
   * by mistake, so the 409 says which records are in the way and tells the
   * admin to disable it instead.
   */
  async remove(kind, id) {
    const cfg = config(kind);
    const existing = await orgUnits.findById(cfg, id);
    if (!existing) throw new NotFoundError(`${cfg.label} not found`);

    for (const target of cfg.usageCounts) {
      const count = await orgUnits.countReferences(target, existing);
      if (count > 0) {
        throw new ConflictError(
          `"${existing.name}" is still used by ${count} ${target.label}${count === 1 ? '' : 's'}. Disable it instead.`
        );
      }
    }

    await orgUnits.remove(cfg, id);
  },
};

module.exports = OrgUnitService;
