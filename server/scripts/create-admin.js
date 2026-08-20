#!/usr/bin/env node
/**
 * Create the first administrator account.
 *
 * A database provisioned from migrations/baseline_schema.sql has reference data
 * (departments, categories, settings) but no users, so there is nobody to log in
 * as. This script creates that first account.
 *
 * Usage (from the server/ directory):
 *   node scripts/create-admin.js <email> <password> [first_name] [last_name]
 *
 * Example:
 *   node scripts/create-admin.js admin@evsu.edu.ph 'S0me-Strong-Pass' Jane Cruz
 *
 * The password must satisfy the same policy the API enforces: at least 8
 * characters with an uppercase letter, a lowercase letter and a digit.
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const bcrypt = require('bcrypt');
const mysql  = require('mysql2/promise');

const [, , email, password, firstName = 'System', lastName = 'Administrator'] = process.argv;

function fail(msg) {
  console.error(`✖ ${msg}`);
  process.exit(1);
}

async function main() {
  if (!email || !password) {
    fail('Usage: node scripts/create-admin.js <email> <password> [first_name] [last_name]');
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail('That does not look like a valid email address.');
  if (password.length < 8)      fail('Password must be at least 8 characters.');
  if (!/[A-Z]/.test(password))  fail('Password must contain an uppercase letter.');
  if (!/[a-z]/.test(password))  fail('Password must contain a lowercase letter.');
  if (!/[0-9]/.test(password))  fail('Password must contain a number.');

  const conn = await mysql.createConnection({
    host:     process.env.DB_HOST     || '127.0.0.1',
    user:     process.env.DB_USER     || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME     || 'EVSU_RMEIMS_DB',
  });

  try {
    const [dup] = await conn.query('SELECT id FROM users WHERE email = ?', [email]);
    if (dup.length) fail(`${email} is already registered.`);

    const hashed = await bcrypt.hash(password, 12);
    const [res] = await conn.query(
      `INSERT INTO users (email, password, role, is_active, created_at, updated_at)
       VALUES (?, ?, 'admin', 1, NOW(), NOW())`,
      [email, hashed]
    );

    // Admins get a faculty profile too — it is where the display name and photo
    // live, and settings/profile writes there.
    const [[dept]] = await conn.query('SELECT id FROM departments ORDER BY id LIMIT 1');
    if (dept) {
      await conn.query(
        `INSERT INTO faculty (user_id, department_id, first_name, last_name, created_at, updated_at)
         VALUES (?, ?, ?, ?, NOW(), NOW())`,
        [res.insertId, dept.id, firstName, lastName]
      );
    }

    console.log(`✅ Administrator created: ${email} (user id ${res.insertId})`);
    console.log('   Log in, then create the remaining accounts from User Management.');
  } finally {
    await conn.end();
  }
}

main().catch(err => fail(err.message));
