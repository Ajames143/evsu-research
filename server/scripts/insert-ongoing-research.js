/**
 * server/scripts/insert-ongoing-research.js
 *
 * Inserts another active ongoing research proposal for faculty member Aljon Abines
 * (instructor_id: 57) so it appears immediately in the Faculty Update area (/my-update)
 * and allows logging progress on /research/:id.
 */

require('dotenv').config();
const db = require('../config/db');
const UpdateCycleService = require('../services/updateCycleService');

async function main() {
  console.log('Inserting new ongoing research proposal...');

  const [res] = await db.query(
    `INSERT INTO research_proposals (
      reference_code, instructor_id, submission_type, cycle_year, quarter,
      presenter_name, presenter_campus, presenter_college, proponents,
      title, budget, funding_source, start_date, end_date,
      status, stage, stage_changed_at, progress_percent,
      submitted_at, research_cluster, priority_agenda, socioeconomic_objective,
      urdea_agenda, urdea_target, urdea_indicator
    ) VALUES (
      ?, ?, 'proposal', ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      'ongoing', 'ongoing', NOW(), ?,
      NOW(), ?, ?, ?,
      ?, ?, ?
    )`,
    [
      'PROP-2026-Q4-0003',
      57,
      2026,
      4,
      'Aljon Abines',
      'Tanauan',
      'School of Engineering',
      'Aljon Abines',
      'IoT-Enabled Micro-Hydro Power Generation Monitoring for Off-Grid Communities in Samar',
      '350000.00',
      'DOST-GIA / External',
      '2026-06-01',
      '2027-05-31',
      35,
      'Science, Technology, Engineering, Agri-Fisheries and Mathematics',
      'Clean Energy and Infrastructure',
      'Infrastructure',
      'Affordable and Clean Energy',
      '7.2 By 2030, increase substantially the share of renewable energy in the global energy mix',
      '7.2.1 Renewable energy share in the total final energy consumption',
    ]
  );

  const newId = res.insertId;
  console.log('✓ Successfully inserted new ongoing proposal ID:', newId);

  // Insert Lead Author in submission_authors
  await db.query(
    `INSERT INTO submission_authors (
      proposal_id, instructor_id, name, email, author_role, sort_order, is_external
    ) VALUES (?, ?, ?, ?, 'lead', 0, 0)`,
    [newId, 57, 'Aljon Abines', 'aljon.abines@evsu.edu.ph']
  );
  console.log('✓ Added lead author record for proposal ID:', newId);

  // Insert initial progress update
  await db.query(
    `INSERT INTO progress_updates (
      proposal_id, milestone, percentage, remarks, created_at
    ) VALUES (?, ?, ?, ?, NOW())`,
    [
      newId,
      'Prototype Fabrication & Sensor Calibration',
      35,
      'Hardware assembly completed; initial bench testing underway in the laboratory.',
    ]
  );
  console.log('✓ Added initial milestone progress update for proposal ID:', newId);

  // Check what Aljon Abines sees in the update cycle
  const user = { role: 'faculty', instructor_id: 57, id: 49 };
  const mineData = await UpdateCycleService.mine(user);
  console.log('\n--- Active Research Records for Aljon Abines in Faculty Update (/my-update) ---');
  const researchRecords = mineData.records.filter(r => r.record_type === 'proposal');
  researchRecords.forEach(r => {
    console.log(`  - [Research] ${r.title} (ID: ${r.record_id}, Stage: ${r.state}) -> Link: ${r.link}`);
  });

  console.log('\nTotal active records now in cycle:', mineData.records.length);
  process.exit(0);
}

main().catch(err => {
  console.error('Error inserting ongoing research:', err);
  process.exit(1);
});
