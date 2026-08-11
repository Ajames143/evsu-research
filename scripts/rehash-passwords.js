/**
 * scripts/rehash-passwords.js
 * Replaces all $2y$ (PHP) bcrypt hashes with $2b$ (Node.js) bcrypt hashes.
 * Default password for all seed users: "password"
 * Run once from repo root: node scripts/rehash-passwords.js
 */
require('dotenv').config();
const bcrypt = require('bcrypt');
const mysql  = require('mysql2/promise');

(async () => {
  const db = await mysql.createConnection({
    host:     process.env.DB_HOST     || 'localhost',
    user:     process.env.DB_USER     || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME     || 'evsu_research_db',
  });

  // All seed users share the password "password"
  const newHash = await bcrypt.hash('password', 12);
  console.log('New $2b$ hash generated:', newHash.substring(0, 20) + '...');

  const [rows] = await db.query(
    "SELECT id, email FROM users WHERE password LIKE '$2y$%'"
  );
  console.log(`Found ${rows.length} PHP-hashed user(s) to update.`);

  for (const row of rows) {
    await db.query('UPDATE users SET password = ? WHERE id = ?', [newHash, row.id]);
    console.log(`  ✅ Updated: ${row.email}`);
  }

  await db.end();
  console.log('\nDone! All passwords rehashed. Default password is: password');
})();
