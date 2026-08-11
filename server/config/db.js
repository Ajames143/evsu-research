const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host:              process.env.DB_HOST     || 'localhost',
  user:              process.env.DB_USER     || 'root',
  password:          process.env.DB_PASSWORD || '',
  database:          process.env.DB_NAME     || 'evsu_research_db',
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

// Verify connection on startup (skip in test environment)
if (process.env.NODE_ENV !== 'test') {
  (async () => {
    try {
      const conn = await pool.getConnection();
      console.log('✅ MySQL connected to', process.env.DB_NAME || 'evsu_research_db');
      conn.release();
    } catch (err) {
      console.error('❌ MySQL connection failed:', err.message);
      console.error('   → Make sure XAMPP MySQL is running and the DB user has permissions.');
      console.error('   → Try running: GRANT ALL ON evsu_research_db.* TO \'root\'@\'127.0.0.1\';');
      process.exit(1);
    }
  })();
}

module.exports = pool;
