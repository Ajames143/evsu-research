const categories = require('../repositories/categoryRepository');
const { withTransaction } = require('../data/transaction');
const { BadRequestError, ForbiddenError, NotFoundError, ConflictError } = require('../core/AppError');
const { isManager } = require('../utils/scope');

/** URL-safe key derived from the display name. */
function slugify(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** How many categories one proposal may carry. */
const MAX_CATEGORIES_PER_PROPOSAL = 5;

const CategoryService = {
  /** Disabled categories are only visible to the people who manage them. */
  list(user, { all } = {}) {
    return categories.findAll(all === '1' && isManager(user));
  },

  async create({ name, description, color = '#8B1218', icon = 'fa-folder' }) {
    if (!name?.trim()) throw new BadRequestError('Category name is required');
    const trimmed = name.trim();
    const slug = slugify(trimmed);
    try {
      const id = await categories.create({
        name: trimmed, slug, description: description || null, color, icon,
      });
      return { id, name, slug };
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') throw new ConflictError('Category name already exists');
      throw err;
    }
  },

  update(id, body) {
    return categories.update(id, {
      name:        body.name || null,
      description: body.description || null,
      color:       body.color || null,
      icon:        body.icon || null,
      is_active:   body.is_active ?? null,
      sort_order:  body.sort_order ?? null,
    });
  },

  async retire(id) {
    const result = await categories.deactivate(id);
    if (result.affectedRows === 0) throw new NotFoundError('Category not found');
  },

  listForProposal(proposalId) {
    return categories.findByProposal(proposalId);
  },

  /**
   * Replace a proposal's categories with exactly this set.
   *
   * The clear and the re-insert share one transaction, so a failure between
   * them cannot leave the proposal with no categories at all.
   */
  async setForProposal(proposalId, rawIds, user) {
    if (!Array.isArray(rawIds) || rawIds.length > MAX_CATEGORIES_PER_PROPOSAL) {
      throw new BadRequestError(`Provide 0–${MAX_CATEGORIES_PER_PROPOSAL} category IDs`);
    }

    // Coerce up front: anything else reaches the bulk INSERT as-is and
    // surfaces a foreign-key failure as a 500.
    const categoryIds = [...new Set(rawIds.map(n => parseInt(n, 10)))];
    if (categoryIds.some(n => Number.isNaN(n) || n <= 0)) {
      throw new BadRequestError('Category IDs must be positive integers');
    }

    const owned = await categories.findOwnedProposal(proposalId, user.id);
    if (!owned && !isManager(user)) throw new ForbiddenError('Forbidden');

    await withTransaction(async (conn) => {
      await categories.clearProposalCategories(proposalId, conn);
      if (categoryIds.length) await categories.addProposalCategories(proposalId, categoryIds, conn);
    });
  },
};

module.exports = CategoryService;
