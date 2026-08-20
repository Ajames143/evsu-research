/**
 * Migration 000 — Baseline schema (wrapper)
 *
 * Runs baseline_schema.sql, but only when the database is actually empty.
 *
 * Why a wrapper rather than a plain .sql file:
 *
 *   - On a FRESH database the baseline creates the schema as it stood at
 *     migration 033. Migrations 001–033 must then not run — they would be
 *     re-applying changes that are already baked into the baseline. This file
 *     marks them applied so the runner skips them.
 *
 *   - On an EXISTING database (every environment provisioned before the
 *     baseline existed) the schema is already there and 001–033 are already
 *     recorded. This file must do nothing at all.
 *
 * Detection is on the `users` table: if it exists, the schema pre-dates this
 * migration and there is nothing to do.
 */
const fs   = require('fs');
const path = require('path');

/** Migrations whose changes are already folded into the baseline dump. */
const FOLDED_IN = [
  '001_add_indexes.sql',
  '002_add_audit_log.sql',
  '003_add_login_attempts.sql',
  '004_add_system_settings.sql',
  '005_add_categories.sql',
  '006_add_co_investigators.sql',
  '007_add_chat_tables.sql',
  '008_audit_fixes.sql',
  '009_password_reset.sql',
  '010_add_email_unique_constraint.sql',
  '011_expand_user_roles.sql',
  '012_faculty_researcher_profile.sql',
  '013_submission_workflow.sql',
  '014_rd_proposal_hearing_fields.sql',
  '015_presenter_names.sql',
  '016_proposal_dost_entries.sql',
  '017_check_constraints.sql',
  '018_migration_idempotency.js',
  '019_audit_log_append_only.sql',
  '020_rename_instructors_to_faculty.sql',
  '021_add_missing_presenter_names.sql',
  '022_retire_orphan_faculty_users.sql',
  '023_transfer_director_to_refuerzo.sql',
  '024_transfer_admin_to_trecene.sql',
  '025_transfer_coordinator_to_pedrera_negros.sql',
  '026_faculty_campus.sql',
  '027_outcomes_tracking.sql',
  '028_budget_tracking.sql',
  '029_ethics_review.sql',
  '030_dissemination_tracking.sql',
  '031_deadline_reminders.sql',
  '032_reassign_unassigned_proposals.sql',
  '033_seed_outcomes_demo_data.sql',
];

async function tableExists(conn, table) {
  const [rows] = await conn.query(
    'SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? LIMIT 1',
    [table]
  );
  return rows.length > 0;
}

async function run(conn) {
  if (await tableExists(conn, 'users')) {
    console.log('    ↳ schema already present — baseline skipped');
    return;
  }

  const sql = fs.readFileSync(path.join(__dirname, 'baseline_schema.sql'), 'utf8');
  await conn.query(sql);
  console.log('    ↳ baseline schema created');

  // The baseline already contains everything 001–033 do; record them as applied
  // so the runner does not try to re-apply them on top.
  for (const name of FOLDED_IN) {
    await conn.query('INSERT IGNORE INTO _migrations (name) VALUES (?)', [name]);
  }
  console.log(`    ↳ marked ${FOLDED_IN.length} folded-in migrations as applied`);
  console.log('    ↳ next step: create the first admin with `node scripts/create-admin.js`');
}

module.exports = { run };
