/**
 * Migration 039: structured host — campuses and institutions
 *
 * `host` was one free-text line copied from the circulated call
 * ("Tanauan Campus, School of Technology, School of Education"). That reads
 * fine but can't be edited as what it actually is: a campus plus one or more
 * schools/colleges hosting the window, either of which can be more than one.
 *
 * Two list columns are added, stored as JSON text (MariaDB 10.4 has no native
 * JSON type — it aliases LONGTEXT — so the route parses and serializes them).
 * `host` stays as the rendered display line the calendar table already shows;
 * routes/callSchedules.js recomposes it from the lists on every write, so it
 * is a cache of the lists rather than a second place to edit them.
 *
 * The backfill splits existing values on commas: parts naming a campus go to
 * host_campuses, the rest to host_institutions — which is exactly how the
 * seeded 2026 rows are written. Rows whose host doesn't parse that way keep
 * their text in host and land entirely in host_institutions, so nothing is
 * lost and the display line is unchanged either way.
 */

'use strict';

async function columnExists(conn, column) {
  const [rows] = await conn.query(
    `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'call_schedules' AND COLUMN_NAME = ?`,
    [column]
  );
  return rows.length > 0;
}

async function run(conn) {
  for (const column of ['host_campuses', 'host_institutions']) {
    if (!(await columnExists(conn, column))) {
      await conn.query(`ALTER TABLE call_schedules ADD COLUMN ${column} TEXT NULL AFTER host`);
    }
  }

  const [rows] = await conn.query(
    'SELECT id, host FROM call_schedules WHERE host IS NOT NULL AND host_campuses IS NULL'
  );

  for (const row of rows) {
    const parts = row.host.split(',').map(p => p.trim()).filter(Boolean);
    const campuses     = parts.filter(p => /campus/i.test(p));
    const institutions = parts.filter(p => !/campus/i.test(p));

    await conn.query(
      'UPDATE call_schedules SET host_campuses = ?, host_institutions = ? WHERE id = ?',
      [JSON.stringify(campuses), JSON.stringify(institutions), row.id]
    );
  }

  console.log(`    · host split into campuses/institutions for ${rows.length} row(s)`);
}

module.exports = { run };
