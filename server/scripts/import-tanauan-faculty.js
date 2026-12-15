const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const bcrypt = require('bcrypt');
const mysql = require('mysql2/promise');
const { ACADEMIC_RANKS } = require('../constants/workflow');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const campus = 'Tanauan';
const departments = {
  BEM: {
    name: 'Business, Entrepreneurship, and Management Department', code: 'TANAUAN-BEM',
    college: 'College of Business and Entrepreneurship',
    aliases: ['BEM', 'BEM Department', 'Business, Entrepreneurship, and Management', 'Business, Entrepreneurship, and Management (BEM) Department'],
  },
  Education: {
    name: 'Education Department', code: 'TANAUAN-ED', college: 'College of Education', aliases: ['Education'],
  },
  Engineering: {
    name: 'Engineering Department', code: 'TANAUAN-ENG', college: 'College of Engineering', aliases: ['Engineering'],
  },
  Technology: {
    name: 'Technology Department', code: 'TANAUAN-TECH', college: 'School of Technology', aliases: ['Technology'],
  },
};

const surnameAliases = {
  'Albasin-Lacaba': 'Lacaba-Albasin',
  'Tismo-Parangan': 'Tismo',
};

function rosterEntries() {
  const content = fs.readFileSync(path.join(__dirname, 'tanauan-faculty-roster.txt'), 'utf8');
  const entries = [];
  let department;
  for (const line of content.trim().split(/\r?\n/)) {
    if (Object.hasOwn(departments, line)) {
      department = line;
      continue;
    }
    const [lastName, firstName, middleName, rank, employment] = line.split('|');
    if (!department || !lastName || !firstName || !ACADEMIC_RANKS.includes(rank) || !['Permanent', 'Temporary'].includes(employment)) {
      throw new Error(`Invalid roster entry: ${line}`);
    }
    entries.push({ department, lastName, firstName, middleName, rank, employment });
  }
  return entries;
}

const normalize = name => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();

function identify(entries, profiles) {
  const matched = new Set();
  return entries.map(entry => {
    const surnames = [entry.lastName, surnameAliases[entry.lastName]].filter(Boolean).map(normalize);
    const givenName = normalize(entry.firstName);
    const candidates = profiles.filter(profile => {
      if (!surnames.includes(normalize(profile.last_name))) return false;
      const existingName = normalize(profile.first_name);
      return existingName === givenName || givenName.startsWith(`${existingName} `) || existingName.startsWith(`${givenName} `);
    });
    const [profile] = candidates;
    if (candidates.length > 1 || (profile && (profile.deleted_at || matched.has(profile.user_id)))) {
      throw new Error(`Review existing accounts for ${entry.firstName} ${entry.lastName} before importing.`);
    }
    if (profile) matched.add(profile.user_id);
    return { ...entry, profile };
  });
}

async function departmentIds(conn) {
  const [rows] = await conn.execute('SELECT id, name, code FROM departments WHERE campus = ? FOR UPDATE', [campus]);
  const ids = {};
  for (const [key, { name, code, college, aliases }] of Object.entries(departments)) {
    const existing = rows.find(row => row.code === code || row.name === name || aliases.includes(row.name));
    if (existing) {
      ids[key] = existing.id;
      continue;
    }
    const [result] = await conn.execute('INSERT INTO departments (name, code, college, campus) VALUES (?, ?, ?, ?)', [name, code, college, campus]);
    ids[key] = result.insertId;
  }
  return ids;
}

async function applyRoster(conn, entries) {
  const ids = await departmentIds(conn);
  let changed = 0;
  let clearedPrograms = 0;
  for (const { department, profile, lastName, firstName, middleName, rank, employment } of entries) {
    const departmentId = ids[department];
    if (profile) {
      const program = profile.program_department_id === departmentId ? profile.program_id : null;
      if (profile.program_id && !program) clearedPrograms += 1;
      const [facultyUpdate] = await conn.execute(
        `UPDATE faculty SET department_id = ?, campus = ?, academic_rank = ?, program_id = ?
         WHERE user_id = ? AND NOT (department_id <=> ? AND campus <=> ? AND academic_rank <=> ? AND program_id <=> ?)`,
        [departmentId, campus, rank, program, profile.user_id, departmentId, campus, rank, program]
      );
      const [userUpdate] = await conn.execute(
        'UPDATE users SET employment_status = ? WHERE id = ? AND NOT (employment_status <=> ?)',
        [employment, profile.user_id, employment]
      );
      if (facultyUpdate.affectedRows || userUpdate.affectedRows) changed += 1;
      continue;
    }

    // The roster has no email addresses. Use the existing import address domain and keep the account inactive.
    const placeholder = `${normalize(`${firstName} ${lastName}`).replaceAll(' ', '.')}@rd-import.invalid`;
    const passwordHash = await bcrypt.hash(randomBytes(32).toString('hex'), 12);
    const [account] = await conn.execute(
      "INSERT INTO users (email, password, role, employment_status, is_active) VALUES (?, ?, 'faculty', ?, 0)",
      [placeholder, passwordHash, employment]
    );
    await conn.execute(
      `INSERT INTO faculty (user_id, department_id, campus, first_name, middle_name, last_name, academic_rank)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [account.insertId, departmentId, campus, firstName, middleName || null, lastName, rank]
    );
  }
  return { changed, clearedPrograms };
}

async function main() {
  const apply = process.argv.includes('--apply');
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'EVSU_RMEIMS_DB',
    charset: 'utf8mb4',
  });

  try {
    await conn.beginTransaction();
    const [profiles] = await conn.query(`
      SELECT f.user_id, f.first_name, f.last_name, u.deleted_at, f.program_id, p.department_id AS program_department_id
      FROM faculty f JOIN users u ON u.id = f.user_id LEFT JOIN programs p ON p.id = f.program_id
      ${apply ? 'FOR UPDATE' : ''}`);
    const entries = identify(rosterEntries(), profiles);
    const missing = entries.filter(entry => !entry.profile);
    console.log(`${entries.length} roster entries, ${entries.length - missing.length} matched accounts, ${missing.length} missing accounts.`);
    const result = apply ? await applyRoster(conn, entries) : null;
    await conn.commit();
    if (result) console.log(`Updated ${result.changed} existing accounts, added ${missing.length} inactive accounts, cleared ${result.clearedPrograms} incompatible program assignments.`);
    else console.log('Preview only. Run with --apply to save changes.');
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    await conn.end();
  }
}

main().catch(err => {
  console.error(`Tanauan faculty import failed: ${err.code || err.message}`);
  process.exitCode = 1;
});
