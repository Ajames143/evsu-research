const { createFieldSchema } = require('./fieldSchema');

/**
 * Technology transfer vocabulary and the columns a client may write.
 *
 * Driving both the INSERT and the PATCH off one table keeps the two from
 * drifting.
 */
// The two Version 1 pipelines (migration 089): technology transfer, and the
// IP protection that often runs alongside it.
const VALID_STAGES        = ['potential', 'for_assessment', 'ready_for_transfer', 'partner_identified', 'transferred', 'utilized'];
const VALID_IP_STATUSES   = ['none', 'potential', 'referred', 'assessment', 'application_prepared', 'filed', 'granted'];
const VALID_IP_TYPES      = ['patent', 'utility_model', 'industrial_design', 'copyright', 'trademark', 'trade_secret'];
const VALID_MODES         = ['license', 'assignment', 'joint_venture', 'mou', 'non_commercial_adoption'];
const VALID_PARTNER_TYPES = ['industry', 'lgu', 'ngo', 'academic', 'government', 'cooperative'];
const VALID_STATUSES      = ['active', 'completed', 'terminated'];

const ENUM_FIELDS = {
  stage:         VALID_STAGES,
  ip_status:     VALID_IP_STATUSES,
  ip_type:       VALID_IP_TYPES,
  transfer_mode: VALID_MODES,
  partner_type:  VALID_PARTNER_TYPES,
  status:        VALID_STATUSES,
};

const TEXT_FIELDS = [
  'title', 'description', 'ip_application_no', 'ip_registration_no',
  'partner_name', 'agreement_ref', 'remarks',
];

// Dates recording events that must already have occurred.
const PAST_DATE_FIELDS = ['ip_filing_date', 'ip_grant_date', 'agreement_date'];
// Dates that may legitimately lie in the future (e.g. a still-active agreement).
const DATE_FIELDS = ['agreement_end_date'];

const WRITABLE = [...TEXT_FIELDS, ...PAST_DATE_FIELDS, ...DATE_FIELDS, ...Object.keys(ENUM_FIELDS), 'proposal_id'];

const schema = createFieldSchema({
  enums:     ENUM_FIELDS,
  pastDates: PAST_DATE_FIELDS,
  dates:     DATE_FIELDS,
  ints:      ['proposal_id'],
});

module.exports = {
  VALID_STAGES,
  VALID_IP_STATUSES,
  VALID_IP_TYPES,
  VALID_MODES,
  VALID_PARTNER_TYPES,
  VALID_STATUSES,
  WRITABLE,
  schema,
};
