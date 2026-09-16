-- ============================================================
-- 089: Version 1 pipelines for technology transfer and commercialization
-- ============================================================
-- The chat's Version 1 spec tracks IP and technology transfer as separate
-- pipelines. The old single `stage` mixed them (disclosure → ip_filed →
-- ip_granted → licensed → deployed → adopted).
--
-- tech_transfers.ip_status (new) — the IP pipeline:
--   none, potential (Potential IP Identified), referred (Referred to Innovation
--   Office), assessment (IP Assessment), application_prepared, filed,
--   granted (Registered/Granted)
-- tech_transfers.stage — the transfer pipeline:
--   potential, for_assessment, ready_for_transfer, partner_identified,
--   transferred, utilized
-- commercialization_records.stage:
--   potential, under_assessment, market_validation (Business/Market
--   Validation), licensed, commercialized, discontinued (kept as an end state)
--
-- Existing rows move by what they record, not just their old stage name: IP
-- status is read from the grant/filing fields, and a case not yet transferred
-- that already names a partner is at "Partner Identified".
-- ============================================================

ALTER TABLE tech_transfers
  ADD COLUMN IF NOT EXISTS ip_status VARCHAR(30) NOT NULL DEFAULT 'none' AFTER ip_type;

UPDATE tech_transfers
   SET updated_at = updated_at,
       ip_status = CASE
         WHEN ip_grant_date IS NOT NULL OR NULLIF(ip_registration_no, '') IS NOT NULL OR stage = 'ip_granted' THEN 'granted'
         WHEN ip_filing_date IS NOT NULL OR NULLIF(ip_application_no, '') IS NOT NULL OR stage = 'ip_filed' THEN 'filed'
         ELSE 'none'
       END
 WHERE stage IN ('disclosure', 'ip_filed', 'ip_granted', 'licensed', 'deployed', 'adopted');

UPDATE tech_transfers
   SET updated_at = updated_at,
       stage = CASE
         WHEN stage = 'adopted' THEN 'utilized'
         WHEN stage IN ('licensed', 'deployed') THEN 'transferred'
         WHEN NULLIF(partner_name, '') IS NOT NULL THEN 'partner_identified'
         WHEN stage = 'ip_granted' THEN 'ready_for_transfer'
         ELSE 'for_assessment'
       END
 WHERE stage IN ('disclosure', 'ip_filed', 'ip_granted', 'licensed', 'deployed', 'adopted');

UPDATE commercialization_records
   SET updated_at = updated_at,
       stage = CASE stage
         WHEN 'prototype'    THEN 'under_assessment'
         WHEN 'pilot'        THEN 'market_validation'
         WHEN 'market_ready' THEN 'market_validation'
         WHEN 'launched'     THEN 'commercialized'
         WHEN 'scaled'       THEN 'commercialized'
       END
 WHERE stage IN ('prototype', 'pilot', 'market_ready', 'launched', 'scaled');

-- New records start at the first step of each pipeline.
ALTER TABLE tech_transfers ALTER COLUMN stage SET DEFAULT 'for_assessment';
ALTER TABLE commercialization_records ALTER COLUMN stage SET DEFAULT 'under_assessment';
