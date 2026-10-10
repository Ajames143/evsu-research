/**
 * server/scripts/seed-update-cycle.js
 *
 * Seeds an open Faculty Update Cycle and reporting period into EVSU_RMEIMS_DB
 * so faculty users can see and interact with the "Updates" portal (/my-update).
 *
 * Run with: node scripts/seed-update-cycle.js
 */

require('dotenv').config();
const db = require('../config/db');
const UpdateCycleService = require('../services/updateCycleService');

async function seed() {
  console.log('Seeding Update Cycle data...');

  // 1. Create or find active reporting period
  const [existingPeriods] = await db.query(
    "SELECT id, name FROM reporting_periods WHERE name = 'Semester 1, AY 2026-2027' LIMIT 1"
  );

  let periodId;
  if (existingPeriods.length > 0) {
    periodId = existingPeriods[0].id;
    console.log(`✓ Using existing reporting period ID ${periodId} (${existingPeriods[0].name})`);
  } else {
    const [res] = await db.query(
      `INSERT INTO reporting_periods (name, period_type, starts_on, ends_on, is_active, created_by)
       VALUES (?, ?, ?, ?, 1, (SELECT id FROM users WHERE role = 'admin' LIMIT 1))`,
      ['Semester 1, AY 2026-2027', 'semester', '2026-08-01', '2026-12-31']
    );
    periodId = res.insertId;
    console.log(`✓ Created reporting period ID ${periodId}: Semester 1, AY 2026-2027`);
  }

  // 2. Create or find open update cycle
  const [openCycles] = await db.query(
    'SELECT id, name, opens_on, due_on FROM update_cycles WHERE closed_at IS NULL LIMIT 1'
  );

  let cycleId;
  if (openCycles.length > 0) {
    cycleId = openCycles[0].id;
    console.log(`✓ Open update cycle already active: ID ${cycleId} (${openCycles[0].name}, due ${openCycles[0].due_on})`);
  } else {
    const [res] = await db.query(
      `INSERT INTO update_cycles (name, period_id, opens_on, due_on, closed_at, created_by)
       VALUES (?, ?, ?, ?, NULL, (SELECT id FROM users WHERE role = 'admin' LIMIT 1))`,
      ['Semester 1, AY 2026-2027 Research Accomplishment Update', periodId, '2026-09-01', '2026-10-31']
    );
    cycleId = res.insertId;
    console.log(`✓ Created open update cycle ID ${cycleId}: Semester 1, AY 2026-2027 Research Accomplishment Update (Due: 2026-10-31)`);
  }

  // 3. Ensure Greg Campos (faculty ID 38) also has an active ongoing proposal so he sees records
  await db.query(
    "UPDATE research_proposals SET stage = 'ongoing' WHERE id = 39 AND instructor_id = 38"
  );
  console.log("✓ Ensured Proposal #39 ('AI-Powered Microclimate Monitoring...') is marked 'ongoing' for Greg Campos");

  // 4. Test what Aljon Abines (faculty ID 57, user ID 49) sees
  const userAljon = { role: 'faculty', instructor_id: 57, id: 49, email: 'aljon.abines@evsu.edu.ph' };
  const aljonData = await UpdateCycleService.mine(userAljon);
  console.log('\n--- Simulation for Aljon Abines (aljon.abines@evsu.edu.ph) ---');
  console.log(`Cycle: "${aljonData.cycle?.name}" (Due: ${aljonData.cycle?.due_on})`);
  console.log(`Active research records: ${aljonData.records.length}`);
  aljonData.records.forEach((r, idx) => {
    console.log(`  ${idx + 1}. [${r.type_label}] ${r.title} (Stage: ${r.state}) -> Answer: ${r.response || 'Unanswered'}`);
  });
  console.log(`Pending answers required: ${aljonData.pending}`);
  console.log(`Already submitted: ${aljonData.submission ? 'Yes' : 'No (Ready for user to test)'}`);

  // 5. Test what Greg Campos (faculty ID 38, user ID 30) sees
  const userGreg = { role: 'faculty', instructor_id: 38, id: 30, email: 'greg.campos@evsu.edu.ph' };
  const gregData = await UpdateCycleService.mine(userGreg);
  console.log('\n--- Simulation for Greg Campos (greg.campos@evsu.edu.ph) ---');
  console.log(`Cycle: "${gregData.cycle?.name}" (Due: ${gregData.cycle?.due_on})`);
  console.log(`Active research records: ${gregData.records.length}`);
  gregData.records.forEach((r, idx) => {
    console.log(`  ${idx + 1}. [${r.type_label}] ${r.title} (Stage: ${r.state}) -> Answer: ${r.response || 'Unanswered'}`);
  });
  console.log(`Pending answers required: ${gregData.pending}`);
  console.log(`Already submitted: ${gregData.submission ? 'Yes' : 'No (Ready for user to test)'}`);

  console.log('\n✅ Seeding complete! You can now view "Updates" in the faculty sidebar.');
  process.exit(0);
}

seed().catch(err => {
  console.error('❌ Error seeding update cycle:', err);
  process.exit(1);
});
