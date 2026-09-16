const opportunities = require('../repositories/opportunityRepository');
const proposals = require('../repositories/proposalRepository');
const { withTransaction } = require('../data/transaction');
const { BadRequestError, ForbiddenError, NotFoundError } = require('../core/AppError');
const { isScoped, orgScopeSql } = require('../utils/scope');
const OrgScopeService = require('./orgScopeService');
const {
  OPPORTUNITY_DIMENSIONS,
  DIMENSION_KEYS,
  RATINGS,
  OFFICIAL_RATER_ROLES,
  NOTE_MAX,
  isDimension,
  parseRating,
  flagFor,
} = require('../domain/opportunity');

async function loadResearch(proposalId) {
  const research = await opportunities.findResearch(proposalId);
  if (!research) throw new NotFoundError('Research record not found.');
  return research;
}

function noteText(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length > NOTE_MAX) throw new BadRequestError(`Notes must be ${NOTE_MAX} characters or fewer.`);
  return text || null;
}

function validate(dimension, body) {
  if (!isDimension(dimension)) throw new BadRequestError('Unknown opportunity pathway.');
  const rating = parseRating(body.rating);
  if (rating === undefined) throw new BadRequestError('Rate it High, Medium or Low, or clear the rating.');
  return { rating, note: noteText(body.note) };
}

const isOfficialRater = (user) => OFFICIAL_RATER_ROLES.includes(user?.role);

const OpportunityService = {
  /** Every pathway for one research record, rated or not. */
  async get(proposalId, user) {
    const research = await loadResearch(proposalId);
    if (isScoped(user) && research.instructor_id !== user.instructor_id
        && !await proposals.findAuthorship(proposalId, user.instructor_id)) {
      throw new ForbiddenError('Access denied.');
    }
    await OrgScopeService.assertCovers(user, research.instructor_id);

    const byDimension = new Map((await opportunities.findForProposal(proposalId)).map(r => [r.dimension, r]));
    return {
      ratings: RATINGS,
      can_rate: isOfficialRater(user),
      can_suggest: user.role === 'faculty' && research.instructor_id === user.instructor_id,
      dimensions: DIMENSION_KEYS.map(key => ({
        dimension: key,
        label: OPPORTUNITY_DIMENSIONS[key].label,
        official_rating: null, official_note: null, rated_at: null,
        suggested_rating: null, suggested_note: null, suggested_at: null,
        ...byDimension.get(key),
      })),
    };
  },

  /** ORME's official rating; keeps the matching legacy flag in step. */
  async rate(proposalId, dimension, body, user) {
    if (!isOfficialRater(user)) throw new ForbiddenError('Only ORME sets the official rating.');
    await loadResearch(proposalId);
    const { rating, note } = validate(dimension, body);

    await withTransaction(async (conn) => {
      await opportunities.setOfficial(proposalId, dimension, { rating, note, userId: user.id }, conn);
      if (OPPORTUNITY_DIMENSIONS[dimension].flag) {
        await opportunities.setFlag(proposalId, dimension, flagFor(rating), conn);
      }
    });
    return { dimension, official_rating: rating };
  },

  /** The researcher's suggestion, shown to ORME beside the official rating. */
  async suggest(proposalId, dimension, body, user) {
    const research = await loadResearch(proposalId);
    if (user.role !== 'faculty' || research.instructor_id !== user.instructor_id) {
      throw new ForbiddenError('Only the researcher can suggest a rating for their own research.');
    }
    const { rating, note } = validate(dimension, body);

    await opportunities.setSuggested(proposalId, dimension, { rating, note, userId: user.id });
    return { dimension, suggested_rating: rating };
  },

  /** Official ratings per pathway, for reports and decision support. */
  async summary(user) {
    const scope = orgScopeSql(user, 'rp.instructor_id');
    const rows = await opportunities.summary(scope);
    return {
      pending_suggestions: Number(await opportunities.pendingSuggestions(scope)) || 0,
      dimensions: DIMENSION_KEYS.map(key => {
        const counts = Object.fromEntries(RATINGS.map(r => [r, 0]));
        for (const row of rows) if (row.dimension === key && row.rating in counts) counts[row.rating] = Number(row.count);
        return { dimension: key, label: OPPORTUNITY_DIMENSIONS[key].label, ...counts };
      }),
    };
  },
};

module.exports = OpportunityService;
