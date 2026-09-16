/**
 * Migration 093: the URDEA agenda as an editable catalogue
 *
 * The University Research and Development and Extension Agenda (URDEA,
 * approved by the University R&D and Extension Council on 29 March 2022) is
 * the 17 UN SDGs plus Waray Culture and the Arts, each with targets and
 * indicators. Both submission forms asked for it from a list hard-coded in
 * client/src/utils/sdgCatalog.js, so revising the agenda meant a code change.
 *
 * This seeds that list into form_options (sdg_goal -> sdg_target ->
 * sdg_indicator), where System Configuration -> Form Options already edits
 * catalogues per form:
 *   complete_paper  all 18 agendas (the In-House Review form's URDEA section)
 *   proposal        the 17 SDGs (the R&D Proposal form's SDG section)
 *
 * Rows that already exist (matched by goal label, then by code under their
 * parent) are left alone, so the SDG 1 rows migration 044 seeded and any
 * admin edits survive a re-run. Codes and labels are split so that
 * "<code> <label>" rebuilds the exact value research records already store.
 *
 * Waray Culture and the Arts gets its agenda row only: the hard-coded list
 * gave it copies of SDG 1's poverty targets as placeholders, which ORME should
 * replace with the real ones rather than inherit.
 *
 * Labels grow to 1000 characters — two official UN target texts (3.b, 12.c)
 * are longer than the old 500. And a label is now unique within its parent
 * rather than across the whole list: the UN repeats an indicator under several
 * targets (1.5.1 = 11.5.1 = 13.1.1). parent_key stands in for a missing parent
 * as 0, so the flat lists still refuse duplicates.
 */

'use strict';

const CATALOG = require('./data/093_urdea_catalog.json');

async function findOrInsert(conn, { formType, listKey, code, label, parentId, sortOrder, matchBy }) {
  const where = matchBy === 'label'
    ? ['label = ?', label]
    : (code ? ['code = ?', code] : ['label = ?', label]);
  const [[existing]] = await conn.query(
    `SELECT id FROM form_options
      WHERE form_type = ? AND list_key = ? AND parent_id <=> ? AND ${where[0]} LIMIT 1`,
    [formType, listKey, parentId, where[1]]
  );
  if (existing) return { id: existing.id, inserted: false };
  const [result] = await conn.query(
    `INSERT INTO form_options (list_key, form_type, code, label, parent_id, sort_order, is_active)
     VALUES (?, ?, ?, ?, ?, ?, 1)`,
    [listKey, formType, code, label, parentId, sortOrder]
  );
  return { id: result.insertId, inserted: true };
}

async function seedForm(conn, formType, agendas) {
  const counts = { goals: 0, targets: 0, indicators: 0 };
  for (const [ai, agenda] of agendas.entries()) {
    const sdgNumber = agenda.placeholder ? null : String(ai + 1);
    const goal = await findOrInsert(conn, {
      formType, listKey: 'sdg_goal', code: sdgNumber, label: agenda.agenda,
      parentId: null, sortOrder: agenda.sort_order, matchBy: 'label',
    });
    counts.goals += goal.inserted ? 1 : 0;
    if (agenda.placeholder) continue;

    for (const [ti, t] of agenda.targets.entries()) {
      const target = await findOrInsert(conn, {
        formType, listKey: 'sdg_target', code: t.code, label: t.label, parentId: goal.id, sortOrder: ti + 1,
      });
      counts.targets += target.inserted ? 1 : 0;
      for (const [ii, ind] of t.indicators.entries()) {
        const indicator = await findOrInsert(conn, {
          formType, listKey: 'sdg_indicator', code: ind.code, label: ind.label, parentId: target.id, sortOrder: ii + 1,
        });
        counts.indicators += indicator.inserted ? 1 : 0;
      }
    }
  }
  return counts;
}

async function run(conn) {
  await conn.query('ALTER TABLE form_options MODIFY label VARCHAR(1000) NOT NULL');
  await conn.query('ALTER TABLE form_options ADD COLUMN IF NOT EXISTS parent_key INT UNSIGNED AS (COALESCE(parent_id, 0)) PERSISTENT');
  const [cols] = await conn.query("SHOW INDEX FROM form_options WHERE Key_name = 'uq_form_option_label'");
  if (!cols.some(c => c.Column_name === 'parent_key')) {
    await conn.query('ALTER TABLE form_options DROP INDEX uq_form_option_label');
    await conn.query('ALTER TABLE form_options ADD UNIQUE KEY uq_form_option_label (list_key, form_type, parent_key, label(191))');
  }

  const proposal = await seedForm(conn, 'proposal', CATALOG.filter(a => !a.placeholder));
  const paper = await seedForm(conn, 'complete_paper', CATALOG);
  console.log(`    proposal SDG catalogue: +${proposal.goals} goals, +${proposal.targets} targets, +${proposal.indicators} indicators`);
  console.log(`    complete paper URDEA catalogue: +${paper.goals} agendas, +${paper.targets} targets, +${paper.indicators} indicators`);
}

module.exports = { run };
