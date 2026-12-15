/**
 * Removes Proposal records that duplicate a Complete Paper.
 *
 * A bulk import on 2026-12-12 filed some research twice: once as a Complete
 * Paper (carrying its presentation, publication, DOST answers and dates) and
 * again as an empty Proposal draft with the same title and lead author. Each
 * work was counted twice on the Research page.
 *
 * A Proposal is removed only when every one of these holds:
 *   - it is a draft that was never submitted;
 *   - a live Complete Paper has the same title (case and outer spaces
 *     ignored) and the same lead author;
 *   - nothing that records work or outputs points at it.
 * The Complete Paper is always the copy kept. Rows are soft-deleted
 * (deleted_at), as everywhere else, so they can be restored.
 */

/** Tables whose rows are real work or outputs; a proposal with any of them is kept. */
const ACTIVITY_TABLES = [
  ['proposal_documents', false],
  ['dissemination_records', true],
  ['publications', true],
  ['progress_updates', false],
  ['proposal_dost_entries', false],
  ['tech_transfers', true],
  ['commercialization_records', true],
  ['research_policy_utilizations', true],
  ['research_certificates', true],
  ['research_evaluations', false],
  ['proposal_budget_lines', true],
  ['proposal_expenditures', true],
  ['proposal_milestones', true],
  ['proposal_indicators', true],
  ['reviews', false],
  ['review_assignments', false],
  ['proposal_ethics_reviews', false],
  ['ethics_review_assignments', false],
  ['conversations', false],
];

async function existingTables(conn) {
  const [rows] = await conn.query(
    `SELECT TABLE_NAME AS name FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'`
  );
  return new Set(rows.map(row => row.name));
}

async function run(conn) {
  const tables = await existingTables(conn);
  const nothingAttached = ACTIVITY_TABLES
    .filter(([table]) => tables.has(table))
    .map(([table, soft]) => `NOT EXISTS (SELECT 1 FROM ${table} x WHERE x.proposal_id = p.id${soft ? ' AND x.deleted_at IS NULL' : ''})`)
    .join('\n       AND ');

  const [duplicates] = await conn.query(
    `SELECT p.id, c.id AS kept_id, p.title
       FROM research_proposals p
       JOIN research_proposals c
         ON c.submission_type = 'complete_paper'
        AND c.deleted_at IS NULL
        AND c.instructor_id = p.instructor_id
        AND LOWER(TRIM(c.title)) = LOWER(TRIM(p.title))
      WHERE p.submission_type = 'proposal'
        AND p.deleted_at IS NULL
        AND p.status = 'draft'
        AND p.submitted_at IS NULL
        AND ${nothingAttached}`
  );

  const ids = [...new Set(duplicates.map(row => row.id))];
  if (!ids.length) {
    console.log('    No duplicate proposals found.');
    return;
  }

  for (const row of duplicates) {
    console.log(`    removing proposal #${row.id} (kept complete paper #${row.kept_id}): ${row.title}`);
  }
  await conn.query(
    'UPDATE research_proposals SET deleted_at = NOW(), updated_at = NOW() WHERE id IN (?) AND deleted_at IS NULL',
    [ids]
  );
}

module.exports = { run };
