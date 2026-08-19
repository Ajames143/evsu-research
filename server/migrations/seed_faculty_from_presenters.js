/**
 * One-off data migration: replace the placeholder/demo `faculty` roster
 * with the real presenter roster from `presenter_names` (the list the user
 * confirmed is the authoritative one).
 *
 * Not numbered / not picked up by migrate.js's `^\d{3}_` filter — this is
 * a one-time fix for THIS database's seed data, not a schema change every
 * environment should replay. Run manually:
 *
 *   node migrations/seed_faculty_from_presenters.js
 *
 * What it does, in order (safe to re-run — every step checks first):
 *   1. Ensures a placeholder faculty row exists to receive proposals owned
 *      by the old seed faculty. research_proposals.instructor_id is
 *      ON DELETE CASCADE, so deleting the old faculty rows outright would
 *      silently delete the real proposals attached to them.
 *   2. Reassigns those proposals to the placeholder.
 *   3. Deletes the old faculty rows (their `users` login rows are left
 *      alone — only the faculty/profile rows are in scope).
 *   4. Inserts one faculty row (+ a paired user login) per name in
 *      presenter_names, skipping any that already exist.
 *
 * Every inserted account:
 *   - department: "Unassigned" (created if missing) — presenter_names has
 *     no department info, and guessing a real department for a real
 *     person would misattribute them. An admin should correct this later
 *     via the faculty edit screen.
 *   - login: <given-name>.<surname>@evsu.edu.ph, password TEMP_PASSWORD
 *     below (bcrypt-hashed). Share this with affected users and have them
 *     change it, or trigger the existing forgot-password flow.
 */

'use strict';

const bcrypt = require('bcrypt');

const TEMP_PASSWORD = 'Faculty#2026';
const PLACEHOLDER_EMAIL = 'migrated.proposals@evsu.edu.ph';

function slug(s) {
  return (s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, '');
}

function parseName(raw) {
  const [lastPart, firstPart] = raw.split(',');
  return {
    last_name: (lastPart || '').trim(),
    first_name: (firstPart || '').trim(),
  };
}

async function run(conn) {
  // ── 1. "Unassigned" department (catch-all — no real department data exists
  //       in presenter_names) ────────────────────────────────────────────
  const [[deptRow]] = await conn.query("SELECT id FROM departments WHERE name = 'Unassigned' LIMIT 1");
  const unassignedDeptId = deptRow
    ? deptRow.id
    : (await conn.query(
        "INSERT INTO departments (name, code, college, campus, created_at, updated_at) VALUES ('Unassigned', 'UNASSIGNED', 'Unassigned', NULL, NOW(), NOW())"
      ))[0].insertId;

  // ── 2. Placeholder faculty to catch proposals orphaned by the cleanup ──
  const [[placeholderUser]] = await conn.query('SELECT id FROM users WHERE email = ?', [PLACEHOLDER_EMAIL]);
  let placeholderUserId = placeholderUser?.id;
  if (!placeholderUserId) {
    const hashed = await bcrypt.hash(TEMP_PASSWORD, 12);
    const [r] = await conn.query(
      "INSERT INTO users (email,password,role,is_active,created_at,updated_at) VALUES (?,?,'faculty',0,NOW(),NOW())",
      [PLACEHOLDER_EMAIL, hashed]
    );
    placeholderUserId = r.insertId;
  }
  const [[placeholderFaculty]] = await conn.query('SELECT id FROM faculty WHERE user_id = ?', [placeholderUserId]);
  let placeholderFacultyId = placeholderFaculty?.id;
  if (!placeholderFacultyId) {
    const [r] = await conn.query(
      `INSERT INTO faculty (user_id, department_id, first_name, last_name, bio, created_at, updated_at)
       VALUES (?, ?, 'Unassigned', '(Migrated Proposals)',
               'Placeholder owner for proposals reassigned when the demo faculty roster was replaced by the real presenter list. Reassign these to their real author.',
               NOW(), NOW())`,
      [placeholderUserId, unassignedDeptId]
    );
    placeholderFacultyId = r.insertId;
  }

  // ── 3. Reassign proposals off every OTHER existing faculty row, then
  //       delete those rows ──────────────────────────────────────────────
  const [oldFaculty] = await conn.query('SELECT id FROM faculty WHERE id != ?', [placeholderFacultyId]);
  const oldIds = oldFaculty.map(r => r.id);

  if (oldIds.length) {
    const placeholders = oldIds.map(() => '?').join(',');
    const [reassigned] = await conn.query(
      `UPDATE research_proposals SET instructor_id = ? WHERE instructor_id IN (${placeholders})`,
      [placeholderFacultyId, ...oldIds]
    );
    console.log(`    ↪  reassigned ${reassigned.affectedRows} proposal(s) to the placeholder faculty`);

    await conn.query(`DELETE FROM faculty WHERE id IN (${placeholders})`, oldIds);
    console.log(`    ✔  removed ${oldIds.length} old faculty row(s)`);
  } else {
    console.log('    ↩  no old faculty rows to remove — already clean');
  }

  // ── 4. Insert one faculty (+ user) per presenter_names row ─────────────
  const [presenters] = await conn.query('SELECT name FROM presenter_names ORDER BY id');
  const usedEmails = new Set();
  const [existingEmails] = await conn.query('SELECT email FROM users');
  existingEmails.forEach(r => usedEmails.add(r.email));

  let created = 0, skipped = 0;
  const hashed = await bcrypt.hash(TEMP_PASSWORD, 12);

  for (const { name } of presenters) {
    const { first_name, last_name } = parseName(name);
    if (!first_name || !last_name) {
      console.log(`    ⚠  skipped unparseable name: "${name}"`);
      continue;
    }

    const [[dup]] = await conn.query(
      'SELECT id FROM faculty WHERE first_name = ? AND last_name = ?',
      [first_name, last_name]
    );
    if (dup) { skipped++; continue; }

    const givenSlug = slug(first_name.split(/\s+/)[0]);
    const surnameSlug = slug(last_name);
    let email = `${givenSlug}.${surnameSlug}@evsu.edu.ph`;
    let n = 2;
    while (usedEmails.has(email)) {
      email = `${givenSlug}.${surnameSlug}${n}@evsu.edu.ph`;
      n++;
    }
    usedEmails.add(email);

    const [userResult] = await conn.query(
      "INSERT INTO users (email,password,role,is_active,created_at,updated_at) VALUES (?,?,'faculty',1,NOW(),NOW())",
      [email, hashed]
    );
    await conn.query(
      `INSERT INTO faculty (user_id, department_id, first_name, last_name, created_at, updated_at)
       VALUES (?, ?, ?, ?, NOW(), NOW())`,
      [userResult.insertId, unassignedDeptId, first_name, last_name]
    );
    created++;
  }

  console.log(`    ✔  created ${created} faculty record(s), skipped ${skipped} already present`);
  console.log(`    ℹ  temp password for all new accounts: ${TEMP_PASSWORD}`);
}

if (require.main === module) {
  require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
  const mysql = require('mysql2/promise');
  (async () => {
    const conn = await mysql.createConnection({
      host: process.env.DB_HOST || '127.0.0.1',
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'EVSU_RMEIMS_DB',
      multipleStatements: true,
    });
    try {
      await run(conn);
      console.log('\n✅ Done.');
    } finally {
      await conn.end();
    }
  })().catch(err => {
    console.error('Failed:', err.message);
    process.exit(1);
  });
}

module.exports = { run };
