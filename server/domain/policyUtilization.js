/**
 * Research policy utilization (migration 091): how research becomes policy.
 */
const POLICY_UTILIZATION_STAGES = Object.freeze({
  potential:                'Potential',
  recommendation_prepared:  'Recommendation Prepared',
  submitted_to_stakeholder: 'Submitted to Stakeholder',
  adopted:                  'Adopted',
  implemented:              'Implemented',
});

const STAGE_KEYS = Object.keys(POLICY_UTILIZATION_STAGES);

/** Reached policy: adopted or implemented. */
const ADOPTED_STAGES = ['adopted', 'implemented'];

const LIMITS = { title: 300, stakeholder: 200, description: 1000 };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Checks and tidies a create (all fields) or update (only those present).
 * @returns {{ errors: string[], values: object }}
 */
function normalize(body = {}, { partial = false } = {}) {
  const errors = [];
  const values = {};
  const has = (k) => body[k] !== undefined;

  if (!partial || has('title')) {
    const title = String(body.title ?? '').trim();
    if (!title) errors.push('Say what policy or recommendation this is.');
    else if (title.length > LIMITS.title) errors.push(`The title must be ${LIMITS.title} characters or fewer.`);
    values.title = title;
  }
  if (!partial || has('stage')) {
    const stage = body.stage || 'potential';
    if (!STAGE_KEYS.includes(stage)) errors.push('Choose a valid stage.');
    values.stage = stage;
  }
  for (const k of ['stakeholder', 'description']) {
    if (partial && !has(k)) continue;
    const text = String(body[k] ?? '').trim();
    if (text.length > LIMITS[k]) errors.push(`The ${k} must be ${LIMITS[k]} characters or fewer.`);
    values[k] = text || null;
  }
  if (!partial || has('stage_date')) {
    const d = body.stage_date;
    if (d && !DATE.test(String(d))) errors.push('The date must be YYYY-MM-DD.');
    values.stage_date = d || null;
  }
  if (!partial || has('policy_id')) {
    const raw = body.policy_id;
    const id = raw === null || raw === undefined || raw === '' ? null : Number(raw);
    if (id !== null && !Number.isInteger(id)) errors.push('Choose a policy from the register.');
    values.policy_id = id;
  }
  return { errors, values };
}

module.exports = { POLICY_UTILIZATION_STAGES, STAGE_KEYS, ADOPTED_STAGES, normalize };
