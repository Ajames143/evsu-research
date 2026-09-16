const periods = require('../repositories/reportingPeriodRepository');
const { BadRequestError, ConflictError, NotFoundError } = require('../core/AppError');
const { isManager } = require('../utils/scope');
const { PERIOD_TYPES, validatePeriod } = require('../domain/reportingPeriod');

function assertValid(values) {
  const errors = validatePeriod(values);
  if (errors.length) throw new BadRequestError(errors.join(' '));
}

async function saving(work, name) {
  try {
    return await work();
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw new ConflictError(`A period named "${name}" already exists.`);
    throw err;
  }
}

const ReportingPeriodService = {
  /** Everyone reads the active periods; admins also see retired ones with ?all=1. */
  async list(user, query) {
    return {
      data: await periods.findAll(query.all === '1' && isManager(user)),
      types: PERIOD_TYPES,
    };
  },

  async create(body, user) {
    assertValid(body);
    const name = body.name.trim();
    const id = await saving(() => periods.create({
      name, periodType: body.period_type, startsOn: body.starts_on, endsOn: body.ends_on, userId: user.id,
    }), name);
    return { id, audit: { name, period_type: body.period_type, starts_on: body.starts_on, ends_on: body.ends_on } };
  },

  async update(id, body) {
    const existing = await periods.find(id);
    if (!existing) throw new NotFoundError('Reporting period not found.');

    const merged = {
      name: body.name ?? existing.name,
      period_type: body.period_type ?? existing.period_type,
      starts_on: body.starts_on ?? existing.starts_on,
      ends_on: body.ends_on ?? existing.ends_on,
    };
    assertValid(merged);
    const isActive = body.is_active === undefined ? existing.is_active : (body.is_active ? 1 : 0);

    await saving(() => periods.update(id, {
      name: merged.name.trim(), periodType: merged.period_type,
      startsOn: merged.starts_on, endsOn: merged.ends_on, isActive,
    }), merged.name);
    return { oldValues: existing, newValues: { ...merged, is_active: isActive } };
  },

  /** A period an update cycle used stays; retire it instead. */
  async remove(id) {
    const existing = await periods.find(id);
    if (!existing) throw new NotFoundError('Reporting period not found.');
    if (await periods.countCycles(id) > 0) {
      throw new ConflictError(`"${existing.name}" is used by an update cycle. Disable it instead.`);
    }
    await periods.remove(id);
  },

  find(id) {
    return periods.find(id);
  },
};

module.exports = ReportingPeriodService;
