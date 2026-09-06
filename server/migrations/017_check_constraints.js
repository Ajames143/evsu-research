/**
 * Migration 017: Idempotent CHECK constraints for role / stage / decision
 *
 * Migrations 011 and 013 widened several ENUM columns to VARCHAR to allow
 * future values without schema drift. The trade-off is that any string can
 * now be inserted. These CHECK constraints restore the validation layer that
 * ENUMs used to provide, at the DB level rather than the application level.
 *
 * The original 017_check_constraints.sql added these constraints without
 * existence guards. Re-running (e.g. after wiping _migrations for disaster
 * recovery) would error with "Duplicate constraint name". This JS replacement
 * checks information_schema.TABLE_CONSTRAINTS before each ALTER TABLE and
 * skips any constraint that already exists — identical to the pattern used by
 * 018_migration_idempotency.js for FK constraints.
 *
 * Requires MySQL 8.0.16+ (XAMPP ships MySQL 8.x). CHECK constraints are
 * enforced by default.
 */

'use strict';

const CHECK_DEFS = [
  {
    table:      'users',
    constraint: 'chk_users_role',
    ddl: "ALTER TABLE users ADD CONSTRAINT chk_users_role CHECK (role IN ('admin','coordinator','faculty','staff','director'))",
  },
  {
    table:      'research_proposals',
    constraint: 'chk_proposals_status',
    ddl: "ALTER TABLE research_proposals ADD CONSTRAINT chk_proposals_status CHECK (status IN ('draft','submitted','under_review','revision','approved','ongoing','completed','rejected'))",
  },
  {
    table:      'research_proposals',
    constraint: 'chk_proposals_stage',
    ddl: "ALTER TABLE research_proposals ADD CONSTRAINT chk_proposals_stage CHECK (stage IN ('draft','submitted','research_hearing','in_house_review','revision','approved','ongoing','completed','rejected'))",
  },
  {
    table:      'reviews',
    constraint: 'chk_reviews_decision',
    ddl: "ALTER TABLE reviews ADD CONSTRAINT chk_reviews_decision CHECK (decision IN ('approve','revise','reject','completed'))",
  },
  {
    table:      'submission_authors',
    constraint: 'chk_authors_role',
    ddl: "ALTER TABLE submission_authors ADD CONSTRAINT chk_authors_role CHECK (author_role IN ('lead','co'))",
  },
];

async function run(conn) {
  const [[{ db }]] = await conn.query('SELECT DATABASE() AS db');

  for (const chk of CHECK_DEFS) {
    const [[existing]] = await conn.query(
      `SELECT CONSTRAINT_NAME
         FROM information_schema.TABLE_CONSTRAINTS
        WHERE TABLE_SCHEMA     = ?
          AND TABLE_NAME       = ?
          AND CONSTRAINT_NAME  = ?
          AND CONSTRAINT_TYPE  = 'CHECK'
        LIMIT 1`,
      [db, chk.table, chk.constraint]
    );

    if (existing) {
      console.log(`    ↩  ${chk.constraint} already exists — skipped`);
    } else {
      await conn.query(chk.ddl);
      console.log(`    ✔  ${chk.constraint} added`);
    }
  }
}

module.exports = { run };
