/**
 * One-off data migration: overwrite auto-generated faculty login emails
 * with the exact addresses the user supplied, and add the two names
 * (Loreta Cinco, Marilou Perez) that weren't in presenter_names.
 *
 * Matches existing faculty rows to the supplied list by a name "signature"
 * (lowercased, punctuation-stripped, token-sorted) rather than string
 * equality, since word order/punctuation differs between the two sources
 * ("Vicente Carillo Jr." vs stored first_name "Vicente Jr" / last_name
 * "Carillo"). Two names in the list resolve to the same signature
 * (typo'd/alternate email for the same person) — the first-listed email
 * wins, the duplicate line is skipped.
 *
 * Not numbered — one-time fix for this database, matching the
 * seed_faculty_from_presenters.js / seed_applied.js convention. Run:
 *   node migrations/apply_exact_faculty_emails.js
 */

'use strict';

const bcrypt = require('bcrypt');

const TEMP_PASSWORD = 'Faculty#2026';

// name, email — exactly as supplied by the user
const ROSTER = [
  ['Ira Gem Albasin', 'iragem.albasin@evsu.edu.ph'],
  ['Daniel Amida', 'daniel.amida@evsu.edu.ph'],
  ['Doretta Aniñon', 'doretta.aninon@evsu.edu.ph'],
  ['Medeliza Avenir', 'medeliza.avenir@evsu.edu.ph'],
  ['Mary Ann Balagasay', 'maryann.balagasay@evsu.edu.ph'],
  ['Mary Ann Balagasay', 'maryann.balagsay@evsu.edu.ph'],
  ['Reynalyn Barbosa', 'reynalyn.barbosa@evsu.edu.ph'],
  ['Marites Bardelas', 'marites.bardelas@evsu.edu.ph'],
  ['Belinda Basas', 'belinda.basas@evsu.edu.ph'],
  ['Michael Batan', 'michael.batan@evsu.edu.ph'],
  ['Yolanda C. Cabo', 'yolanda.cabo@evsu.edu.ph'],
  ['Sofio Rocky Caminoc', 'sofiorocky.caminoc@evsu.edu.ph'],
  ['Greg Campos', 'greg.campos@evsu.edu.ph'],
  ['Vicente Carillo Jr.', 'vicente.carillo@evsu.edu.ph'],
  ['Vicente Carillo Jr.', 'vicente.carillojr@evsu.edu.ph'],
  ['Loreta Cinco', 'loreta.cinco@evsu.edu.ph'],
  ['Eduardo Edu Cornillez', 'eduardoedu.cornillez@evsu.edu.ph'],
  ['Egbert Del Pilar', 'egbert.delpilar@evsu.edu.ph'],
  ['Grace Dumrigue', 'grace.dumrigue@evsu.edu.ph'],
  ['Emelita Eguillos', 'emelita.eguillos@evsu.edu.ph'],
  ['MA. CHONA FABRE', 'machona.fabre@evsu.edu.ph'],
  ['Bryan Dino Lester Garnica', 'bryandinolester.garnica@evsu.edu.ph'],
  ['Deolito Legaspi', 'deolito.legaspi@evsu.edu.ph'],
  ['Aiza Meniano', 'aiza.meniano@evsu.edu.ph'],
  ['Meldrid Miranda', 'meldrid.miranda@evsu.edu.ph'],
  ['Jeffrey Negros', 'jeffrey.negros@evsu.edu.ph'],
  ['Ramelito Paler', 'ramelito.paler@evsu.edu.ph'],
  ['James Pedrera', 'james.pedrera@evsu.edu.ph'],
  ['Marilou Perez', 'marilou.perez@evsu.edu.ph'],
  ['Teodora Picson', 'teodora.picson@evsu.edu.ph'],
  ['Jerome Tilana', 'jerome.tilana@evsu.edu.ph'],
  ['Jasten Kenneth Treceñe', 'jastenkenneth.trecene@evsu.edu.ph'],
  ['Meg Anne Villero', 'meganne.villero@evsu.edu.ph'],
  ['Ralph Jerico Abides', 'ralphjerico.abides@evsu.edu.ph'],
  ['Aljon Abines', 'aljon.abines@evsu.edu.ph'],
  ['Paul Mikie Alcober', 'paulmikie.alcober@evsu.edu.ph'],
  ['Jude Michael Badajos', 'judemichael.badajos@evsu.edu.ph'],
  ['CATHERINE B. CATINDOY', 'catherine.bcatindoy@evsu.edu.ph'],
  ['DELA CRUZ MELISSA', 'delacruz.melissa@evsu.edu.ph'],
  ['Rex Vincent Enderio', 'rexvincent.enderio@evsu.edu.ph'],
  ['Erap Gultian', 'erap.gultian@evsu.edu.ph'],
  ['Zosilyn Malate', 'zosilyn.malate@evsu.edu.ph'],
  ['Nikki Malquisto', 'nikki.malquisto@evsu.edu.ph'],
  ['Mary Grace MILITANTE', 'marygrace.militante@evsu.edu.ph'],
  ['Cathy Faye Pedrosa', 'cathyfaye.pedrosa@evsu.edu.ph'],
  ['Mia Rica Regis', 'miarica.regis@evsu.edu.ph'],
  ['Dallo Sucre', 'dallo.sucre@evsu.edu.ph'],
  ['Samuel Sudario', 'samuel.sudario@evsu.edu.ph'],
  ['John Paul Villanueva', 'johnpaul.villanueva@evsu.edu.ph'],
  ['Javier Operio', 'javier.operio@evsu.edu.ph'],
  ['Jessa M. Mercado', 'jessa.maglintemercado@evsu.edu.ph'],
  ['Rose Anna Refuerzo', 'roseanna.refuerzo@evsu.edu.ph'],
];

const PLACEHOLDER_LAST_NAME = '(Migrated Proposals)';

function signature(s) {
  return (s || '')
    .toLowerCase()
    .replace(/[.,]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join('|');
}

async function run(conn) {
  // Build canonical {signature -> {name, email}} map, first occurrence wins
  const canonical = new Map();
  for (const [name, email] of ROSTER) {
    const sig = signature(name);
    if (!canonical.has(sig)) canonical.set(sig, { name, email });
  }

  const [existing] = await conn.query(
    `SELECT f.id AS faculty_id, f.first_name, f.last_name, f.user_id, u.email
     FROM faculty f JOIN users u ON u.id = f.user_id
     WHERE f.last_name != ?`,
    [PLACEHOLDER_LAST_NAME]
  );

  const matchedSigs = new Set();
  let updated = 0, unmatched = [];

  for (const row of existing) {
    const sig = signature(`${row.first_name} ${row.last_name}`);
    const target = canonical.get(sig);
    if (target) {
      matchedSigs.add(sig);
      if (row.email !== target.email) {
        await conn.query('UPDATE users SET email = ?, updated_at = NOW() WHERE id = ?', [target.email, row.user_id]);
        updated++;
      }
    } else {
      unmatched.push(row);
    }
  }
  console.log(`    ✔  updated ${updated} email(s) to match the supplied list`);

  // Names in the list with no existing faculty row — create them
  let created = 0;
  const hashed = await bcrypt.hash(TEMP_PASSWORD, 12);
  const [[deptRow]] = await conn.query("SELECT id FROM departments WHERE name = 'Unassigned' LIMIT 1");
  const unassignedDeptId = deptRow.id;

  for (const [sig, { name, email }] of canonical) {
    if (matchedSigs.has(sig)) continue;
    const parts = name.trim().split(/\s+/);
    const last_name = parts.pop();
    const first_name = parts.join(' ');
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
    console.log(`    ✔  added ${name} <${email}>`);
  }
  console.log(`    ✔  created ${created} new faculty record(s)`);

  // Any existing faculty (excluding placeholder) with no match in the
  // supplied list — remove, per "remove email that's not in this list"
  if (unmatched.length) {
    const ids = unmatched.map(r => r.faculty_id);
    const placeholders = ids.map(() => '?').join(',');
    await conn.query(`DELETE FROM faculty WHERE id IN (${placeholders})`, ids);
    console.log(`    ✔  removed ${unmatched.length} faculty row(s) not present in the supplied list:`);
    unmatched.forEach(r => console.log(`         - ${r.first_name} ${r.last_name} <${r.email}>`));
  } else {
    console.log('    ↩  no faculty rows outside the supplied list — nothing to remove');
  }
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
