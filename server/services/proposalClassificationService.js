const proposals = require('../repositories/proposalRepository');
const { SDG_NUMBERS } = require('../constants/workflow');
const {
  FORM_OPTION_FIELDS, LEGACY_MIRROR_COLUMNS, parseList, normalizeDostEntry,
} = require('../domain/proposal');

/**
 * A proposal's classification: SDG tags, the multi-select option lists, and the
 * DOST survey entries.
 *
 * Every write here is a delete-and-reinsert replace, so add/remove on the
 * client always lands as a clean replacement rather than a diff. All of it runs
 * inside the caller's transaction.
 */

/**
 * Replace a proposal's SDG tags with exactly the given set. Out-of-range
 * numbers are dropped rather than erroring, since SDGs are optional.
 *
 * Accepts either the legacy flat form ([1, 4, 13]) or the drill-down the form
 * actually collects ([{ number, target_code, indicator_code }]), so older
 * callers keep working.
 */
async function setSdgs(conn, proposalId, rawSdgs) {
  const entries = parseList(rawSdgs)
    .map(item => (typeof item === 'object' && item !== null)
      ? { number: Number(item.number), target: item.target_code || null, indicator: item.indicator_code || null }
      : { number: Number(item), target: null, indicator: null })
    .filter(e => SDG_NUMBERS.includes(e.number));

  await proposals.clearSdgs(proposalId, conn);

  const seen = new Set();
  for (const entry of entries) {
    if (seen.has(entry.number)) continue;
    seen.add(entry.number);
    await proposals.insertSdg(proposalId, entry, conn);
  }
}

/**
 * Replace a proposal's selections for one list with exactly the given ids. Ids
 * that aren't actually rows of that list are dropped rather than erroring —
 * same forgiving contract as setSdgs, since these are optional.
 */
async function setFormOptions(conn, proposalId, listKey, rawIds) {
  const ids = [...new Set(parseList(rawIds).map(v => parseInt(v, 10)).filter(Number.isInteger))];

  await proposals.clearFormOptions(proposalId, listKey, conn);
  if (!ids.length) return;

  const valid = await proposals.findValidOptionIds(listKey, ids, conn);
  for (const option of valid) {
    await proposals.linkFormOption(proposalId, option.id, listKey, conn);
  }
}

/**
 * Rewrite the pre-044 single-value homes from the junction table, so the two
 * never drift: research_cluster / priority_agenda / socioeconomic_objective
 * take the first selected label, and proposal_sdgs gets one row per selected
 * goal carrying that goal's selected target and indicator. For a proposal,
 * nothing outside this function writes those.
 *
 * `touched` names the lists the request actually carried, and only those
 * lists' mirrors are rewritten. Without it, a caller that sends no list — or
 * six empty ones, as the In-House Review form did — would null out mirror
 * columns it never asked about, wiping values written straight to the column
 * moments earlier by the complete-paper track (which asks for Cluster and
 * Socioeconomic Objective as plain radio groups, not catalogue ids). Pass
 * nothing to rewrite every mirror.
 */
async function syncFormOptionMirrors(conn, proposalId, touched = null) {
  const wasTouched = (listKey) => !touched || touched.has(listKey);

  for (const [listKey, column] of Object.entries(LEGACY_MIRROR_COLUMNS)) {
    if (!wasTouched(listKey)) continue;
    if (listKey === 'priority_agenda') {
      const allLabels = await proposals.findAllSelectedLabels(proposalId, listKey, conn);
      const combined = allLabels.length ? allLabels.map(o => o.label).join(', ') : null;
      await proposals.setMirrorColumn(proposalId, column, combined, conn);
    } else {
      const first = await proposals.findFirstSelectedLabel(proposalId, listKey, conn);
      await proposals.setMirrorColumn(proposalId, column, first ? first.label : null, conn);
    }
  }

  if (!['sdg_goal', 'sdg_target', 'sdg_indicator'].some(wasTouched)) return;

  const selected = await proposals.findSelectedSdgOptions(proposalId, conn);

  const goals      = selected.filter(o => o.list_key === 'sdg_goal');
  const targets    = selected.filter(o => o.list_key === 'sdg_target');
  const indicators = selected.filter(o => o.list_key === 'sdg_indicator');

  await proposals.clearSdgs(proposalId, conn);
  for (const goal of goals) {
    const number = parseInt(goal.code, 10);
    if (!SDG_NUMBERS.includes(number)) continue;
    // proposal_sdgs is keyed (proposal_id, sdg_number) and so holds one
    // target/indicator per goal. With several ticked it mirrors the first;
    // proposal_form_options is where the full set lives.
    const target    = targets.find(t => t.parent_id === goal.id) || null;
    const indicator = target ? (indicators.find(i => i.parent_id === target.id) || null) : null;
    await proposals.insertSdg(proposalId, {
      number,
      target:    target ? target.code : null,
      indicator: indicator ? indicator.code : null,
    }, conn);
  }
}

/**
 * Apply whichever of the six lists the request actually carried, then re-derive
 * the mirrors. Returns true when something was touched, so callers can leave a
 * proposal's classification alone on a partial update.
 */
async function applyFormOptions(conn, proposalId, body) {
  const present = Object.entries(FORM_OPTION_FIELDS).filter(([field]) => body[field] !== undefined);
  if (!present.length) return false;

  for (const [field, listKey] of present) {
    await setFormOptions(conn, proposalId, listKey, body[field]);
  }
  await syncFormOptionMirrors(conn, proposalId, new Set(present.map(([, listKey]) => listKey)));
  return true;
}

/**
 * Replace a proposal's Presenter/Co-Author DOST Survey entries for one role.
 * In-House Review only — a Proposal keeps its plain presenter_name/proponents
 * fields.
 */
async function setDostEntries(conn, proposalId, entryRole, rawEntries) {
  const entries = parseList(rawEntries).filter(e => e && (e.name || '').trim());

  await proposals.clearDostEntries(proposalId, entryRole, conn);

  let sortOrder = 0;
  for (const entry of entries) {
    await proposals.insertDostEntry(proposalId, entryRole, normalizeDostEntry(entry, sortOrder++), conn);
  }
}

module.exports = { setSdgs, setFormOptions, syncFormOptionMirrors, applyFormOptions, setDostEntries };
