#!/usr/bin/env node
/**
 * Give an administrator who is also a researcher a separate faculty account,
 * and move their research to it.
 *
 * Every study, publication, presentation, technology transfer and clearance
 * belongs to the person's faculty profile (faculty.id), not to the login. So
 * the faculty profile is re-linked to the new faculty login and all of that
 * follows it. The administrator login keeps its email, password, role,
 * notifications, chats and everything it created as an administrator.
 *
 * Author rows that name the administrator's email are changed to the new
 * email, because authorship is also matched by email: otherwise the admin
 * login would still count as an author of the studies it no longer holds.
 *
 * The admin login is NOT linked to the moved profile (users.linked_faculty_id,
 * migration 113): ORME chose on 2026-12-13 to let the ORME Head's admin login
 * verify the research filed on their faculty login (migration 116). Set the
 * link by hand only if that decision is reversed.
 *
 * The admin login's sessions are revoked (token_version) so its next request
 * no longer carries the old faculty profile. Its display name falls back to
 * the email address, since the name lived on the faculty profile.
 *
 * Usage (from the server/ directory):
 *   node scripts/split-faculty-account.js <admin-email> <new-faculty-email> <password>
 *
 * Example:
 *   node scripts/split-faculty-account.js jastenkenneth.trecene@evsu.edu.ph jasten.trecene@evsu.edu.ph 'S0me-Strong-Pass'
 *
 * The password must satisfy the API's policy: at least 8 characters with an
 * uppercase letter, a lowercase letter and a digit. Everything runs in one
 * transaction; on any error nothing changes.
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const bcrypt = require('bcrypt');
const mysql  = require('mysql2/promise');

const [, , adminEmail, facultyEmail, password] = process.argv;

function fail(msg) {
  console.error(`✖ ${msg}`);
  process.exit(1);
}

/** Tables tied to the faculty profile; they move with it. Counted for the summary only. */
const FOLLOWS_PROFILE = [
  ['research_proposals', 'instructor_id', 'studies (lead)'],
  ['submission_authors', 'instructor_id', 'author entries'],
  ['publications', 'instructor_id', 'publications'],
  ['dissemination_records', 'instructor_id', 'presentations / dissemination'],
  ['tech_transfers', 'instructor_id', 'technology transfers'],
  ['publication_co_authors', 'faculty_id', 'publication co-authorships'],
  ['faculty_clearances', 'faculty_id', 'clearances'],
];

async function main() {
  if (!adminEmail || !facultyEmail || !password) {
    fail('Usage: node scripts/split-faculty-account.js <admin-email> <new-faculty-email> <password>');
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(facultyEmail)) fail('The new faculty email does not look valid.');
  if (facultyEmail.toLowerCase() === adminEmail.toLowerCase()) fail('The faculty email must differ from the admin email.');
  if (password.length < 8)     fail('Password must be at least 8 characters.');
  if (!/[A-Z]/.test(password)) fail('Password must contain an uppercase letter.');
  if (!/[a-z]/.test(password)) fail('Password must contain a lowercase letter.');
  if (!/[0-9]/.test(password)) fail('Password must contain a number.');

  const conn = await mysql.createConnection({
    host:     process.env.DB_HOST     || '127.0.0.1',
    user:     process.env.DB_USER     || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME     || 'EVSU_RMEIMS_DB',
  });

  try {
    await conn.beginTransaction();

    const [[admin]] = await conn.query(
      'SELECT id, role, employment_status FROM users WHERE email = ? AND deleted_at IS NULL FOR UPDATE',
      [adminEmail],
    );
    if (!admin) fail(`No active account for ${adminEmail}.`);
    if (admin.role !== 'admin') fail(`${adminEmail} is not an administrator (role: ${admin.role}).`);

    const [[profile]] = await conn.query(
      'SELECT id, first_name, last_name FROM faculty WHERE user_id = ? FOR UPDATE',
      [admin.id],
    );
    if (!profile) fail(`${adminEmail} has no faculty profile to move. Was it already split?`);

    const [taken] = await conn.query('SELECT id FROM users WHERE email = ?', [facultyEmail]);
    if (taken.length) fail(`${facultyEmail} is already registered.`);

    const hashed = await bcrypt.hash(password, 12);
    const [created] = await conn.query(
      `INSERT INTO users (email, password, role, employment_status, is_active, created_at, updated_at)
       VALUES (?, ?, 'faculty', ?, 1, NOW(), NOW())`,
      [facultyEmail, hashed, admin.employment_status ?? null],
    );
    const facultyUserId = created.insertId;

    const counts = [];
    for (const [table, column, label] of FOLLOWS_PROFILE) {
      const [[{ n }]] = await conn.query(`SELECT COUNT(*) AS n FROM \`${table}\` WHERE \`${column}\` = ?`, [profile.id]);
      counts.push([label, Number(n)]);
    }

    // The move itself: the research follows the profile.
    await conn.query('UPDATE faculty SET user_id = ?, updated_at = NOW() WHERE id = ?', [facultyUserId, profile.id]);

    // Authorship is also matched by email; point those rows at the new login.
    const [authors] = await conn.query(
      'UPDATE submission_authors SET email = ? WHERE LOWER(email) = LOWER(?)',
      [facultyEmail, adminEmail],
    );

    // End the admin's sessions: their token still names the old faculty profile.
    await conn.query(
      'UPDATE users SET token_version = COALESCE(token_version, 0) + 1, updated_at = NOW() WHERE id = ?',
      [admin.id],
    );

    await conn.commit();

    console.log(`✅ Faculty account created: ${facultyEmail} (user id ${facultyUserId})`);
    console.log(`   Faculty profile #${profile.id} (${profile.first_name} ${profile.last_name}) moved from ${adminEmail}:`);
    for (const [label, n] of counts) console.log(`     ${String(n).padStart(4)}  ${label}`);
    console.log(`     ${String(authors.affectedRows).padStart(4)}  author emails updated`);
    console.log(`   ${adminEmail} stays an administrator. Sign in again on that account.`);
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    await conn.end();
  }
}

main().catch(err => fail(err.message));
