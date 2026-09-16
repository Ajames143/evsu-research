/**
 * Review tracks — the two panels a reviewer can be cleared to sit on.
 *
 * A track is the membership-side name for a review stage. The chair never
 * picks one: it follows from the submission type (a proposal is heard at
 * research_hearing, a complete paper at in_house_review), so the only
 * question at assignment time is whether the reviewer is cleared for the
 * track the submission is already on.
 */

const TRACKS = ['in_house', 'hearing'];

const TRACK_LABELS = {
  in_house: 'In-House',
  hearing:  'Hearing',
};

/** The track each review stage corresponds to. */
const TRACK_BY_STAGE = {
  in_house_review:  'in_house',
  research_hearing: 'hearing',
};

module.exports = { TRACKS, TRACK_LABELS, TRACK_BY_STAGE };
