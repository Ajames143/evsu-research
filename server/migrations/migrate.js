/**
 * Database Migration Runner
 *
 * Usage:
 *   node migrations/migrate.js          # Run all pending migrations
 *   node migrations/migrate.js --status # Show migration status
 *
 * Migrations are SQL files in this directory named:
 *   001_description.sql, 002_description.sql, etc.
 *
 * Each migration is tracked in the `_migrations` table so it never runs
 * twice. Note that MySQL DDL is not transactional: a migration that fails
 * part-way leaves its earlier statements applied, so migrations should be
 * written idempotently (IF NOT EXISTS / INSERT IGNORE).
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs   = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const MIGRATIONS_DIR = __dirname;

async function getConnection() {
  return mysql.createConnection({
    host:     process.env.DB_HOST || '127.0.0.1',
    user:     process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'EVSU_RMEIMS_DB',
    multipleStatements: true,
  });
}

async function ensureMigrationsTable(conn) {
  await conn.query(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      name       VARCHAR(255) NOT NULL UNIQUE,
      applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

async function getApplied(conn) {
  const [rows] = await conn.query('SELECT name FROM _migrations ORDER BY id');
  return new Set(rows.map(r => r.name));
}

function getMigrationFiles() {
  return fs.readdirSync(MIGRATIONS_DIR)
    .filter(f => (f.endsWith('.sql') || f.endsWith('.js')) && /^\d{3}_/.test(f))
    .sort();
}

async function run() {
  const statusOnly = process.argv.includes('--status');
  const conn = await getConnection();

  try {
    await ensureMigrationsTable(conn);
    const applied = await getApplied(conn);
    const files   = getMigrationFiles();

    if (statusOnly) {
      console.log('\n📊 Migration Status:\n');
      for (const f of files) {
        const status = applied.has(f) ? '✅ Applied' : '⏳ Pending';
        console.log(`  ${status}  ${f}`);
      }
      console.log(`\n  Total: ${files.length} | Applied: ${applied.size} | Pending: ${files.length - applied.size}\n`);
      return;
    }

    const pending = files.filter(f => !applied.has(f));

    if (pending.length === 0) {
      console.log('✅ All migrations are up to date.');
      return;
    }

    console.log(`\n🚀 Running ${pending.length} pending migration(s)...\n`);

    for (const file of pending) {
      // Re-read the applied set each iteration: a migration can mark others as
      // applied while it runs (000_baseline_schema.js folds 001-033 into the
      // baseline), and those must be skipped rather than re-applied on top.
      const appliedNow = await getApplied(conn);
      if (appliedNow.has(file)) {
        console.log(`  ⏭ ${file} — folded into an earlier migration, skipping`);
        continue;
      }

      const isJs = file.endsWith('.js');
      console.log(`  ▶ ${file} ...`);
      try {
        if (isJs) {
          // JS migration: must export async run(conn)
          const mod = require(path.join(MIGRATIONS_DIR, file));
          await mod.run(conn);
        } else {
          const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
          await conn.query(sql);
        }
        await conn.query('INSERT INTO _migrations (name) VALUES (?)', [file]);
        console.log(`    ✅ Done`);
      } catch (err) {
        console.error(`    ❌ FAILED: ${err.message}`);
        throw err;
      }
    }

    console.log(`\n✅ All ${pending.length} migration(s) applied successfully.\n`);
  } finally {
    await conn.end();
  }
}

run().catch(err => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
