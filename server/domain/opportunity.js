/**
 * Research opportunity ratings (migration 083).
 *
 * ORME rates each pathway high / medium / low; that rating is official. The
 * researcher may suggest one beside it.
 */

const OPPORTUNITY_DIMENSIONS = Object.freeze({
  external_funding:      { label: 'External Funding Potential',      flag: 'funding_eligible' },
  publication:           { label: 'Publication Potential' },
  intellectual_property: { label: 'IP Potential' },
  tech_transfer:         { label: 'Technology Transfer Potential',   flag: 'tech_transfer_potential' },
  commercialization:     { label: 'Commercialization Potential',     flag: 'commercialization_potential' },
  policy:                { label: 'Policy Potential' },
  extension:             { label: 'Extension Potential' },
});

const DIMENSION_KEYS = Object.keys(OPPORTUNITY_DIMENSIONS);
const RATINGS = ['high', 'medium', 'low'];

/** ORME Head and ORME Staff set the official rating. */
const OFFICIAL_RATER_ROLES = ['admin', 'staff'];

const NOTE_MAX = 500;

function isDimension(key) {
  return Object.prototype.hasOwnProperty.call(OPPORTUNITY_DIMENSIONS, key);
}

/** A rating, null to clear, or undefined when invalid. */
function parseRating(value) {
  if (value === null || value === '') return null;
  return RATINGS.includes(value) ? value : undefined;
}

/**
 * The legacy flag value a dimension's official rating implies: a high or
 * medium rating keeps the research on the candidate lists.
 */
function flagFor(rating) {
  return rating === 'high' || rating === 'medium' ? 1 : 0;
}

module.exports = {
  OPPORTUNITY_DIMENSIONS,
  DIMENSION_KEYS,
  RATINGS,
  OFFICIAL_RATER_ROLES,
  NOTE_MAX,
  isDimension,
  parseRating,
  flagFor,
};
