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
    port:     parseInt(process.env.DB_PORT, 10) || 3306,
    user:     process.env.MIGRATION_DB_USER || process.env.DB_USER || 'root',
    password: process.env.MIGRATION_DB_PASSWORD || process.env.DB_PASSWORD || '',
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

function quoteIdentifier(value) {
  if (!/^[A-Za-z0-9_$-]+$/.test(value)) throw new Error('Invalid database identifier.');
  return `\`${value}\``;
}

function quoteAccountPart(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/'/g, "''");
}

/**
 * The API account must be able to append audit rows, but never update/delete
 * them. The migration account is deliberately separate so this REVOKE can be
 * applied automatically on fresh deployments instead of remaining a manual
 * DBA step that is easy to forget.
 */
async function hardenAuditLog(conn) {
  const appUser = process.env.APP_DB_USER;
  if (!appUser) return;

  const dbName = process.env.DB_NAME || 'EVSU_RMEIMS_DB';
  const appHost = process.env.APP_DB_HOST || '%';
  const statement = `REVOKE UPDATE, DELETE ON ${quoteIdentifier(dbName)}.${quoteIdentifier('audit_log')} FROM '${quoteAccountPart(appUser)}'@'${quoteAccountPart(appHost)}'`;
  try {
    await conn.query(statement);
    await conn.query('FLUSH PRIVILEGES');
    console.log(`  ✅ audit_log UPDATE/DELETE privileges revoked from ${appUser}@${appHost}`);
  } catch (err) {
    if (process.env.AUDIT_LOG_PRIVILEGE_STRICT === 'true') throw err;
    console.warn(`  ⚠️ Could not harden audit_log privileges: ${err.message}`);
  }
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
      // Ignore historical ledger entries whose migration files no longer
      // exist; otherwise the summary can disagree with the detailed list.
      const appliedFileCount = files.filter(f => applied.has(f)).length;
      console.log(`\n  Total: ${files.length} | Applied: ${appliedFileCount} | Pending: ${files.length - appliedFileCount}\n`);
      return;
    }

    const pending = files.filter(f => !applied.has(f));

    if (pending.length === 0) {
      await hardenAuditLog(conn);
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

    await hardenAuditLog(conn);

    console.log(`\n✅ All ${pending.length} migration(s) applied successfully.\n`);
  } finally {
    await conn.end();
  }
}

run().catch(err => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
