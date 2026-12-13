const records = [
  ['proposal', 'research_proposals', [
    'title', 'cycle_year', 'quarter', 'budget', 'funding_source', 'start_date', 'end_date',
    'presenter_name', 'presenter_campus', 'presenter_college', 'proponents', 'venue', 'host',
    'research_cluster', 'type_of_research', 'urdea_agenda', 'urdea_target', 'urdea_indicator',
    'priority_agenda', 'socioeconomic_objective', 'is_ongoing_study', 'is_published_study',
    'funding_eligible', 'future_plan_pathways', 'future_plans',
  ]],
  ['tech_transfer', 'tech_transfers', [
    'title', 'description', 'ip_application_no', 'ip_registration_no', 'partner_name',
    'agreement_ref', 'remarks', 'ip_filing_date', 'ip_grant_date', 'agreement_date',
    'agreement_end_date', 'stage', 'ip_status', 'ip_type', 'transfer_mode', 'partner_type',
    'status', 'proposal_id',
  ]],
  ['commercialization', 'commercialization_records', [
    'product_name', 'description', 'market', 'partner_name', 'remarks', 'launch_date',
    'revenue_to_date', 'units_sold', 'readiness_level', 'proposal_id', 'tech_transfer_id',
    'stage', 'partner_type',
  ]],
];

function fingerprint(row, columns) {
  const values = columns.map(column => {
    const value = `${row}.${column}`;
    if (column === 'budget') return `COALESCE(${value}, 0)`;
    if (column === 'future_plan_pathways') return `NULLIF(NULLIF(TRIM(${value}), ''), '[]')`;
    return `NULLIF(TRIM(${value}), '')`;
  });
  return `UNHEX(SHA2(JSON_ARRAY(${values.join(', ')}), 256))`;
}

async function run(conn) {
  await conn.query(`CREATE TABLE IF NOT EXISTS update_cycle_record_changes (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    record_type VARCHAR(30) NOT NULL,
    record_id INT UNSIGNED NOT NULL,
    before_content BINARY(32) NOT NULL,
    after_content BINARY(32) NOT NULL,
    changed_at DATETIME(6) NOT NULL,
    KEY idx_cycle_record_changes (record_type, record_id, changed_at, id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

  // Keep the first before-state and later after-states available even when a
  // cycle opens on a schedule or faculty edit from outside the cycle screen.
  for (const [type, table, columns] of records) {
    const trigger = `trg_cycle_change_${type}`;
    await conn.query(`DROP TRIGGER IF EXISTS ${trigger}`);
    await conn.query(`CREATE TRIGGER ${trigger} AFTER UPDATE ON ${table} FOR EACH ROW
      BEGIN
        DECLARE previous_content BINARY(32);
        DECLARE saved_content BINARY(32);
        SET previous_content = ${fingerprint('OLD', columns)};
        SET saved_content = ${fingerprint('NEW', columns)};
        IF previous_content <> saved_content THEN
          INSERT INTO update_cycle_record_changes
            (record_type, record_id, before_content, after_content, changed_at)
          VALUES ('${type}', NEW.id, previous_content, saved_content, SYSDATE(6));
        END IF;
      END`);
  }
}

module.exports = { run };
