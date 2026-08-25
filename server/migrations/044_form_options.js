/**
 * Migration 044: admin-managed submission form option lists
 *
 * The EVSU R&D Proposal Submission form's four classification sections —
 * Sustainable Development Goal (Goal -> Target -> Indicator), Cluster,
 * Priority Agenda and Socioeconomic Objective — were hard-coded arrays in
 * client/src/utils/constants.js rendered as single-choice radio groups.
 * Adding an option meant a code change and a redeploy, and a paper that
 * genuinely spans two clusters or two SDGs could only be filed under one.
 *
 * Two tables fix both halves:
 *
 *   form_options            the option catalogue, self-referencing via
 *                           parent_id so the SDG drill-down lives in the
 *                           same table as the three flat lists. Admins add,
 *                           rename, reorder and deactivate rows at runtime
 *                           (routes/formOptions.js), using the same
 *                           soft-delete shape research_categories already
 *                           has so a retired option never vanishes from the
 *                           proposals that referenced it.
 *
 *   proposal_form_options   the many-to-many link that makes every section
 *                           multi-select. One table for all six list_keys
 *                           rather than one junction table per section.
 *
 * The pre-existing single-value homes — research_proposals.research_cluster
 * / priority_agenda / socioeconomic_objective and the proposal_sdgs rows —
 * are NOT dropped. routes/proposals.js keeps them in sync as a mirror of the
 * first selected value on every write, so reports.js, the dashboard
 * analytics and any other consumer reading one column keep working unchanged
 * while the junction table carries the full selection.
 *
 * The backfill matches each existing legacy value against the seeded labels,
 * so proposals filed before this migration come back with their selection
 * already ticked.
 */

'use strict';

// Seeded catalogue. Mirrors what constants.js shipped as SDG_LIST,
// CLUSTER_OPTIONS, PRIORITY_AGENDA_OPTIONS and
// SOCIOECONOMIC_OBJECTIVE_OPTIONS, so an existing install sees exactly the
// options it had before — only now they are editable.
const SDG_GOALS = [
  [1, 'No Poverty'], [2, 'Zero Hunger'], [3, 'Good Health and Well-being'],
  [4, 'Quality Education'], [5, 'Gender Equality'], [6, 'Clean Water and Sanitation'],
  [7, 'Affordable and Clean Energy'], [8, 'Decent Work and Economic Growth'],
  [9, 'Industry, Innovation and Infrastructure'], [10, 'Reduced Inequality'],
  [11, 'Sustainable Cities and Communities'], [12, 'Responsible Consumption and Production'],
  [13, 'Climate Action'], [14, 'Life Below Water'], [15, 'Life On Land'],
  [16, 'Peace, Justice, and Strong Institutions'], [17, 'Partnerships for the Goals'],
];

// Only SDG 1's targets/indicators were ever transcribed from the real form.
// The rest get added through the admin screen as their form pages arrive —
// which is the point of this migration.
const SDG_1_TARGETS = [
  ['1.1', 'By 2030, eradicate extreme poverty for all people everywhere, currently measured as people living on less than $1.25 a day',
    [['1.1.1', 'Proportion of the population living below the international poverty line by sex, age, employment status and geographic location (urban/rural)']]],
  ['1.2', 'By 2030, reduce at least by half the proportion of men, women and children of all ages living in poverty in all its dimensions according to national definitions', []],
  ['1.3', 'Implement nationally appropriate social protection systems and measures for all, including floors, and by 2030 achieve substantial coverage of the poor and the vulnerable', []],
  ['1.4', 'By 2030, ensure that all men and women, in particular the poor and the vulnerable, have equal rights to economic resources, as well as access to basic services, ownership and control over land and other forms of property, inheritance, natural resources, appropriate new technology and financial services, including microfinance', []],
  ['1.5', 'By 2030, build the resilience of the poor and those in vulnerable situations and reduce their exposure and vulnerability to climate-related extreme events and other economic, social and environmental shocks and disasters', []],
  ['1.a', 'Ensure significant mobilization of resources from a variety of sources, including through enhanced development cooperation, in order to provide adequate and predictable means for developing countries, in particular least developed countries, to implement programmes and policies to end poverty in all its dimensions', []],
  ['1.b', 'Create sound policy frameworks at the national, regional and international levels, based on pro-poor and gender sensitive development strategies, to support accelerated investment in poverty eradication actions', []],
];

const CLUSTERS = [
  'Science, Technology, Engineering, Agri-Fisheries and Mathematics',
  'Education, Humanities and the Arts',
  'Environmental Science, Health, and Community Development',
  'Policy Studies, Economics, and Laws',
  'Interior Design, Architecture, and Urban Planning',
];

const PRIORITY_AGENDA = [
  'Poverty Reduction',
  'Food Security',
  'Nutrition and Health',
  'Climate Change Adaptation and Disaster Mitigation Management',
  'Inclusive Economic Growth',
  'Good Governance and Public Resource Management',
  'Human Capital Development',
  'Gender and Development',
  '"Waray" Culture and Arts',
  'Education (to be proposed in URDE Council)',
];

const SOCIOECONOMIC_OBJECTIVES = [
  'Exploration and Exploitation of the Earth',
  'Environment',
  'Exploration and Exploitation of Space',
  'Transport, Telecommunication and the Other Infrastructure',
  'Energy',
  'Industrial Production and Technology',
  'Health',
  'Agriculture',
  'Education',
  'Culture, Recreation, Religion, and Mass Media',
  'Political and Social Systems, Structures and Processes',
  'Defense',
  'Information and Communication and Technology',
  'Disaster Risk Reduction and Climate Change',
];

async function createTables(conn) {
  await conn.query(`
    CREATE TABLE IF NOT EXISTS form_options (
      id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      list_key   VARCHAR(40)  NOT NULL
                 COMMENT 'sdg_goal | sdg_target | sdg_indicator | cluster | priority_agenda | socioeconomic_objective',
      code       VARCHAR(20)  DEFAULT NULL
                 COMMENT 'SDG numbering ("1", "1.1", "1.1.1"); NULL for the flat lists',
      label      VARCHAR(500) NOT NULL,
      parent_id  INT UNSIGNED DEFAULT NULL
                 COMMENT 'sdg_target -> its sdg_goal, sdg_indicator -> its sdg_target',
      sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
      is_active  TINYINT(1) NOT NULL DEFAULT 1,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

      UNIQUE KEY uq_form_option_label (list_key, label(191)),
      KEY idx_form_option_list   (list_key, is_active, sort_order),
      KEY idx_form_option_parent (parent_id),
      CONSTRAINT fk_form_option_parent FOREIGN KEY (parent_id)
        REFERENCES form_options(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // list_key is denormalized from form_options so a proposal's selections for
  // one section can be fetched — and deleted, on replace — without a join.
  await conn.query(`
    CREATE TABLE IF NOT EXISTS proposal_form_options (
      proposal_id INT UNSIGNED NOT NULL,
      option_id   INT UNSIGNED NOT NULL,
      list_key    VARCHAR(40)  NOT NULL,
      PRIMARY KEY (proposal_id, option_id),
      KEY idx_pfo_list (proposal_id, list_key),
      CONSTRAINT fk_pfo_proposal FOREIGN KEY (proposal_id)
        REFERENCES research_proposals(id) ON DELETE CASCADE,
      CONSTRAINT fk_pfo_option FOREIGN KEY (option_id)
        REFERENCES form_options(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

// INSERT IGNORE against uq_form_option_label makes re-seeding a no-op, so a
// re-run never duplicates an option or clobbers an admin's edits.
async function insertOption(conn, { listKey, code, label, parentId, sortOrder }) {
  await conn.query(
    `INSERT IGNORE INTO form_options (list_key, code, label, parent_id, sort_order)
     VALUES (?, ?, ?, ?, ?)`,
    [listKey, code, label, parentId, sortOrder]
  );
  const [[row]] = await conn.query(
    'SELECT id FROM form_options WHERE list_key = ? AND label = ?', [listKey, label]
  );
  return row ? row.id : null;
}

async function seed(conn) {
  for (const [number, label] of SDG_GOALS) {
    const goalId = await insertOption(conn, {
      listKey: 'sdg_goal', code: String(number), label, parentId: null, sortOrder: number,
    });
    if (number !== 1 || !goalId) continue;

    let targetOrder = 0;
    for (const [targetCode, targetText, indicators] of SDG_1_TARGETS) {
      const targetId = await insertOption(conn, {
        listKey: 'sdg_target', code: targetCode, label: targetText,
        parentId: goalId, sortOrder: ++targetOrder,
      });
      let indicatorOrder = 0;
      for (const [indicatorCode, indicatorText] of indicators) {
        await insertOption(conn, {
          listKey: 'sdg_indicator', code: indicatorCode, label: indicatorText,
          parentId: targetId, sortOrder: ++indicatorOrder,
        });
      }
    }
  }

  const flatLists = [
    ['cluster', CLUSTERS],
    ['priority_agenda', PRIORITY_AGENDA],
    ['socioeconomic_objective', SOCIOECONOMIC_OBJECTIVES],
  ];
  for (const [listKey, labels] of flatLists) {
    let order = 0;
    for (const label of labels) {
      await insertOption(conn, { listKey, code: null, label, parentId: null, sortOrder: ++order });
    }
  }
}

// Ticks the checkbox the old single-value column already implied. Rows whose
// stored text no longer matches any seeded label (a hand-edited value, say)
// are left alone rather than guessed at — the column still holds them.
async function backfill(conn) {
  const columnToList = [
    ['research_cluster', 'cluster'],
    ['priority_agenda', 'priority_agenda'],
    ['socioeconomic_objective', 'socioeconomic_objective'],
  ];

  let linked = 0;
  for (const [column, listKey] of columnToList) {
    const [result] = await conn.query(
      `INSERT IGNORE INTO proposal_form_options (proposal_id, option_id, list_key)
       SELECT p.id, o.id, ?
         FROM research_proposals p
         JOIN form_options o ON o.list_key = ? AND o.label = p.${column}
        WHERE p.${column} IS NOT NULL AND p.${column} <> ''`,
      [listKey, listKey]
    );
    linked += result.affectedRows;
  }

  // SDGs come from their own table. The goal always resolves; the target and
  // indicator only when the drill-down was filled in and is one we seeded.
  const [goalResult] = await conn.query(
    `INSERT IGNORE INTO proposal_form_options (proposal_id, option_id, list_key)
     SELECT s.proposal_id, o.id, 'sdg_goal'
       FROM proposal_sdgs s
       JOIN form_options o ON o.list_key = 'sdg_goal' AND o.code = CAST(s.sdg_number AS CHAR)`
  );
  const [targetResult] = await conn.query(
    `INSERT IGNORE INTO proposal_form_options (proposal_id, option_id, list_key)
     SELECT s.proposal_id, o.id, 'sdg_target'
       FROM proposal_sdgs s
       JOIN form_options o ON o.list_key = 'sdg_target' AND o.code = s.target_code
      WHERE s.target_code IS NOT NULL`
  );
  const [indicatorResult] = await conn.query(
    `INSERT IGNORE INTO proposal_form_options (proposal_id, option_id, list_key)
     SELECT s.proposal_id, o.id, 'sdg_indicator'
       FROM proposal_sdgs s
       JOIN form_options o ON o.list_key = 'sdg_indicator' AND o.code = s.indicator_code
      WHERE s.indicator_code IS NOT NULL`
  );
  linked += goalResult.affectedRows + targetResult.affectedRows + indicatorResult.affectedRows;
  return linked;
}

async function run(conn) {
  await createTables(conn);
  await seed(conn);
  const [[{ total }]] = await conn.query('SELECT COUNT(*) AS total FROM form_options');
  console.log(`    · form_options catalogue holds ${total} option(s)`);
  const linked = await backfill(conn);
  console.log(`    · backfilled ${linked} existing proposal selection(s)`);
}

module.exports = { run };
