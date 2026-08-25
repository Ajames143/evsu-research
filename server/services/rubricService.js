const rubrics = require('../repositories/rubricRepository');
const { withTransaction } = require('../data/transaction');
const { AppError, BadRequestError, NotFoundError } = require('../core/AppError');
const { isManager } = require('../utils/scope');
const { SUBMISSION_TYPES } = require('../constants/workflow');
const { TOTAL_WEIGHT, weightSum, validateCriteria } = require('../domain/rubric');

/** Writes a rubric's criteria as exactly this list, in this order. */
async function replaceCriteria(conn, rubricId, criteria) {
  await rubrics.clearCriteria(rubricId, conn);
  let sortOrder = 0;
  for (const criterion of criteria) {
    await rubrics.insertCriterion(rubricId, {
      sortOrder: sortOrder++,
      label:       String(criterion.label).trim(),
      description: criterion.description ? String(criterion.description).trim() : null,
      weight:      Number(criterion.weight),
      maxScore:    Number(criterion.max_score),
    }, conn);
  }
}

function assertValidCriteria(criteria) {
  const invalid = validateCriteria(criteria);
  if (invalid) throw new BadRequestError(invalid);
}

const RubricService = {
  /**
   * The instruments, with their criteria. Readable by any authenticated user: a
   * reviewer needs the criteria to score against, and a proponent is entitled
   * to know what they are judged on.
   */
  async list(user, query) {
    const conds  = [];
    const params = [];

    if (query.submission_type) {
      if (!SUBMISSION_TYPES.includes(query.submission_type)) {
        throw new BadRequestError('Invalid submission_type.');
      }
      conds.push('submission_type = ?');
      params.push(query.submission_type);
    }
    // Only managers see drafts they are still preparing.
    if (!isManager(user)) conds.push('is_active = 1');

    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const found = await rubrics.findAll(where, params);
    if (!found.length) return [];

    const ids = found.map(r => r.id);
    const criteria = await rubrics.findCriteriaFor(ids);
    const used     = await rubrics.countScoresFor(ids);
    const usedBy   = Object.fromEntries(used.map(u => [u.rubric_id, Number(u.n)]));

    return found.map(rubric => {
      const rows = criteria.filter(c => c.rubric_id === rubric.id);
      return {
        ...rubric,
        is_active: !!rubric.is_active,
        criteria: rows,
        weight_sum: weightSum(rows),
        // Drives the UI's edit-vs-clone choice.
        in_use: (usedBy[rubric.id] || 0) > 0,
      };
    });
  },

  /**
   * Create a draft. Never active on creation; activation is its own deliberate
   * step so a half-built instrument cannot go live by accident.
   */
  async createDraft({ name, submission_type, criteria }, user) {
    if (!String(name || '').trim()) throw new BadRequestError('Name is required.');
    if (!SUBMISSION_TYPES.includes(submission_type)) throw new BadRequestError('Invalid submission_type.');
    assertValidCriteria(criteria);

    return withTransaction(async (conn) => {
      const version = await rubrics.nextVersion(submission_type, conn);
      const id = await rubrics.createDraft({
        name: String(name).trim(),
        submissionType: submission_type,
        version,
        createdBy: user.id,
      }, conn);
      await replaceCriteria(conn, id, criteria);
      return { id, version };
    });
  },

  /**
   * Edit a rubric that nothing has scored against yet.
   *
   * A rubric that has already been scored against is frozen: editing it in
   * place would retroactively change the meaning of every score recorded under
   * it. The edit path for a used rubric is clone(), which forks the next version.
   */
  async update(id, { name, criteria }) {
    assertValidCriteria(criteria);

    const rubric = await rubrics.find(id);
    if (!rubric) throw new NotFoundError('Rubric not found.');

    if (await rubrics.countScores(id)) {
      // `reason` is what the editor branches on to offer "clone" instead.
      throw new AppError(
        'This rubric has already been scored against. Clone it to a new version instead.',
        409,
        { payload: { reason: 'in_use' } }
      );
    }

    await withTransaction(async (conn) => {
      if (String(name || '').trim()) await rubrics.rename(id, String(name).trim(), conn);
      await replaceCriteria(conn, id, criteria);
    });

    return { oldValues: { name: rubric.name } };
  },

  /** Fork to the next version — the edit path for an instrument already in use. */
  async clone(id, { name }, user) {
    const source = await rubrics.findSource(id);
    if (!source) throw new NotFoundError('Rubric not found.');

    return withTransaction(async (conn) => {
      const version = await rubrics.nextVersion(source.submission_type, conn);
      const newId = await rubrics.createDraft({
        name: name?.trim() || source.name,
        submissionType: source.submission_type,
        version,
        createdBy: user.id,
      }, conn);
      await rubrics.copyCriteria(id, newId, conn);
      return { id: newId, version };
    });
  },

  /**
   * Make this the instrument in use for its submission type. At most one active
   * rubric per type, so the previous one is stood down in the same transaction.
   */
  async activate(id) {
    const rubric = await rubrics.findActivationTarget(id);
    if (!rubric) throw new NotFoundError('Rubric not found.');

    const criteria = await rubrics.findWeights(id);
    if (!criteria.length) {
      throw new AppError('Add at least one criterion before activating.', 422);
    }

    const sum = weightSum(criteria);
    if (sum !== TOTAL_WEIGHT) {
      throw new AppError(
        `Criterion weights must total ${TOTAL_WEIGHT}% — they currently total ${sum}%.`,
        422,
        { payload: { weight_sum: sum } }
      );
    }

    await withTransaction(async (conn) => {
      await rubrics.deactivateOthers(rubric.submission_type, id, conn);
      await rubrics.activate(id, conn);
    });

    return { submission_type: rubric.submission_type };
  },

  /**
   * Stand an instrument down. The submission type then has no score sheet and
   * the chair decides unaided, which is the state the system shipped in.
   */
  async deactivate(id) {
    const result = await rubrics.deactivate(id);
    if (!result.affectedRows) throw new NotFoundError('Rubric not found.');
  },
};

module.exports = RubricService;
