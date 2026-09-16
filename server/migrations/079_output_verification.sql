-- ============================================================
-- 079: evidence verification on faculty-reported outputs
-- ============================================================
-- Faculty report their own publications, presentations and other
-- dissemination, technology transfer cases and commercialization records.
-- Until now each row counted in reports, compliance and clearance the moment
-- it was typed in. RMEIMS Version 1 separates self-reported data from
-- institutionally verified data: ORME checks the evidence and only then does
-- the record count.
--
--   for_verification  reported (or corrected) by faculty, waiting for ORME
--   verified          ORME checked the evidence; counts in official figures
--   returned          ORME sent it back for correction, with remarks
--
-- Existing rows start as for_verification (the column default): none of them
-- was ever checked, so none is presumed verified. Policies are not included —
-- ORME enters those itself.
--
-- verified_by is not a foreign key so the ALTER stays repeatable; it names the
-- users.id that last verified or returned the record.
-- ============================================================

ALTER TABLE publications
  ADD COLUMN IF NOT EXISTS verification_status VARCHAR(20) NOT NULL DEFAULT 'for_verification',
  ADD COLUMN IF NOT EXISTS verification_remarks VARCHAR(500) NULL,
  ADD COLUMN IF NOT EXISTS verified_by INT UNSIGNED NULL,
  ADD COLUMN IF NOT EXISTS verified_at DATETIME NULL,
  ADD INDEX IF NOT EXISTS idx_publications_verification (verification_status);

ALTER TABLE dissemination_records
  ADD COLUMN IF NOT EXISTS verification_status VARCHAR(20) NOT NULL DEFAULT 'for_verification',
  ADD COLUMN IF NOT EXISTS verification_remarks VARCHAR(500) NULL,
  ADD COLUMN IF NOT EXISTS verified_by INT UNSIGNED NULL,
  ADD COLUMN IF NOT EXISTS verified_at DATETIME NULL,
  ADD INDEX IF NOT EXISTS idx_dissemination_verification (verification_status);

ALTER TABLE tech_transfers
  ADD COLUMN IF NOT EXISTS verification_status VARCHAR(20) NOT NULL DEFAULT 'for_verification',
  ADD COLUMN IF NOT EXISTS verification_remarks VARCHAR(500) NULL,
  ADD COLUMN IF NOT EXISTS verified_by INT UNSIGNED NULL,
  ADD COLUMN IF NOT EXISTS verified_at DATETIME NULL,
  ADD INDEX IF NOT EXISTS idx_tt_verification (verification_status);

ALTER TABLE commercialization_records
  ADD COLUMN IF NOT EXISTS verification_status VARCHAR(20) NOT NULL DEFAULT 'for_verification',
  ADD COLUMN IF NOT EXISTS verification_remarks VARCHAR(500) NULL,
  ADD COLUMN IF NOT EXISTS verified_by INT UNSIGNED NULL,
  ADD COLUMN IF NOT EXISTS verified_at DATETIME NULL,
  ADD INDEX IF NOT EXISTS idx_comm_verification (verification_status);
