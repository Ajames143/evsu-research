const { createFieldSchema } = require('./fieldSchema');

/** Commercialization vocabulary and the columns a client may write. */
// Version 1 pipeline (migration 089); discontinued is kept as an end state.
const VALID_STAGES        = ['potential', 'under_assessment', 'market_validation', 'licensed', 'commercialized', 'discontinued'];
const VALID_PARTNER_TYPES = ['industry', 'lgu', 'ngo', 'academic', 'government', 'cooperative'];

const ENUM_FIELDS = {
  stage:        VALID_STAGES,
  partner_type: VALID_PARTNER_TYPES,
};

const TEXT_FIELDS  = ['product_name', 'description', 'market', 'partner_name', 'remarks'];
// launch_date records when the product actually launched — must not be in the future.
const PAST_DATE_FIELDS = ['launch_date'];
const DATE_FIELDS      = [];
const MONEY_FIELDS = ['revenue_to_date'];
const INT_FIELDS   = ['units_sold', 'readiness_level', 'proposal_id', 'tech_transfer_id'];

const WRITABLE = [...TEXT_FIELDS, ...PAST_DATE_FIELDS, ...DATE_FIELDS, ...MONEY_FIELDS, ...INT_FIELDS, ...Object.keys(ENUM_FIELDS)];

const schema = createFieldSchema({
  enums:     ENUM_FIELDS,
  pastDates: PAST_DATE_FIELDS,
  dates:     DATE_FIELDS,
  money:     MONEY_FIELDS,
  ints:      INT_FIELDS,
  ranges: {
    // TRL is a 1–9 scale; anything else is a data-entry slip, not a reading.
    readiness_level: { min: 1, max: 9, message: 'Readiness level must be between 1 and 9.' },
  },
});

module.exports = {
  VALID_STAGES,
  VALID_PARTNER_TYPES,
  WRITABLE,
  schema,
};
