const formOptions = require('../repositories/formOptionRepository');
const { BadRequestError, NotFoundError, ConflictError } = require('../core/AppError');
const { isManager } = require('../utils/scope');
const { LIST_KEYS, PARENT_LIST, FORM_TYPES, MAX_LABEL, MAX_CODE } = require('../domain/formOptions');

/** A duplicate option is the caller's problem, not a server fault. */
function rethrowAsConflict(err) {
  if (err.code === 'ER_DUP_ENTRY') throw new ConflictError('That option already exists in this list.');
  throw err;
}

function assertKnownList(listKey) {
  if (!LIST_KEYS.includes(listKey)) throw new BadRequestError('Unknown option list.');
}

function assertKnownFormType(formType) {
  if (!FORM_TYPES.includes(formType)) throw new BadRequestError('Unknown submission form.');
}

/** Label and code limits, shared by create and update. */
function assertWithinLimits(label, code) {
  if (!label) throw new BadRequestError('Option label is required.');
  if (label.length > MAX_LABEL) throw new BadRequestError(`Label must be ${MAX_LABEL} characters or less.`);
  if (code && code.length > MAX_CODE) throw new BadRequestError(`Code must be ${MAX_CODE} characters or less.`);
}

/**
 * Resolves the parent an option must hang off, rejecting one that isn't a row
 * of the expected list — an indicator parented to a goal, say, would render
 * nowhere.
 */
async function resolveParentId(listKey, formType, rawParentId) {
  const expected = PARENT_LIST[listKey];
  if (!expected) {
    if (rawParentId == null) return null;
    throw new BadRequestError(`"${listKey}" options do not take a parent.`);
  }

  const id = parseInt(rawParentId, 10);
  if (!Number.isInteger(id) || id < 1) {
    throw new BadRequestError(`A parent ${expected.replace('_', ' ')} is required for "${listKey}" options.`);
  }

  const parent = await formOptions.findListKey(id);
  if (!parent) throw new BadRequestError('Parent option not found.');
  if (parent.list_key !== expected) {
    throw new BadRequestError(`Parent must be a "${expected}" option, not "${parent.list_key}".`);
  }
  if (parent.form_type !== formType) {
    throw new BadRequestError('Parent option belongs to a different submission form.');
  }
  return id;
}

const FormOptionService = {
  /**
   * Every option, grouped by list_key. Active-only by default so the submission
   * form never offers a retired option; ?all=1 also returns deactivated rows
   * for the management screen.
   */
  async list(user, query) {
    const includeInactive = query.all === '1' && isManager(user);
    // Defaults to the R&D Proposal form so the existing submission form
    // (which never passed form_type) keeps seeing exactly what it always has.
    const formType = query.form_type || 'proposal';
    assertKnownFormType(formType);

    const where  = ['form_type = ?'];
    const params = [formType];
    if (!includeInactive) where.push('is_active = 1');
    if (query.list) {
      assertKnownList(query.list);
      where.push('list_key = ?');
      params.push(query.list);
    }

    const rows = await formOptions.findAll(where, params);

    // Grouped rather than flat: every consumer wants one section at a time, and
    // this saves each of them re-bucketing the same array.
    const lists = Object.fromEntries(LIST_KEYS.map(k => [k, []]));
    for (const row of rows) {
      if (lists[row.list_key]) lists[row.list_key].push(row);
    }
    return lists;
  },

  async create(body) {
    const listKey  = body.list_key;
    const formType = body.form_type || 'proposal';
    const label    = (body.label || '').trim();
    const code     = (body.code || '').trim() || null;

    assertKnownList(listKey);
    assertKnownFormType(formType);
    assertWithinLimits(label, code);

    const parentId = await resolveParentId(listKey, formType, body.parent_id);

    try {
      // Default to the end of its list so a new option doesn't jump the queue —
      // the admin can reorder afterwards.
      let sortOrder = parseInt(body.sort_order, 10);
      if (!Number.isInteger(sortOrder) || sortOrder < 0) {
        sortOrder = await formOptions.nextSortOrder(listKey, formType, parentId);
      }

      const id = await formOptions.create({ listKey, formType, code, label, parentId, sortOrder });
      return { id, list_key: listKey, form_type: formType, code, label, parent_id: parentId, sort_order: sortOrder, is_active: 1 };
    } catch (err) {
      return rethrowAsConflict(err);
    }
  },

  /**
   * Rename / recode / reorder / re-enable. `list_key` is deliberately not
   * editable: moving an option between lists would strand the proposals already
   * linked to it under a section that no longer offers it.
   */
  async update(id, body) {
    const existing = await formOptions.find(id);
    if (!existing) throw new NotFoundError('Option not found.');

    const label = body.label !== undefined ? (body.label || '').trim() : existing.label;
    const code  = body.code  !== undefined ? ((body.code || '').trim() || null) : existing.code;

    assertWithinLimits(label, code);

    let parentId = existing.parent_id;
    if (body.parent_id !== undefined) {
      parentId = await resolveParentId(existing.list_key, existing.form_type, body.parent_id);
      if (parentId === id) throw new BadRequestError('An option cannot be its own parent.');
    }

    const sortOrder = body.sort_order !== undefined
      ? (Number.isInteger(parseInt(body.sort_order, 10)) ? parseInt(body.sort_order, 10) : existing.sort_order)
      : existing.sort_order;
    const isActive = body.is_active !== undefined ? (body.is_active ? 1 : 0) : existing.is_active;

    try {
      await formOptions.update(id, { code, label, parentId, sortOrder, isActive });
    } catch (err) {
      rethrowAsConflict(err);
    }

    return {
      oldValues: {
        code: existing.code, label: existing.label, parent_id: existing.parent_id,
        sort_order: existing.sort_order, is_active: existing.is_active,
      },
      newValues: { code, label, parent_id: parentId, sort_order: sortOrder, is_active: isActive },
    };
  },

  /**
   * Soft delete, same reasoning as categories: proposal_form_options cascades,
   * so a hard delete would silently rewrite the classification of every
   * proposal that had picked this option. Deactivating hides it from the
   * submission form while leaving past selections readable.
   */
  async deactivate(id) {
    const existing = await formOptions.findLabel(id);
    if (!existing) throw new NotFoundError('Option not found.');
    await formOptions.deactivateWithDescendants(id);
    return existing;
  },

  /**
   * Permanent delete — for an option added by mistake and never offered to
   * anyone. Refused once a proposal has actually picked it (or, for a goal or
   * target, one of its descendants): form_options' self-referencing FK and
   * proposal_form_options are both ON DELETE CASCADE, so deleting it would
   * silently erase that selection from whatever already recorded it.
   * Deactivating is the reversible, always-safe alternative for that case.
   */
  async permanentlyDelete(id) {
    const existing = await formOptions.findLabel(id);
    if (!existing) throw new NotFoundError('Option not found.');

    const usage = await formOptions.countUsage(id);
    if (usage > 0) {
      throw new ConflictError(
        'This option is already selected on a submission and cannot be permanently deleted. Deactivate it instead.'
      );
    }

    await formOptions.hardDelete(id);
    return existing;
  },
};

module.exports = FormOptionService;
