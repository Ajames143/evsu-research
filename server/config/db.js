const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host:              process.env.DB_HOST     || 'localhost',
  port:              parseInt(process.env.DB_PORT, 10) || 3306,
  user:              process.env.DB_USER     || 'root',
  password:          process.env.DB_PASSWORD || '',
  database:          process.env.DB_NAME     || 'EVSU_RMEIMS_DB',
  waitForConnections: true,
  connectionLimit:   10,
  queueLimit:        0,
  charset:           'utf8mb4',
  timezone:          '+08:00',
  connectTimeout:    10000,   // 10s — abort if DB takes too long to connect
  idleTimeout:       60000,   // 60s — release idle connections back to pool
  enableKeepAlive:   true,    // Prevent silent TCP disconnects
  keepAliveInitialDelay: 0,
});

// Verify the audit_log privilege hardening from migration 019 was actually
// applied, rather than trusting that the DBA ran the manual REVOKE. Inserts
// and deletes a throwaway row inside a transaction that is always rolled
// back (so it never persists) to see which layer stops the DELETE: a 1142
// access-denied error means the GRANT/REVOKE was applied; the append-only
// trigger firing instead means only the trigger is protecting the table.
async function checkAuditLogPrivilegeHardening(conn) {
  try {
    await conn.query('START TRANSACTION');
    await conn.query(
      "INSERT INTO audit_log (action, entity) VALUES ('__privilege_check__', '__startup__')"
    );
    try {
      await conn.query("DELETE FROM audit_log WHERE action = '__privilege_check__'");
      console.error('❌ audit_log is writable: neither privilege hardening nor the append-only trigger is active.');
    } catch (err) {
      if (err.errno === 1142) {
        console.log('✅ audit_log privilege hardening confirmed (DELETE denied at the grant level).');
      } else if (err.sqlState === '45000') {
        const message = 'audit_log privilege hardening (migration 019) not applied — only the append-only trigger is protecting this table.';
        if (process.env.AUDIT_LOG_PRIVILEGE_STRICT === 'true') throw new Error(message);
        console.warn(`⚠️  ${message}`);
      } else {
        throw err;
      }
    }
    } catch (err) {
      if (process.env.AUDIT_LOG_PRIVILEGE_STRICT === 'true') throw err;
      console.warn('⚠️  Could not verify audit_log privilege hardening:', err.message);
  } finally {
    await conn.query('ROLLBACK').catch(() => {});
  }
}

// Verify connection on startup (skip in test environment)
if (process.env.NODE_ENV !== 'test') {
  (async () => {
    try {
      const conn = await pool.getConnection();
      console.log('✅ MySQL connected to', process.env.DB_NAME || 'EVSU_RMEIMS_DB');
      await checkAuditLogPrivilegeHardening(conn);
      conn.release();
    } catch (err) {
      console.error('❌ MySQL connection failed:', err.message);
      console.error('   → Make sure XAMPP MySQL is running and the DB user has permissions.');
      console.error('   → Verify the dedicated application DB account, password, and grants; do not run the API as root.');
      process.exit(1);
    }
  })();
}

module.exports = pool;
