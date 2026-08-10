require('dotenv').config({ path: './server/.env' });
const mysql = require('mysql2/promise');

(async () => {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'evsu_research_db',
  });

  await c.query(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      name       VARCHAR(255) NOT NULL UNIQUE,
      applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const alreadyApplied = [
    '001_add_indexes.sql',
    '002_add_audit_log.sql',
    '003_add_login_attempts.sql',
    '004_add_system_settings.sql',
  ];

  for (const f of alreadyApplied) {
    try {
      await c.query('INSERT IGNORE INTO _migrations (name) VALUES (?)', [f]);
      console.log('Marked as applied:', f);
    } catch (e) {
      console.error('Error marking', f, e.message);
    }
  }

  await c.end();
  console.log('Done — now run: node server/migrations/migrate.js');
})();
